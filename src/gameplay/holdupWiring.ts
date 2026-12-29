import * as THREE from 'three';
import { gearMesh } from '../traffic/gearModels';
import { createHuman, randomLook, type HumanOpts } from '../npc/human';
import { LOOKS, driverLookFor } from '../npc/driverLook';
import { createShopHoldup, createVanHeist } from './holdup';
import { groundHeight } from '../world/city';
import { BANKVAN_SPEC, JEWELVAN_SPEC } from '../traffic/trafficManager';
import type { Vehicle } from '../vehicles/vehicle';
import { money } from '../ui/html';

/**
 * Verdrahtung der Überfälle (Transporter, Marktstand) mit der Spielwelt. Die Abläufe selbst stehen rein in `holdup.ts`;
 * hier hängen Figuren, Beutesäcke und Hecktür an der Szene. Alles Spielzustand-Abhängige kommt über Env-Funktionen
 * (kein Zugriff auf `main.ts`, kein DOM), damit der Ablauf in Vitest ohne Renderer läuft.
 */
type Human = ReturnType<typeof createHuman>;

// ---------------------------------------------------------------- Transporter

export interface VanHeistEnv {
  scene: THREE.Scene;
  vehicles(): readonly Vehicle[];
  /** Position und Blickrichtung (Drehung um y) des Spielers. */
  player(): { x: number; y: number; z: number; heading: number };
  /** Zu Fuß und im Freien (weder im Auto noch im Flugzeug noch im Gebäude). */
  onFoot(): boolean;
  /** Weder im Auto noch im Gebäude (Flugzeug egal). */
  outsideVehicle(): boolean;
  /** Der Wachmann darf schießen: Spieler zu Fuß, draußen, Spiel läuft. */
  canBeShot(): boolean;
  aimKeyDown(): boolean;
  releaseTraffic(v: Vehicle): void;
  spawnEjected(x: number, z: number, y: number, heading: number, look?: HumanOpts): void;
  alarm(x: number, z: number, radius: number, level: number): void;
  /** Der Überfall beginnt bei (x, z): Zeugen und Beamte in der Nähe reagieren (einmal je Überfall). */
  witnessed?(x: number, z: number): void;
  sfxShot(): void;
  sfxCrash(n: number): void;
  sfxClick(): void;
  sparks(x: number, y: number, z: number, n: number): void;
  /** Verschiebung, die einen Kreis aus Gebäuden schiebt (oder null): Beutesäcke liegen nie in Wänden. */
  pushOut?(x: number, z: number, radius: number): { x: number; z: number } | null;
  /** Schaden am Spieler mit Treffer-Anzeige. */
  hurt(dmg: number): void;
  earn(amount: number): void;
  holdupDone(): void;
  banner(text: string): void;
  crime(points: number, x: number, z: number): void;
  rnd(): number;
}

