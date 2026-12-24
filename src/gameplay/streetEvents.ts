/**
 * Zufallsereignisse auf der Straße: Ein Taschendieb rennt mit einer Tasche davon (einholen und zurückbringen), ein Räuber
 * bedroht jemanden (flieht, sobald man näher kommt, und wird dann wie der Dieb verfolgt), die Polizei jagt einen
 * Flüchtigen (abfangen gibt eine Belohnung), oder ein Wagen bleibt mit Panne am Bordstein liegen (E gedrückt halten).
 * Nur in der Stadt, ohne Fahndung und Auftrag. Nachgeladen aus `main.ts`.
 */
import * as THREE from 'three';
import { gearMesh } from '../traffic/gearModels';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { createHuman, type Human } from '../npc/human';
import { weaponMesh } from '../combat/models';
import type { MapDot } from '../ui/minimap';
import { money } from '../ui/html';
import type { ParkingSpot } from '../world/parking';

export const FIRST_EVENT = 60, COOLDOWN_MIN = 90, COOLDOWN_MAX = 210;
export const THIEF_SPEED = 5.6, TIRED_AFTER = 18, TIRED_SPEED = 4.2;
export const CATCH_R = 1.3, ESCAPE_DIST = 90, CHASE_LIMIT = 45, RETURN_LIMIT = 90;
export const REPAIR_TIME = 4, REPAIR_REACH = 3.6, BREAKDOWN_LIMIT = 150;
/** Überfall: so lange bedroht der Räuber sein Opfer, ab diesem Abstand bemerkt er den Spieler. */
export const MUG_TIME = 14, MUG_NOTICE = 7;
export const COP_SPEED = 5.0, ARREST_REACH = 1.2, ARREST_TIME = 8;
const LEAVE_TIME = 12;
const COLOR = '#ff5cc8';

export interface StreetEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  isPlayerCar: (v: Vehicle) => boolean;
  player: () => { x: number; z: number };
  onFoot: () => boolean;
  /** Ein neues Ereignis darf beginnen (in der Stadt, draußen, keine Fahndung, kein Auftrag). */
  allowed: () => boolean;
  inCity: (x: number, z: number) => boolean;
  groundHeight: (x: number, z: number) => number;
  blocked: (x: number, z: number, r: number) => boolean;
  sidewalk: (x: number, z: number) => { x: number; z: number };
  parking: (x: number, z: number) => ParkingSpot | null;
  holdingUse: () => boolean;
  banner: (s: string) => void;
  earn: (n: number) => void;
  xp: (n: number) => void;
  alarm: (x: number, z: number) => void;
  rnd: () => number;
  /** Kartenziele dieses Bildes. */
  targets: MapDot[];
  goalLine: (s: string) => void;
}

export type StreetPhase = 'threat' | 'chase' | 'return' | 'arrest' | 'broken' | 'leave';
export type StreetKind = 'thief' | 'mugging' | 'pursuit' | 'breakdown';
interface Event {
  kind: StreetKind;
  phase: StreetPhase;
  t: number;
  /** Opfer bzw. Fahrer mit der Panne. */
  person: Human;
  thief: Human | null;
  /** Beamter der Verfolgung (dann ist `person` derselbe). */
  cop: Human | null;
  bag: THREE.Mesh | null;
  car: Vehicle | null;
  progress: number;
  reward: number;
}

const bagGeo = new THREE.BoxGeometry(0.34, 0.26, 0.14);
const bagMat = new THREE.MeshLambertMaterial({ color: 0x7a3f22 });
const VICTIM = { shirt: 0x3f7fbf, pants: 0x2a2f3a, skin: 0xe0b48c, hair: 0x6a4020, shoes: 0x222222 };
const THIEF = { shirt: 0x2a2a2e, pants: 0x1d1d22, skin: 0xc68d62, hair: 0x101010, shoes: 0x111111 };
const COP = { shirt: 0x1b2a44, pants: 0x1b2a44, skin: 0xe0b48c, scale: 1.08, top: 3 as const, accent: 0xf2f2f2 };
const DRIVER = { shirt: 0xe0a030, pants: 0x3a4050, skin: 0xf1c9a5, hair: 0x3a2a18, shoes: 0x2a2a2a };

/** Tasche hängt in der rechten Hand der Figur. */
function carry(bag: THREE.Object3D, o: THREE.Object3D) {
  const h = o.rotation.y;
  bag.position.set(o.position.x - Math.cos(h) * 0.38, o.position.y + 0.58, o.position.z + Math.sin(h) * 0.38);
  bag.rotation.y = h + Math.PI / 2;
}

