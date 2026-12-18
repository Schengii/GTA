/**
 * Sonderkommission nach einem getöteten Beamten: zwei schwarze Wagen, zwei Agenten und zwei Ermittler. Sie sperren ab, decken
 * das Opfer zu, setzen Spurentafeln, fotografieren, befragen Zeugen, setzen das Kopfgeld aus und rücken wieder ab.
 */
import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import { spawnOnRoad, type Responder } from '../traffic/responder';
import { driveRoute } from '../traffic/autodrive';
import { roadSpotNear } from '../traffic/dispatch';
import { CordonBuild } from '../traffic/cordon';
import type { ChunkManager } from '../world/chunkManager';
import { createHuman, type Human } from './human';
import { KNOCK_TIME, RUN_OVER_DAMAGE, thrown, underWheels } from './underWheels';

export const ARRIVE_DELAY = 10;
export const DRIVE_LIMIT = 45;
export const WORK_TIME = 55;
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
  /** Der Spieler hat einen Agenten getötet. */
  killed: (x: number, z: number) => void;
  /** Ein Wagen hat jemanden umgefahren (Blut, Geräusch). */
  ranOver?: (x: number, y: number, z: number, v: Vehicle) => void;
}

type Role = 'forensics' | 'photo' | 'questioner' | 'chief';
interface Member { h: Human; role: Role; hp: number; downT: number; car: number; stun?: number }
export type TaskPhase = 'wait' | 'drive' | 'work' | 'return' | 'leave';

export interface TaskCase {
  x: number; z: number; y: number;
  phase: TaskPhase;
  t: number;
  cars: Responder[];
  crew: Member[];
  cordon: CordonBuild | null;
  props: THREE.Group;
  markers: number;
  announced: boolean;
  witness: { x: number; z: number } | null;
  asked: number;
  askT: number;
}

const markerGeo = new THREE.ConeGeometry(0.14, 0.3, 4);
const markerMat = new THREE.MeshLambertMaterial({ color: 0xffd21f });
const sheetGeo = new THREE.BoxGeometry(0.75, 0.22, 1.9);
const sheetMat = new THREE.MeshLambertMaterial({ color: 0xe9e9e4 });
const camGeo = new THREE.BoxGeometry(0.16, 0.11, 0.1);
const camMat = new THREE.MeshLambertMaterial({ color: 0x151515 });
const flashGeo = new THREE.SphereGeometry(0.22, 8, 6);
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
const MARKS = [[0.9, 0.4], [-0.7, 1.2], [-1.3, -0.5], [0.5, -1.4], [1.7, -0.2]];

const AGENT = { shirt: 0x121317, pants: 0x121317, skin: 0xd9a577, hair: 0x15100c, shoes: 0x0a0a0a, top: 'plain' as const };
const FORENSIC = { shirt: 0xe8e9e4, pants: 0xe8e9e4, skin: 0xf0c8a0, hair: 0xe8e9e4, shoes: 0x2a3a6a };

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
  function report(x: number, z: number, y: number) {
    if (cur) return;
    const props = new THREE.Group();
    env.scene.add(props);
    cur = { x, z, y, phase: 'wait', t: 0, cars: [], crew: [], cordon: null, props, markers: 0, announced: false, witness: null, asked: 0, askT: 0 };
  }

