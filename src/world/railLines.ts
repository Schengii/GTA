/**
 * Regionallinien (rein): Hochbahnen, die an den vier Ringbahn-Haltestellen beginnen und zu fernen Zielen führen: Flughafen,
 * Militärbasis, Strand, Flugfeld, Nordberge. Die Strecken sind Kurven (Catmull-Rom durch Stützpunkte), liegen auf Stützen
 * über dem Gelände und teilen sich an Weichen: R1 und R2 laufen vom Ringbahnhof Ost aus nebeneinander und trennen sich
 * hinter dem Kraftwerk. Zug und Bauwerk: `trains/regionTrain.ts` (nachgeladen). Hier stehen Verlauf, Haltestellen und das
 * Freiräumen der Umland-Chunks (wie `clearRingLine`).
 */
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { filterProps } from './propFilter';
import { RAIL_H, TRACK_ZS, addTransferPaths } from './rail';
import { inRampZone } from './ramps';
import { HW_Z, roadDistance, terrainHeight } from './terrain';
import { PLATFORM_HALF, RING_CLEAR, RING_GRADE, RING_HALF, gridDistance, pathAt, pathGrid, ringAt, ringLine, type Path, type RingPoint, type RingStation } from './ringLine';

const STEP = 6, CLEAR = 7, PILLAR_EVERY = 4, HUB_LEAD = 50;
/** Gleisabstand zweier nebeneinander laufender Linien (m). */
export const TRUNK_GAP = 8;
/** Überführung, wo Linien sich kreuzen: Mindesthöhe (m) und zusätzliche Steigung des Anstiegs. */
const FLYOVER = 7, FLYOVER_GRADE = 0.02;
/** Bodenstrecke der Fernlinie im Gleisfeld der Hauptbahn: bis `GROUND_END` (x, erster Wildnis-Chunk) liegt sie auf Gleishöhe, dahinter steigt eine Rampe (RING_GRADE) auf die Hochbahn; eigene Bauteile erst ab `DECK_FROM` (hinter den Gleisen der Stadt). */
export const GROUND_END = 1000, DECK_FROM = 936;

export interface RegionStation extends RingStation { /** Seite des Bahnsteigs: +1 rechts, -1 links der Fahrtrichtung (Richtung wachsendes s) */ side: 1 | -1; /** am Boden im Gleisfeld der Hauptbahn: Bahnsteig und Dach gibt es schon, hier wird nichts gebaut */ ground?: boolean }
export interface RegionLine extends Path {
  code: string; dest: string; color: number; hex: string;
  stations: RegionStation[]; grid: Map<string, number[]>;
  /** Länge (m) der Bodenstrecke am Anfang auf den Gleisen der Hauptbahn, 0 bei Linien ohne Bodenstrecke. */
  groundS: number;
  /** Pfadlänge (m), bis zu der die Linie die gemeinsame Bodenstrecke sperrt (Gleis 3 und die Strecke, auf der sich Linien noch überdecken): Zugmitte dahinter gibt sie frei. */
  lockS: number;
  /** Weichen: Verbindungsstücke zwischen zwei Gleisen (Mitte, Länge, Richtung, Höhe). */
  switches: { a: RingPoint; b: RingPoint }[];
}

