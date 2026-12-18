import { stationRuns } from './stationRuns';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight, EMS_LOTS } from '../world/city';
import type { Ped, PedestrianManager } from '../npc/pedestrians';
import type { Human } from '../npc/human';
import { driveRoute as driveTo, leaveSlow } from './autodrive';
import { spawnOnRoad, type Responder } from './responder';
import { StretcherCrew, type CrewBox } from './stretcher';
export { BRIBE, BRIBE_AMMO } from './hospitalTerms';

/** Sekunden zwischen Notruf und Abfahrt des Rettungswagens. */
export const DISPATCH_DELAY = 4;
/** Bei gefundenen Toten fährt der Rettungswagen später los: Die Polizei ist zuerst am Ort. */
export const DEAD_DELAY = 20;
/** Gefallene Beamte holt der Rettungswagen schneller: Kollegen rufen sofort. */
export const OFFICER_DELAY = 5;
/** Die Besatzung arbeitet bei Beamten schneller (Faktor auf die Zeit der Trage-Animation). */
export const OFFICER_CREW_SPEED = 1.6;
/** Höchstzahl gleichzeitiger Einsätze. */
export const MAX_INCIDENTS = 3;
/** Längste Zeit für die Sanitäter am Verletzten (s), danach wird abgebrochen und eingeladen. */
export const CREW_LIMIT = 110;
/** Opfer näher als so (m) beieinander: der nächste Rettungswagen fährt erst los, wenn der vorige dort steht. */
export const STAGGER_R = 30;

/** Höchstzahl wartender Patienten je Krankenhaus und Sekunden, nach denen ein Patient entlassen wird. */
export const MAX_PATIENTS = 3, PATIENT_STAY = 300;
export interface Patient { hx: number; hz: number; age: number }

/** Was der Rettungsdienst aufnimmt: Passant (`Ped`) oder gefallener Beamter (`Officer`). */
export interface Body { x: number; z: number; hp: number; human: Human; taken?: boolean; called?: boolean; injured?: boolean }
type Phase = 'wait' | 'drive' | 'crew' | 'transport' | 'leave';
export interface MedicIncident { hadPatient: boolean; ped: Body; officer?: boolean; phase: Phase; t: number; amb: Responder | null; crew: StretcherCrew | null; /** Toter: Tuch statt Versorgung, kein Krankenhaus, ohne Blaulicht. */ dead: boolean }

export interface MedicHooks {
  /** Krankenhäuser im Umkreis (Mittelpunkt). */
  hospitals: (x: number, z: number, r: number) => { x: number; z: number }[];
  /** Gefallene Beamte (liegend, tot) und Entfernen nach dem Einladen. */
  fallen?: { list: () => Body[]; remove: (b: Body) => void };
}

/**
 * Rettungsdienst: Schwer verletzte Passanten bleiben liegen. Ein Rettungswagen fährt mit Blaulicht hin, zwei Sanitäter holen
 * die Trage, versorgen den Verletzten kniend, heben ihn um und laden ihn ein (`StretcherCrew`, wie am Wrack). Der Wagen bringt
 * ihn ins nächste Krankenhaus, dort wartet er als Patient (Mitnahme nur gegen Bestechung). Tote holt der Rettungswagen ebenfalls,
 * sobald ein Zeuge sie gefunden hat (`Ped.called`): nach `DEAD_DELAY`, ohne Blaulicht, die Sanitäter decken sie zu und fahren weg.
 * (Der Leichenwagen in `hearse.ts` ist abgeschaltet und wird nicht geladen.)
 */
