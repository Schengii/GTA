/**
 * Sonderkommission nach einem getöteten Beamten: zwei schwarze Wagen, zwei Agenten und zwei Ermittler. Sie sperren ab, decken
 * das Opfer zu, setzen Spurentafeln, fotografieren, befragen Zeugen, setzen das Kopfgeld aus und rücken wieder ab.
 * Die Handgriffe am Tatort (Koffer, Tafeln, Scanner, Kamera, Tablet, Notizblock) stehen in `sceneWork.ts`.
 */
import * as THREE from 'three';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import { Vehicle } from '../vehicles/vehicle';
import { spawnAtStation, spawnOnRoad, spawnView, type Responder } from '../traffic/responder';
import { FBI_BLOCK } from '../world/city';
import { BLOCK, CELL } from '../world/dims';
import { fbiForecourt } from '../world/fbiHq';
import { laneOffset } from '../traffic/trafficAI';
import { FBI_SPEC, addFbiMarkings, agentLook, forensicLook } from './fbiUnits';
import { driveRoute } from '../traffic/autodrive';
import { roadSpotNear } from '../traffic/dispatch';
import { rideHome } from '../traffic/stationRuns';
import { CordonBuild, type CordonWalker } from '../traffic/cordon';
import type { ChunkManager } from '../world/chunkManager';
import { createHuman, type Human } from './human';
import { SceneWork } from './sceneWork';
import { kraefteHier, type Kripo } from './ortsKraefte';
import { KNOCK_TIME, RUN_OVER_DAMAGE, thrown, underWheels } from './underWheels';

export const ARRIVE_DELAY = 10;
export const DRIVE_LIMIT = 45;
export const WORK_TIME = 75;
/** Der Spieler sieht das Ausrücken vom Vorplatz, wenn er so nah (m) am Hauptquartier ist; sonst starten die Wagen wie bisher an der Kreuzung. */
export const FORECOURT_SEEN = 130;
/** Die Besatzung kommt aus dem Eingang: frühestens nach so vielen Sekunden rollen die Wagen vom Stellplatz. */
const BOARD_TIME = 2.5, ROLL = 6.5, HURRY = 3;
/** So lange (s) darf die Heimfahrt dauern, bevor die Wagen verschwinden (im Blick des Spielers dreimal so lange). */
const HOME_LIMIT = 90;
/** So lange (s) darf das Abräumen der Absperrung dauern. */
const PACK_LIMIT = 45;
/** Steht die Absperrung nach so vielen Sekunden nicht, übernehmen die beiden Agenten ihre übrigen Aufgaben und der Rest erscheint. */
const CORDON_LIMIT = 45;

export interface OutLeg { pts: { x: number; z: number }[]; rev: number; end: number }
/**
 * Weg eines Wagens vom Stellplatz über Vorplatz und Tor auf die Fahrbahn Richtung Einsatzort: erst rückwärts aus der Bucht, dann über die
 * Mittelachse durchs Tor und auf die Spur (rechts im Verkehr), `along`: Fahrtrichtung auf der Straße (±x).
 */
export function forecourtLeg(cx: number, cz: number, bay: 0 | 1, along: 1 | -1, late = 0): OutLeg {
  const f = fbiForecourt(cx, cz), b = f.bays[bay], lane = laneOffset({ dx: along, dz: 0 });
  const roadZ = f.roadZ + lane.z;
  const pts = [
    { x: b.x, z: b.z + 5 }, // rückwärts aus der Bucht
    { x: cx + b.sx * 1.6, z: f.aisleZ + late * 3 }, { x: cx, z: f.gate.z - 1 }, { x: cx, z: f.gate.z + 3.5 }, // über die Mittelachse zum Tor
    { x: cx + along * 4, z: roadZ }, { x: cx + along * 10, z: roadZ },
  ];
  return { pts, rev: 1, end: Math.atan2(along, 0) };
}
/** Ab diesem Anteil der Arbeit wird das Kopfgeld ausgesetzt. */
export const ANNOUNCE_AT = 0.4;
const QUESTION_TIME = 6;
const WALK = 1.8;

