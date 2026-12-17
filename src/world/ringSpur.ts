/**
 * Abzweig der Ringbahn in den Hauptbahnhof (rein): Ein Zug verlässt den Ring bei Ringbahn Ost, rampt auf Gleis 2 hinunter,
 * fährt am Boden westwärts in den Hauptbahnhof, hält dort, wendet und fährt über einen zweiten Bogen (Rampe hinauf) wieder auf den Ring.
 * Die Strecke ist ein geschlossener Kurs mit Spitzkehre am Prellbock: Hauptbahnhof → Rampe → Ring (eine Runde, ohne das Stück zwischen
 * Ausfahrt und Einfahrt) → Rampe → Hauptbahnhof. `trains/ringTrain.ts` fährt ihn, `clearRingSpur` räumt die Trasse.
 */
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { filterProps } from './propFilter';
import { inRampZone } from './ramps';
import { HW_Z, roadDistance, terrainHeight } from './terrain';
import { HUB, RAIL_H, RAIL_TOP, RAIL_Z, RAIL2_DZ, STATIONS, stationX } from './rail';
import { PILLAR_EVERY, RING_STEP, pathGrid, gridDistance, ringLine, type Path, type RingPoint, type RingStation } from './ringLine';

/** Schienenoberkante-Höhe der Räder am Boden (wie die S1). */
export const GROUND_Y = RAIL_H + RAIL_TOP;
/** Gleismitte (z) von Gleis 2 und Ende der Bodenstrecke im Osten (letzter Stadtblock, dort beginnt die Rampe). */
export const SPUR_Z = RAIL_Z + RAIL2_DZ, GROUND_EAST = 990;
/** Länge des Ringzuges (Wagen und Lücken) und Abstand der Nase zum Prellbock; die Nase steht am Ende des Kurses. */
export const SPUR_TRAIN = 15 + 14 + 15 + 0.6 * 2;
/** Größte Steigung der Rampen. */
export const SPUR_GRADE = 0.03;
/** Freizuräumender Streifen neben der Gleismitte. */
const CLEAR = 7;

/** Ende des Kurses: Nase des Zuges am Prellbock im Hauptbahnhof (am Westrand des Bahnhofsblocks, Zugmitte auf dem Bahnsteig). */
export const SPUR_END_X = stationX(STATIONS[HUB]) - SPUR_TRAIN / 2;

export interface Spur {
  /** Rampe und Bodenstrecke von der Ausfahrt zum Prellbock, und vom Prellbock zur Einfahrt (je gleichmäßig aufgeteilt). */
  out: Path; in: Path;
  /** Ring-Indizes von Ausfahrt und Einfahrt. */
  kOut: number; kIn: number;
  /** Geschlossener Kurs: Hbf → Einfahrt → Ring → Ausfahrt → Hbf, mit Haltestellen entlang des Kurses (s ab Prellbock). */
  route: Path & { stations: RingStation[] };
  /** Index der Haltestellen im Kurs: Ring Süd, West, Nord, Ost, Hauptbahnhof (zuletzt, vor dem Wenden). */
  hubStation: number;
}

