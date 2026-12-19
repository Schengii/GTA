import * as THREE from 'three';
import { coneGeometry, kitMaterial } from '../render/trafficKit';
import { createHuman, randomLook, type Human } from '../npc/human';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import { driveRoute } from './autodrive';
import { roadHazards } from './obstacleAvoid';
import { addAmber, spawnOnRoad, type Responder } from './responder';

/** Orangefarbener Baustellenwagen des Bautrupps. */
export const WORK_SPEC: VehicleSpec = { ...VEHICLE_SPECS.van, name: 'Baustellenwagen', color: 0xff7a00, fixedColor: true };

/** Wartezeit bis der Trupp ausrückt, Zeiten der Arbeitsschritte und Abbruchgrenzen (Sekunden bzw. Meter). */
export const CREW_DELAY = 20, SETUP_TIME = 3, WORK_TIME = 4.5, PACK_TIME = 2.2, DRIVE_TIMEOUT = 80, LEAVE_TIMEOUT = 30, STALE_JOB = 420, NEAR_PLAYER = 220;
const CONES = 4, CONE_RING = 2.4;

let coneMat: THREE.Material | null = null;

export interface RepairJob { x: number; z: number; /** Stellt das zerstörte Straßenmöbel wieder her. */ restore: () => void; age: number }

type Phase = 'drive' | 'setup' | 'work' | 'pack' | 'leave';
interface Active {
  job: RepairJob; truck: Responder; workers: Human[]; phase: Phase; t: number; cones: THREE.Mesh[]; done: boolean;
  amberA?: THREE.MeshBasicMaterial; amberB?: THREE.MeshBasicMaterial;
}

/** Abweichende Zeiten (Wartezeit, Arbeitszeit, Frist ungeholter Aufträge) und Höhe der Funken über dem Boden. */
export interface CrewOpts { delay?: number; work?: number; stale?: number; height?: number }
export interface CrewHooks { spark: (x: number, y: number, z: number) => void; sound?: (kind: 'hammer', x: number, z: number) => void }

/**
 * Bautrupp: Wurde eine Laterne oder Ampel umgefahren, rückt nach kurzer Zeit ein Baustellenwagen aus, zwei Arbeiter sperren die Stelle mit Leitkegeln ab,
 * richten das Möbel wieder auf (mit Funken) und räumen ab. Jeweils nur ein Einsatz; Aufträge in Spielerferne werden stillschweigend erledigt.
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

  report(x: number, z: number, restore: () => void) { this.jobs.push({ x, z, restore, age: 0 }); }

  private remove(v: Vehicle) {
    this.scene.remove(v.group);
    const k = this.vehicles.indexOf(v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  private finish(a: Active, restoreNow: boolean) {
    if (restoreNow && !a.done) { a.job.restore(); a.done = true; }
    for (const w of a.workers) this.scene.remove(w.group);
    for (const c of a.cones) this.scene.remove(c);
    roadHazards.delete(a.cones);
    this.remove(a.truck.v);
    this.active = null;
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
      const truck = spawnOnRoad(this.scene, this.vehicles, WORK_SPEC, job.x, job.z, px, pz, undefined, [60, 100]);
      if (!truck) { job.restore(); return; }
      truck.v.disposable = false;
      const amber = addAmber(truck.v);
      this.active = { job, truck, workers: [], phase: 'drive', t: 0, cones: [], done: false, amberA: amber.a, amberB: amber.b };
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
    const tgt = (k: number) => ({ x: jx + Math.sin(k * Math.PI + 0.6) * 1.5, z: jz + Math.cos(k * Math.PI + 0.6) * 1.5 });
    const walk = (h: Human, tx: number, tz: number, speed: number) => {
      const p = h.group.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d > 0.15) { const st = Math.min(d, speed * dt); p.x += (dx / d) * st; p.z += (dz / d) * st; p.y = groundHeight(p.x, p.z, p.y + 0.5); h.group.rotation.y = Math.atan2(dx, dz); h.animate(speed, dt); } else h.animate(0, dt);
      return d;
    };

    if (a.phase === 'setup') { // Arbeiter gehen zur Stelle, die Leitkegel erscheinen
      for (let k = 0; k < a.workers.length; k++) { const t = tgt(k); walk(a.workers[k], t.x, t.z, 3); a.workers[k].crouch(0); }
      const want = Math.min(CONES, Math.floor((a.t / SETUP_TIME) * (CONES + 1)));
      while (a.cones.length < want) {
        const k = a.cones.length, ang = (k / CONES) * Math.PI * 2 + 0.4;
        const m = new THREE.Mesh(coneGeometry(), coneMat ??= kitMaterial());
        const x = jx + Math.sin(ang) * CONE_RING, z = jz + Math.cos(ang) * CONE_RING;
        m.position.set(x, groundHeight(x, z), z);
        this.scene.add(m); a.cones.push(m);
        roadHazards.set(a.cones, a.cones.map((c) => ({ x: c.position.x, z: c.position.z, r: 0.35 })));
      }
      if (a.t >= SETUP_TIME) { a.phase = 'work'; a.t = 0; }
    } else if (a.phase === 'work') { // knien und arbeiten, Funken, dann steht die Laterne wieder
      for (let k = 0; k < a.workers.length; k++) {
        const h = a.workers[k], t = tgt(k);
        h.group.rotation.y = Math.atan2(jx - t.x, jz - t.z); h.crouch(0.85); h.animate(0, dt);
        if (Math.sin(a.t * 14 + k * 2) > 0.97) { this.hooks.spark(jx, (this.height ? groundHeight(jx, jz) + this.height : 0.6) + Math.random() * 0.8, jz); this.hooks.sound?.('hammer', jx, jz); }
      }
      if (!a.done && a.t >= this.work * 0.6) {
        a.job.restore(); a.done = true;
        for (let i = this.jobs.length - 1; i >= 0; i--) if (Math.hypot(this.jobs[i].x - jx, this.jobs[i].z - jz) < 20) { this.jobs[i].restore(); this.jobs.splice(i, 1); } // gleiche Stelle: in einem Zug miterledigt
      }
      if (a.t >= this.work) { a.phase = 'pack'; a.t = 0; for (const w of a.workers) w.crouch(0); }
    } else if (a.phase === 'pack') { // Kegel einsammeln, zurück zum Wagen
      const keep = Math.max(0, Math.ceil(CONES * (1 - a.t / PACK_TIME)));
      if (keep === 0) roadHazards.delete(a.cones);
      while (a.cones.length > keep) { const m = a.cones.pop(); if (m) this.scene.remove(m); }
      let near = 0;
      for (const w of a.workers) if (walk(w, v.x, v.z, 3.2) < 1.8) near++;
      if (a.t >= PACK_TIME && near === a.workers.length || a.t > PACK_TIME + 6) {
        for (const w of a.workers) this.scene.remove(w.group);
        a.workers = []; a.phase = 'leave'; a.t = 0;
      }
    } else if (a.phase === 'leave') { // abfahren
      driveRoute(v, r, r.origin.x, r.origin.z, 4, dt, world);
      if (a.t > LEAVE_TIMEOUT || Math.hypot(v.x - r.origin.x, v.z - r.origin.z) < 12) this.finish(a, false);
    }
  }
}