export interface TaskWitnesses<W extends { x: number; z: number } = { x: number; z: number }> {
  witnessesAt(x: number, z: number, r?: number): W[];
  question(w: W, at: { x: number; z: number } | null, done?: boolean): void;
  makeWitnesses(x: number, z: number, n: number): void;
}

export interface TaskForceEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  world: ChunkManager | null;
  groundHeight: (x: number, z: number, y?: number) => number;
  witnesses: TaskWitnesses;
  player: () => { x: number; z: number };
  isPlayerCar: (v: Vehicle) => boolean;
  banner: (t: string) => void;
  /** Die Ermittler setzen das Kopfgeld aus. */
  announce: () => void;
  /** Die Spurensicherung ist fertig: Was sie am Ort gefunden hat, zählt jetzt (Reifenspuren). */
  evidence?: (x: number, z: number) => void;
  /** Der Spieler hat einen Agenten getötet. */
  killed: (x: number, z: number) => void;
  /** Ein Wagen hat jemanden umgefahren (Blut, Geräusch). */
  ranOver?: (x: number, y: number, z: number, v: Vehicle) => void;
}

type Role = 'forensics' | 'photo' | 'questioner' | 'chief';
interface Member { h: Human; role: Role; hp: number; downT: number; /** Wagen, mit dem die Figur gekommen ist */ ride?: Vehicle; /** Geräte sind verstaut */ packed?: boolean; /** Absperrung steht, eigene Aufgabe läuft */ free?: boolean; stun?: number }
export type TaskPhase = 'wait' | 'out' | 'drive' | 'work' | 'return' | 'leave' | 'in';

export interface TaskCase {
  x: number; z: number; y: number;
  phase: TaskPhase;
  t: number;
  cars: Responder[];
  crew: Member[];
  cordon: CordonBuild | null;
  scene: SceneWork<Member> | null;
  props: THREE.Group;
  markers: number;
  announced: boolean;
  /** Ausgelöst durch einen getöteten Beamten: dann setzen die Ermittler das Kopfgeld aus (sonst ermitteln sie nur) */
  bounty: boolean;
  /** Bonn: BKA oder LKA statt FBI */
  kripo?: Kripo;
  witness: { x: number; z: number } | null;
  asked: number;
  askT: number;
}

const sheetGeo = new THREE.BoxGeometry(0.75, 0.22, 1.9);
const sheetMat = new THREE.MeshLambertMaterial({ color: 0xe9e9e4 });
const flashGeo = new THREE.SphereGeometry(0.22, 8, 6);
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });

/** Weg von der Straße vor dem Tor zurück auf den Stellplatz (Nase zum Gebäude). `from`: wo die Fahr-KI den Wagen abgegeben hat. */
export function homeLeg(cx: number, cz: number, bay: 0 | 1, from: { x: number; z: number }): OutLeg {
  const f = fbiForecourt(cx, cz), b = f.bays[bay];
  const pts = [
    { x: cx + (from.x >= cx ? 4 : -4), z: from.z }, { x: cx, z: f.gate.z + 3.5 }, { x: cx, z: f.gate.z - 1 }, // in die Toreinfahrt
    { x: cx + b.sx * 1.6, z: f.aisleZ }, { x: b.x, z: b.z + 5 }, { x: b.x, z: b.z }, // über die Mittelachse in die Bucht
  ];
  return { pts, rev: 0, end: b.heading };
}

/** Agent zwischen Eingang und Wagen (nur Kulisse, kein Trefferziel). */
interface Walker { h: Human; tx: number; tz: number; done: boolean }
interface Leg { leg: OutLeg; r: Responder; speed: number; delay: number; bay: 0 | 1; walkers: Walker[]; home: 'drive' | 'roll' | 'parked' }

