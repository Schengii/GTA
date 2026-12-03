import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight, EMS_LOTS } from '../world/city';
import { createHuman, type Human } from '../npc/human';
import type { Ped, PedestrianManager } from '../npc/pedestrians';
import { driveRoute as driveTo } from './autodrive';
import { spawnOnRoad, type Responder } from './responder';

/** Sekunden zwischen Notruf und Abfahrt des Rettungswagens, Behandlungsdauer am Verletzten. */
export const DISPATCH_DELAY = 4, TREAT_TIME = 3.5;
/** Bestechungsgeld, um einen Patienten aus dem Krankenhaus mitzunehmen. */
export const BRIBE = 300;
/** Munition (Pistole) als Gegenleistung. */
export const BRIBE_AMMO = 20;

/** Höchstzahl wartender Patienten je Krankenhaus und Sekunden, nach denen ein Patient entlassen wird. */
export const MAX_PATIENTS = 3, PATIENT_STAY = 300;
export interface Patient { hx: number; hz: number; age: number }

type Phase = 'wait' | 'drive' | 'treat' | 'return' | 'transport' | 'leave';
interface Incident { hadPatient: boolean; ped: Ped; phase: Phase; t: number; amb: Responder | null; medics: Human[]; mx: number[]; mz: number[] }

export interface MedicHooks {
  /** Krankenhäuser im Umkreis (Mittelpunkt). */
  hospitals: (x: number, z: number, r: number) => { x: number; z: number }[];
}

/**
 * Rettungsdienst: Schwer verletzte Passanten bleiben liegen. Ein Rettungswagen fährt mit Blaulicht hin, zwei Sanitäter laden
 * den Verletzten ein, bringen ihn ins nächste Krankenhaus und dort wartet er als Patient (Mitnahme nur gegen Bestechung).
 */
