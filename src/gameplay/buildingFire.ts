import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import { groundHeight, type Box } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import { createHuman, randomLook, type Human } from '../npc/human';
import type { Particles } from '../render/particles';
import { BuildingFireFx, Scorch, charAt, firePlan, type BrandHaus } from '../render/buildingFireFx';

/**
 * Tankstellen-Explosion und Gebäudebrände.
 * - Zapfsäulen zünden, wenn ein Fahrzeug mit Tempo hineinfährt, eine Kugel einschlägt oder ein brennendes Wrack danebensteht;
 *   nach kurzer Zündschnur (Zischen, Flammen) explodieren alle Säulen der Station nacheinander, die Lache brennt weiter,
 *   danach fängt der Kiosk Feuer.
 * - Ein Gebäudebrand ist ein unsichtbarer Platzhalter-Wagen (`Vehicle.site`) mit Brandzeit: Polizei, Rettungswagen und Feuerwehr
 *   rücken wie bei einem Wrack an (`traffic/rescue.ts`, dort Löschtrupp mit Schlauch); hier stehen Flammen an der Fassade,
 *   Feuer auf dem Dach und eine Rauchsäule, die beim Löschen schwinden. Zufällig entzündet sich selten ein Haus in der Nähe.
 * Darstellung: `render/buildingFireFx.ts` (Flammen-Shader an den Fensterreihen und auf dem Dach, Rauchsäule im Shader, Rußschicht, die nach dem
 *   Brand als Brandspur am Haus bleibt); sind alle drei Plätze belegt, springt die alte Partikelflamme ein.
 * Ohne `Math.random` bei Entscheidungen (Hash aus Zeit und Ort), damit der Zufallsstrom der Tests nicht verrutscht.
 */
export interface BuildingFireEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  city: Pick<ChunkManager, 'pumpColumnsNear' | 'buildingNear'>;
  particles: Particles;
  /** Explosion mit Druckwelle gegen Menschen und Fahrzeuge (`createBulletHits().explosion`). */
  explosion: (x: number, y: number, z: number, byPlayer: boolean) => void;
  shake: (amount: number) => void;
  player: () => { x: number; z: number };
  driving: () => Vehicle | null;
  /** Darf zufällig ein Haus brennen (Spiel läuft, kein Innenraum, keine Fahndung)? */
  allowed: () => boolean;
  notice?: (text: string) => void;
  /** Bewohner retten (nur Häuser mit bekannter Straßenseite, also Bonn). */
  retten?: { zuFuss: () => boolean; taste: () => boolean; hinweis: (t: string) => void; schaden: (n: number) => void; gerettet: () => void };
}

const FUSE = 2.4, GAP = 0.45, POOL_TIME = 50, STATION_R = 14, HIT_R = 1.7;
const BURN = 600;
/** So lange (s) dauert es, den Bewohner zu holen; so nah (m) muss man am Eingang stehen; danach (s) ist es zu spät und er hat sich selbst gerettet. */
export const RETTEN = { dauer: 3.5, nah: 3.2, frist: 90, schaden: 7 } as const;
const RANDOM_EVERY = 20, RANDOM_CHANCE = 0.05;
const hash = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const key = (c: { x: number; z: number }) => `${Math.round(c.x * 2)},${Math.round(c.z * 2)}`;

interface Fuse { x: number; z: number; t: number; byPlayer: boolean; last: boolean; cx: number; cz: number }
interface Pool { x: number; z: number; t: number }
interface Site { v: Vehicle; box: BrandHaus; y: number; out: number; /** Sekunden seit dem Ausbruch */ age: number; slot: number | null; scorch: Scorch; /** Bewohner im Haus (s, die der Spieler schon drin ist), danach auf der Flucht */ bewohner: number | null; figur?: { h: Human; x: number; z: number; t: number } }