export function createTaskForce(env: TaskForceEnv) {
  let cur: TaskCase | null = null;
  const pace = new WeakMap<Member, number>();
  const flash = new THREE.Mesh(flashGeo, flashMat);
  flash.visible = false;

  const ground = (x: number, z: number) => env.groundHeight(x, z, cur?.y);

  /** Zu (x, z) gehen, dann nach (fx, fz) blicken; true, wenn die Figur dort steht. */
  function walk(m: Member, x: number, z: number, fx: number, fz: number, dt: number): boolean {
    const g = m.h.group, dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz);
    const turn = (a: number) => { let df = a - g.rotation.y; df = Math.atan2(Math.sin(df), Math.cos(df)); g.rotation.y += Math.sign(df) * Math.min(Math.abs(df), 6 * dt); return Math.abs(df); };
    if (d > 0.15) {
      // weich anlaufen und abbremsen, Körper dreht zügig ein (kein Ruck, Schrittanimation folgt dem Tempo)
      const v0 = pace.get(m) ?? 0, goal = Math.min(WALK, 0.4 + Math.sqrt(2 * 3 * d)), v = v0 + Math.max(-6 * dt, Math.min(3.5 * dt, goal - v0));
      pace.set(m, v);
      const off = turn(Math.atan2(dx, dz)), k = off > 1.2 ? 0.3 : 1, st = Math.min(d, v * k * dt);
      const nx = g.position.x + (dx / d) * st, nz = g.position.z + (dz / d) * st;
      g.position.set(nx, ground(nx, nz), nz);
      m.h.crouch(0); m.h.animate(v * k, dt);
      return false;
    }
    pace.set(m, 0);
    turn(Math.atan2(fx - g.position.x, fz - g.position.z));
    return true;
  }

  /** Neuer Todesfall. Liegt er nahe am laufenden Fall, gehört er dazu. */
  function report(x: number, z: number, y: number, bounty = true) {
    if (cur) return;
    const props = new THREE.Group();
    env.scene.add(props);
    cur = { x, z, y, kripo: kraefteHier(x, z)?.kripo(bounty), phase: 'wait', t: 0, cars: [], crew: [], cordon: null, scene: null, props, markers: 0, announced: false, bounty, witness: null, asked: 0, askT: 0 };
  }

  /** Die Wagen rücken vom FBI-Hauptquartier aus (Kreuzung neben dem Block), nur ohne freie Ausfahrt am Tatort. */

  /** Mitte des Hauptquartier-Blocks. */
  const hq = { x: FBI_BLOCK.i * CELL + BLOCK / 2, z: FBI_BLOCK.j * CELL + BLOCK / 2 };
  const legs = new WeakMap<TaskCase, Leg[]>();
  /** Haupteingang (wie `addFbiHq`). */
  const door = { x: hq.x, z: hq.z - 3 };

  /** Zwei Agenten von `from` nach `to` schicken (Ein- oder Aussteigen an der Fahrerseite zur Mittelachse hin). */
  function walkers(bay: 0 | 1, out: boolean): Walker[] {
    const b = fbiForecourt(hq.x, hq.z).bays[bay];
    return [-0.9, 0.9].map((dz, i) => {
      const car = { x: b.x - b.sx * 1.7, z: b.z + dz }, from = out ? { x: door.x + b.sx * (0.4 + i * 0.7), z: door.z } : car, to = out ? car : door;
      const h = createHuman(agentLook(0.13 + (bay * 2 + i) * 0.21));
      h.group.position.set(from.x, env.groundHeight(from.x, from.z, 0.25), from.z);
      env.scene.add(h.group);
      return { h, tx: to.x, tz: to.z, done: false };
    });
  }

  /** true, wenn alle angekommen (und damit verschwunden) sind. */
  function stepWalkers(list: Walker[], dt: number): boolean {
    for (const w of list) {
      if (w.done) continue;
      const g = w.h.group, dx = w.tx - g.position.x, dz = w.tz - g.position.z, d = Math.hypot(dx, dz), s = Math.min(d, HURRY * dt);
      if (d < 0.2) { w.done = true; env.scene.remove(g); continue; }
      g.rotation.y = Math.atan2(dx, dz);
      const x = g.position.x + (dx / d) * s, z = g.position.z + (dz / d) * s;
      g.position.set(x, env.groundHeight(x, z, 0.25), z);
      w.h.animate(HURRY, dt);
    }
    return list.every((w) => w.done);
  }

  const owned = (r: Responder) => env.vehicles.includes(r.v) && !env.isPlayerCar(r.v);

  /** Wagen auf die Stellplätze setzen (Ausrücken vom Vorplatz); false, wenn sie belegt sind. */
  function stageAtForecourt(c: TaskCase): boolean {
    const f = fbiForecourt(hq.x, hq.z), along: 1 | -1 = c.x >= hq.x ? 1 : -1, list: Leg[] = [];
    for (let k = 0; k < 2; k++) {
      const b = f.bays[k];
      if (env.vehicles.some((w) => Math.hypot(w.x - b.x, w.z - b.z) < 3.5)) continue;
      const v = new Vehicle(FBI_SPEC, b.x, b.z, b.heading);
      v.aiControlled = true; v.disposable = false; v.careful = true;
      v.staged = true; v.anchored = true;
      v.group.position.y = env.groundHeight(b.x, b.z, 0.25); v.sync();
      env.scene.add(v.group); env.vehicles.push(v);
      addFbiMarkings(v);
      const leg = forecourtLeg(hq.x, hq.z, k as 0 | 1, along, k);
      const r: Responder = { v, origin: { ...leg.pts[leg.pts.length - 1] }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
      c.cars.push(r); list.push({ leg, r, speed: 0, delay: k * 3.5, bay: k as 0 | 1, walkers: walkers(k as 0 | 1, true), home: 'drive' }); // der zweite Wagen folgt versetzt (kreuzt sonst den ersten am Tor)
    }
    if (!list.length) return false;
    legs.set(c, list);
    return true;
  }

  /** Einen Wagen ein Stück entlang seiner Wegpunkte bewegen (ohne Fahr-KI); true am Ende. */
  function rollOut(e: Leg, dt: number): boolean {
    const v = e.r.v, p = e.leg.pts[0];
    if (!p) return true;
    e.speed = Math.min(e.leg.rev > 0 ? 3 : ROLL, e.speed + 5 * dt);
    const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), s = Math.min(d, e.speed * dt);
    if (d > 0.05) {
      v.x += (dx / d) * s; v.z += (dz / d) * s;
      const want = Math.atan2(dx, dz) + (e.leg.rev > 0 ? Math.PI : 0);
      v.heading += Math.atan2(Math.sin(want - v.heading), Math.cos(want - v.heading)) * Math.min(1, dt * 5);
      v.vx = (dx / d) * e.speed; v.vz = (dz / d) * e.speed;
    }
    if (d - s < 0.3) { e.leg.pts.shift(); e.leg.rev--; if (e.leg.rev === 0) e.speed = 0; }
    v.group.position.y = env.groundHeight(v.x, v.z, v.group.position.y);
    v.sync();
    return e.leg.pts.length === 0;
  }

  function dispatchCars(c: TaskCase) {
    const p = env.player();
    for (let k = 0; k < 2; k++) {
      const spec = c.kripo?.spec ?? FBI_SPEC, r = (c.kripo ? null : spawnAtStation(env.scene, env.vehicles, FBI_SPEC, FBI_BLOCK, p.x, p.z)) ?? spawnOnRoad(env.scene, env.vehicles, spec, c.x, c.z, p.x, p.z, undefined, k ? [95, 130] : [65, 95]);
      if (!r) continue;
      if (!c.kripo) addFbiMarkings(r.v);
      c.cars.push(r);
    }
  }

  const carOf = (c: TaskCase, m: Member) => (m.ride && c.cars.some((r) => r.v === m.ride) ? m.ride : c.cars[0]?.v);
  /** Wagen mit dem Absperrmaterial (der zweite, sonst der einzige). */
  const cordonCar = (c: TaskCase) => (c.cars[1] ?? c.cars[0])?.v ?? null;
  /** Schritt für die Absperrung: bewegt die Figur und meldet ihren Platz zurück. */
  const walker = (m: Member) => ({ human: m.h, x: m.h.group.position.x, z: m.h.group.position.z, m });
  const cordonStep = (w: CordonWalker, tx: number, tz: number, dt: number) => {
    const there = walk((w as ReturnType<typeof walker>).m, tx, tz, tx, tz + 0.01, dt), p = w.human.group.position;
    w.x = p.x; w.z = p.z;
    return there || Math.hypot(tx - p.x, tz - p.z) < 0.3;
  };
  const isBuilder = (m: Member) => m.role === 'chief' || m.role === 'questioner';

  function deploy(c: TaskCase) {
    const cover = gearGeometry('Abdecktuch', 0xe9e9e4), sheet = new THREE.Mesh(cover ?? sheetGeo, cover ? gearMat : sheetMat);
    sheet.position.set(c.x, c.y + 0.12, c.z);
    if (cover) sheet.scale.set(0.95, 0.65, 0.95); else sheet.scale.y = 0.05;
    c.props.add(sheet);
    const van = cordonCar(c); // Einsatzleiter und Ermittler holen das Material aus ihrem Wagen und bauen von Hand auf
    c.cordon = new CordonBuild(c.x, c.z, c.y, 4.5, 4.5, 0, van ? { x: van.x, z: van.z } : undefined, van);
    if (!van) c.cordon.placeAll(0.35);
    c.scene = new SceneWork<Member>(c.props, c, ground, walk, (m) => carOf(c, m), () => cordonCar(c), flash);
    env.scene.add(c.cordon.group);
    env.scene.add(flash);
    const roles: Role[] = ['forensics', 'chief', 'photo', 'questioner'];
    roles.forEach((role, i) => {
      const agent = role === 'chief' || role === 'questioner';
      const K = c.kripo, h = createHuman(agent ? (K?.ermittler ?? agentLook)(0.13 + i * 0.21) : (K?.spuren ?? forensicLook)(0.31 + i * 0.17)); K?.ausruesten(h, !agent);
      const v = c.cars[i % Math.max(1, c.cars.length)]?.v;
      const side = i < 2 ? 1 : -1;
      const x = v ? v.x + Math.cos(v.heading) * side * 1.7 : c.x + side * 6;
      const z = v ? v.z - Math.sin(v.heading) * side * 1.7 : c.z + (i - 1.5);
      h.group.position.set(x, env.groundHeight(x, z, c.y), z);
      env.scene.add(h.group);
      c.crew.push({ h, role, hp: 120, downT: 0, ride: v });
    });
    env.witnesses.makeWitnesses(c.x, c.z, 2);
    env.banner(c.kripo ? c.kripo.banner : c.bounty ? 'FBI-SONDERKOMMISSION AM TATORT' : 'FBI AM TATORT');
  }

  function work(c: TaskCase, m: Member, dt: number) {
    const h = m.h, s = c.scene, cordon = c.cordon;
    if (!s || !cordon) return;
    if (m.role === 'forensics') { s.run(m, dt, () => s.forensics(m)); c.markers = s.markers.length; return; }
    if (m.role === 'photo') { s.run(m, dt, () => s.photo(m)); return; }
    // Einsatzleiter und Ermittler sperren zuerst ab
    const k = m.role === 'chief' ? 0 : 1;
    if (!m.free) {
      const other = c.crew.find((o) => o !== m && isBuilder(o)), alone = !other || other.hp <= 0;
      if (c.t < CORDON_LIMIT && !(cordon.laid(k) && (!alone || cordon.laid((1 - k) as 0 | 1)))) { cordon.driveFor(k, walker(m), dt, cordonStep, alone); return; }
      if (c.t >= CORDON_LIMIT) cordon.placeAll();
      m.free = true; h.crouch(0);
    }
    if (m.role === 'chief') { s.run(m, dt, () => s.chief(m)); return; }
    const near = env.witnesses.witnessesAt(c.x, c.z, 45);
    const w = c.witness && near.includes(c.witness) ? c.witness : near[0] ?? null;
    if (w !== c.witness) { c.witness = w; c.askT = 0; s.stop(m); }
    if (!w) { if (walk(m, c.x - 3, c.z - 2.8, c.x, c.z, dt)) h.animate(0, dt); return; }
    if (c.askT === 0) {
      const dx = h.group.position.x - w.x, dz = h.group.position.z - w.z, d = Math.hypot(dx, dz) || 1;
      if (!walk(m, w.x + (dx / d) * 1.1, w.z + (dz / d) * 1.1, w.x, w.z, dt)) return;
    }
    env.witnesses.question(w, h.group.position);
    s.run(m, dt, () => s.question(m, w)); // Dienstmarke, dann Notizen
    c.askT += dt;
    if (c.askT >= QUESTION_TIME) { env.witnesses.question(w, null, true); c.asked++; c.witness = null; c.askT = 0; s.stop(m); }
  }

  function removeCar(r: Responder) {
    if (env.isPlayerCar(r.v)) return;
    env.scene.remove(r.v.group);
    const k = env.vehicles.indexOf(r.v);
    if (k >= 0) env.vehicles.splice(k, 1);
  }

  function clear() {
    const c = cur;
    if (!c) return;
    if (c.witness) env.witnesses.question(c.witness, null);
    for (const m of c.crew) env.scene.remove(m.h.group);
    for (const r of c.cars) removeCar(r);
    for (const e of legs.get(c) ?? []) for (const w of e.walkers) env.scene.remove(w.h.group);
    if (c.cordon) { env.scene.remove(c.cordon.group); c.cordon.dispose(); }
    c.scene?.dispose();
    env.scene.remove(c.props);
    env.scene.remove(flash);
    flash.visible = false;
    cur = null;
  }

  /** Umgefahren (auch von fremden Wagen, nie von den eigenen). */
  function runOver(c: TaskCase, m: Member) {
    const g = m.h.group.position;
    const v = underWheels(env.vehicles, g.x, g.y, g.z, (o) => c.cars.some((r) => r.v === o));
    if (!v) return;
    const push = thrown(v);
    env.ranOver?.(g.x, g.y, g.z, v);
    g.x += push.x; g.z += push.z;
    m.hp -= Math.abs(v.speed) * RUN_OVER_DAMAGE; m.stun = KNOCK_TIME; m.downT = 0;
    if (m.hp <= 0 && env.isPlayerCar(v)) env.killed(g.x, g.z);
  }

  function update(dt: number) {
    const c = cur;
    if (!c) return;
    c.t += dt;
    c.cordon?.update(dt); c.scene?.update(dt);
    const duty = c.phase === 'out' || c.phase === 'drive' || c.phase === 'work' || c.phase === 'return'; // Blaulicht nur im Einsatz, sonst unsichtbar dunkel hinter den Scheiben
    const on = Math.sin(c.t * 12) > 0;
    for (const r of c.cars) { const b = r.v.beacon; if (b) { b.red.color.setHex(!duty ? 0x0c0e12 : on ? 0xff3020 : 0x300606); b.blue.color.setHex(!duty ? 0x0c0e12 : on ? 0x050a30 : 0x3a6bff); } }
    const van = cordonCar(c);
    c.cars = c.cars.filter((r) => !env.isPlayerCar(r.v) && env.vehicles.includes(r.v)); // geklaut oder weggeräumt
    if (van && c.cordon && !c.cars.some((r) => r.v === van)) c.cordon.loseCar();
    for (const m of c.crew) {
      if (m.hp > 0 && !m.stun && m.h.group.parent) runOver(c, m);
      if (m.hp <= 0 || m.stun) { m.downT += dt; m.h.fall(Math.min(1, m.downT / 0.4)); m.h.animate(0, dt); }
      if (m.hp > 0 && m.stun && (m.stun -= dt) <= 0) { m.stun = 0; m.downT = 0; m.h.fall(0); }
    }
    const alive = c.crew.filter((m) => m.hp > 0 && !m.stun); // Liegende arbeiten nicht

    if (c.phase === 'wait') {
      if (c.t >= ARRIVE_DELAY) {
        const seen = !c.kripo && Math.hypot(hq.x - env.player().x, hq.z - env.player().z) < FORECOURT_SEEN;
        if (seen && stageAtForecourt(c)) { c.phase = 'out'; c.t = 0; } else { dispatchCars(c); c.phase = 'drive'; c.t = 0; }
      }
    } else if (c.phase === 'out') {
      const list = legs.get(c) ?? [];
      if (c.t <= BOARD_TIME) for (const e of list) stepWalkers(e.walkers, dt);
      else {
        let done = true;
        for (const e of list) {
          const aboard = stepWalkers(e.walkers, dt) || c.t > 12;
          if (owned(e.r) && (!aboard || c.t < BOARD_TIME + e.delay || !rollOut(e, dt))) done = false;
        }
        if (done || c.t > 40) {
          for (const e of list) { const v = e.r.v; v.staged = false; v.anchored = false; v.heading = e.leg.end; v.sync(); }
          c.phase = 'drive'; c.t = 0;
        }
      }
    } else if (c.phase === 'drive') {
      let there = true;
      c.cars.forEach((r, k) => {
        const d = driveRoute(r.v, r, c.x, c.z, 9 + k * 5, dt, env.world, env.vehicles);
        if (d > 16 + k * 5 || Math.abs(r.v.speed) > 1) there = false;
      });
      if (!there && c.t > DRIVE_LIMIT) { // im Verkehr hängen geblieben: auf die nächste Straße neben den Tatort setzen
        const spot = roadSpotNear(c.x, c.z);
        c.cars.forEach((r, k) => {
          if (Math.hypot(r.v.x - c.x, r.v.z - c.z) <= 24) return;
          r.v.x = spot.x - Math.sin(spot.heading) * k * 7; r.v.z = spot.z - Math.cos(spot.heading) * k * 7; r.v.heading = spot.heading;
          r.v.group.position.y = env.groundHeight(r.v.x, r.v.z, c.y); r.v.sync();
        });
      }
      if (there || c.t > DRIVE_LIMIT) { for (const r of c.cars) { r.v.vx = 0; r.v.vz = 0; r.v.anchored = true; } deploy(c); c.phase = 'work'; c.t = 0; }
    } else if (c.phase === 'work') {
      for (const m of alive) work(c, m, dt);
      if (!c.announced && c.bounty && c.t >= WORK_TIME * ANNOUNCE_AT && alive.length) { c.announced = true; env.announce(); }
      if (c.t >= WORK_TIME && alive.some((m) => m.role === 'forensics')) env.evidence?.(c.x, c.z);
      if (c.t >= WORK_TIME || !alive.length) { if (c.witness) env.witnesses.question(c.witness, null); c.witness = null; for (const m of alive) c.scene?.stop(m); c.phase = 'return'; c.t = 0; }
    } else if (c.phase === 'return') {
      let all = true;
      const busy = new Set<Member>();
      const near = Math.hypot(c.x - env.player().x, c.z - env.player().z) < FORECOURT_SEEN;
      if (c.cordon && near && alive.length && c.t < PACK_LIMIT) { // die beiden Agenten räumen erst die Absperrung ab
        const own = alive.filter(isBuilder), ws = (own.length ? own : alive.slice(0, 2)).map(walker);
        if (!c.cordon.pack(ws, dt, cordonStep)) { all = false; for (const w of ws) busy.add(w.m); }
      }
      for (const m of alive) {
        if (busy.has(m)) continue;
        // Spurensicherung und Fotograf packen ihre Geräte ein, bevor sie einsteigen
        const s = c.scene, pack = m.role === 'forensics' ? s?.packForensics : m.role === 'photo' ? s?.packPhoto : undefined;
        if (s && pack && near && !m.packed && c.t < PACK_LIMIT) { if (s.run(m, dt, () => pack.call(s, m))) { all = false; continue; } m.packed = true; s.stop(m); }
        const v = carOf(c, m);
        m.h.wave(false); m.h.phone(false);
        if (!v) continue;
        if (walk(m, v.x, v.z + 0.01, v.x, v.z, dt) || Math.hypot(v.x - m.h.group.position.x, v.z - m.h.group.position.z) < 1.8) env.scene.remove(m.h.group);
        else all = false;
      }
      if (all || c.t > PACK_LIMIT + 15) {
        for (const m of alive) env.scene.remove(m.h.group);
        for (const r of c.cars) r.v.anchored = false;
        c.phase = 'leave'; c.t = 0;
      }
    } else if (c.phase === 'leave') {
      const p = env.player(), list = legs.get(c);
      const far = c.cars.every((r) => Math.hypot(r.v.x - p.x, r.v.z - p.z) > 120);
      if (!list) { // an der Kreuzung gestartet: zurück dorthin und weg
        let gone = true;
        for (const r of c.cars) if (rideHome(r, driveRoute(r.v, r, r.origin.x, r.origin.z, 4, dt, env.world, env.vehicles), c.t, p.x, p.z, 120) !== 'gone') gone = false;
        if (gone) clear();
      } else returnHome(c, list, dt, far && Math.hypot(hq.x - p.x, hq.z - p.z) > FORECOURT_SEEN);
    } else {
      // Abgestellt: die Besatzung geht ins Haus, danach verschwinden die Wagen
      const list = legs.get(c) ?? [];
      let inside = true;
      for (const e of list) if (!stepWalkers(e.walkers, dt)) inside = false;
      if ((inside && c.t > 8) || c.t > 20) clear();
    }
  }

  /** Vom Tatort zurück: bis vor das Tor mit der Fahr-KI, dann nacheinander auf die Stellplätze. `unseen`: niemand schaut zu. */
  function returnHome(c: TaskCase, list: Leg[], dt: number, unseen: boolean) {
    const f = fbiForecourt(hq.x, hq.z);
    if (unseen || (c.t > HOME_LIMIT && (c.t > HOME_LIMIT * 3 || c.cars.every((r) => spawnView.hidden?.(r.v.x, r.v.z) ?? true)))) { clear(); return; }
    const active = list.filter((e) => owned(e.r));
    active.forEach((e, k) => {
      const v = e.r.v;
      if (e.home === 'drive') {
        const d = driveRoute(v, e.r, hq.x, f.roadZ, 8 + k * 7, dt, env.world, env.vehicles);
        if (d > 12 + k * 7 || active.some((o) => o.home === 'roll')) return;
        e.home = 'roll'; e.speed = 0; e.leg = homeLeg(hq.x, hq.z, e.bay, v);
        v.staged = true; v.anchored = true;
      } else if (e.home === 'roll' && rollOut(e, dt)) {
        e.home = 'parked'; v.heading = e.leg.end; v.vx = 0; v.vz = 0; v.sync();
      }
    });
    if (active.every((e) => e.home === 'parked')) {
      for (const e of list) e.walkers = owned(e.r) ? walkers(e.bay, false) : [];
      c.phase = 'in'; c.t = 0;
    }
  }

  /** Lebende Agenten als Trefferziele. */
  function foes() {
    const c = cur;
    if (!c || c.phase === 'leave' || c.phase === 'in') return [];
    return c.crew.filter((m) => m.hp > 0 && m.h.group.parent).map((m) => ({
      x: m.h.group.position.x, z: m.h.group.position.z, feetY: m.h.group.position.y,
      hit: (dmg: number): 'hit' | 'killed' => {
        m.hp -= dmg;
        if (m.hp > 0) return 'hit';
        env.killed(m.h.group.position.x, m.h.group.position.z);
        return 'killed';
      },
    }));
  }

  return { report, update, clear, foes, get current() { return cur; } };
}
