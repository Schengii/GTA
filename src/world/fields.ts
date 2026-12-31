import { FIELD_GAPS } from './sites';
import { FIELD, HW_Z, ROAD_OFFSET, WILD_ROAD_SPACING } from './terrain';

/**
 * Äcker und Wiesen im Hügelland: Die Quadrate zwischen den Landstraßen (372 m) sind teils in 4 × 3 Parzellen geteilt.
 * Rein aus den Koordinaten bestimmt, mit kleinen ganzen Zahlen, damit der Geländeshader (`patchTerrainMaterial`) dasselbe rechnet.
 * Ob dort wirklich Hügelland ist (Gras, kein Wasser), prüft der Aufrufer.
 */
export const PARCEL_X = 93, PARCEL_Z = 124;
/** Abstand der Äcker zu Landstraßen und zur Autobahnmitte (m). */
export const FIELD_ROAD_GAP = 13, FIELD_HW_GAP = 22;
export type Crop = 'wheat' | 'plough' | 'green' | 'rape' | 'meadow';
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function cropOf(sx: number, sz: number, px: number, pz: number): Crop | null {
  const farm = mod(mod(sx, 97) * 37 + mod(sz, 97) * 59 + 23, 97);
  if (farm >= 46) return null;
  const h = mod(farm * 13 + px * 29 + pz * 47, 97);
  return h < 20 ? 'wheat' : h < 36 ? 'plough' : h < 52 ? 'green' : h < 62 ? 'rape' : h < 80 ? 'meadow' : null;
}

/** Frucht und Abstand zum Parzellenrand an (x, z), oder null (kein Acker). */
export function fieldAt(x: number, z: number): { crop: Crop; edge: number } | null {
  if (x > FIELD.x0 - 15 && x < FIELD.x1 + 15 && z > FIELD.z0 - 15 && z < FIELD.z1 + 15) return null; // Stadtflughafen
  const S = WILD_ROAD_SPACING, sx = Math.floor((x - ROAD_OFFSET) / S), sz = Math.floor((z - ROAD_OFFSET) / S);
  const lx = x - ROAD_OFFSET - sx * S, lz = z - ROAD_OFFSET - sz * S, px = Math.floor(lx / PARCEL_X), pz = Math.floor(lz / PARCEL_Z);
  const crop = cropOf(sx, sz, px, pz);
  if (!crop) return null;
  const ux = lx - px * PARCEL_X, uz = lz - pz * PARCEL_Z;
  const edge = Math.min(ux, PARCEL_X - ux, uz, PARCEL_Z - uz, Math.min(lx, S - lx, lz, S - lz) - FIELD_ROAD_GAP, Math.abs(z - HW_Z) - FIELD_HW_GAP, ...FIELD_GAPS.map((g) => Math.max(Math.abs(x - g.x) - g.hx, Math.abs(z - g.z) - g.hz)));
  return edge > 0 ? { crop, edge } : null;
}
