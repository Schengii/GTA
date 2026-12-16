/**
 * Ringbahn (rein): Hochbahn rund um die Stadt. Der Verlauf folgt dem unregelmäßigen Stadtrand mit etwas Abstand, die
 * Trasse liegt auf Stützen über dem Gelände, so stören Straßen, Autobahn und Strandweg nicht. Zug und Bauwerk stehen in
 * `trains/ringTrain.ts` (nachgeladen); `clearRingLine` räumt in den Umland-Chunks Platz und setzt die Stützen-Hindernisse.
 */
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { filterProps } from './propFilter';
import { inRampZone } from './ramps';
import { HW_Z, isCityChunk, roadDistance, terrainHeight } from './terrain';

/** Abstand zum Stadtrand, lichte Höhe über Grund, größte Steigung und Abstand der Stützpunkte bzw. Stützen. */
export const RING_MARGIN = 45, RING_CLEAR = 8, RING_GRADE = 0.03, RING_STEP = 6, PILLAR_EVERY = 4;
/** Halbe Deckbreite, halbe Länge der Bahnsteige. */
export const RING_HALF = 2.4, PLATFORM_HALF = 24;
/** Freizuräumender Streifen neben der Gleismitte. */
const CLEAR = 7;

export interface RingPoint { x: number; z: number; y: number; /** Fahrtrichtung wie `Vehicle.heading` */ heading: number }
export interface RingStation { name: string; /** Streckenmeter der Bahnsteigmitte */ s: number; /** Aufgang am Boden, auf der Stadtseite */ ex: number; ez: number }

/** Streckenpfad: Ring (`loop`) oder offene Strecke. */
export interface Path { pts: RingPoint[]; length: number; loop: boolean }
interface Line extends Path { stations: RingStation[]; grid: Map<string, number[]> }
let line: Line | null = null;

const ANGLES = 180, WINDOW = 6;
/** Weitester Punkt der Stadt je Richtung, mit Nachbarn geweitet und geglättet: der Ring bleibt sicher außerhalb. */
function radii() {
  const far = Array.from({ length: ANGLES }, (_, i) => {
    let last = 0;
    for (const off of [-0.4, 0, 0.4]) { // zwischen den Stichproben liegende Chunk-Ecken mitnehmen
      const a = ((i + off) / ANGLES) * Math.PI * 2;
      for (let d = 0; d < 2000; d += 8) if (isCityChunk(Math.floor((Math.cos(a) * d) / CHUNK_SIZE), Math.floor((Math.sin(a) * d) / CHUNK_SIZE))) last = Math.max(last, d);
    }
    return last;
  });
  const at = (v: number[], i: number) => v[((i % ANGLES) + ANGLES) % ANGLES];
  const spread = far.map((_, i) => Math.max(...Array.from({ length: WINDOW * 2 + 1 }, (_, k) => at(far, i + k - WINDOW))));
  return spread.map((_, i) => Array.from({ length: WINDOW * 2 + 1 }, (_, k) => at(spread, i + k - WINDOW)).reduce((a, b) => a + b, 0) / (WINDOW * 2 + 1) + RING_MARGIN);
}

function build(): Line {
  const r = radii();
  const raw = r.map((d, i) => { const a = (i / ANGLES) * Math.PI * 2; return { x: Math.cos(a) * d, z: Math.sin(a) * d }; });
  // nach Bogenlänge neu aufteilen
  const seg = raw.map((p, i) => Math.hypot(raw[(i + 1) % ANGLES].x - p.x, raw[(i + 1) % ANGLES].z - p.z));
  const length = seg.reduce((a, b) => a + b, 0), n = Math.round(length / RING_STEP), step = length / n;
  const pos: { x: number; z: number }[] = [];
  for (let k = 0, i = 0, acc = 0; k < n; k++) {
    const s = k * step;
    while (acc + seg[i] < s) acc += seg[i++];
    const t = (s - acc) / seg[i], p = raw[i], q = raw[(i + 1) % ANGLES];
    pos.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
  }
  const wrap = (k: number) => ((k % n) + n) % n;
  const W = 8;
  const window = (v: number[], f: (a: number[]) => number) => v.map((_, k) => f(Array.from({ length: W * 2 + 1 }, (_, j) => v[wrap(k + j - W)])));
  let y = window(pos.map((p) => Math.max(0, terrainHeight(p.x, p.z)) + RING_CLEAR), (a) => Math.max(...a));
  for (let pass = 0; pass < 2; pass++) { // Steigung begrenzen (nur anheben), in beide Richtungen
    for (let k = 1; k < n * 2; k++) y[wrap(k)] = Math.max(y[wrap(k)], y[wrap(k - 1)] - RING_GRADE * step);
    for (let k = n * 2; k > 0; k--) y[wrap(k - 1)] = Math.max(y[wrap(k - 1)], y[wrap(k)] - RING_GRADE * step);
  }
  y = window(y, (a) => a.reduce((s, v) => s + v, 0) / a.length);
  const pts = pos.map((p, k) => { const q = pos[wrap(k + 1)], o = pos[wrap(k - 1)]; return { x: p.x, z: p.z, y: y[k], heading: Math.atan2(q.x - o.x, q.z - o.z) }; });
  const grid = new Map<string, number[]>();
  pts.forEach((p, k) => { const key = `${Math.floor(p.x / 64)},${Math.floor(p.z / 64)}`; (grid.get(key) ?? grid.set(key, []).get(key)!).push(k); });
  const stations = ([['Ringbahn Ost', 0], ['Ringbahn Süd', Math.PI / 2], ['Ringbahn West', Math.PI], ['Ringbahn Nord', -Math.PI / 2]] as const).map(([name, a]) => {
    let best = 0, bd = Infinity;
    pts.forEach((p, k) => { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(p.z, p.x) - a), Math.cos(Math.atan2(p.z, p.x) - a))); if (d < bd) { bd = d; best = k; } });
    const p = pts[best], d = Math.hypot(p.x, p.z);
    return { name, s: best * step, ex: p.x - (p.x / d) * (RING_HALF + 5), ez: p.z - (p.z / d) * (RING_HALF + 5) };
  });
  return { pts, length, stations, grid, loop: true };
}