interface Stop { name: string; at: [number, number] | 'hub' | 'start'; side: 1 | -1 }
interface Def {
  code: string; dest: string; color: number; hex: string;
  hub: 'Ringbahn Ost' | 'Ringbahn Süd' | 'Ringbahn West' | 'Ringbahn Nord';
  /** Richtung entlang des Rings (+1 = wachsender Ringmeter) und Abstand des Gleises von der Ringachse */
  along: 1 | -1; off: number;
  /** Zubringer: Stützpunkte vom Hauptbahnhof-Ende (Ostbahnhof, Westend) bis vor den Ringbahnhof (absolut), vor dem Ring */
  pre: [number, number][];
  /** Fernlinie ab Hauptbahnhof: Stützpunkte der Bodenstrecke auf einem Gleis der Hauptbahn (vor `pre`, nicht Teil des Stamms) */
  ground?: [number, number][];
  /** Richtung der Bodenstrecke ab dem Hauptbahnhof: +1 nach Osten (Standard), -1 nach Westen. */
  groundDir?: 1 | -1;
  /** Stützpunkte hinter dem Bahnhof (absolut) */
  ctrl: [number, number][];
  stops: Stop[];
  /** Erste n Stützpunkte (mit Bahnhof) von dieser Linie übernehmen und um TRUNK_GAP nach links versetzen */
  trunkOf?: { code: string };
  /** Zubringer-Stamm: Zahl der übernommenen Stützpunkte (sonst Voreinstellung der Stammlinie) und Versatz nach links (sonst `TRUNK_GAP`) */
  trunkN?: number; gap?: number;
}

/** Bodenstrecke auf Gleis 3 ostwärts (R1, R2, R3, R5) und westwärts (R4), jeweils ab dem Hauptbahnhof. */
const GROUND_EAST: [number, number][] = [[-68, TRACK_ZS[2]], [250, TRACK_ZS[2]], [600, TRACK_ZS[2]], [850, TRACK_ZS[2]], [900, TRACK_ZS[2]], [930, TRACK_ZS[2]], [DECK_FROM + 10, TRACK_ZS[2]]];
const GROUND_WEST: [number, number][] = [[-8, TRACK_ZS[2]], [-250, TRACK_ZS[2]], [-600, TRACK_ZS[2]], [-850, TRACK_ZS[2]], [-900, TRACK_ZS[2]], [-930, TRACK_ZS[2]], [-DECK_FROM - 10, TRACK_ZS[2]]];