type P2 = { x: number; z: number };
const hermite = (p0: P2, t0: P2, p1: P2, t1: P2, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => {
  const u = i / n, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
  return { x: a * p0.x + b * t0.x + c * p1.x + d * t1.x, z: a * p0.z + b * t0.z + c * p1.z + d * t1.z };
});
const length = (pts: P2[]) => pts.reduce((a, p, i) => (i ? a + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);
/** Gleichmäßig nach Bogenlänge neu aufteilen (Abstand höchstens `step`, offene Linie: Anfang und Ende bleiben). */
function resample(pts: P2[], step: number): P2[] {
  const L = length(pts), n = Math.max(1, Math.round(L / step)), out: P2[] = [pts[0]];
  let seg = 0, acc = 0;
  for (let k = 1; k < n; k++) {
    const s = (k * L) / n;
    while (seg < pts.length - 2 && acc + Math.hypot(pts[seg + 1].x - pts[seg].x, pts[seg + 1].z - pts[seg].z) < s) { acc += Math.hypot(pts[seg + 1].x - pts[seg].x, pts[seg + 1].z - pts[seg].z); seg++; }
    const a = pts[seg], b = pts[seg + 1], len = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = (s - acc) / len;
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Bogen vom Ring (Index k, Fahrtrichtung des Rings) zum Ende der Bodenstrecke, in Fahrtrichtung vom Ring weg (`away`) oder zum Ring hin. */
export function curve(ringPt: RingPoint, away: boolean): { pts: P2[]; len: number } {
  const ge = { x: GROUND_EAST, z: SPUR_Z }, chord = Math.hypot(ringPt.x - ge.x, ringPt.z - ge.z), m = chord * 1.25;
  const dir = { x: Math.sin(ringPt.heading) * m, z: Math.cos(ringPt.heading) * m };
  // am Ring in Ringrichtung; an der Bodenstrecke: weg vom Ring = nach Westen, zum Ring hin = nach Osten
  const g = { x: (away ? -1 : 1) * m, z: 0 };
  const raw = away ? hermite({ x: ringPt.x, z: ringPt.z }, dir, ge, g, 60) : hermite(ge, g, { x: ringPt.x, z: ringPt.z }, dir, 60);
  return { pts: raw, len: length(raw) };
}

/** Kleinster Krümmungsradius (m) einer Linie. */
export function minRadius(pts: P2[]): number {
  let best = Infinity;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z);
    const h1 = Math.atan2(b.x - a.x, b.z - a.z), h2 = Math.atan2(c.x - b.x, c.z - b.z), d = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
    if (d > 1e-4) best = Math.min(best, (ab + bc) / 2 / d);
  }
  return best;
}

let spur: Spur | null = null;
export function ringSpur(): Spur {
  if (spur) return spur;
  const ring = ringLine(), pts = ring.pts, n = pts.length;
  // Ausfahrt: der erste Ringpunkt nach dem Bahnsteig Ost, dessen Bogen sanft genug sinkt; Einfahrt: der erste spätere mit gleicher Eignung
  const ok = (k: number, away: boolean) => {
    const c = curve(pts[k], away), grade = Math.abs(pts[k].y - GROUND_Y) / c.len;
    return grade <= SPUR_GRADE * 0.9 && minRadius(c.pts) >= 80;
  };
  const start = Math.ceil(36 / RING_STEP) + 2;
  let kOut = start; while (kOut < n / 2 && !ok(kOut, true)) kOut++;
  let kIn = kOut + 40; while (kIn < n - 2 && !ok(kIn, false)) kIn++;
  const out = curve(pts[kOut], true), inn = curve(pts[kIn], false);
  // Bodenstrecke zwischen Prellbock und Rampenfuß
  const ground = (a: number, b: number): P2[] => resample([{ x: a, z: SPUR_Z }, { x: b, z: SPUR_Z }], RING_STEP);
  const outLine = [...out.pts, ...ground(GROUND_EAST - 1, SPUR_END_X).slice(1)];
  const inLine = [...ground(SPUR_END_X, GROUND_EAST - 1), ...inn.pts.slice(1)];
  // Höhe: linear von der Ringhöhe am Ring bis GROUND_Y am Rampenfuß, danach eben
  const ys = (line: P2[], ringEnd: 'start' | 'end', yRing: number, rampLen: number): number[] => {
    const total = length(line);
    let acc = 0;
    const raw = line.map((p, i) => {
      if (i) acc += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
      const d = ringEnd === 'start' ? acc : total - acc; // Weg vom Ring
      const u = Math.min(1, d / rampLen);
      return yRing + (GROUND_Y - yRing) * u;
    });
    return raw.map((_, i) => { let s = 0, c = 0; for (let j = -3; j <= 3; j++) { const v = raw[Math.max(0, Math.min(raw.length - 1, i + j))]; s += v; c++; } return Math.max(GROUND_Y, s / c); });
  };
  const toPath = (line: P2[], y: number[]): Path => {
    const r = resample(line, RING_STEP);
    // y je Punkt über die Bogenlänge der Ursprungslinie interpolieren
    const cum: number[] = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
    const total = cum[cum.length - 1], rc: number[] = [0];
    for (let i = 1; i < r.length; i++) rc.push(rc[i - 1] + Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z));
    const scale = total / (rc[rc.length - 1] || 1);
    const yAt = (s: number) => { let j = 0; while (j < cum.length - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1); return y[j] + (y[j + 1] - y[j]) * Math.max(0, Math.min(1, t)); };
    const rp: RingPoint[] = r.map((p, i) => {
      const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)];
      return { x: p.x, z: p.z, y: yAt(rc[i] * scale), heading: Math.atan2(b.x - a.x, b.z - a.z) };
    });
    return { pts: rp, length: (rp.length - 1) * RING_STEP, loop: false };
  };
  const outPath = toPath(outLine, ys(outLine, 'start', pts[kOut].y, out.len));
  const inPath = toPath(inLine, ys(inLine, 'end', pts[kIn].y, inn.len));
  // Geschlossener Kurs: Hbf → Einfahrt → Ring von kIn bis kOut → Ausfahrt → Hbf
  const lap: RingPoint[] = []; for (let k = kIn; k !== kOut; k = (k + 1) % n) lap.push(pts[k]);
  const all: RingPoint[] = [...inPath.pts, ...lap, ...outPath.pts];
  const loopLen = all.reduce((a, p, i) => (i ? a + Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) : 0), 0);
  const cnt = Math.round(loopLen / RING_STEP), step = loopLen / cnt;
  // gleichmäßig auf cnt Punkte (der geschlossene Kurs endet wieder am Prellbock)
  const flat = resample(all.map((p) => ({ x: p.x, z: p.z })), step);
  const cum: number[] = [0]; for (let i = 1; i < all.length; i++) cum.push(cum[i - 1] + Math.hypot(all[i].x - all[i - 1].x, all[i].z - all[i - 1].z));
  const rc: number[] = [0]; for (let i = 1; i < flat.length; i++) rc.push(rc[i - 1] + Math.hypot(flat[i].x - flat[i - 1].x, flat[i].z - flat[i - 1].z));
  const sc = cum[cum.length - 1] / (rc[rc.length - 1] || 1);
  const yAt = (s: number) => { let j = 0; while (j < cum.length - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1); return all[j].y + (all[j + 1].y - all[j].y) * Math.max(0, Math.min(1, t)); };
  const rpts: RingPoint[] = flat.slice(0, cnt).map((p, i) => {
    const a = flat[(i - 1 + cnt) % cnt], b = flat[(i + 1) % cnt];
    return { x: p.x, z: p.z, y: yAt(rc[i] * sc), heading: Math.atan2(b.x - a.x, b.z - a.z) };
  });
  const L = cnt * step;
  const idxNear = (x: number, z: number) => { let best = 0, bd = Infinity; rpts.forEach((p, k) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = k; } }); return best; };
  const inLap = (s: RingStation) => { const p = pts[Math.round(s.s / RING_STEP) % n]; return { ...s, s: idxNear(p.x, p.z) * step }; };
  const lapStations = ring.stations.map((st) => ({ st, k: Math.round(st.s / RING_STEP) % n })).filter(({ k }) => { const d = (k - kIn + n) % n, e = (kOut - kIn + n) % n; return d <= e; })
    .map(({ st }) => inLap(st)).sort((a, b) => a.s - b.s);
  const hub: RingStation = { name: STATIONS[HUB].name, s: L - SPUR_TRAIN / 2, ex: stationX(STATIONS[HUB]), ez: SPUR_Z - 2.5 };
  spur = { out: outPath, in: inPath, kOut, kIn, route: { pts: rpts, length: L, loop: true, stations: [...lapStations, hub] }, hubStation: lapStations.length };
  return spur;
}

