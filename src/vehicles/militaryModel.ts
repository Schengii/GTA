import { type Geo, merge, paint } from '../render/vcGeo';
import { carModel } from './carData';

/**
 * Militärjeep (offen, mit Überrollbügel, Fahrer sichtbar), Radpanzer (8×8, Keilwanne, Waffenstation) und Truppentransporter
 * (6×6 mit Plane) aus Blender (`scripts/blender/militaer.py`). Wie beim Panzer sind die Vertexfarben Faktoren auf die
 * Lackfarbe (Weiß = Lack). Nase nach +z, Ursprung am Boden. Die Geometrien werden je Modell zwischengespeichert
 * (geteilt, nie einzeln freigeben).
 */
export type MilitaryKind = 'jeep' | 'apc' | 'truck';
export interface MilitaryGeo {
  body: Geo; /** Durchsichtige Scheiben (Jeep, Lastwagen). */ glass: Geo | null;
  wheelScale: number; axles: number[]; /** Anzahl gelenkter Achsen (von vorn). */ steered: number; track: number;
  head: { x: number; y: number; z: number }; tail: { x: number; y: number; z: number };
  /** Kennzeichen vorn: Höhe und Abstand vor der Fahrzeugfront. */ plateY: number; plateF: number;
  /** Fahrersitz (nur Fahrzeuge mit Einblick). */ seat: { x: number; y: number; z: number; s: number } | null;
}

/** Maße wie im Blender-Skript: Achsen, Lampen, Kennzeichen, Sitz. */
function layout(kind: MilitaryKind, L: number, W: number): Omit<MilitaryGeo, 'body' | 'glass'> {
  const hl = L / 2, hw = W / 2;
  if (kind === 'jeep') return { wheelScale: 1.15, axles: [hl - 0.85, -hl + 0.85], steered: 1, track: hw - 0.14, head: { x: hw * 0.5, y: 0.9, z: hl - 0.06 }, tail: { x: hw - 0.3, y: 0.86, z: -hl + 0.12 }, plateY: 0.56, plateF: 0.12, seat: { x: 0.4, y: 0.88, z: -0.3, s: 0.9 } };
  if (kind === 'apc') return { wheelScale: 1.45, axles: [hl - 0.95, hl - 2.2, -hl + 2.25, -hl + 1.0], steered: 2, track: hw - 0.18, head: { x: hw * 0.62, y: 1.2, z: hl + 0.0 }, tail: { x: hw - 0.2, y: 1.26, z: -hl + 0.06 }, plateY: 0.86, plateF: -0.2, seat: null };
  return { wheelScale: 1.35, axles: [hl - 1.3, -hl + 2.7, -hl + 1.3], steered: 1, track: hw - 0.12, head: { x: hw * 0.78, y: 1.2, z: hl }, tail: { x: hw - 0.35, y: 0.9, z: -hl + 0.09 }, plateY: 0.72, plateF: 0.12, seat: { x: 0.52, y: 1.48, z: 1.38, s: 1 } };
}

const cache = new Map<string, MilitaryGeo>();
export function militaryGeometry(kind: MilitaryKind, L: number, W: number): MilitaryGeo {
  const key = `${kind}|${L}|${W}`;
  let hit = cache.get(key);
  if (!hit) {
    const parts = carModel(`Mil-${kind}`)!.parts, of = (glass: boolean) => parts.filter((p) => (p.mat === 'glass') === glass).map((p) => paint(p.g.clone(), glass ? 0xffffff : p.mat as unknown as number));
    const panes = of(true);
    cache.set(key, hit = { ...layout(kind, L, W), body: merge(of(false)), glass: panes.length ? merge(panes) : null });
  }
  return hit;
}