const DEFS: Def[] = [
  // R1: Fernlinie ab Hauptbahnhof (Gleis 3, Bodenstrecke durch Messe und Ostbahnhof), dann Rampe auf die Hochbahn
  { code: 'R1', dest: 'Flughafen', color: 0xf08a1c, hex: '#f08a1c', hub: 'Ringbahn Ost', along: -1, off: 14,
    ground: GROUND_EAST,
    pre: [[1010, 262], [1130, 274], [1255, 245], [1280, 150]],
    ctrl: [[1330, -130], [1400, -175], [1500, -185], [1700, -235], [1900, -285], [2060, -305], [2110, -306]],
    stops: [{ name: 'Hauptbahnhof', at: [-38, TRACK_ZS[2]], side: 1 }, { name: 'Ring Ost (R1)', at: 'hub', side: 1 }, { name: 'Kraftwerk', at: [1500, -185], side: 1 }, { name: 'Flughafen', at: [2080, -305], side: -1 }] },
  { code: 'R2', dest: 'Militärbasis', color: 0x2f7fd0, hex: '#2f7fd0', hub: 'Ringbahn Ost', along: -1, off: 14, trunkOf: { code: 'R1' }, pre: [], ground: GROUND_EAST,
    ctrl: [[1700, -150], [1950, -30], [2200, -75], [2450, 60], [2650, 175], [2850, 105], [3010, 150], [3035, 152]],
    stops: [{ name: 'Hauptbahnhof', at: [-38, TRACK_ZS[2]], side: 1 }, { name: 'Ring Ost (R2)', at: 'hub', side: -1 }, { name: 'Dünen', at: [2450, 60], side: 1 }, { name: 'Militärbasis', at: [3010, 150], side: 1 }] },
  // R3: ab Ostbahnhof Ost (Stamm von R1, rechts davon) nach Süden zum Strand, dann westwärts über Südstrand zum Ringbahnhof Süd (Endhalt)
  { code: 'R3', dest: 'Strand', color: 0x16b3a6, hex: '#16b3a6', hub: 'Ringbahn Süd', along: 1, off: 14, trunkOf: { code: 'R1' }, trunkN: 2, gap: 16, pre: [], ground: GROUND_EAST,
    ctrl: [[1175, 420], [1165, 650], [1130, 900], [1070, 1030], [960, 1052], [900, 1050], [600, 950], [450, 905], [250, 860], [60, 847], [-45, 847]],
    stops: [{ name: 'Hauptbahnhof', at: [-38, TRACK_ZS[2]], side: 1 }, { name: 'Strand', at: [990, 1052], side: -1 }, { name: 'Südstrand', at: [450, 905], side: 1 }, { name: 'Ring Süd (R3)', at: 'hub', side: -1 }] },
  { code: 'R4', dest: 'Stadtflughafen', color: 0x9a55c8, hex: '#9a55c8', hub: 'Ringbahn West', along: 1, off: 14, ground: GROUND_WEST, groundDir: -1,
    pre: [[-1010, 262], [-1050, 190], [-1015, 110]],
    ctrl: [[-975, -150], [-1010, -260], [-1055, -200], [-1062, -100], [-1062, 0], [-1062, 70]],
    stops: [{ name: 'Hauptbahnhof', at: [-38, TRACK_ZS[2]], side: -1 }, { name: 'Ring West (R4)', at: 'hub', side: -1 }, { name: 'Westhügel', at: [-1010, -260], side: 1 }, { name: 'Stadtflughafen', at: [-1062, 10], side: -1 }] },
  // R5: ab Ostbahnhof Ost (Stamm von R1, rechts der Linien R2 und R3) im weiten Bogen nach Norden, über Aussichtsberg und Nordtal zum Ringbahnhof Nord (Endhalt)
  { code: 'R5', dest: 'Nordberge', color: 0xd04a4a, hex: '#d04a4a', hub: 'Ringbahn Nord', along: -1, off: 14, trunkOf: { code: 'R1' }, trunkN: 7, gap: 32, pre: [], ground: GROUND_EAST,
    ctrl: [[1520, -520], [1480, -1100], [1150, -1650], [750, -1950], [385, -1890], [420, -1700], [430, -1450], [330, -1230], [150, -1110], [50, -1091], [-45, -1091]],
    stops: [{ name: 'Hauptbahnhof', at: [-38, TRACK_ZS[2]], side: 1 }, { name: 'Aussichtsberg', at: [385, -1890], side: -1 }, { name: 'Nordtal', at: [330, -1230], side: 1 }, { name: 'Ring Nord (R5)', at: 'hub', side: -1 }] },
];

/** Gleichmäßige Catmull-Rom-Kurve durch die Punkte, nach Bogenlänge in Schritten von STEP neu aufgeteilt. */
function spline(c: { x: number; z: number }[]): { x: number; z: number }[] {
  const dense: { x: number; z: number }[] = [];
  for (let i = 0; i < c.length - 1; i++) {
    const p0 = c[Math.max(0, i - 1)], p1 = c[i], p2 = c[i + 1], p3 = c[Math.min(c.length - 1, i + 2)];
    const n = Math.max(8, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 3));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
      dense.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  dense.push(c[c.length - 1]);
  const out = [dense[0]];
  let acc = 0, next = STEP;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i], d = Math.hypot(b.x - a.x, b.z - a.z);
    while (acc + d >= next) { const t = (next - acc) / d; out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); next += STEP; }
    acc += d;
  }
  return out;
}

/** Die Punkte `c` um `gap` nach links der Fahrtrichtung versetzt (Normale aus den Nachbarn). */
function shifted(c: [number, number][], gap: number): [number, number][] {
  return c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / d, tz = (b[1] - a[1]) / d;
    return [p[0] - tz * gap, p[1] + tx * gap] as [number, number]; // links der Fahrtrichtung (rechts wäre (tz, -tx))
  });
}

let lines: RegionLine[] | null = null;
const rawCtrl = new Map<string, { ctrl: [number, number][]; trunk: number }>();
/** Pfadlänge (m) des Ringbahnhofs je Linie (Zubringer davor). */
const hubAt = new Map<string, number>();