export function createStreetEvents(env: StreetEnv) {
  let cur: Event | null = null;
  let wait = FIRST_EVENT;
  let hint = '';

  const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const place = (h: Human, x: number, z: number) => h.group.position.set(x, env.groundHeight(x, z), z);

  function end(msg?: string) {
    if (!cur) return;
    env.scene.remove(cur.person.group);
    if (cur.thief) env.scene.remove(cur.thief.group);
    if (cur.bag) env.scene.remove(cur.bag);
    if (cur.car && env.vehicles.includes(cur.car) && !env.isPlayerCar(cur.car)) cur.car.disposable = true;
    cur = null;
    hint = '';
    wait = COOLDOWN_MIN + env.rnd() * (COOLDOWN_MAX - COOLDOWN_MIN);
    if (msg) env.banner(msg);
  }

  /** Freier Gehwegplatz in `min` bis `max` m Abstand zum Spieler, sonst null. */
  function spotNear(min: number, max: number) {
    const p = env.player();
    for (let k = 0; k < 8; k++) {
      const a = env.rnd() * Math.PI * 2, d = min + env.rnd() * (max - min);
      const s = env.sidewalk(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d);
      if (dist(s, p) >= min * 0.7 && env.inCity(s.x, s.z) && !env.blocked(s.x, s.z, 0.6)) return s;
    }
    return null;
  }

  function startThief(): boolean {
    const s = spotNear(14, 28);
    if (!s) return false;
    const person = createHuman(VICTIM), thief = createHuman(THIEF);
    const bag = gearMesh('Handtasche', () => new THREE.Mesh(bagGeo, bagMat));
    bag.castShadow = true;
    place(person, s.x, s.z);
    place(thief, s.x + 0.8, s.z + 0.8);
    env.scene.add(person.group, thief.group, bag);
    cur = { kind: 'thief', phase: 'chase', t: 0, person, thief, cop: null, bag, car: null, progress: 0, reward: 80 + Math.floor(env.rnd() * 121) };
    env.alarm(s.x, s.z);
    env.banner('HALTET DEN DIEB!');
    return true;
  }

  function startBreakdown(): boolean {
    const p = env.player();
    const a = env.rnd() * Math.PI * 2, spot = env.parking(p.x + Math.sin(a) * 35, p.z + Math.cos(a) * 35);
    if (!spot || !env.inCity(spot.x, spot.z) || dist(spot, p) < 12) return false;
    const car = new Vehicle(VEHICLE_SPECS.sedan, spot.x, spot.z, spot.heading);
    env.scene.add(car.group);
    env.vehicles.push(car);
    const person = createHuman(DRIVER), side = env.sidewalk(spot.x, spot.z), dx = side.x - spot.x, dz = side.z - spot.z, d = Math.hypot(dx, dz) || 1;
    place(person, spot.x + (dx / d) * 2, spot.z + (dz / d) * 2);
    env.scene.add(person.group);
    cur = { kind: 'breakdown', phase: 'broken', t: 0, person, thief: null, cop: null, bag: null, car, progress: 0, reward: 50 + Math.floor(env.rnd() * 71) };
    env.banner('PANNE: JEMAND BRAUCHT HILFE');
    return true;
  }

  function startMugging(): boolean {
    if (!startThief()) return false;
    const e = cur!, vp = e.person.group.position, tp = e.thief!.group.position;
    e.kind = 'mugging';
    e.phase = 'threat';
    e.thief!.group.rotation.y = Math.atan2(vp.x - tp.x, vp.z - tp.z);
    e.thief!.hold(weaponMesh('pistol'));
    e.thief!.setAim(true);
    e.thief!.animate(0, 0);
    env.banner('ÜBERFALL: JEMAND WIRD BEDROHT');
    return true;
  }

  function startPursuit(): boolean {
    const s = spotNear(16, 30);
    if (!s) return false;
    const cop = createHuman(COP), thief = createHuman(THIEF);
    place(thief, s.x, s.z);
    // der Beamte startet ein paar Meter dahinter
    let back = { x: s.x + 5, z: s.z };
    for (const [dx, dz] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) if (!env.blocked(s.x + dx, s.z + dz, 0.4)) { back = { x: s.x + dx, z: s.z + dz }; break; }
    place(cop, back.x, back.z);
    env.scene.add(cop.group, thief.group);
    cur = { kind: 'pursuit', phase: 'chase', t: 0, person: cop, thief, cop, bag: null, car: null, progress: 0, reward: 100 + Math.floor(env.rnd() * 151) };
    env.alarm(s.x, s.z);
    env.banner('POLIZEI VERFOLGT EINEN FLÜCHTIGEN');
    return true;
  }

  const STARTERS: Record<StreetKind, () => boolean> = { thief: startThief, mugging: startMugging, pursuit: startPursuit, breakdown: startBreakdown };
  const pickKind = (): StreetKind => { const r = env.rnd(); return r < 0.3 ? 'thief' : r < 0.55 ? 'mugging' : r < 0.75 ? 'pursuit' : 'breakdown'; };

  /** Ein Ereignis sofort beginnen (auch für Tests). */
  function start(kind: StreetKind = pickKind()): boolean {
    return !cur && STARTERS[kind]();
  }

  /** Läuft in Richtung `heading` und weicht Wänden aus. */
  function run(h: Human, heading: number, speed: number, dt: number) {
    const g = h.group.position, step = speed * dt;
    for (const off of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
      const a = heading + off, nx = g.x + Math.sin(a) * step, nz = g.z + Math.cos(a) * step;
      const ax = g.x + Math.sin(a) * 1.5, az = g.z + Math.cos(a) * 1.5;
      if (!env.inCity(ax, az) || env.blocked(ax, az, 0.35)) continue;
      place(h, nx, nz);
      h.group.rotation.y = a;
      break;
    }
    h.animate(speed, dt);
  }

  /** Der Dieb läuft von `from` weg (Spieler bzw. Beamter). */
  function flee(e: Event, dt: number, from: { x: number; z: number }) {
    const g = e.thief!.group.position;
    run(e.thief!, Math.atan2(g.x - from.x, g.z - from.z), e.t > TIRED_AFTER ? TIRED_SPEED : THIEF_SPEED, dt);
  }

  /** Ende der Drohung: Waffe weg, das Opfer nimmt die Hände herunter; weiter wie beim Taschendieb. */
  function endThreat(e: Event) {
    e.kind = 'thief';
    e.thief!.hold(null);
    e.thief!.setAim(false);
    e.person.handsUp(0);
  }

  function updateMugging(e: Event, dt: number) {
    const p = env.player(), tp = e.thief!.group.position, d = dist(tp, p);
    e.person.handsUp(Math.min(1, e.t / 0.4));
    e.person.group.rotation.y = Math.atan2(tp.x - e.person.group.position.x, tp.z - e.person.group.position.z);
    e.person.animate(0, dt);
    e.thief!.animate(0, dt);
    carry(e.bag!, e.person.group);
    if (d < MUG_NOTICE || e.t > MUG_TIME) {
      endThreat(e);
      e.phase = 'chase';
      e.t = 0;
      env.banner('HALTET DEN RÄUBER!');
      return;
    }
    if (d > ESCAPE_DIST) return end();
    env.targets.push({ x: tp.x, z: tp.z, color: COLOR, label: 'Überfall' });
    env.goalLine(`Überfall verhindern · ${Math.round(d)} m`);
  }

  function updatePursuit(e: Event, dt: number) {
    const p = env.player(), tp = e.thief!.group.position, cp = e.cop!.group.position, d = dist(tp, p);
    if (e.phase === 'arrest') {
      e.thief!.kneel(Math.min(1, e.t / 0.6));
      e.thief!.animate(0, dt);
      const gap = dist(cp, tp);
      if (gap > ARREST_REACH) run(e.cop!, Math.atan2(tp.x - cp.x, tp.z - cp.z), COP_SPEED, dt);
      else { e.cop!.setAim(true); e.cop!.animate(0, dt); }
      if (e.t > ARREST_TIME) end();
      return;
    }
    flee(e, dt, cp);
    run(e.cop!, Math.atan2(tp.x - cp.x, tp.z - cp.z), COP_SPEED, dt);
    if (d < (env.onFoot() ? CATCH_R : 2.2)) {
      env.earn(e.reward);
      env.xp(50);
      env.banner(`FLÜCHTIGEN GESTOPPT  +${money(e.reward)}`);
    } else if (dist(cp, tp) < ARREST_REACH) env.banner('DIE POLIZEI HAT IHN GEFASST');
    else {
      if (d > ESCAPE_DIST * 1.5) return end();
      if (e.t > CHASE_LIMIT) return end('DER FLÜCHTIGE IST ENTKOMMEN');
      env.targets.push({ x: tp.x, z: tp.z, color: COLOR, label: 'Flüchtiger' });
      env.goalLine(`Flüchtigen abfangen · ${Math.round(d)} m`);
      return;
    }
    e.phase = 'arrest';
    e.t = 0;
  }

  /** Dieb gefasst (eingeholt, angefahren oder niedergeschossen). */
  function caught() {
    if (!cur || !robberActive(cur)) return;
    if (cur.phase === 'threat') endThreat(cur);
    cur.phase = 'return';
    cur.t = 0;
    env.banner('DIEB GESTELLT: BRING DIE TASCHE ZURÜCK');
  }

  function updateThief(e: Event, dt: number) {
    const p = env.player(), thief = e.thief!, tp = thief.group.position;
    e.person.group.rotation.y = Math.atan2(tp.x - e.person.group.position.x, tp.z - e.person.group.position.z);
    e.person.wave(e.phase === 'chase' && e.t < 8);
    e.person.animate(0, dt);
    if (e.phase === 'chase') {
      flee(e, dt, p);
      carry(e.bag!, thief.group);
      const d = dist(tp, p);
      if (d < (env.onFoot() ? CATCH_R : 2.2)) caught();
      else if (d > ESCAPE_DIST || e.t > CHASE_LIMIT) return end('DER DIEB IST ENTKOMMEN');
      else {
        env.targets.push({ x: tp.x, z: tp.z, color: COLOR, label: 'Dieb' });
        env.goalLine(`Taschendieb einholen · ${Math.round(d)} m`);
      }
      return;
    }
    // Zurückbringen: der Dieb liegt, die Tasche trägt der Spieler
    thief.fall(Math.min(1, e.t / 0.6));
    thief.animate(0, dt);
    e.bag!.position.set(p.x, env.groundHeight(p.x, p.z) + 1.9, p.z);
    const vp = e.person.group.position, d = dist(vp, p);
    if (env.onFoot() && d < 2.2) {
      env.earn(e.reward);
      env.xp(40);
      return end(`TASCHE ZURÜCKGEGEBEN  +${money(e.reward)}`);
    }
    if (e.t > RETURN_LIMIT) return end('DAS OPFER IST GEGANGEN');
    env.targets.push({ x: vp.x, z: vp.z, color: COLOR, label: 'Opfer' });
    env.goalLine(`Tasche zurückbringen · ${Math.round(d)} m`);
  }

  function updateBreakdown(e: Event, dt: number) {
    const p = env.player(), car = e.car!, hp = e.person.group.position, d = dist(car, p);
    if (env.isPlayerCar(car) || car.wrecked) return end();
    e.person.group.rotation.y = Math.atan2(p.x - hp.x, p.z - hp.z);
    e.person.wave(e.phase === 'broken' && d < 30 && e.progress === 0);
    e.person.animate(0, dt);
    if (e.phase === 'leave') {
      if (e.t > LEAVE_TIME && d > 40) { env.scene.remove(car.group); env.vehicles.splice(env.vehicles.indexOf(car), 1); end(); }
      return;
    }
    if (e.t > BREAKDOWN_LIMIT || d > 140) { env.scene.remove(car.group); env.vehicles.splice(env.vehicles.indexOf(car), 1); return end(); }
    const near = env.onFoot() && d < REPAIR_REACH;
    if (near && env.holdingUse()) e.progress += dt / REPAIR_TIME;
    else if (e.progress > 0) e.progress = near ? e.progress : 0;
    if (e.progress >= 1) {
      env.earn(e.reward);
      env.xp(30);
      env.banner(`PANNE BEHOBEN  +${money(e.reward)}`);
      e.phase = 'leave';
      e.t = 0;
      return;
    }
    hint = near ? (e.progress > 0 ? `Reparieren … ${Math.round(e.progress * 100)} %` : 'E halten: bei der Panne helfen') : '';
    env.targets.push({ x: car.x, z: car.z, color: COLOR, label: 'Panne' });
  }

  function update(dt: number) {
    hint = '';
    if (!cur) {
      if (!env.allowed()) return;
      wait -= dt;
      if (wait <= 0 && !start()) wait = 5; // kein Platz: bald neu versuchen
      return;
    }
    cur.t += dt;
    const step = { thief: updateThief, mugging: updateMugging, pursuit: updatePursuit, breakdown: updateBreakdown }[cur.kind];
    step(cur, dt);
  }

  /** Dieb oder Räuber, den der Spieler stellen darf (nicht der Flüchtige der Polizei). */
  const robberActive = (e: Event) => !!e.thief && !e.cop && (e.phase === 'chase' || e.phase === 'threat');

  /** Trefferkörper des Diebs: Schüsse stellen ihn. */
  function foes() {
    if (!cur || !robberActive(cur)) return [];
    const g = cur.thief!.group.position;
    return [{ x: g.x, z: g.z, feetY: g.y, hit: () => { caught(); return 'hit' as const; } }];
  }

  return {
    update, start, foes,
    get hint() { return hint; },
    /** Schüsse auf den Dieb lösen keine Fahndung aus. */
    selfDefense: (x: number, z: number) => !!cur && robberActive(cur) && Math.hypot(cur.thief!.group.position.x - x, cur.thief!.group.position.z - z) < 30,
    get current() { return cur; },
    clear: () => end(),
  };
}
export type StreetEvents = ReturnType<typeof createStreetEvents>;
