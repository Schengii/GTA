import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import type { Ped, PedestrianManager } from '../npc/pedestrians';
import { driveRoute as driveTo } from './autodrive';
import { spawnOnRoad, type Responder } from './responder';
import { StretcherCrew, type CrewBox } from './stretcher';

/** Sekunden zwischen dem Fund (Zeuge ruft an) und der Abfahrt des Leichenwagens: Die Polizei ist zuerst am Ort. */
export const HEARSE_DELAY = 25;
/** Höchstzahl gleichzeitiger Leichenwagen. */
export const MAX_HEARSES = 2;
/** Abstand zum Spieler, ab dem ein Einsatz aufgegeben wird. */
const GIVE_UP = 420;

type Phase = 'wait' | 'drive' | 'crew' | 'leave';
export interface HearseJob { ped: Ped; phase: Phase; t: number; car: Responder | null; crew: StretcherCrew | null; taken: boolean }

/**
 * Leichenwagen: Tote Passanten bleiben liegen, bis ein Zeuge sie findet. Nach dem Anruf kommt erst die Polizei
 * (`police.report`), nach `HEARSE_DELAY` ein Leichenwagen ohne Blaulicht. Zwei Bestatter holen den Toten mit der Trage
 * (`StretcherCrew` mit `hearse`: zudecken, umheben, einladen) und fahren weg. Verletzte holt weiter der Rettungswagen.
 */
export class HearseService {
  readonly jobs: HearseJob[] = [];
  private scanT = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private peds: PedestrianManager) {}

  /** Andere Fahrzeuge um den Toten: die Trage wird um sie herumgeschoben. */
  private boxesNear(x: number, z: number, own: Vehicle): CrewBox[] {
    const out: CrewBox[] = [];
    for (const v of this.vehicles) if (v !== own && Math.hypot(v.x - x, v.z - z) < 25) out.push({ x: v.x, z: v.z, heading: v.heading, hl: v.spec.length / 2, hw: v.spec.width / 2 });
    return out;
  }

  /** Leichenwagen im Einsatz (für Kollision, Minikarte, Spieler-Übernahme). */
  get vehiclesActive(): Vehicle[] { return this.jobs.filter((j) => j.car).map((j) => j.car!.v); }

  /** Spieler übernimmt den Leichenwagen: Einsatz endet, der Tote bleibt liegen (ein neuer Wagen kommt später). */
  release(v: Vehicle): boolean {
    const i = this.jobs.findIndex((j) => j.car?.v === v);
    if (i < 0) return false;
    const j = this.jobs[i];
    v.aiControlled = false; v.disposable = false;
    j.crew?.dispose();
    if (!j.taken) { j.ped.taken = false; j.ped.called = false; } // noch nicht eingeladen: wartet auf den nächsten Fund
    else this.peds.removePed(j.ped);
    this.jobs.splice(i, 1);
    return true;
  }

  private removeCar(r: Responder | null) {
    if (!r) return;
    this.scene.remove(r.v.group);
    const k = this.vehicles.indexOf(r.v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  private finish(i: number) {
    const j = this.jobs[i];
    j.crew?.dispose();
    this.removeCar(j.car);
    if (j.taken) { if (this.peds.peds.includes(j.ped)) this.peds.removePed(j.ped); }
    else j.ped.taken = false;
    this.jobs.splice(i, 1);
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.scanT -= dt;
    if (this.scanT <= 0) { // gefundene Tote aufnehmen
      this.scanT = 1;
      for (const p of this.peds.peds) {
        if (p.state !== 'down' || p.hp > 0 || !p.called || this.jobs.length >= MAX_HEARSES || this.jobs.some((j) => j.ped === p)) continue;
        if (Math.hypot(p.x - px, p.z - pz) > 220) continue;
        this.jobs.push({ ped: p, phase: 'wait', t: 0, car: null, crew: null, taken: false });
      }
    }
    for (let i = this.jobs.length - 1; i >= 0; i--) {
      const j = this.jobs[i], p = j.ped;
      j.t += dt;
      const gone = !this.peds.peds.includes(p);
      const far = Math.hypot((j.car?.v.x ?? p.x) - px, (j.car?.v.z ?? p.z) - pz) > GIVE_UP;
      if (far) { this.finish(i); continue; }
      if (j.phase === 'wait') {
        if (gone) { this.jobs.splice(i, 1); continue; }
        if (j.t > HEARSE_DELAY) {
          j.car = spawnOnRoad(this.scene, this.vehicles, VEHICLE_SPECS.hearse, p.x, p.z, px, pz);
          if (j.car) { j.phase = 'drive'; j.t = 0; }
        }
      } else if (j.phase === 'drive' && j.car) {
        const v = j.car.v;
        const d = driveTo(v, j.car, p.x, p.z, 7, dt, world);
        if (gone) { j.phase = 'leave'; j.t = 0; continue; }
        if ((d < 10 && v.speed < 1.5) || j.t > 110) {
          j.phase = 'crew'; j.t = 0;
          p.taken = true; // Passanten-Logik lässt den Toten jetzt in Ruhe, die Bestatter bewegen ihn
          j.crew = new StretcherCrew(this.scene, v, { h: p.human, x: p.x, z: p.z }, (x, z) => groundHeight(x, z), () => this.boxesNear(p.x, p.z, v), undefined, { hearse: true });
        }
      } else if (j.phase === 'crew' && j.car && j.crew && !j.taken) {
        j.car.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        if (j.crew.update(dt) || j.t > 120) {
          j.taken = true;
          this.peds.removePed(p); // Türen und Besatzung bleiben am Wagen, bis er verschwindet
          j.phase = 'leave'; j.t = 0;
        }
      } else if (j.phase === 'leave' && j.car) {
        const r = j.car, v = r.v;
        const d = driveTo(v, r, r.origin.x, r.origin.z, 4, dt, world);
        if (d < 30 || j.t > 30 || Math.hypot(v.x - px, v.z - pz) > 220) this.finish(i);
      } else if (!j.car) this.jobs.splice(i, 1);
    }
  }
}