export function createVanHeistRunner(env: VanHeistEnv) {
  const flapGeo = new THREE.BoxGeometry(1, 1, 1), flapMat = new THREE.MeshLambertMaterial({ color: 0x3a3d42 });
  const bagGeo = new THREE.BoxGeometry(0.5, 0.34, 0.36);
  const bagMats = [new THREE.MeshLambertMaterial({ color: 0x2d6a3f }), new THREE.MeshLambertMaterial({ color: 0xc9a227 })];
  const bags: { m: THREE.Mesh; t: number; vx: number; vz: number; y: number; val: number }[] = [];
  const robbed = new WeakSet<Vehicle>();
  let van: Vehicle | null = null, flap: THREE.Group | null = null, guardHuman: Human | null = null;
  let heist: ReturnType<typeof createVanHeist> | null = null;

  const removeGuard = () => { if (guardHuman) { env.scene.remove(guardHuman.group); guardHuman = null; } };
  const rear = (v: Vehicle, d = 0) => ({ x: v.x - Math.sin(v.heading) * (v.spec.length / 2 + d), z: v.z - Math.cos(v.heading) * (v.spec.length / 2 + d) });
  const nearRear = (v: Vehicle, x: number, z: number) => { const r = rear(v, 1.2); return Math.hypot(x - r.x, z - r.z) < 3.2; };

  /** Der Spieler zielt (G) zu Fuß aus kurzer Entfernung auf den Transporter: der Fahrer gibt auf. */
  function aimedAt(v: Vehicle) {
    if (!env.onFoot() || !env.aimKeyDown()) return false;
    const p = env.player();
    const dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz);
    return d < 16 && d > 0.5 && (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / d > 0.75;
  }

  function start(v: Vehicle) {
    robbed.add(v);
    van = v;
    const jewel = v.spec === JEWELVAN_SPEC, guard = v.spec === BANKVAN_SPEC;
    const total = jewel ? 2500 + Math.floor(env.rnd() * 3500) : 1500 + Math.floor(env.rnd() * 2500);
    const BAGS = 7, bagVal = Math.floor(total * 0.6 / BAGS); // 40 % sofort, der Rest steckt in den Säcken
    heist = createVanHeist({
      evacuate: () => {
        env.releaseTraffic(v); // Wagen steht still
        const y = v.group.position.y, c = Math.cos(v.heading), sn = Math.sin(v.heading);
        env.spawnEjected(v.x + c * 0.8 + sn * v.doorZ, v.z - sn * 0.8 + c * v.doorZ, y, v.heading, driverLookFor(v.spec)); // Fahrer
        if (guard) { // Wachmann steigt aus, geht in Deckung hinter die offene Beifahrertür und zielt
          const gh = createHuman({ ...LOOKS.guard, hairStyle: 2, hair: 0x2a1c12 }); // Wachmann in Dienstkleidung
          gh.group.position.set(v.x - c * 1.9 + sn * 1.3, y, v.z + sn * 1.9 + c * 1.3);
          gh.setAim(true); env.scene.add(gh.group); guardHuman = gh;
        } else env.spawnEjected(v.x - c * 0.8 + sn * v.doorZ, v.z + sn * 0.8 + c * v.doorZ, y, v.heading + Math.PI, driverLookFor(v.spec)); // Beifahrer; der Wachmann im Geldtransporter bleibt drin und schießt
      },
      openDoor: (k) => {
        if (!flap) {
          const w = v.spec.width, g = new THREE.Group(), m = new THREE.Mesh(flapGeo, flapMat);
          m.scale.set(w * 0.92, 1.7, 0.06); m.position.x = -w * 0.46;
          g.add(m); g.position.set(w * 0.46, 1.2, -v.spec.length / 2 - 0.03);
          v.group.add(g); flap = g;
        }
        flap.rotation.y = -k * 1.9;
      },
      guardFire: () => {
        const p = env.player();
        const d = Math.hypot(v.x - p.x, v.z - p.z);
        if (d > 24 || !env.canBeShot()) return;
        env.alarm(v.x, v.z, 35, 4); env.sfxShot();
        { const gp = guardHuman?.group.position; env.sparks(gp ? gp.x : v.x, (gp ? gp.y : 0) + 1.3, gp ? gp.z : v.z, 4); }
        if (env.rnd() < 0.55) env.hurt(12);
      },
      guardFlee: () => {
        const gp = guardHuman?.group.position;
        removeGuard();
        env.spawnEjected(gp ? gp.x : v.x, gp ? gp.z : v.z, v.group.position.y, v.heading + Math.PI, driverLookFor(v.spec));
        env.banner('DER WACHMANN GIBT AUF');
      },
      dropLoot: () => {
        const r = rear(v, 0.9);
        for (let i = 0; i < BAGS; i++) {
          const m = gearMesh(jewel ? 'Schmuckkoffer' : 'Geldsack', () => new THREE.Mesh(bagGeo, bagMats[jewel ? 1 : i % 2 === 0 ? 0 : 1]), i % 2 === 0 ? 0x2d6a3f : 0xa8864a);
          m.name = 'beutesack'; m.castShadow = true;
          // nur nach hinten und zur Seite: nach vorn geworfene Säcke landen unter dem Wagen und sind nicht erreichbar
          const a = v.heading + Math.PI + (env.rnd() - 0.5) * 2.6, sp = 5 + env.rnd() * 4;
          m.position.set(r.x, 1.1, r.z); m.rotation.y = env.rnd() * 6.28;
          env.scene.add(m);
          bags.push({ m, t: 0, vx: Math.sin(a) * sp - Math.sin(v.heading) * 1.4, vz: Math.cos(a) * sp - Math.cos(v.heading) * 1.4, y: groundHeight(r.x, r.z, v.group.position.y + 0.5), val: bagVal });
        }
        env.sfxCrash(6);
      },
      banner: env.banner,
      crime: (pts) => env.crime(pts, v.x, v.z),
      pay: () => {
        const loot = total - bagVal * BAGS;
        env.earn(loot); env.holdupDone();
        return loot;
      },
    }, guard);
    heist.start();
    env.witnessed?.(v.x, v.z);
  }

  function update(dt: number, px: number, pz: number) {
    if (heist && van) {
      if (!env.vehicles().includes(van) || van.wrecked || Math.hypot(van.x - px, van.z - pz) > 70) { heist = null; van = null; flap = null; removeGuard(); }
      else {
        heist.update(dt, env.outsideVehicle() && nearRear(van, px, pz));
        if (guardHuman) { // dreht sich zum Spieler und hält die Waffe im Anschlag
          const gp = guardHuman.group.position;
          guardHuman.group.rotation.y = Math.atan2(px - gp.x, pz - gp.z);
          guardHuman.animate(0, dt);
        }
        if (heist.phase === 'done') { heist = null; van = null; flap = null; }
      }
    }
    for (let i = bags.length - 1; i >= 0; i--) {
      const b = bags[i]; b.t += dt;
      if (env.onFoot() && b.t > 1.2 && Math.hypot(b.m.position.x - px, b.m.position.z - pz) < 1.3 && Math.abs(b.m.position.y - env.player().y) < 2.5) {
        env.earn(b.val); env.sfxClick(); env.banner(`BEUTESACK  +${money(b.val)}`);
        env.scene.remove(b.m); bags.splice(i, 1); continue;
      }
      const k = Math.min(b.t, 0.6);
      if (b.t < 0.6) { b.m.position.x += b.vx * dt * (1 - k / 0.7); b.m.position.z += b.vz * dt * (1 - k / 0.7); } // fliegt nur kurz
      const out = env.pushOut?.(b.m.position.x, b.m.position.z, 0.4);
      if (out) { b.m.position.x += out.x; b.m.position.z += out.z; b.vx = 0; b.vz = 0; }
      b.m.position.y = Math.max(b.y + 0.17, b.m.position.y - (3 + b.t * 14) * dt);
      if (b.t > 40) { env.scene.remove(b.m); bags.splice(i, 1); }
    }
  }

  return {
    start, update, aimedAt, nearRear, robbed,
    get heist() { return heist; },
    get van() { return van; },
    get bagCount() { return bags.length; },
    get guard() { return guardHuman; },
  };
}