function buildLine(def: Def): RegionLine {
  const ring = ringLine(), hub = ring.stations.find((s) => s.name === def.hub)!;
  const track = ringAt(hub.s), tan = { x: Math.sin(track.heading) * def.along, z: Math.cos(track.heading) * def.along };
  const d = Math.hypot(track.x, track.z) || 1, out = { x: track.x / d, z: track.z / d };
  const base = { x: track.x + out.x * def.off, z: track.z + out.z * def.off };
  let ctrl: [number, number][];
  if (def.trunkOf) {
    const src = rawCtrl.get(def.trunkOf.code)!;
    ctrl = [...(def.ground ?? []), ...shifted(src.ctrl.slice(0, def.trunkN ?? src.trunk), def.gap ?? TRUNK_GAP), ...def.ctrl];
  } else {
    const own: [number, number][] = [...def.pre, [base.x - tan.x * HUB_LEAD, base.z - tan.z * HUB_LEAD], [base.x + tan.x * HUB_LEAD, base.z + tan.z * HUB_LEAD], ...def.ctrl];
    ctrl = [...(def.ground ?? []), ...own];
    rawCtrl.set(def.code, { ctrl: own, trunk: def.pre.length + 5 });
  }
  const pos = spline(ctrl.map(([x, z]) => ({ x, z }))), n = pos.length, step = STEP;
  const length = (n - 1) * step;
  const at = (k: number) => Math.max(0, Math.min(n - 1, k));
  const W = 8;
  const window = (v: number[], f: (a: number[]) => number) => v.map((_, k) => f(Array.from({ length: W * 2 + 1 }, (_, j) => v[at(k + j - W)])));
  let y = window(pos.map((p) => Math.max(0, terrainHeight(p.x, p.z)) + RING_CLEAR - 1), (a) => Math.max(...a));
  let hubK = 0;
  { let bd = Infinity; pos.forEach((p, k) => { const dd = Math.hypot(p.x - base.x, p.z - base.z); if (dd < bd) { bd = dd; hubK = k; } }); }
  const hubY = track.y;
  for (let k = Math.max(0, hubK - Math.round(20 / step)); k < Math.min(n, hubK + Math.round(120 / step)); k++) y[k] = Math.max(hubY, y[k]); // am Ringbahnhof auf Höhe des Rings
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 1; k < n; k++) y[k] = Math.max(y[k], y[k - 1] - RING_GRADE * step);
    for (let k = n - 1; k > 0; k--) y[k - 1] = Math.max(y[k - 1], y[k] - RING_GRADE * step);
  }
  y = window(y, (a) => a.reduce((s, v) => s + v, 0) / a.length);
  let kg = 0, kd = 0; // Bodenstrecke: Gleishöhe, dann Rampe mit RING_GRADE auf die Höhe der Hochbahn
  if (def.ground) {
    const gd = def.groundDir ?? 1;
    kg = Math.max(1, pos.findIndex((p) => p.x * gd >= GROUND_END));
    for (let k = 0; k < kg; k++) y[k] = RAIL_H;
    for (let k = kg; k < n; k++) y[k] = Math.min(y[k], RAIL_H + (k - kg) * step * RING_GRADE * 0.95);
    kd = Math.max(1, pos.findIndex((p) => p.x * gd >= DECK_FROM));
  }
  const pts: RingPoint[] = pos.map((p, k) => { const q = pos[at(k + 1)], o = pos[at(k - 1)]; return { x: p.x, z: p.z, y: y[k], heading: Math.atan2(q.x - o.x, q.z - o.z) }; });
  const path: Path = { pts, length, loop: false };
  const stations: RegionStation[] = def.stops.map((st) => {
    let best = 0;
    if (st.at === 'hub') best = hubK;
    else if (st.at === 'start') best = 0;
    else { let bd = Infinity; const [sx, sz] = st.at; pts.forEach((p, k) => { const dd = Math.hypot(p.x - sx, p.z - sz); if (dd < bd) { bd = dd; best = k; } }); }
    const s = Math.max(PLATFORM_HALF + 6, Math.min(length - PLATFORM_HALF - 6, best * step)), p = pathAt(path, s);
    const rx = Math.cos(p.heading) * st.side, rz = -Math.sin(p.heading) * st.side; // Seite des Bahnsteigs
    return { name: st.name, s, ex: p.x + rx * (RING_HALF + 5), ez: p.z + rz * (RING_HALF + 5), side: st.side, ground: s < kd * step ? true : undefined };
  });
  hubAt.set(def.code, hubK * step);
  return { ...path, code: def.code, dest: def.dest, color: def.color, hex: def.hex, stations, grid: pathGrid(pts), switches: [], groundS: kd * step, lockS: kd * step + 140 };
}

