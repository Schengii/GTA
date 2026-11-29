import { hashCoords } from './rng';
import { BLOCK, CELL, CHUNK_SIZE, ROAD } from './dims';

/**
 * Gelände und Gebiete (rein, deterministisch).
 * Die Stadt liegt in der Mitte (flach). Außerhalb ihres unregelmäßigen Randes liegen Gebiete in festen Richtungen:
 * Osten Wüste, Süden Strand und Meer, Westen und Norden Hügelland. Die Hauptlinien des Rasters setzen sich
 * als Landstraßen fort (alle WILD_ROAD_EVERY Zellen).
 */
export const SEA_LEVEL = -1.5;
export const WILD_ROAD_EVERY = 6;
export const WILD_ROAD_SPACING = WILD_ROAD_EVERY * CELL;
/** Mitte der Straße innerhalb einer Zelle (siehe city.ts). */
export const ROAD_OFFSET = BLOCK + ROAD / 2;
export const WILD_ROAD_HALF = 4.5;

export type Biome = 'city' | 'beach' | 'sea' | 'desert' | 'hills';

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- Rauschen ----
const rnd = (ix: number, iz: number, seed: number) => (hashCoords(ix, iz, seed) >>> 8) / 16777216;
function vnoise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(rnd(ix, iz, seed), rnd(ix + 1, iz, seed), ux), lerp(rnd(ix, iz + 1, seed), rnd(ix + 1, iz + 1, seed), ux), uz);
}
/** Fraktales Rauschen, Wert etwa in [0, 1]. */
export function fbm(x: number, z: number, seed: number, octaves = 3) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) { sum += vnoise(x * f, z * f, seed + o * 17) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
  return sum / norm;
}

// ---- Stadtrand ----
/** Stadtradius in Chunks je Richtung (unregelmäßig). */
const cityRadius = (a: number) => 5.2 + 1.1 * Math.sin(3 * a + 0.7) + 0.7 * Math.sin(5 * a + 2.1);

/** Gehört der Chunk zur Stadt (Raster mit Häusern) statt zur Wildnis? */
export function isCityChunk(cx: number, cz: number): boolean {
  const x = cx + 0.5, z = cz + 0.5;
  const d = Math.hypot(x, z);
  if (d < 3.2) return true;
  return d < cityRadius(Math.atan2(z, x));
}

/** Abstand in Metern zur nächsten Stadt-Chunkfläche (0 innerhalb der Stadt). */
export function distToCity(x: number, z: number): number {
  const cx0 = Math.floor(x / CHUNK_SIZE), cz0 = Math.floor(z / CHUNK_SIZE);
  if (isCityChunk(cx0, cz0)) return 0;
  let best = Infinity;
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    const cx = cx0 + dx, cz = cz0 + dz;
    if (!isCityChunk(cx, cz)) continue;
    const rx = Math.max(cx * CHUNK_SIZE - x, 0, x - (cx + 1) * CHUNK_SIZE);
    const rz = Math.max(cz * CHUNK_SIZE - z, 0, z - (cz + 1) * CHUNK_SIZE);
    best = Math.min(best, Math.hypot(rx, rz));
  }
  return best === Infinity ? 1e6 : best;
}

// ---- Gebiete ----
export interface Weights { desert: number; sea: number; hills: number }
export function biomeWeights(x: number, z: number): Weights {
  const a = Math.atan2(z, x) + (fbm(x * 0.0008, z * 0.0008, 11, 2) - 0.5) * 1.1;
  const c = (t: number) => Math.max(0, Math.cos(a - t)) ** 3;
  const east = c(0), south = c(Math.PI / 2), hills = c(Math.PI) + c(-Math.PI / 2);
  const sum = east + south + hills || 1;
  return { desert: east / sum, sea: south / sum, hills: hills / sum };
}

/** Abstand zur nächsten Landstraße-Mittellinie (entlang der Achsen). */
export function roadDistance(x: number, z: number): number {
  const m = (v: number) => { const r = (((v - ROAD_OFFSET) % WILD_ROAD_SPACING) + WILD_ROAD_SPACING) % WILD_ROAD_SPACING; return Math.min(r, WILD_ROAD_SPACING - r); };
  return Math.min(m(x), m(z));
}