export const ringLine = () => (line ??= build());

/** Punkt auf einem Pfad beim Streckenmeter `s` (Ring läuft rund, offene Strecken enden an den Enden). */
export function pathAt(path: Path, s: number): RingPoint {
  const { pts, length, loop } = path, n = pts.length;
  const f = loop ? ((((s % length) + length) % length) / length) * n : (Math.max(0, Math.min(length, s)) / length) * (n - 1);
  const i = loop ? Math.floor(f) % n : Math.min(n - 2, Math.floor(f)), tt = loop ? f - Math.floor(f) : f - i;
  const p = pts[i], q = pts[loop ? (i + 1) % n : i + 1];
  const dh = Math.atan2(Math.sin(q.heading - p.heading), Math.cos(q.heading - p.heading));
  return { x: p.x + (q.x - p.x) * tt, z: p.z + (q.z - p.z) * tt, y: p.y + (q.y - p.y) * tt, heading: p.heading + dh * tt };
}
/** Punkt auf der Ringstrecke beim Streckenmeter `s`. */
export const ringAt = (s: number): RingPoint => pathAt(ringLine(), s);

/** Raster der Pfadpunkte (64-m-Zellen) für Abstandsabfragen. */
export function pathGrid(pts: readonly RingPoint[]) {
  const grid = new Map<string, number[]>();
  pts.forEach((p, k) => { const key = `${Math.floor(p.x / 64)},${Math.floor(p.z / 64)}`; (grid.get(key) ?? grid.set(key, []).get(key)!).push(k); });
  return grid;
}
/** Waagerechter Abstand zu einem Pfad mit Raster, `Infinity` ab rund 64 m. */
export function gridDistance(grid: Map<string, number[]>, pts: readonly RingPoint[], x: number, z: number): number {
  const cx = Math.floor(x / 64), cz = Math.floor(z / 64);
  let best = Infinity;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const k of grid.get(`${cx + dx},${cz + dz}`) ?? []) best = Math.min(best, Math.hypot(pts[k].x - x, pts[k].z - z));
  return best;
}

/** Waagerechter Abstand zur Gleismitte, `Infinity` ab rund 64 m. */
export function ringDistance(x: number, z: number): number {
  const { grid, pts } = ringLine(), cx = Math.floor(x / 64), cz = Math.floor(z / 64);
  let best = Infinity;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const k of grid.get(`${cx + dx},${cz + dz}`) ?? []) best = Math.min(best, Math.hypot(pts[k].x - x, pts[k].z - z));
  return best;
}

/** Steht hier eine Stütze? Nicht auf Landstraßen, Autobahn und Rampenbahnen, dort trägt die nächste. */
export function pillarSpots(): { x: number; z: number; ground: number; top: number }[] {
  return ringLine().pts.filter((p, k) => k % PILLAR_EVERY === 0 && roadDistance(p.x, p.z) > 8 && Math.abs(p.z - HW_Z) > 14 && !inRampZone(p.x, p.z))
    .map((p) => ({ x: p.x, z: p.z, ground: terrainHeight(p.x, p.z), top: p.y }));
}

let spots: ReturnType<typeof pillarSpots> | null = null;
/** Umland-Chunk: Streifen unter der Bahn räumen (Bäume, Felsen, Häuser) und die Stützen als Hindernisse eintragen. */
export function clearRingLine(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  const inside = (p: { x: number; z: number }, pad: number) => p.x >= x0 - pad && p.x < x1 + pad && p.z >= z0 - pad && p.z < z1 + pad;
  if (!ringLine().pts.some((p) => inside(p, 20))) return;
  const free = (x: number, z: number, r = 0) => ringDistance(x, z) > CLEAR + r;
  data.trees = data.trees.filter((t) => free(t.x, t.z));
  data.colliders = data.colliders.filter((c) => free(c.x, c.z));
  data.buildings = data.buildings.filter((b) => free(b.x, b.z, Math.hypot(b.w, b.d) / 2 - 3));
  data.labels = data.labels.filter((l) => free(l.x, l.z));
  filterProps(data, (p) => free(p.x, p.z));
  for (const s of ringLine().stations) if (inside({ x: s.ex, z: s.ez }, 0)) data.colliders.push({ x: s.ex, z: s.ez, r: 1.7, h: 10, y: terrainHeight(s.ex, s.ez) });
  for (const s of (spots ??= pillarSpots())) if (inside(s, 0)) data.colliders.push({ x: s.x, z: s.z, r: 0.8, h: s.top - s.ground, y: s.ground });
}