/** Alle Regionallinien (R1 vor R2: R2 übernimmt den gemeinsamen Anfang von R1). */
export function regionLines(): RegionLine[] {
  if (lines) return lines;
  rawCtrl.clear();
  const built: RegionLine[] = [];
  for (const def of DEFS) built.push(buildLine(def));
  // Weichen: je Ringbahnhof ein Übergang vom Ring auf das Gleis der Linie, dazu die Trennung von R1 und R2
  const ring = ringLine();
  for (const [i, def] of DEFS.entries()) {
    if (def.code === 'R2') continue; // R2 teilt Ringübergang und Stamm mit R1
    const hub = ring.stations.find((s) => s.name === def.hub)!;
    built[i].switches.push({ a: ringAt(hub.s + def.along * (def.trunkOf ? -70 : 70)), b: pathAt(built[i], (hubAt.get(def.code) ?? HUB_LEAD) + (def.trunkOf ? -60 : 100)) }); // R3 und R5 enden am Ringbahnhof: Gleis davor
  }
  // Sperrstrecke: bis wohin überdecken sich Gleise verschiedener Linien (Abstand unter 4,5 m, nur im Anlauf nach der Bodenstrecke)?
  for (const l of built) {
    if (l.groundS <= 0) continue;
    const k0 = Math.round(l.groundS / STEP);
    let last = l.groundS + 110;
    for (let k = k0; k < Math.min(l.pts.length, k0 + 120); k++) {
      for (const o of built) {
        if (o === l || o.groundS <= 0) continue;
        for (let j = Math.max(0, Math.round(o.groundS / STEP)); j < Math.min(o.pts.length, Math.round(o.groundS / STEP) + 120); j++) {
          if (Math.hypot(o.pts[j].x - l.pts[k].x, o.pts[j].z - l.pts[k].z) < 4.5) { last = Math.max(last, k * STEP + 30); break; }
        }
      }
    }
    l.lockS = last;
  }
  // Kreuzungen auf gleicher Höhe vermeiden: wo eine spätere Linie eine frühere quert (Abstand unter 3,2 m), steigt sie dort als Überführung mindestens FLYOVER m über die gekreuzte Linie (Zusatzsteigung `FLYOVER_GRADE`) und fällt wieder ab
  for (const [i, l] of built.entries()) {
    if (l.groundS <= 0) continue;
    const near: number[] = []; let over = 0;
    for (let k = Math.round(l.lockS / STEP) + 20; k < l.pts.length; k++) {
      for (const o of built.slice(0, i)) for (const q of o.pts) {
        if (Math.hypot(q.x - l.pts[k].x, q.z - l.pts[k].z) < 3.2 && Math.abs(q.y - l.pts[k].y) < FLYOVER - 1) { near.push(k); over = Math.max(over, q.y); break; }
      }
    }
    if (!near.length) continue;
    const kc = Math.round((near[0] + near[near.length - 1]) / 2), h = Math.max(FLYOVER, over + FLYOVER - 0.5 - l.pts[kc].y), half = h / FLYOVER_GRADE;
    for (let k = 0; k < l.pts.length; k++) l.pts[k].y += h * Math.max(0, 1 - Math.abs(k - kc) * STEP / half);
  }
  const r1 = built[0], r2 = built[1];
  let split = 0;
  const off = r1.pts.reduce((best, p, k) => Math.hypot(p.x - r2.pts[0].x, p.z - r2.pts[0].z) < Math.hypot(r1.pts[best].x - r2.pts[0].x, r1.pts[best].z - r2.pts[0].z) ? k : best, 0) * STEP; // R2 beginnt auf dem Stamm von R1
  for (let s = 250; s < Math.min(r1.length - off, r2.length); s += STEP) { const a = pathAt(r1, s + off), b = pathAt(r2, s); if (Math.hypot(a.x - b.x, a.z - b.z) > 14) { split = s; break; } }
  if (split) { r1.switches.push({ a: pathAt(r1, split - 40 + off), b: pathAt(r2, split + 10) }); r2.switches.push({ a: pathAt(r1, split - 40 + off), b: pathAt(r2, split + 10) }); }
  return (lines = built);
}

