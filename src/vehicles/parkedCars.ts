import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from './vehicle';
import type { ChunkManager } from '../world/chunkManager';

const S = VEHICLE_SPECS;
const COLORS = [0x2f6fb5, 0x3c8d4f, 0xe2b93b, 0xcfcfcf, 0x222222, 0x8a4fb0, 0xc9302c, 0x6e7a85, 0xe07a2f, 0x8a6a3c];
/** Abgestellte Autos: Alltagsmodelle, selten ein Sportwagen. */
const SPECS: VehicleSpec[] = [S.sedan, S.sedan, S.hatch, S.hatch, S.wagon, S.suv, S.pickup, S.van, S.hatch, S.sport, S.cabrio, S.muscle, S.camper];

/** Modell und Farbe eines Stellplatzes aus seinem Zufallswert (stabil, damit dasselbe Auto wieder dort steht). */
export function parkedLook(seed: number): { spec: VehicleSpec; color: number } {
  const base = SPECS[seed % SPECS.length];
  return { spec: base, color: base.fixedColor ? base.color : COLORS[Math.floor(seed / 7) % COLORS.length] };
}

/** Wie `parkedLook`, aber höchstens `len` lang: sonst das nächste passende Auto. */
export function fittingLook(seed: number, len = Infinity) {
  let look = parkedLook(seed);
  for (let k = 1; look.spec.length > len && k < SPECS.length; k++) look = parkedLook(seed + k);
  return look;
}

interface Slot { id: string; vehicle: Vehicle; x: number; z: number; /** fester Stellplatz (Taxistand, Bussteig, Wache): zählt nicht zur Obergrenze */ fixed: boolean }

/**
 * Unbenutzte, abgestellte Autos auf Parkplätzen und in Parkhäusern. Sie entstehen in der Nähe des Spielers,
 * verschwinden in der Ferne, solange niemand sie angefasst hat, und kehren nicht zurück, wenn jemand sie genommen
 * oder beschädigt hat (dann gehören sie zur normalen Fahrzeugliste).
 */
export class ParkedCars {
  private slots = new Map<string, Slot>();
  private taken = new Set<string>();
  private timer = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private max = 22) {}

  get count() { return this.slots.size; }

  update(dt: number, px: number, pz: number, world: ChunkManager | null, driving: Vehicle | null) {
    // Berührte Autos aus der Verwaltung entlassen
    for (const [id, sl] of [...this.slots]) {
      const v = sl.vehicle;
      if (v === driving || v.wrecked || v.hp < 99.5 || Math.hypot(v.x - sl.x, v.z - sl.z) > 1.2) { this.release(id); continue; }
      if (Math.hypot(sl.x - px, sl.z - pz) > 190) { this.scene.remove(v.group); const k = this.vehicles.indexOf(v); if (k >= 0) this.vehicles.splice(k, 1); this.slots.delete(id); }
    }
    this.timer -= dt;
    if (this.timer > 0 || !world) return;
    this.timer = 0.5;
    let everyday = 0;
    for (const sl of this.slots.values()) if (!sl.fixed) everyday++;
    for (const sp of world.parkingNear(px, pz, 120)) {
      if (!sp.model && everyday >= this.max) continue;
      if (this.slots.has(sp.id) || this.taken.has(sp.id)) continue;
      if (Math.hypot(sp.x - px, sp.z - pz) < 12) continue; // nicht direkt vor der Nase einblenden
      const sy = sp.y ?? 0;
      if (this.vehicles.some((o) => Math.hypot(o.x - sp.x, o.z - sp.z) < 3 && Math.abs(o.group.position.y - sy) < 2.5)) continue;
      const look = sp.model ? { spec: S[sp.model], color: S[sp.model].color } : fittingLook(sp.seed, sp.len);
      const v = new Vehicle({ ...look.spec, color: look.color }, sp.x, sp.z, sp.heading);
      if (sy > 0) { v.group.position.y = sy; v.sync(); }
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.slots.set(sp.id, { id: sp.id, vehicle: v, x: sp.x, z: sp.z, fixed: !!sp.model });
      if (!sp.model) everyday++;
    }
  }

  private release(id: string) {
    const sl = this.slots.get(id);
    if (!sl) return;
    sl.vehicle.disposable = true;
    this.taken.add(id);
    this.slots.delete(id);
  }
}