export function createBuildingFire(env: BuildingFireEnv) {
  const { scene, vehicles, particles } = env;
  const fuses: Fuse[] = [];
  const pools: Pool[] = [];
  const queued = new Set<string>();
  const sites: Site[] = [];
  let columns: { x: number; z: number }[] = [], colT = 0, clock = 0, randomT = RANDOM_EVERY;
  let fx: BuildingFireFx | null = null;
  /** Rußhüllen verbrannter Häuser bleiben stehen (höchstens zwölf, die älteste geht zuerst). */
  const scorches: { box: Box; scorch: Scorch }[] = [];

  /** Säule entzünden: alle Säulen der Station explodieren nacheinander. */
  function ignite(col: { x: number; z: number }, byPlayer: boolean) {
    if (queued.has(key(col))) return;
    const all = env.city.pumpColumnsNear(col.x, col.z, STATION_R).filter((c) => !queued.has(key(c)));
    if (!all.length) return;
    all.sort((a, b) => Math.hypot(a.x - col.x, a.z - col.z) - Math.hypot(b.x - col.x, b.z - col.z));
    const cx = all.reduce((s, c) => s + c.x, 0) / all.length, cz = all.reduce((s, c) => s + c.z, 0) / all.length;
    all.forEach((c, i) => {
      queued.add(key(c));
      fuses.push({ x: c.x, z: c.z, t: FUSE + i * GAP, byPlayer, last: i === all.length - 1, cx, cz });
    });
    env.notice?.('TANKSTELLE BRENNT');
  }

  /** Platzhalter für ein brennendes Gebäude anlegen (Einsatzdienst übernimmt). */
  function startFire(b: BrandHaus): boolean {
    if (sites.some((s) => s.box === b || Math.hypot(s.box.x - b.x, s.box.z - b.z) < 6)) return false;
    const y = b.sohle ?? groundHeight(b.x, b.z), f = b.front, vx = f ? f.x - f.nx : b.x, vz = f ? f.z - f.nz : b.z; // in Bonn liegt der Einsatzort gleich hinter der Wand zur Straße
    const v = new Vehicle(VEHICLE_SPECS.sedan, vx, vz, 0);
    (v as { spec: VehicleSpec }).spec = { ...VEHICLE_SPECS.sedan, name: 'Gebäudebrand', width: f ? 2 : b.w, length: f ? 2 : b.d };
    v.site = true; v.siteH = b.h; v.wrecked = true; v.burn = BURN; v.anchored = true; v.disposable = false; v.aiControlled = false;
    v.group.visible = false; v.group.position.set(vx, y, vz);
    scene.add(v.group); vehicles.push(v);
    fx ??= new BuildingFireFx(scene);
    let held = scorches.find((c) => Math.hypot(c.box.x - b.x, c.box.z - b.z) < 1);
    if (!held) {
      held = { box: b, scorch: new Scorch(scene, b, y) }; scorches.push(held);
      if (scorches.length > 12) scorches.shift()!.scorch.dispose();
    }
    sites.push({ v, box: b, y, out: 0, age: 0, slot: fx.allocate(firePlan(b, y, Math.round(b.x * 3.1 + b.z * 1.7))), scorch: held.scorch, bewohner: b.front && env.retten ? 0 : null });
    return true;
  }

  function blast(f: Fuse) {
    env.explosion(f.x, 1.0, f.z, f.byPlayer);
    particles.fireball(f.x, 0.4, f.z, 1.7);
    particles.debris(f.x, 0.6, f.z, 0xc0c4c8, 8);
    env.shake(0.6);
    pools.push({ x: f.x, z: f.z, t: POOL_TIME });
    if (f.last) {
      const b = env.city.buildingNear(f.cx, f.cz, 16, 5.5);
      if (b) startFire(b);
    }
  }

  /** Einschlag einer Kugel (Welt, Boden, Fahrzeug): nahe an einer Zapfsäule entzündet sie das Benzin. */
  function shotAt(x: number, y: number, z: number, byPlayer: boolean) {
    if (y > 2.6) return;
    for (const c of env.city.pumpColumnsNear(x, z, HIT_R + 1)) if (Math.hypot(c.x - x, c.z - z) < HIT_R) { ignite(c, byPlayer); return; }
  }

  function updateStations(dt: number, px: number, pz: number) {
    if ((colT -= dt) <= 0) { colT = 0.5; columns = env.city.pumpColumnsNear(px, pz, 90); }
    const drv = env.driving();
    for (const c of columns) {
      if (queued.has(key(c))) continue;
      for (const v of vehicles) {
        if (v.site) continue;
        const d = Math.hypot(v.x - c.x, v.z - c.z);
        if (d > 7) continue;
        const crash = !v.wrecked && Math.abs(v.speed) > 5 && d < v.spec.width / 2 + 1.1; // Tempo in die Säule
        const burning = v.burn > 0 && d < 4.5 && (v.wrecked || v.hp < 40); // Brandherd nebenan
        if (crash || burning) { ignite(c, v === drv || (crash && v.aiControlled === false)); break; }
      }
    }
    for (let i = fuses.length - 1; i >= 0; i--) {
      const f = fuses[i];
      f.t -= dt;
      if (f.t > 0) { // Zündschnur: Zischen, Funken, kleine Flamme
        particles.flames(f.x, 1.0, f.z, 0.35 + 0.4 * (1 - f.t / (FUSE + 1)));
        if (Math.random() < 0.3) particles.sparks(f.x, 1.2, f.z, 2);
        continue;
      }
      fuses.splice(i, 1);
      blast(f);
    }
    for (let i = pools.length - 1; i >= 0; i--) {
      const p = pools[i];
      p.t -= dt;
      if (p.t <= 0) { pools.splice(i, 1); continue; }
      if (Math.hypot(p.x - px, p.z - pz) < 130) particles.flames(p.x, 0.2, p.z, Math.min(1, p.t / 20));
    }
  }

  /** Flammen an der Fassade, Dachbrand und Rauchsäule. */
  function drawFire(s: Site, px: number, pz: number) {
    const b = s.box, k = Math.max(0, Math.min(1, s.v.burn / BURN));
    if (s.slot !== null) { // Flammen-Shader: Flammen schwinden nacheinander, Rauch glimmt nach dem Löschen noch eine Weile
      fx!.setIntensity(s.slot, s.v.wrecked && s.v.burn > 0 ? Math.max(0.05, k) : 0, s.v.burn > 0 ? 0.35 + 0.65 * k : Math.max(0, 0.3 * (1 - s.out / 90)));
      if (s.v.burn > 0 && Math.hypot(b.x - px, b.z - pz) < 120 && Math.random() < 0.25) particles.sparks(b.x + (Math.random() - 0.5) * b.w * 0.7, s.y + b.h + 0.5, b.z + (Math.random() - 0.5) * b.d * 0.7, 2); // Funkenflug
      return;
    }
    if (Math.hypot(b.x - px, b.z - pz) > 170) return;
    const hw = b.w / 2, hd = b.d / 2, per = 2 * (b.w + b.d), top = b.h;
    const n = Math.max(6, Math.min(16, Math.round(per / 3.5))), live = s.v.wrecked && s.v.burn > 0;
    if (live) {
      for (let i = 0; i < n; i++) {
        if (Math.random() > 0.25 + 0.75 * k) continue;
        let t = Math.random() * per, x: number, z: number;
        if (t < b.w) { x = b.x - hw + t; z = b.z - hd - 0.3; } else if ((t -= b.w) < b.d) { x = b.x + hw + 0.3; z = b.z - hd + t; }
        else if ((t -= b.d) < b.w) { x = b.x + hw - t; z = b.z + hd + 0.3; } else { t -= b.w; x = b.x - hw - 0.3; z = b.z + hd - t; }
        const hy = s.y + 0.6 + Math.random() * Math.max(1, top * 0.8) * (0.4 + 0.6 * k); // Fenster- und Wandbrand, mit dem Brand abnehmend
        particles.flames(x, hy, z, 0.5 + 0.5 * k);
      }
      const rx = b.x + (Math.random() - 0.5) * b.w * 0.8, rz = b.z + (Math.random() - 0.5) * b.d * 0.8;
      for (let i = 0; i < 3; i++) particles.flames(rx + (Math.random() - 0.5) * 2, s.y + top + 0.2 + i * 0.5, rz + (Math.random() - 0.5) * 2, k); // Dach
      for (let i = 0; i < 2; i++) { // Rauchsäule steigt über dem Dach auf und treibt ab
        const sx = b.x + (Math.random() - 0.5) * b.w * 0.6, sz = b.z + (Math.random() - 0.5) * b.d * 0.6;
        particles.emit(sx, s.y + top + 0.5, sz, 0.8 + Math.random() * 0.6, 3 + Math.random() * 2.5 * k, 0.3, Math.random() < 0.5 ? 0x1c1a18 : 0x34312e, 1.5 + k, 3.2, 2.6, 0.5 * (0.4 + 0.6 * k));
      }
    } else if (s.out > 0 && Math.random() < 0.5) { // nach dem Löschen: Dampf und Rest-Rauch
      particles.steam(b.x + (Math.random() - 0.5) * b.w * 0.7, s.y + top, b.z + (Math.random() - 0.5) * b.d * 0.7);
    }
  }

  /** Bewohner: erst im Haus, dann mit dem Spieler heraus und ein Stück die Straße hinunter. */
  function bewohner(s: Site, dt: number, px: number, pz: number) {
    const f = s.box.front, R = env.retten; if (!f || !R) return;
    if (s.figur) {
      const g = s.figur, v = g.t < 4 ? 2.4 : 0; g.t += dt; g.x += (f.nx * 0.6 - f.nz * 0.8) * v * dt; g.z += (f.nz * 0.6 + f.nx * 0.8) * v * dt; g.h.group.position.set(g.x, groundHeight(g.x, g.z), g.z);
      g.h.group.rotation.y = v ? Math.atan2(f.nx * 0.6 - f.nz * 0.8, f.nz * 0.6 + f.nx * 0.8) : Math.atan2(f.x - g.x, f.z - g.z); g.h.animate(v, dt); if (g.t > 40) { scene.remove(g.h.group); s.figur = undefined; } return;
    }
    if (s.bewohner === null) return; if (s.age > RETTEN.frist || s.v.burn <= 0) { s.bewohner = null; return; }
    if (!R.zuFuss() || Math.hypot(px - f.x - f.nx, pz - f.z - f.nz) > RETTEN.nah) { s.bewohner = 0; return; }
    R.hinweis(s.bewohner ? `Im Rauch: ${Math.ceil(RETTEN.dauer - s.bewohner)} s` : 'E halten: Bewohner herausholen'); if (!R.taste()) { s.bewohner = 0; return; }
    R.schaden(RETTEN.schaden * dt); if ((s.bewohner += dt) < RETTEN.dauer) return;
    const h = createHuman(randomLook()); h.group.position.set(f.x + f.nx, groundHeight(f.x + f.nx, f.z + f.nz), f.z + f.nz); scene.add(h.group); s.figur = { h, x: f.x + f.nx, z: f.z + f.nz, t: 0 }; s.bewohner = null; R.gerettet();
  }

  function update(dt: number, px: number, pz: number) {
    clock += dt;
    updateStations(dt, px, pz);
    fx?.update(dt);
    for (let i = sites.length - 1; i >= 0; i--) {
      const s = sites[i];
      if (!vehicles.includes(s.v)) { if (s.figur) scene.remove(s.figur.h.group); if (s.slot !== null) fx!.release(s.slot); sites.splice(i, 1); continue; } // Einsatzdienst hat den Platzhalter nach Ende entfernt
      if (s.v.burn <= 0) s.out += dt;
      s.age += dt;
      if (s.v.burn > 0) s.scorch.char = charAt(s.age);
      drawFire(s, px, pz);
      if (Math.hypot(s.box.x - px, s.box.z - pz) > 380) { // weit weg: Platzhalter aufgeben
        if (s.figur) scene.remove(s.figur.h.group); scene.remove(s.v.group); const k = vehicles.indexOf(s.v); if (k >= 0) vehicles.splice(k, 1); if (s.slot !== null) fx!.release(s.slot); sites.splice(i, 1);
      }
    }
    if ((randomT -= dt) <= 0) { // seltener Zufallsbrand in der Nähe
      randomT = RANDOM_EVERY;
      if (!sites.length && !fuses.length && env.allowed() && hash(Math.floor(clock), px * 0.13 + pz * 0.07) < RANDOM_CHANCE) {
        const a = hash(clock, 3.1) * Math.PI * 2, r = 90 + hash(clock, 7.7) * 80;
        const b = env.city.buildingNear(px + Math.cos(a) * r, pz + Math.sin(a) * r, 25, 60);
        if (b && b.h >= 5 && Math.hypot(b.x - px, b.z - pz) > 60 && startFire(b)) env.notice?.('GEBÄUDEBRAND GEMELDET');
      }
    }
  }

  return {
    /** Bewohner retten; nach dem Schritt des Spielers aufrufen, sonst überschreibt dieser den Hinweis. */
    retten(dt: number, px: number, pz: number) { for (const s of sites) bewohner(s, dt, px, pz); }, update, shotAt, ignite, startFire, get sites() { return sites; }, get fuses() { return fuses; }, get pools() { return pools; } };
}
export type BuildingFire = ReturnType<typeof createBuildingFire>;