/** Abstand zur nächsten Linie, `Infinity` ab rund 64 m. */
export function regionDistance(x: number, z: number): number {
  let best = Infinity;
  for (const l of regionLines()) best = Math.min(best, gridDistance(l.grid, l.pts, x, z));
  return best;
}

/** Stützen einer Linie (nicht auf Straßen, Autobahn, Rampen), `k` = Index des Pfadpunkts. */
export function linePillars(l: RegionLine): { x: number; z: number; ground: number; top: number; k: number }[] {
  const out: { x: number; z: number; ground: number; top: number; k: number }[] = [];
  l.pts.forEach((p, k) => {
    if (k * STEP >= l.groundS && k % PILLAR_EVERY === 0 && roadDistance(p.x, p.z) > 8 && Math.abs(p.z - HW_Z) > 14 && !inRampZone(p.x, p.z)) out.push({ x: p.x, z: p.z, ground: terrainHeight(p.x, p.z), top: p.y, k });
  });
  return out;
}
/** Stützen aller Linien. */
export const regionPillars = () => regionLines().flatMap(linePillars);

let spots: ReturnType<typeof regionPillars> | null = null;
/** Umland-Chunk: Streifen unter den Linien räumen und Stützen und Aufgänge als Hindernisse eintragen. */
export function clearRegionLines(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  const inside = (p: { x: number; z: number }, pad: number) => p.x >= x0 - pad && p.x < x1 + pad && p.z >= z0 - pad && p.z < z1 + pad;
  const ls = regionLines().filter((l) => l.pts.some((p) => inside(p, 20)));
  if (!ls.length) return;
  const free = (x: number, z: number, r = 0) => regionDistance(x, z) > CLEAR + r;
  data.trees = data.trees.filter((t) => free(t.x, t.z));
  data.colliders = data.colliders.filter((c) => free(c.x, c.z));
  data.buildings = data.buildings.filter((b) => free(b.x, b.z, Math.hypot(b.w, b.d) / 2 - 3));
  data.labels = data.labels.filter((l) => free(l.x, l.z));
  // niedrige Kleinteile (Planken, Beläge) dürfen unter der Hochbahn bleiben, nur nicht an einer Stütze oder einem Aufgang
  const here = (spots ??= regionPillars()).filter((q) => inside(q, 4));
  const stops = ls.flatMap((l) => l.stations).filter((q) => inside({ x: q.ex, z: q.ez }, 4));
  filterProps(data, (p) => free(p.x, p.z) || (p.h < 1.2 && !here.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.5) && !stops.some((q) => Math.hypot(q.ex - p.x, q.ez - p.z) < 3)));
  addTransferPaths(data, x0, z0, x1, z1, terrainHeight);
  for (const l of ls) for (const s of l.stations) if (!s.ground && inside({ x: s.ex, z: s.ez }, 0)) data.colliders.push({ x: s.ex, z: s.ez, r: 1.7, h: 10, y: terrainHeight(s.ex, s.ez) });
  for (const s of (spots ??= regionPillars())) if (inside(s, 0)) data.colliders.push({ x: s.x, z: s.z, r: 0.8, h: s.top - s.ground, y: s.ground });
}