// ---------------------------------------------------------------- Marktstand

/** `back` = Seite des Händlers (+1: +z, ohne Angabe +1); die Kundschaft steht gegenüber. */
export interface StallInfo { x: number; z: number; /** Hütte auf dem Weihnachtsmarkt */ winter?: true; back?: 1 | -1; /** Verkaufswagen: Der Händler steht drinnen, `ab` m hinter der Mitte und `hoch` m über dem Boden */ drin?: { ab: number; hoch: number } }
/** So viele Stände in der Nähe haben Händler und Kundschaft. */
const BESETZT = 26;

export interface StallEnv {
  scene: THREE.Scene;
  stallsNear(x: number, z: number, r: number): readonly StallInfo[];
  /** Spielzeit in Sekunden (Sperrfrist, Schreckzeit nach Schüssen). */
  now(): number;
  banner(text: string): void;
  crime(points: number): void;
  alarm(x: number, z: number, radius: number, level: number): void;
  reportPolice(x: number, z: number): void;
  /** Der Überfall beginnt bei (x, z): Zeugen und Beamte in der Nähe reagieren (einmal je Überfall). */
  witnessed?(x: number, z: number): void;
  earn(amount: number): void;
  holdupDone(): void;
  /** Erfahrungspunkte für einen Standüberfall. */
  gainXp(): void;
  robbedShops: Map<string, number>;
  rnd(): number;
}

const stallKey = (s: StallInfo) => `${Math.round(s.x)},${Math.round(s.z)}`;

