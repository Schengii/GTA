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

/** Lackfarben auf deutschen Straßen mit ihrem Anteil in Prozent: meist Grau, Schwarz und Weiß, selten Buntes (Bonn). */
const TOWN_COLORS: [number, number][] = [[0xe4e4e0, 20], [0x17191c, 15], [0x2c3034, 11], [0x54595e, 12], [0x8b9197, 12], [0xb4b8bb, 6], [0x1d2f4b, 7], [0x34639a, 4], [0x7d1c20, 3], [0xb02a2b, 3], [0x3b2f28, 2], [0x978b79, 2], [0x2c4636, 1], [0xc4672b, 1], [0xd2aa30, 1]];
const TOWN_SPECS: VehicleSpec[] = [S.hatch, S.hatch, S.hatch, S.hatch, S.hatch, S.hatch, S.wagon, S.wagon, S.wagon, S.wagon, S.wagon, S.sedan, S.sedan, S.sedan, S.suv, S.suv, S.suv, S.suv, S.van, S.van, S.cabrio, S.sport, S.pickup, S.camper];
/** Farbe zu einer Zufallszahl 0..1. */
export function townColor(r: number): number { r *= 100; for (const [c, w] of TOWN_COLORS) if ((r -= w) < 0) return c; return TOWN_COLORS[0][0]; }
/** Wagen eines Stellplatzes in Bonn, höchstens `len` lang. */
export function townLook(seed: number, len = Infinity): { spec: VehicleSpec; color: number } {
  let k = seed; while (TOWN_SPECS[k % TOWN_SPECS.length].length > len && k < seed + TOWN_SPECS.length) k++; const spec = TOWN_SPECS[k % TOWN_SPECS.length];
  return { spec, color: spec.fixedColor ? spec.color : townColor((Math.imul(seed + 1, 0x9e3779b1) >>> 0) / 2 ** 32) };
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
  /** Zählt jede Änderung an den aufgestellten Autos. */
  version = 0;
  /** Steht hier ein richtiges Fahrzeug, oder hat es jemand genommen? Dann zeichnet die Fernansicht (`bonn/parkedFar.ts`) keines. */
  covers(id: string) { return this.slots.has(id) || this.taken.has(id); }

  update(dt: number, px: number, pz: number, world: ChunkManager | null, driving: Vehicle | null) {
    // Berührte Autos aus der Verwaltung entlassen
    for (const [id, sl] of [...this.slots]) {
      const v = sl.vehicle;
      if (v === driving || v.wrecked || v.hp < 99.5 || Math.hypot(v.x - sl.x, v.z - sl.z) > 1.2) { this.release(id); continue; }
      if (Math.hypot(sl.x - px, sl.z - pz) > 190) this.drop(id, sl);
    }
    this.timer -= dt;
    if (this.timer > 0 || !world) return;
    this.timer = 0.5;
    let everyday = 0;
    for (const sl of this.slots.values()) if (!sl.fixed) everyday++;
    const near = world.parkingNear(px, pz, 120); if (near.length > this.max && near[0].id.startsWith('bonn:')) near.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)); // in Bonn gibt es viel mehr Plätze als Autos: die nächsten zuerst
    let fresh = 0;
    for (const sp of near) {
      if (this.covers(sp.id)) continue;
      const far = sp.id.startsWith('bonn:'), d = Math.hypot(sp.x - px, sp.z - pz); // in Bonn steht dort schon die Fernfassung: Der Wechsel fällt auch nah nicht auf
      const fest = sp.spec ?? (sp.model && S[sp.model]);
      if (!fest && everyday >= this.max) { if (!far || fresh > 3) continue; const last = [...this.slots].filter(([, s]) => !s.fixed).reduce((a, b) => (Math.hypot(b[1].x - px, b[1].z - pz) > Math.hypot(a[1].x - px, a[1].z - pz) ? b : a)); if (Math.hypot(last[1].x - px, last[1].z - pz) < d + 8) break; this.drop(...last); everyday--; } // das fernste macht Platz
      if (d < 12 && !far) continue; // nicht direkt vor der Nase einblenden
      const sy = sp.y ?? 0;
      if (this.vehicles.some((o) => Math.hypot(o.x - sp.x, o.z - sp.z) < 3 && Math.abs(o.group.position.y - sy) < 2.5)) continue;
      const look = fest ? { spec: fest, color: fest.color } : far ? townLook(sp.seed, sp.len) : fittingLook(sp.seed, sp.len);
      const v = new Vehicle({ ...look.spec, color: look.color }, sp.x, sp.z, sp.heading);
      if (sp.y !== undefined) { v.group.position.y = sy; v.sync(); }
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.slots.set(sp.id, { id: sp.id, vehicle: v, x: sp.x, z: sp.z, fixed: !!fest });
      if (!fest) everyday++; this.version++; fresh++;
    }
  }

  /** Räumt in Bonn den nächsten Stellplatz im Umkreis `r` für einen anderen Wagen (Panne am Straßenrand); dort steht danach kein abgestelltes Auto mehr. */
  platzFrei(x: number, z: number, r: number, world: ChunkManager): { x: number; z: number; heading: number } | null {
    let best: ReturnType<ChunkManager['parkingNear']>[number] | null = null, bd = r;
    for (const sp of world.parkingNear(x, z, r)) { const d = Math.hypot(sp.x - x, sp.z - z), sl = this.slots.get(sp.id); if (d < bd && sp.id.startsWith('bonn:') && !sp.id.startsWith('bonn:garage') && !sp.spec && !sp.model && !this.taken.has(sp.id) && !this.vehicles.some((o) => o !== sl?.vehicle && Math.hypot(o.x - sp.x, o.z - sp.z) < 5)) { bd = d; best = sp; } }
    if (!best) return null; const sl = this.slots.get(best.id); if (sl) this.drop(best.id, sl); this.taken.add(best.id); this.version++; return { x: best.x, z: best.z, heading: best.heading };
  }

  /** Auf diesem Stellplatz steht kein abgestelltes Auto mehr (Parkschein des Spielers, `bonn/parken.ts`). */
  sperre(id: string) { const sl = this.slots.get(id); if (sl) this.drop(id, sl); this.taken.add(id); this.version++; }

  /** Nimmt ein unberührtes Auto wieder weg. */
  private drop(id: string, sl: Slot) { this.scene.remove(sl.vehicle.group); const k = this.vehicles.indexOf(sl.vehicle); if (k >= 0) this.vehicles.splice(k, 1); this.slots.delete(id); this.version++; }

  private release(id: string) {
    const sl = this.slots.get(id);
    if (!sl) return;
    sl.vehicle.disposable = true; this.version++;
    this.taken.add(id);
    this.slots.delete(id);
  }
}