export class MedicService {
  readonly incidents: Incident[] = [];
  readonly patients: Patient[] = [];
  private scanT = 0;
  private flash = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private peds: PedestrianManager, private hooks: MedicHooks) {}

  /** Rettungswagen im Einsatz (blinken, Sirene). */
  get vehiclesActive(): Vehicle[] { return this.incidents.filter((i) => i.amb && i.phase !== 'wait').map((i) => i.amb!.v); }

  /** Patienten, die in diesem Krankenhaus (Eingang nahe x, z) liegen. */
  patientsAt(x: number, z: number, r = 60) { return this.patients.filter((p) => Math.hypot(p.hx - x, p.hz - z) < r); }
  takePatient(x: number, z: number, r = 60): boolean {
    const i = this.patients.findIndex((p) => Math.hypot(p.hx - x, p.hz - z) < r);
    if (i < 0) return false;
    this.patients.splice(i, 1);
    return true;
  }

  private flashLights(v: Vehicle) {
    const b = v.beacon;
    if (!b) return;
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  private medic(x: number, z: number): Human {
    const h = createHuman({ shirt: 0xf0f0f0, pants: 0xc0282c, skin: 0xe0b48c, scale: 1.05, hair: 0x222222, hairStyle: 1, shoes: 0x222222, top: 6, accent: 0xd8e2e2 });
    h.group.position.set(x, groundHeight(x, z), z);
    this.scene.add(h.group);
    return h;
  }

  private dropMedics(inc: Incident) {
    for (const m of inc.medics) this.scene.remove(m.group);
    inc.medics = [];
  }

  private removeCar(r: Responder | null) {
    if (!r) return;
    this.scene.remove(r.v.group);
    const k = this.vehicles.indexOf(r.v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  /** Spieler übernimmt den Rettungswagen: Einsatz endet. */
  release(v: Vehicle): boolean {
    const i = this.incidents.findIndex((n) => n.amb?.v === v);
    if (i < 0) return false;
    v.aiControlled = false; v.disposable = false;
    this.dropMedics(this.incidents[i]);
    this.incidents.splice(i, 1);
    return true;
  }

  private walk(h: Human, g: { x: number; z: number }, tx: number, tz: number, dt: number): boolean {
    const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
    if (d < 0.4) { h.animate(0, dt); return true; }
    g.x += (dx / d) * 2.2 * dt; g.z += (dz / d) * 2.2 * dt;
    h.group.rotation.y = Math.atan2(dx, dz);
    h.group.position.set(g.x, groundHeight(g.x, g.z), g.z);
    h.animate(2.2, dt);
    return false;
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.patients.length - 1; i >= 0; i--) { this.patients[i].age += dt; if (this.patients[i].age > PATIENT_STAY) this.patients.splice(i, 1); } // entlassen
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 1;
      for (const p of this.peds.peds) {
        if (!p.injured || p.state !== 'down' || p.hp <= 0 || this.incidents.length >= 2 || this.incidents.some((n) => n.ped === p)) continue;
        if (Math.hypot(p.x - px, p.z - pz) > 220) continue;
        this.incidents.push({ hadPatient: false, ped: p, phase: 'wait', t: 0, amb: null, medics: [], mx: [], mz: [] });
      }
    }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const inc = this.incidents[i], p = inc.ped;
      inc.t += dt;
      const gone = !this.peds.peds.includes(p);
      if (inc.amb && Math.hypot(inc.amb.v.x - px, inc.amb.v.z - pz) > 420) { this.dropMedics(inc); this.removeCar(inc.amb); this.incidents.splice(i, 1); continue; }
      if (inc.phase === 'wait') {
        if (gone) { this.incidents.splice(i, 1); continue; }
        if (inc.t > DISPATCH_DELAY) {
          inc.amb = spawnOnRoad(this.scene, this.vehicles, VEHICLE_SPECS.ambulance, p.x, p.z, px, pz, EMS_LOTS);
          if (inc.amb) { inc.phase = 'drive'; inc.t = 0; }
        }
      } else if (inc.phase === 'drive' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v);
        const d = driveTo(v, r, p.x, p.z, 7, dt, world);
        if (gone) { inc.phase = 'leave'; inc.t = 0; continue; }
        if ((d < 9 && v.speed < 1.5) || inc.t > 100) {
          inc.phase = 'treat'; inc.t = 0;
          const s = Math.sin(v.heading), c = Math.cos(v.heading);
          for (const k of [0, 1]) {
            const mx = v.x - s * 3.4 + c * (k * 1.6 - 0.8), mz = v.z - c * 3.4 - s * (k * 1.6 - 0.8);
            inc.medics.push(this.medic(mx, mz)); inc.mx.push(mx); inc.mz.push(mz);
          }
        }
      } else if (inc.phase === 'treat' && inc.amb) {
        const v = inc.amb.v;
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.flashLights(v);
        if (gone) { inc.phase = 'return'; inc.t = 0; continue; }
        let there = 0;
        inc.medics.forEach((m, k) => {
          const g = { x: inc.mx[k], z: inc.mz[k] };
          if (this.walk(m, g, p.x + (k ? -0.9 : 0.9), p.z + 0.3, dt)) { there++; m.crouch(0.8); m.group.rotation.y = Math.atan2(p.x - g.x, p.z - g.z); }
          inc.mx[k] = g.x; inc.mz[k] = g.z;
        });
        if (there === inc.medics.length) {
          if (inc.t > TREAT_TIME + 2) { // aufgeladen
            this.peds.removePed(p);
            inc.hadPatient = true;
            inc.phase = 'return'; inc.t = 0;
            for (const m of inc.medics) m.crouch(0);
          }
        } else inc.t = Math.min(inc.t, 2); // Zeit zählt erst, wenn beide da sind
      } else if (inc.phase === 'return' && inc.amb) {
        const v = inc.amb.v;
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.flashLights(v);
        let waiting = 0;
        inc.medics.forEach((m, k) => {
          const g = { x: inc.mx[k], z: inc.mz[k] };
          if (!this.walk(m, g, v.x, v.z, dt) && Math.hypot(g.x - v.x, g.z - v.z) > 2.4) waiting++;
          inc.mx[k] = g.x; inc.mz[k] = g.z;
        });
        if (waiting === 0 || inc.t > 15) {
          this.dropMedics(inc);
          inc.phase = inc.hadPatient ? 'transport' : 'leave'; // nur mit Patient ins Krankenhaus
          inc.t = 0;
        }
      } else if (inc.phase === 'transport' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v);
        const h = this.hooks.hospitals(v.x, v.z, 900).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
        if (!h) { inc.phase = 'leave'; inc.t = 0; continue; }
        const d = driveTo(v, r, h.x, h.z, 32, dt, world);
        if ((d < 34 && v.speed < 2) || inc.t > 150) { if (this.patientsAt(h.x, h.z).length < MAX_PATIENTS) this.patients.push({ hx: h.x, hz: h.z, age: 0 }); inc.phase = 'leave'; inc.t = 0; }
      } else if (inc.phase === 'leave' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v);
        const d = driveTo(v, r, r.origin.x, r.origin.z, 4, dt, world);
        if (d < 30 || inc.t > 30 || Math.hypot(v.x - px, v.z - pz) > 220) { this.removeCar(r); this.incidents.splice(i, 1); }
      } else if (!inc.amb) this.incidents.splice(i, 1);
    }
  }
}