export function createStallRunner(env: StallEnv) {
  let rob: { key: string; vendor: Human; x: number; z: number } | null = null;
  let lastShot = { t: -99, x: 0, z: 0 };
  const vendors = new Map<string, Human>();
  /** Kunden an etwa jedem zweiten Stand; beim Überfall laufen sie davon, sonst stehen sie am Tresen. */
  const customers = new Map<string, { h: Human; away: number; dir: 1 | -1 }>();

  const holdup = createShopHoldup({
    clerk: () => rob?.vendor,
    rnd: env.rnd,
    banner: env.banner,
    crime: (p) => { env.crime(p * 0.6); if (rob) env.alarm(rob.x, rob.z, 25, 6); }, // Passanten laufen weg
    alarm: () => { if (rob) { env.crime(2.5); env.reportPolice(rob.x, rob.z); } },
    pay: () => {
      const r = rob; rob = null;
      if (!r) return 0;
      const loot = 40 + Math.floor(env.rnd() * 110);
      env.earn(loot); env.holdupDone(); env.gainXp();
      env.robbedShops.set(r.key, env.now());
      return loot;
    },
  });

  /** Händler an den Marktständen in der Nähe (höchstens `BESETZT`, werden mit dem Stand erzeugt und entfernt; je Bild kommt eine Figur dazu). */
  function updateVendors(dt: number, px: number, pz: number) {
    const near = new Set<string>(); let neu = 1;
    const stalls = env.stallsNear(px, pz, 60);
    for (const s of stalls) {
      const key = stallKey(s);
      if (Math.hypot(s.x - px, s.z - pz) > 60 || near.size >= BESETZT) continue;
      near.add(key);
      const vz = s.z + (s.back ?? 1) * (s.drin?.ab ?? 1.5), fern = Math.hypot(s.x - px, s.z - pz) > 24;
      let h = vendors.get(key);
      if (!h) { if (neu-- <= 0) continue; h = createHuman(randomLook()); h.group.position.set(s.x, groundHeight(s.x, vz) + (s.drin?.hoch ?? 0), vz); env.scene.add(h.group); vendors.set(key, h); }
      h.setFar(fern);
      h.group.rotation.y = Math.atan2(px - s.x, pz - vz); // wendet sich dem Spieler zu
      if (rob?.vendor !== h) { // Schüsse in der Nähe: Händler duckt sich und hebt die Hände
        const scared = env.now() - lastShot.t < 4 && Math.hypot(lastShot.x - s.x, lastShot.z - s.z) < 30;
        h.crouch(scared ? 1 : 0); h.handsUp(scared ? 0.7 : 0); h.animate(0, dt);
      }
    }
    for (const [k, h] of vendors) if (!near.has(k)) { env.scene.remove(h.group); vendors.delete(k); }
    for (const s of stalls) {
      const key = stallKey(s);
      if (!near.has(key) || Math.abs(Math.round(s.x) * 7 + Math.round(s.z) * 13) % 2 === 0) continue; // nur jeder zweite Stand hat einen Kunden
      let c = customers.get(key);
      if (!c) { if (neu-- <= 0) continue; const h = createHuman(randomLook()); env.scene.add(h.group); c = { h, away: 0, dir: 1 }; customers.set(key, c); }
      const robbed = !!rob && rob.x === s.x && rob.z === s.z && holdup.phase !== 'idle';
      const shot = env.now() - lastShot.t < 4 && Math.hypot(lastShot.x - s.x, lastShot.z - s.z) < 30;
      if (robbed || shot) { // flieht durch die Gasse, weg vom Spieler
        if (!c.away) c.dir = px > s.x + 1.1 ? -1 : 1;
        c.away = Math.min(40, c.away + dt * 4.5);
      }
      const back = s.back ?? 1, gx = s.x + 1.1 + c.dir * c.away, gz = s.z - back * (1.7 + Math.min(0.9, c.away));
      c.h.group.position.set(gx, groundHeight(gx, gz), gz);
      c.h.group.rotation.y = c.away > 0.1 ? (c.dir * Math.PI) / 2 : Math.atan2(s.x - gx, s.z - gz);
      c.h.setFar(Math.hypot(s.x - px, s.z - pz) > 24); c.h.handsUp(c.away > 0.1 && c.away < 39 ? 0.6 : 0); c.h.animate(c.away > 0.1 && c.away < 39 ? 4.5 : 0, dt);
    }
    for (const [k, c] of customers) if (!near.has(k)) { env.scene.remove(c.h.group); customers.delete(k); }
  }

  return {
    holdup, updateVendors,
    /** Überfall beginnen (nur wenn am Stand ein Händler steht). Gibt zurück, ob er begonnen hat. */
    startRob(s: StallInfo): boolean {
      const v = vendors.get(stallKey(s));
      if (!v) return false;
      rob = { key: `stall ${stallKey(s)}`, vendor: v, x: s.x, z: s.z };
      holdup.start(false);
      env.witnessed?.(s.x, s.z);
      return true;
    },
    /** Je Bild: Überfall fortschreiben; `onFootOutside` = Spieler zu Fuß und draußen. */
    updateHoldup(dt: number, px: number, pz: number, onFootOutside: boolean) {
      holdup.update(dt, !!rob && onFootOutside && Math.hypot(rob.x - px, rob.z - pz) < 3.6);
      if (holdup.phase === 'idle') rob = null; // abgebrochen: Händler steht wieder normal
    },
    noteShot(x: number, z: number) { lastShot = { t: env.now(), x, z }; },
    get robbing() { return rob; },
  };
}
