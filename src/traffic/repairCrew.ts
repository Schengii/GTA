import * as THREE from 'three';
import { nightUniform } from '../render/daynight';
import { createHuman, randomLook, type Human } from '../npc/human';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import { driveRoute } from './autodrive';
import { roadHazards } from './obstacleAvoid';
import { gearMesh } from './gearModels';
import { RearDoors } from './rearDoors';
import { rideHome, stationRuns } from './stationRuns';
import { addAmber, spawnOnRoad, type Responder } from './responder';

/** Orangefarbener Baustellenwagen des Bautrupps. */
export const WORK_SPEC: VehicleSpec = { ...VEHICLE_SPECS.van, name: 'Baustellenwagen', color: 0xff7a00, fixedColor: true };

/** Wartezeit bis der Trupp ausrückt, Zeiten der Arbeitsschritte und Abbruchgrenzen (Sekunden bzw. Meter). Auf- und Abbau enden, sobald alles steht bzw. verstaut ist. */
export const CREW_DELAY = 20, WORK_TIME = 7.5, SETUP_LIMIT = 50, PACK_LIMIT = 50, TAKE_TIME = 0.9, PUT_TIME = 0.65, DRIVE_TIMEOUT = 80, STALE_JOB = 420, NEAR_PLAYER = 220;
/** Abstand (m) der Absperrschranken und der Arbeiter von der Schadstelle. */
const FENCE_AT = 2.3, WORK_AT = 0.95;

/** Umgeknickter Mast, den der Trupp aufrichtet (`FallingPole` aus gameplay/debris.ts): `lift` 0 = liegt, 1 = steht; er fiel in Richtung (dx, dz). */
export interface FallenMast { lift: number; dx: number; dz: number }
export interface RepairJob { x: number; z: number; /** Stellt das zerstörte Straßenmöbel wieder her. */ restore: () => void; age: number; mast?: FallenMast }

/** Gerät auf dem Wagen: Platz an der Schadstelle, wie es getragen wird, wo es gerade ist. */
interface Gear { obj: THREE.Object3D; x: number; z: number; ry: number; carry: 'front' | 'hand'; state: 'truck' | 'held' | 'down' }
/** Handgriff eines Arbeiters: am Wagen Geräte nehmen oder verstauen, an der Schadstelle abstellen oder aufnehmen. */
interface Task { kind: 'take' | 'put' | 'lift' | 'stow'; gear: Gear[] }

type Phase = 'drive' | 'setup' | 'work' | 'pack' | 'leave';
interface Active {
  job: RepairJob; truck: Responder; workers: Human[]; phase: Phase; t: number; gear: Gear[]; tasks: Task[][]; /** Zeit am laufenden Handgriff je Arbeiter (< 0: noch unterwegs). */ at: number[]; doors: RearDoors | null; glow: THREE.Object3D | null; done: boolean;
  amberA?: THREE.MeshBasicMaterial; amberB?: THREE.MeshBasicMaterial;
}

/** Abweichende Zeiten (Wartezeit, Arbeitszeit, Frist ungeholter Aufträge) und Höhe der Funken über dem Boden. */
export interface CrewOpts { delay?: number; work?: number; stale?: number; height?: number }
export interface CrewHooks { spark: (x: number, y: number, z: number) => void; sound?: (kind: 'hammer', x: number, z: number) => void }

/** Lichtkegel des Stativstrahlers: heller Fleck am Boden und leuchtendes Feld (additiv, ohne Lampe: keine neuen Shader). */
function floodGlow(): THREE.Object3D {
  const g = new THREE.Group(), lens = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.18), new THREE.MeshBasicMaterial({ color: 0xfff4d0 }));
  lens.position.set(0, 2, 0.05); lens.rotation.x = 0.35;
  const n = 24, pos = [0, 0.03, 2.4], col = [0.5, 0.44, 0.3];
  for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2; pos.push(Math.sin(a) * 2.3, 0.03, 2.4 + Math.cos(a) * 2.6); col.push(0, 0, 0); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(Array.from({ length: n }, (_v, k) => [0, k + 1, k + 2]).flat());
  const pool = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(lens, pool);
  return g;
}
const freeGlow = (o: THREE.Object3D) => o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
const ease = (k: number) => k * k * (3 - 2 * k);

