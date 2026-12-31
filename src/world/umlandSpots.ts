import type { ChunkData } from './city';
import { filterProps } from './propFilter';
import { inRampZone } from './ramps';
import { hashCoords, makeRng } from './rng';
import { PIER_X, ROAD_OFFSET, WILD_ROAD_SPACING, airportDist, baseDist, biomeWeights, distToCity, highwayDist, isShore, plantDist, roadDistance, terrainHeight } from './terrain';
import { siteDist } from './sites';
import { freightDist } from './freight';

/**
 * Felsformationen der Wüste (Tafelberg, Felsnadeln, Felsbogen): Lage je 372-m-Quadrat per Hash, weitab von Straßen und Bauten.
 * Dazu Bahnen der Schiffe und Tonnen der Fahrrinne. Rein; Darstellung und Hindernisse: `umland.ts` (nachgeladen).
 */
export type RockKind = 'mesa' | 'nadeln' | 'bogen';
export interface RockSpot { x: number; z: number; y: number; r: number; h: number; kind: RockKind; seed: number; ry: number }

let rocks: RockSpot[] | null = null;
export function rockSpots(): RockSpot[] {
  if (rocks) return rocks;
  rocks = [];
  for (let k = 3; k <= 12; k++) for (let m = -6; m <= 2; m++) {
    const seed = hashCoords(k, m, 8123), rng = makeRng(seed);
    if (rng() > 0.45) continue;
    const pick = rng(), kind: RockKind = pick < 0.5 ? 'mesa' : pick < 0.78 ? 'nadeln' : 'bogen';
    const r = kind === 'mesa' ? 22 + rng() * 20 : kind === 'nadeln' ? 13 + rng() * 5 : 15;
    const h = kind === 'mesa' ? 26 + rng() * 26 : kind === 'nadeln' ? 24 + rng() * 14 : 19 + rng() * 5;
    const x = ROAD_OFFSET + (k + 0.5) * WILD_ROAD_SPACING + (rng() - 0.5) * 130, z = ROAD_OFFSET + (m + 0.5) * WILD_ROAD_SPACING + (rng() - 0.5) * 130;
    const room = r * 1.4 + 15;
    if (biomeWeights(x, z).desert < 0.7 || isShore(x, z) || distToCity(x, z) < 160 || roadDistance(x, z) < room || highwayDist(x, z) < room + 20) continue;
    if (baseDist(x, z) < room + 120 || airportDist(x, z) < room + 120 || Math.abs(z + 400) < 130 || plantDist(x, z) < room + 60 || siteDist(x, z) < room + 40 || freightDist(x, z) < room + 10) continue;
    const ring = Array.from({ length: 12 }, (_, i) => [x + Math.cos(i * 0.5236) * r * 1.3, z + Math.sin(i * 0.5236) * r * 1.3] as const);
    if (ring.some(([px, pz]) => inRampZone(px, pz)) || inRampZone(x, z)) continue;
    rocks.push({ x, z, y: Math.min(...ring.map(([px, pz]) => terrainHeight(px, pz))), r, h, kind, seed, ry: rng() * Math.PI });
  }
  return rocks;
}

/** Kakteen, Ruinen, Tankstellen usw. unter den Felsen entfernen. */
export function clearRocks(data: ChunkData, x0: number, z0: number, size: number) {
  const near = rockSpots().filter((r) => r.x > x0 - 70 && r.x < x0 + size + 70 && r.z > z0 - 70 && r.z < z0 + size + 70);
  if (near.length) clearWhere(data, (x, z) => !near.some((r) => Math.hypot(r.x - x, r.z - z) < r.r * 1.35 + 8));
}

export function clearWhere(data: ChunkData, free: (x: number, z: number) => boolean) {
  const ok = (o: { x: number; z: number }) => free(o.x, o.z);
  data.trees = data.trees.filter(ok);
  data.colliders = data.colliders.filter(ok);
  data.buildings = data.buildings.filter(ok);
  data.gables = data.gables.filter(ok);
  data.labels = data.labels.filter(ok);
  data.glows = data.glows.filter(ok);
  data.shops = data.shops.filter(ok);
  filterProps(data, ok);
}

/** Bahn eines Schiffs: Ellipse um (x, z), `v` in m/s, `len` Länge des Rumpfs. */
export interface Lane { x: number; z: number; rx: number; rz: number; v: number; at: number; len: number; kind: 'frachter' | 'segler' | 'kutter' }
export const LANES: readonly Lane[] = [
  { x: 560, z: 2000, rx: 1450, rz: 350, v: 5.5, at: 5.2, len: 118, kind: 'frachter' },
  { x: 680, z: 1480, rx: 150, rz: 70, v: 2.6, at: 1.0, len: 9, kind: 'segler' },
  { x: 1180, z: 1480, rx: 110, rz: 80, v: 2.2, at: 3.4, len: 9, kind: 'segler' },
  { x: 250, z: 1680, rx: 220, rz: 90, v: 2.9, at: 4.6, len: 9, kind: 'segler' },
  { x: 1050, z: 1720, rx: 260, rz: 70, v: 3.4, at: 0.4, len: 16, kind: 'kutter' },
];
/** Lage und Fahrtrichtung (wie `Vehicle.heading`) nach Bahnwinkel. */
export const laneAt = (l: Lane, a: number) => ({ x: l.x + Math.cos(a) * l.rx, z: l.z + Math.sin(a) * l.rz, heading: Math.atan2(-Math.sin(a) * l.rx, Math.cos(a) * l.rz) });
/** Winkel nach `dt` Sekunden bei gleichmäßiger Fahrt. */
export const laneStep = (l: Lane, a: number, dt: number) => (a + (l.v * dt) / Math.hypot(Math.sin(a) * l.rx, Math.cos(a) * l.rz)) % (Math.PI * 2);

/** Fahrrinne vor dem Pier: beim Einlaufen (nach Norden, -z) rot links (-x), grün rechts. */
export const BUOYS = [1235, 1270, 1305, 1340].flatMap((z) => [{ x: PIER_X - 40, z, red: true }, { x: PIER_X + 13, z, red: false }]);