const hillLow = (x: number, z: number) => 4 + 55 * Math.pow(fbm(x * 0.0014, z * 0.0014, 21, 2), 2.2);
const hillDetail = (x: number, z: number) => (fbm(x * 0.012, z * 0.012, 22, 3) - 0.5) * 16;
const desertLow = (x: number, z: number) => 1 + 7 * fbm(x * 0.0012, z * 0.0012, 32, 2);
const desertDetail = (x: number, z: number) => (fbm(x * 0.012, z * 0.006, 33, 2) - 0.5) * 5;
const seaDepth = (dist: number, x: number, z: number) => Math.max(-14, -0.0105 * dist - 0.00002 * dist * dist + (dist < 160 ? (fbm(x * 0.02, z * 0.02, 41, 2) - 0.5) * 0.9 * smooth(0, 40, dist) : 0));

/** Grundhöhe der Wildnis ohne Landstraßen-Einebnung und ohne Sonderbauten (low = nur langwellig). */
function baseHeights(x: number, z: number, dist: number, w: Weights) {
  const edge = smooth(0, 260, dist);
  const land = (w.hills * hillLow(x, z) + w.desert * desertLow(x, z)) * edge;
  const detail = (w.hills * hillDetail(x, z) + w.desert * desertDetail(x, z)) * edge;
  const sea = w.sea * seaDepth(dist, x, z);
  return { low: land + sea, full: land + detail + sea, edge };
}

/** Geländehöhe (0 in der Stadt). Landstraßen sind eingeebnet, damit sie befahrbar bleiben. */
export function terrainHeight(x: number, z: number): number {
  const dist = distToCity(x, z);
  if (dist === 0) return 0;
  const w = biomeWeights(x, z);
  const b = baseHeights(x, z, dist, w);
  const flat = 1 - smooth(9, 45, roadDistance(x, z));
  return lerp(b.full, b.low, flat);
}

/** Gebiet an einer Position (für Karte, Atmosphäre, Inhalte). */
export function biomeAt(x: number, z: number): Biome {
  const dist = distToCity(x, z);
  if (dist === 0) return 'city';
  const w = biomeWeights(x, z);
  const h = terrainHeight(x, z);
  if (w.sea >= w.hills && w.sea >= w.desert) return h < SEA_LEVEL ? 'sea' : 'beach';
  return w.desert > w.hills ? 'desert' : 'hills';
}

/** Neigung (Steigung) an einer Position. */
export function terrainSlope(x: number, z: number, e = 3): number {
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z), dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

/** Bodenfarbe (RGB 0..1) für Geländenetz und Karte. */
export function terrainColor(x: number, z: number, h: number, slope: number): [number, number, number] {
  const w = biomeWeights(x, z);
  const n = (fbm(x * 0.05, z * 0.05, 51, 2) - 0.5) * 0.12;
  let r = 0, g = 0, b = 0;
  // Hügel: Gras, Fels bei Steilheit/Höhe
  const rock = smooth(0.35, 0.7, slope) + smooth(26, 40, h) * 0.6;
  const grass: [number, number, number] = [0.33 + n, 0.55 + n * 1.2, 0.27 + n];
  const stone: [number, number, number] = [0.5 + n, 0.48 + n, 0.45 + n];
  const hills = grass.map((c, i) => lerp(c, stone[i], Math.min(1, rock)));
  const desert: [number, number, number] = [0.87 + n, 0.72 + n, 0.45 + n];
  // Strand/Meer: Sand, unter Wasser dunkler
  const wet = smooth(0.6, -1.2, h);
  const deep = smooth(SEA_LEVEL, -9, h);
  const sand: [number, number, number] = [lerp(0.86, 0.6, wet) + n, lerp(0.78, 0.55, wet) + n, lerp(0.56, 0.4, wet) + n];
  const sea: [number, number, number] = [lerp(sand[0], 0.16, deep), lerp(sand[1], 0.3, deep), lerp(sand[2], 0.42, deep)];
  r = w.hills * hills[0] + w.desert * desert[0] + w.sea * sea[0];
  g = w.hills * hills[1] + w.desert * desert[1] + w.sea * sea[1];
  b = w.hills * hills[2] + w.desert * desert[2] + w.sea * sea[2];
  return [r, g, b];
}

/** CSS-Farbe für die Karte. */
export function mapColorAt(x: number, z: number): string {
  const h = terrainHeight(x, z);
  const [r, g, b] = terrainColor(x, z, h, 0);
  const k = h < SEA_LEVEL ? [0.25, 0.5, 0.75] : [r * 0.7, g * 0.7, b * 0.7];
  return `rgb(${Math.round(k[0] * 255)},${Math.round(k[1] * 255)},${Math.round(k[2] * 255)})`;
}