let grids: { out: Map<string, number[]>; in: Map<string, number[]> } | null = null;
/** Waagerechter Abstand zur Spur, `Infinity` ab rund 64 m. */
export function spurDistance(x: number, z: number): number {
  const s = ringSpur();
  grids ??= { out: pathGrid(s.out.pts), in: pathGrid(s.in.pts) };
  return Math.min(gridDistance(grids.out, s.out.pts, x, z), gridDistance(grids.in, s.in.pts, x, z));
}

/** Stützen der Rampen (nicht auf Straßen, Autobahn und Rampenbahnen; nur wo die Bahn merklich über dem Gelände liegt). */
export function spurPillars(): { x: number; z: number; ground: number; top: number }[] {
  const s = ringSpur(), out: { x: number; z: number; ground: number; top: number }[] = [];
  for (const path of [s.out, s.in]) path.pts.forEach((p, k) => {
    if (k % PILLAR_EVERY || p.x < GROUND_EAST - 5 || roadDistance(p.x, p.z) <= 8 || Math.abs(p.z - HW_Z) <= 14 || inRampZone(p.x, p.z)) return;
    const g = terrainHeight(p.x, p.z);
    if (p.y - g > 2.5) out.push({ x: p.x, z: p.z, ground: g, top: p.y });
  });
  return out;
}

let spots: ReturnType<typeof spurPillars> | null = null;
/** Umland-Chunk: Streifen unter der Rampe räumen und die Stützen als Hindernisse eintragen. */
export function clearRingSpur(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  if (x1 < GROUND_EAST - 20) return; // innerhalb der Stadt liegt die Bodenstrecke auf Gleis 2 (carveRail)
  const s = ringSpur(), inside = (p: { x: number; z: number }, pad: number) => p.x >= x0 - pad && p.x < x1 + pad && p.z >= z0 - pad && p.z < z1 + pad;
  if (!s.out.pts.some((p) => inside(p, 20)) && !s.in.pts.some((p) => inside(p, 20))) return;
  const free = (x: number, z: number, r = 0) => spurDistance(x, z) > CLEAR + r;
  data.trees = data.trees.filter((t) => free(t.x, t.z));
  data.colliders = data.colliders.filter((c) => free(c.x, c.z));
  data.buildings = data.buildings.filter((b) => free(b.x, b.z, Math.hypot(b.w, b.d) / 2 - 3));
  data.labels = data.labels.filter((l) => free(l.x, l.z));
  filterProps(data, (p) => free(p.x, p.z));
  for (const p of (spots ??= spurPillars())) if (inside(p, 0)) data.colliders.push({ x: p.x, z: p.z, r: 0.8, h: p.top - p.ground, y: p.ground });
}