/**
 * Bautrupp: Wurde eine Laterne oder Ampel umgefahren, rückt nach kurzer Zeit ein Baustellenwagen aus. Zwei Arbeiter öffnen die
 * Hecktüren, tragen vier Absperrschranken, Schild, Werkzeugkiste und nachts einen Stativstrahler zur Stelle, richten den Mast
 * gemeinsam auf (`FallenMast`), ziehen ihn mit dem Maulschlüssel fest (Funken) und räumen alles wieder in den Wagen.
 * Geräte: `scripts/blender/absperrung.py`. Jeweils nur ein Einsatz; Aufträge in Spielerferne werden stillschweigend erledigt.
 */
export class RepairCrew {
  readonly jobs: RepairJob[] = [];
  active: Active | null = null;
  private flash = 0;
  private readonly delay: number;
  private readonly work: number;
  private readonly stale: number;
  private readonly height: number;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private hooks: CrewHooks, opts: CrewOpts = {}) {
    this.delay = opts.delay ?? CREW_DELAY; this.work = opts.work ?? WORK_TIME; this.stale = opts.stale ?? STALE_JOB; this.height = opts.height ?? 0;
  }

  /** Alles verwerfen, ohne etwas wiederherzustellen (Neustart). */
  clear() {
    this.jobs.length = 0;
    if (this.active) { this.active.done = true; this.finish(this.active, false); }
  }

  report(x: number, z: number, restore: () => void, mast?: FallenMast) { this.jobs.push({ x, z, restore, age: 0, mast }); }

  private remove(v: Vehicle) {
    this.scene.remove(v.group);
    const k = this.vehicles.indexOf(v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  private finish(a: Active, restoreNow: boolean, keep = false) {
    if (restoreNow && !a.done) { a.job.restore(); a.done = true; }
    for (const w of a.workers) this.scene.remove(w.group);
    for (const g of a.gear) g.obj.removeFromParent();
    if (a.glow) freeGlow(a.glow);
    a.doors?.dispose();
    roadHazards.delete(a.gear);
    if (!keep) this.remove(a.truck.v);
    this.active = null;
  }

  /** Geräte für die Schadstelle: je Arbeiter zwei Gänge (Schranken; dann Schild bzw. Werkzeugkiste, nachts der Strahler). */
  private load(a: Active) {
    const { x, z } = a.job, v = a.truck.v, from = Math.atan2(v.x - x, v.z - z);
    const box = (w: number, h: number, d: number, c: number) => () => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshLambertMaterial({ color: c })); return m; };
    const make = (name: string, simple: () => THREE.Mesh, gx: number, gz: number, ry: number, carry: Gear['carry'] = 'front'): Gear => { const obj = gearMesh(name, simple); obj.castShadow = true; return { obj, x: gx, z: gz, ry, carry, state: 'truck' }; };
    // vier Schranken als Viereck um die Stelle, die hinteren zuerst (dann steht nichts im Weg)
    const turn = Math.round(from / (Math.PI / 2)) * (Math.PI / 2);
    const fence = [2, 1, 3, 0].map((k) => { const q = turn + k * Math.PI / 2; return make('Absperrschranke', box(2, 1.1, 0.06, 0xd0221a), x + Math.sin(q) * FENCE_AT, z + Math.cos(q) * FENCE_AT, q); });
    const side = (q: number, d: number) => ({ x: x + Math.sin(from + q) * d, z: z + Math.cos(from + q) * d }), s = side(0.35, FENCE_AT + 1.7), t = side(1.2, 1.5), f = side(-0.75, FENCE_AT + 0.9);
    const sign = make('Schild-Arbeitsstelle', box(0.5, 1.9, 0.05, 0xf4f4f0), s.x, s.z, from), tools = make('Werkzeugkiste', box(0.56, 0.26, 0.26, 0xb4241c), t.x, t.z, from + 0.6, 'hand');
    a.gear = [...fence, sign, tools];
    const trips: Gear[][][] = [[[fence[0], fence[2]], [sign]], [[fence[1], fence[3]], [tools]]];
    if (nightUniform.value > 0.4) {
      const lamp = make('Stativstrahler', box(0.3, 2, 0.1, 0xe8b020), f.x, f.z, Math.atan2(x - f.x, z - f.z));
      a.glow = floodGlow(); a.glow.visible = false; lamp.obj.add(a.glow);
      a.gear.push(lamp); trips[0].push([lamp]);
    }
    a.tasks = trips.map((list) => list.flatMap((g): Task[] => [{ kind: 'take', gear: g }, ...g.map((q): Task => ({ kind: 'put', gear: [q] }))]));
    a.at = [-1, -1];
  }
  /** Abbau: umgekehrte Reihenfolge, je Gang höchstens zwei Schranken. */
  private unload(a: Active) {
    const back = (list: Gear[]): Task[] => [...list.map((q): Task => ({ kind: 'lift', gear: [q] })), { kind: 'stow', gear: list }];
    const down = a.gear.filter((g) => g.state !== 'truck'), fence = down.slice(0, 4), rest = down.slice(4);
    a.tasks = [[...rest.filter((_g, k) => k % 2 === 0).flatMap((g) => back([g])), ...back([fence[3], fence[1]].filter(Boolean))], [...rest.filter((_g, k) => k % 2).flatMap((g) => back([g])), ...back([fence[2], fence[0]].filter(Boolean))]];
    a.at = [-1, -1];
  }
  private hazards(a: Active) {
    const down = a.gear.filter((g) => g.state === 'down');
    if (down.length) roadHazards.set(a.gear, down.map((g) => ({ x: g.x, z: g.z, r: g.obj === a.gear[5]?.obj ? 0.3 : 0.9 }))); else roadHazards.delete(a.gear);
  }

  /** Ein Bild lang die Aufgaben von Arbeiter k abarbeiten; true, wenn keine mehr da ist. */
  private haul(a: Active, k: number, dt: number, walk: (h: Human, tx: number, tz: number, speed: number) => number): boolean {
    const h = a.workers[k], job = a.tasks[k][0], v = a.truck.v, p = h.group.position;
    const held = a.gear.filter((g) => g.state === 'held' && a.tasks[k].some((t) => t.gear.includes(g)));
    const facing = h.group.rotation.y;
    /** Lage in den Händen: vor dem Bauch (mehrere hintereinander), die Werkzeugkiste hängt in der rechten Hand. */
    const inHand = (g: Gear, i: number) => {
      const fx = Math.sin(facing), fz = Math.cos(facing), o = 0.48 + i * 0.13;
      return g.carry === 'hand' ? { x: p.x - fz * 0.34, y: p.y + 0.48, z: p.z + fx * 0.34, ry: facing + Math.PI / 2 } : { x: p.x + fx * o, y: p.y + 0.22 + i * 0.03, z: p.z + fz * o, ry: facing };
    };
    const pose = (g: Gear, i: number, f = 1, from?: { x: number; y: number; z: number; ry: number }) => {
      const t = inHand(g, i);
      if (from && f < 1) { t.x = from.x + (t.x - from.x) * f; t.y = from.y + (t.y - from.y) * f; t.z = from.z + (t.z - from.z) * f; const d = Math.atan2(Math.sin(t.ry - from.ry), Math.cos(t.ry - from.ry)); t.ry = from.ry + d * f; }
      g.obj.position.set(t.x, t.y, t.z); g.obj.rotation.y = t.ry;
    };
    const turnTo = (x: number, z: number) => { const d = Math.atan2(x - p.x, z - p.z) - h.group.rotation.y; h.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 9); };
    h.grip(held.some((g) => g.carry === 'front') ? 1 : 0);
    if (!job) { h.crouch(0); h.animate(0, dt); return true; }
    const s = Math.sin(v.heading), c = Math.cos(v.heading), L = v.spec.length / 2, truck = job.kind === 'take' || job.kind === 'stow';
    if (a.at[k] < 0) { // unterwegs
      h.crouch(0);
      let tx: number, tz: number;
      if (truck) {
        const lat = (p.x - v.x) * c - (p.z - v.z) * s, back = -((p.x - v.x) * s + (p.z - v.z) * c), o = k ? 0.45 : -0.45, corner = back < L + 0.5; // erst um die Heckecke, dann hinter den Wagen
        const w = corner ? Math.sign(lat || (k ? 1 : -1)) * (v.spec.width / 2 + 1.0) : o, b = corner ? L + 1.0 : L + 1.05;
        tx = v.x + c * w - s * b; tz = v.z - s * w - c * b;
        const d = walk(h, tx, tz, 2.6);
        if (!corner && d < 0.3) a.at[k] = 0;
      } else {
        const g = job.gear[0], dx = p.x - a.job.x, dz = p.z - a.job.z, inside = Math.hypot(dx, dz) < FENCE_AT;
        // Schranken stellt man von außen hin (gegangen wird im Bogen um die Stelle), Werkzeug von der Seite
        const at = Math.atan2(g.x - a.job.x, g.z - a.job.z), R = Math.hypot(g.x - a.job.x, g.z - a.job.z), now = Math.atan2(dx, dz);
        const off = Math.atan2(Math.sin(at - now), Math.cos(at - now)), R1 = R > 2 ? R + 0.75 : 0.9;
        if (R > 2 && Math.abs(off) > 0.5 && !inside && Math.hypot(dx, dz) < R1 + 1.6) { const q = now + Math.sign(off) * 0.5; tx = a.job.x + Math.sin(q) * (R1 + 0.3); tz = a.job.z + Math.cos(q) * (R1 + 0.3); walk(h, tx, tz, 2.4); }
        else { tx = a.job.x + Math.sin(at) * R1; tz = a.job.z + Math.cos(at) * R1; if (walk(h, tx, tz, 2.4) < 0.3) a.at[k] = 0; }
      }
      held.forEach((g, i) => pose(g, i));
      return false;
    }
    a.at[k] += dt;
    const dur = truck ? TAKE_TIME : PUT_TIME, f = Math.min(1, a.at[k] / dur);
    h.crouch(Math.sin(f * Math.PI) * (truck ? 0.3 : 0.6)); h.animate(0, dt);
    if (truck) turnTo(v.x, v.z); else turnTo(job.gear[0].x, job.gear[0].z);
    if (truck) a.doors?.want();
    const inside = (g: Gear) => ({ x: v.x - s * (L - 0.7), y: p.y + 0.75, z: v.z - c * (L - 0.7), ry: v.heading + (g.carry === 'hand' ? 0 : Math.PI / 2) }), ground = (g: Gear) => ({ x: g.x, y: groundHeight(g.x, g.z), z: g.z, ry: g.ry });
    if (job.kind === 'take') {
      for (const g of job.gear) if (g.state === 'truck' && (a.doors?.open ?? true)) { g.state = 'held'; this.scene.add(g.obj); }
      if (job.gear.some((g) => g.state === 'truck')) { a.at[k] = Math.min(a.at[k], 0.05); return false; } // Türen gehen erst auf
      job.gear.forEach((g, i) => pose(g, i, ease(f), inside(g)));
    } else if (job.kind === 'stow') {
      job.gear.forEach((g, i) => pose(g, i, 1 - ease(f), inside(g)));
      if (f >= 1) for (const g of job.gear) { g.state = 'truck'; g.obj.removeFromParent(); }
    } else {
      const g = job.gear[0], put = job.kind === 'put', rank = held.indexOf(g);
      held.forEach((q, i) => { if (q !== g) pose(q, i); });
      if (!put && g.state === 'down') { g.state = 'held'; this.hazards(a); }
      pose(g, Math.max(0, rank), ease(put ? 1 - f : f), ground(g));
      if (f >= 1 && put) { const q = ground(g); g.state = 'down'; g.obj.position.set(q.x, q.y, q.z); g.obj.rotation.y = q.ry; this.hooks.sound?.('hammer', g.x, g.z); this.hazards(a); }
    }
    if (f >= 1) { a.tasks[k].shift(); a.at[k] = -1; h.crouch(0); }
    return false;
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.jobs.length - 1; i >= 0; i--) {
      const j = this.jobs[i]; j.age += dt;
      if (j.age > this.stale && !this.active) { j.restore(); this.jobs.splice(i, 1); } // lange ungeholt (Spieler weit weg): einfach wieder aufgestellt
    }
    if (!this.active) {
      const k = this.jobs.findIndex((j) => j.age > this.delay && Math.hypot(j.x - px, j.z - pz) < NEAR_PLAYER);
      if (k < 0) return;
      const job = this.jobs.splice(k, 1)[0];
      const truck = stationRuns.current?.depart(WORK_SPEC, job.x, job.z) ?? spawnOnRoad(this.scene, this.vehicles, WORK_SPEC, job.x, job.z, px, pz, undefined, [60, 100]);
      if (!truck) { job.restore(); return; }
      truck.v.disposable = false;
      const amber = truck.amber ??= addAmber(truck.v);
      this.active = { job, truck, workers: [], phase: 'drive', t: 0, gear: [], tasks: [[], []], at: [-1, -1], doors: null, glow: null, done: false, amberA: amber.a, amberB: amber.b };
      return;
    }
    const a = this.active, r = a.truck, v = r.v;
    a.t += dt;
    const on = Math.sin(this.flash * 9) > 0; // gelbes Blinklicht, solange der Wagen im Einsatz ist
    a.amberA?.color.setHex(on ? 0xffb000 : 0x4a3000); a.amberB?.color.setHex(on ? 0x4a3000 : 0xffb000);
    if (!this.vehicles.includes(v) || v.wrecked) { this.finish(a, true); return; }
    const jx = a.job.x, jz = a.job.z;

    if (a.phase === 'drive') {
      const d = driveRoute(v, r, jx, jz, 9, dt, world, this.vehicles);
      if ((d < 16 && v.speed < 1.5) || a.t > DRIVE_TIMEOUT) {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        a.phase = 'setup'; a.t = 0;
        a.doors = new RearDoors(v); this.load(a);
        const c = Math.cos(v.heading), s = Math.sin(v.heading);
        for (let k = 0; k < 2; k++) {
          const h = createHuman({ ...randomLook(), shirt: 0xff7a00, pants: 0x2a3a55, top: 6, accent: 0xd8e2e2, legs: 1, shortSleeves: false });
          const side = k ? -1 : 1;
          h.group.position.set(v.x + c * side * (v.spec.width / 2 + 0.8), groundHeight(v.x, v.z), v.z - s * side * (v.spec.width / 2 + 0.8));
          this.scene.add(h.group); a.workers.push(h);
        }
      }
      return;
    }

    if (a.phase !== 'leave') v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
    a.doors?.update(dt);
    if (a.glow) a.glow.visible = a.glow.parent?.parent === this.scene && a.gear[6].state === 'down';
    const mast = a.job.mast, tgt = (k: number) => ({ x: jx + Math.sin(k * Math.PI + 0.6) * WORK_AT, z: jz + Math.cos(k * Math.PI + 0.6) * WORK_AT });
    const walk = (h: Human, tx: number, tz: number, speed: number) => {
      const p = h.group.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d > 0.15) { const st = Math.min(d, speed * dt); p.x += (dx / d) * st; p.z += (dz / d) * st; p.y = groundHeight(p.x, p.z, p.y + 0.5); h.group.rotation.y = Math.atan2(dx, dz); h.animate(speed, dt); } else h.animate(0, dt);
      return d;
    };

    if (a.phase === 'setup') { // Geräte aus dem Wagen holen und aufstellen
      const ready = a.workers.map((_h, k) => this.haul(a, k, dt, walk));
      if (ready.every(Boolean) || a.t > SETUP_LIMIT) {
        for (const g of a.gear) if (g.state !== 'down') { g.state = 'down'; this.scene.add(g.obj); g.obj.position.set(g.x, groundHeight(g.x, g.z), g.z); g.obj.rotation.y = g.ry; } // aufgehalten: Rest steht sofort
        this.hazards(a);
        a.phase = 'work'; a.t = 0;
      }
    } else if (a.phase === 'work') { // Mast gemeinsam aufrichten, dann kniend festziehen (Funken)
      const upAt = this.work * 0.6, lifting = !!mast && !a.done;
      if (mast) mast.lift = lifting ? ease(THREE.MathUtils.clamp((a.t - 1.4) / Math.max(1, upAt - 1.6), 0, 1)) : 1;
      for (let k = 0; k < a.workers.length; k++) {
        const h = a.workers[k];
        if (lifting) { // beide fassen den Mast und gehen mit, während er sich aufrichtet
          const up = mast.lift * Math.PI / 2, d = Math.min(1.7, Math.max(0.55, 1.1 / Math.tan(Math.max(0.05, up)))), o = k ? 0.42 : -0.42;
          const x = jx + mast.dx * d - mast.dz * o, z = jz + mast.dz * d + mast.dx * o;
          h.crouch(0.7 * Math.max(0, 1 - mast.lift * 3)); h.grip(1);
          if (walk(h, x, z, 2.2) < 0.4) h.group.rotation.y = Math.atan2(-mast.dx, -mast.dz);
          continue;
        }
        const t = tgt(k);
        h.grip(0);
        if (Math.hypot(h.group.position.x - t.x, h.group.position.z - t.z) > 0.3) { h.crouch(0); walk(h, t.x, t.z, 2.4); continue; }
        if (!h.group.userData.tool) { h.group.userData.tool = true; h.hold(gearMesh('Maulschluessel', () => new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.02), new THREE.MeshLambertMaterial({ color: 0x9aa0a6 })))); }
        h.group.rotation.y = Math.atan2(jx - t.x, jz - t.z) + Math.sin(a.t * 3 + k) * 0.12; h.crouch(0.85); h.animate(0, dt);
        if (Math.sin(a.t * 14 + k * 2) > 0.97) { this.hooks.spark(jx, (this.height ? groundHeight(jx, jz) + this.height : 0.6) + Math.random() * 0.8, jz); this.hooks.sound?.('hammer', jx, jz); }
      }
      if (!a.done && a.t >= upAt) {
        a.job.restore(); a.done = true;
        for (let i = this.jobs.length - 1; i >= 0; i--) if (Math.hypot(this.jobs[i].x - jx, this.jobs[i].z - jz) < 20) { this.jobs[i].restore(); this.jobs.splice(i, 1); } // gleiche Stelle: in einem Zug miterledigt
      }
      if (a.t >= this.work) { a.phase = 'pack'; a.t = 0; this.unload(a); for (const w of a.workers) { w.crouch(0); w.grip(0); w.hold(null); } }
    } else if (a.phase === 'pack') { // alles einsammeln und verstauen, einsteigen
      let near = 0;
      a.workers.forEach((w, k) => { if (!this.haul(a, k, dt, walk)) return; const o = (k ? -1 : 1) * (v.spec.width / 2 + 0.7), s = Math.sin(v.heading), c = Math.cos(v.heading); if (walk(w, v.x + c * o + s, v.z - s * o + c, 2.6) < 0.4) near++; });
      if (near === a.workers.length || a.t > PACK_LIMIT) {
        for (const w of a.workers) this.scene.remove(w.group);
        for (const g of a.gear) g.obj.removeFromParent();
        roadHazards.delete(a.gear);
        a.doors?.dispose(); a.doors = null;
        a.workers = []; a.phase = 'leave'; a.t = 0;
      }
    } else if (a.phase === 'leave') { // abfahren
      const d = driveRoute(v, r, r.origin.x, r.origin.z, 4, dt, world, this.vehicles), home = rideHome(r, d, a.t, px, pz);
      if (r.quiet) { a.amberA?.color.setHex(0x4a3000); a.amberB?.color.setHex(0x4a3000); }
      if (home !== 'keep') this.finish(a, false, home === 'taken'); // auf dem Bauhof führt ihn `StationRuns` weiter
    }
  }
}
