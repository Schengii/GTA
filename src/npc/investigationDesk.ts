import type * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import type { Investigation, Investigations, WitnessDesk } from './investigation';
import type { PoliceManager } from './police';
import type { Casualty } from './firstAid';
import { retryLoad } from '../faultGuard';
import { loadGear } from '../traffic/gearModels';

/**
 * Tatortarbeit (`investigation.ts`) und Aufbau der Straßensperren (`roadblockDecor.ts`) werden nach dem Start nachgeladen.
 * Bis dahin nimmt `report` nichts an und es entstehen keine Sperren.
 */
let Cls: typeof Investigations | null = null;
export let decor: typeof import('./roadblockDecor') | null = null;
export const investigationReady = retryLoad(() => Promise.all([import('./investigation'), import('./roadblockDecor'), loadGear()]))
  .then(([m, d]) => { Cls = m.Investigations; decor = d; return m.cordonReady; }).catch(() => {});

/** Laufende Einsätze und Anschlüsse nach außen; die Arbeit macht `Investigations`. */
export class InvestigationDesk {
  readonly list: Investigation[] = [];
  /** Zeugen am Ort (von `main.ts` gesetzt: die Passanten). */
  witnesses: WitnessDesk<any> | null = null;
  /** Verletzte im Umkreis, um die sich noch kein Sanitäter kümmert (von `main.ts` gesetzt): Die Beamten leisten Erste Hilfe. */
  casualties: ((x: number, z: number, r: number) => Casualty[]) | null = null;
  /** Ist dort schon ein anderer Einsatz mit Polizei (Wrack-Einsatz)? Dann schickt `report` keine zweite Streife. */
  covered: ((x: number, z: number) => boolean) | null = null;
  private made: Investigations | null = null;
  constructor(private police: PoliceManager, private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  private get work() { return this.made ??= Cls && new Cls(this, this.police, this.scene, this.vehicles); }
  get active() { return this.list.length; }
  hasCar(v: Vehicle) { return this.list.some((n) => n.cop.vehicle === v); }
  release(v: Vehicle): boolean { return this.work?.release(v) ?? false; }
  report(x: number, z: number, accident = false): boolean { return this.work?.report(x, z, accident) ?? false; }
  update(dt: number, px: number, pz: number, world: ChunkManager | null) { this.work?.update(dt, px, pz, world); }
  clear() { this.work?.clear(); }
}