/** Gepanzerter schwarzer SUV (Zivilwagen, aber Panzerung, Rammschutz und Dachblaulicht). */
  const TF_SPEC: VehicleSpec = { ...VEHICLE_SPECS.suv, name: 'Sonderkommando-SUV', style: 'armored', color: 0x0c0d10, fixedColor: true, hiddenBeacon: true, maxSpeed: 27, accel: 8, length: 5.0, width: 2.1, bodyH: 0.85, tough: 0.3, fragile: 0.4 };

  function dispatchCars(c: TaskCase) {
    const p = env.player();
    for (let k = 0; k < 2; k++) {
      const r = spawnOnRoad(env.scene, env.vehicles, TF_SPEC, c.x, c.z, p.x, p.z, undefined, k ? [95, 130] : [65, 95]);
      if (!r) continue;
      r.v.recolor(0x0c0d10);
      c.cars.push(r);
    }
  }

  function deploy(c: TaskCase) {
    const sheet = new THREE.Mesh(sheetGeo, sheetMat);
    sheet.position.set(c.x, c.y + 0.12, c.z);
    sheet.scale.y = 0.05;
    c.props.add(sheet);
    c.cordon = new CordonBuild(c.x, c.z, c.y, 4.5, 4.5, 0);
    c.cordon.placeAll(0.35); // Kegel und Baken erscheinen nacheinander
    env.scene.add(c.cordon.group);
    env.scene.add(flash);
    const roles: Role[] = ['forensics', 'chief', 'photo', 'questioner'];
    roles.forEach((role, i) => {
      const agent = role === 'chief' || role === 'questioner';
      const h = createHuman(agent ? AGENT : FORENSIC);
      const car = i % Math.max(1, c.cars.length), v = c.cars[car]?.v;
      const side = i < 2 ? 1 : -1;
      const x = v ? v.x + Math.cos(v.heading) * side * 1.7 : c.x + side * 6;
      const z = v ? v.z - Math.sin(v.heading) * side * 1.7 : c.z + (i - 1.5);
      h.group.position.set(x, env.groundHeight(x, z, c.y), z);
      if (role === 'photo') h.hold(new THREE.Mesh(camGeo, camMat));
      env.scene.add(h.group);
      c.crew.push({ h, role, hp: 120, downT: 0, car });
    });
    env.witnesses.makeWitnesses(c.x, c.z, 2);
    env.banner('SONDERKOMMISSION AM TATORT');
  }

  function work(c: TaskCase, m: Member, dt: number) {
    const h = m.h;
    if (m.role === 'forensics') {
      const [ox, oz] = MARKS[c.markers % MARKS.length];
      const at = c.markers < MARKS.length ? { x: c.x + ox * 1.25, z: c.z + oz * 1.25 } : { x: c.x + 1, z: c.z };
      if (!walk(m, at.x, at.z, c.x, c.z, dt)) return;
      h.crouch(1); h.animate(0, dt);
      if (c.markers < MARKS.length && c.t > 3 + c.markers * 4) {
        const mk = new THREE.Mesh(markerGeo, markerMat);
        mk.position.set(c.x + ox, c.y + 0.15, c.z + oz);
        c.props.add(mk);
        c.markers++;
      }
    } else if (m.role === 'photo') {
      const a = Math.floor(c.t / 3.5) * 1.3;
      if (!walk(m, c.x + Math.sin(a) * 2.4, c.z + Math.cos(a) * 2.4, c.x, c.z, dt)) { flash.visible = false; return; }
      h.phone(true); h.animate(0, dt); // Kamera vor dem Gesicht
      flash.visible = c.t % 3.5 > 2.6 && c.t % 3.5 < 2.72;
      const g = h.group;
      flash.position.set(g.position.x + Math.sin(g.rotation.y) * 0.35, g.position.y + 1.55, g.position.z + Math.cos(g.rotation.y) * 0.35);
    } else if (m.role === 'questioner') {
      const near = env.witnesses.witnessesAt(c.x, c.z, 45);
      const w = c.witness && near.includes(c.witness) ? c.witness : near[0] ?? null;
      if (w !== c.witness) { c.witness = w; c.askT = 0; }
      if (!w) { if (walk(m, c.x - 3, c.z + 3, c.x, c.z, dt)) { h.phone(false); h.animate(0, dt); } return; }
      const dx = h.group.position.x - w.x, dz = h.group.position.z - w.z, d = Math.hypot(dx, dz) || 1;
      if (!walk(m, w.x + (dx / d) * 1.1, w.z + (dz / d) * 1.1, w.x, w.z, dt)) return;
      env.witnesses.question(w, h.group.position);
      h.wave(c.askT % 3 < 1.2); h.animate(0, dt); // Gesten beim Fragen
      c.askT += dt;
      if (c.askT >= QUESTION_TIME) { env.witnesses.question(w, null, true); c.asked++; c.witness = null; c.askT = 0; h.wave(false); }
    } else {
      if (!walk(m, c.x + 2.8, c.z + 2.8, c.x, c.z, dt)) return;
      h.phone(c.t % 12 > 5); h.animate(0, dt);
    }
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
    if (c.cordon) { env.scene.remove(c.cordon.group); c.cordon.dispose(); }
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
    c.cordon?.update(dt);
    const duty = c.phase === 'drive' || c.phase === 'work' || c.phase === 'return'; // Blaulicht nur im Einsatz, sonst unsichtbar dunkel hinter den Scheiben
    const on = Math.sin(c.t * 12) > 0;
    for (const r of c.cars) { const b = r.v.beacon; if (b) { b.red.color.setHex(!duty ? 0x0c0e12 : on ? 0xff3020 : 0x300606); b.blue.color.setHex(!duty ? 0x0c0e12 : on ? 0x050a30 : 0x3a6bff); } }
    c.cars = c.cars.filter((r) => !env.isPlayerCar(r.v) && env.vehicles.includes(r.v)); // geklaut oder weggeräumt
    for (const m of c.crew) {
      if (m.hp > 0 && !m.stun && m.h.group.parent) runOver(c, m);
      if (m.hp <= 0 || m.stun) { m.downT += dt; m.h.fall(Math.min(1, m.downT / 0.4)); m.h.animate(0, dt); }
      if (m.hp > 0 && m.stun && (m.stun -= dt) <= 0) { m.stun = 0; m.downT = 0; m.h.fall(0); }
    }
    const alive = c.crew.filter((m) => m.hp > 0 && !m.stun); // Liegende arbeiten nicht

    if (c.phase === 'wait') {
      if (c.t >= ARRIVE_DELAY) { dispatchCars(c); c.phase = 'drive'; c.t = 0; }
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
      if (!c.announced && c.t >= WORK_TIME * ANNOUNCE_AT && alive.length) { c.announced = true; env.announce(); }
      if (c.t >= WORK_TIME || !alive.length) { if (c.witness) env.witnesses.question(c.witness, null); c.witness = null; flash.visible = false; c.phase = 'return'; c.t = 0; }
    } else if (c.phase === 'return') {
      let all = true;
      for (const m of alive) {
        const v = c.cars[m.car]?.v ?? c.cars[0]?.v;
        m.h.wave(false); m.h.phone(false);
        if (!v) continue;
        if (walk(m, v.x, v.z + 0.01, v.x, v.z, dt) || Math.hypot(v.x - m.h.group.position.x, v.z - m.h.group.position.z) < 1.8) env.scene.remove(m.h.group);
        else all = false;
      }
      if (all || c.t > 15) {
        for (const m of alive) env.scene.remove(m.h.group);
        for (const r of c.cars) r.v.anchored = false;
        c.phase = 'leave'; c.t = 0;
      }
    } else {
      const p = env.player();
      for (const r of c.cars) driveRoute(r.v, r, r.origin.x, r.origin.z, 4, dt, env.world, env.vehicles);
      if (c.t > 25 || c.cars.every((r) => Math.hypot(r.v.x - p.x, r.v.z - p.z) > 120)) clear();
    }
  }

  /** Lebende Agenten als Trefferziele. */
  function foes() {
    const c = cur;
    if (!c || c.phase === 'leave') return [];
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
export type TaskForce = ReturnType<typeof createTaskForce>;