export class MedicService {
  readonly incidents: MedicIncident[] = [];
  readonly patients: Patient[] = [];
  private scanT = 0;
  private flash = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private peds: PedestrianManager, private hooks: MedicHooks) {}

  /** Rettungswagen im Einsatz (blinken, Sirene). */
  get vehiclesActive(): Vehicle[] { return this.incidents.filter((i) => i.amb && i.phase !== 'wait' && !i.dead).map((i) => i.amb!.v); }
  /** Alle Rettungswagen im Einsatz, auch ohne Blaulicht (Kollision, Minikarte). */
  get vehiclesAll(): Vehicle[] { return this.incidents.filter((i) => i.amb).map((i) => i.amb!.v); }

  /** Patienten, die in diesem Krankenhaus (Eingang nahe x, z) liegen. */
  patientsAt(x: number, z: number, r = 60) { return this.patients.filter((p) => Math.hypot(p.hx - x, p.hz - z) < r); }
  takePatient(x: number, z: number, r = 60): boolean {
    const i = this.patients.findIndex((p) => Math.hypot(p.hx - x, p.hz - z) < r);
    if (i < 0) return false;
    this.patients.splice(i, 1);
    return true;
  }

  private flashLights(v: Vehicle, off = false) {
    const b = v.beacon;
    if (!b) return;
    if (off) { b.red.color.setHex(0x400000); b.blue.color.setHex(0x000a40); return; }
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  /** Einsatz beenden: Besatzung aus der Szene, Wagen entfernen; ein nicht eingeladener Verletzter bleibt liegen. */
  private finish(i: number) {
    const inc = this.incidents[i];
    inc.crew?.dispose();
    if (inc.amb) {
      this.scene.remove(inc.amb.v.group);
      const k = this.vehicles.indexOf(inc.amb.v);
      if (k >= 0) this.vehicles.splice(k, 1);
    }
    if (!inc.hadPatient) inc.ped.taken = false;
    this.incidents.splice(i, 1);
  }

  /** Spieler übernimmt den Rettungswagen: Einsatz endet. */
  release(v: Vehicle): boolean {
    const i = this.incidents.findIndex((n) => n.amb?.v === v);
    if (i < 0) return false;
    const inc = this.incidents[i];
    v.aiControlled = false; v.disposable = false; v.anchored = false;
    inc.crew?.dispose();
    if (!inc.hadPatient) inc.ped.taken = false;
    this.incidents.splice(i, 1);
    return true;
  }

  private exists(inc: MedicIncident): boolean { return inc.officer ? (this.hooks.fallen?.list().includes(inc.ped) ?? false) : this.peds.peds.includes(inc.ped as Ped); }

  /** Andere Fahrzeuge um den Verletzten: die Trage wird um sie herumgeschoben. */
  private boxesNear(x: number, z: number, own: Vehicle): CrewBox[] {
    const out: CrewBox[] = [];
    for (const v of this.vehicles) if (v !== own && Math.hypot(v.x - x, v.z - z) < 25) out.push({ x: v.x, z: v.z, heading: v.heading, hl: v.spec.length / 2, hw: v.spec.width / 2 });
    return out;
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.patients.length - 1; i >= 0; i--) { this.patients[i].age += dt; if (this.patients[i].age > PATIENT_STAY) this.patients.splice(i, 1); } // entlassen
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 1;
      const byDist = this.peds.peds.filter((p) => p.state === 'down').sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)); // nahe Opfer zuerst
      for (const p of byDist) {
        if (p.taken || this.incidents.length >= MAX_INCIDENTS || this.incidents.some((n) => n.ped === p)) continue;
        const dead = p.hp <= 0;
        if (dead ? !p.called : !p.injured) continue; // Tote erst, wenn ein Zeuge sie gefunden hat
        if (Math.hypot(p.x - px, p.z - pz) > 220) continue;
        this.incidents.push({ hadPatient: false, ped: p, phase: 'wait', t: 0, amb: null, crew: null, dead });
      }
      for (const o of this.hooks.fallen?.list() ?? []) {
        if (o.taken || this.incidents.length >= MAX_INCIDENTS || this.incidents.some((n) => n.ped === o) || Math.hypot(o.x - px, o.z - pz) > 220) continue;
        this.incidents.push({ hadPatient: false, ped: o, officer: true, phase: 'wait', t: 0, amb: null, crew: null, dead: true });
      }
    }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const inc = this.incidents[i], p = inc.ped;
      inc.t += dt;
      const gone = !this.exists(inc);
      if (inc.amb && Math.hypot(inc.amb.v.x - px, inc.amb.v.z - pz) > 420) { this.finish(i); continue; }
      if (inc.phase === 'wait') {
        if (gone) { this.incidents.splice(i, 1); continue; }
        const busy = this.incidents.some((n) => n !== inc && n.phase === 'drive' && Math.hypot(n.ped.x - p.x, n.ped.z - p.z) < STAGGER_R); // nicht zwei Wagen gleichzeitig zur selben Stelle
        if (inc.t > (inc.officer ? OFFICER_DELAY : inc.dead ? DEAD_DELAY : DISPATCH_DELAY) && !busy) {
          inc.amb = stationRuns.current?.depart(VEHICLE_SPECS.ambulance, p.x, p.z) ?? spawnOnRoad(this.scene, this.vehicles, VEHICLE_SPECS.ambulance, p.x, p.z, px, pz, EMS_LOTS);
          if (inc.amb) { inc.phase = 'drive'; inc.t = 0; }
        }
      } else if (inc.phase === 'drive' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v, inc.dead);
        const d = driveTo(v, r, p.x, p.z, 7, dt, world, this.vehicles);
        if (gone) { inc.phase = 'leave'; inc.t = 0; continue; }
        if (p.hp <= 0) inc.dead = true; // inzwischen gestorben: der Wagen holt ihn trotzdem
        if ((d < 10 && v.speed < 1.5) || inc.t > 100) {
          inc.phase = 'crew'; inc.t = 0;
          p.taken = true; // Passanten-Logik lässt ihn jetzt in Ruhe, die Sanitäter bewegen ihn
          v.anchored = true; v.vx = 0; v.vz = 0; // steht fest, andere Einsatzwagen schieben ihn nicht weg
          inc.crew = new StretcherCrew(this.scene, v, { h: p.human, x: p.x, z: p.z }, (x, z) => groundHeight(x, z), () => this.boxesNear(p.x, p.z, v), undefined, { hearse: inc.dead }); // Tote: zudecken statt versorgen
        }
      } else if (inc.phase === 'crew' && inc.amb && inc.crew) {
        const v = inc.amb.v;
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.flashLights(v, inc.dead);
        if (inc.crew.update(inc.officer ? dt * OFFICER_CREW_SPEED : dt) || inc.t > CREW_LIMIT) {
          if (this.exists(inc)) { if (inc.officer) this.hooks.fallen?.remove(p); else this.peds.removePed(p as Ped); } // eingeladen (Türen und Besatzung bleiben am Wagen)
          inc.hadPatient = true; v.anchored = false;
          inc.phase = inc.dead ? 'leave' : 'transport'; inc.t = 0; // Tote kommen nicht ins Krankenhaus
        }
      } else if (inc.phase === 'transport' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v);
        const h = this.hooks.hospitals(v.x, v.z, 900).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
        if (!h) { inc.phase = 'leave'; inc.t = 0; continue; }
        const d = driveTo(v, r, h.x, h.z, 32, dt, world, this.vehicles);
        leaveSlow(v, p.x, p.z); // langsam vom Unfallort weg
        if ((d < 34 && v.speed < 2) || inc.t > 150) { if (this.patientsAt(h.x, h.z).length < MAX_PATIENTS) this.patients.push({ hx: h.x, hz: h.z, age: 0 }); inc.phase = 'leave'; inc.t = 0; }
      } else if (inc.phase === 'leave' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v, inc.dead);
        const d = driveTo(v, r, r.origin.x, r.origin.z, 4, dt, world, this.vehicles);
        leaveSlow(v, p.x, p.z);
        const home = stationRuns.current?.homeward(r, d, inc.t) ?? 'no';
        if (home === 'taken') { inc.amb = null; this.finish(i); } // ab hier fährt er in die Wache
        else if (home === 'no' && (d < 30 || inc.t > 30 || Math.hypot(v.x - px, v.z - pz) > 220)) this.finish(i);
      } else if (!inc.amb) this.incidents.splice(i, 1);
    }
  }
}
