/**
 * Navi im Umland (rein): Weg entlang der Landstraßen (Raster alle `WILD_ROAD_SPACING` m) und der Autobahn. Start und Ziel werden
 * auf die nächste Straße gelegt, dazwischen sucht ein kleiner Dijkstra den kürzesten Weg über die Kreuzungen. Abschnitte, die
 * durch eine Vollsperrung (`wildClosure.ts`) führen, kosten Umweg-Strafe: gibt es einen anderen Weg, nimmt die Route ihn.
 */
import { HW_LEN, HW_Z, ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';
import { inStretch, type Stretch } from '../traffic/wildClosure';

export interface Pt { x: number; z: number }
const SP = WILD_ROAD_SPACING;
/** Strafe (m) für einen gesperrten Abschnitt: Umwege bis zu dieser Länge sind besser, als durch die Sperre zu fahren. */
export const CLOSED_PENALTY = 20_000;
/** Größte Ausdehnung des Suchgitters (Linien je Richtung); darüber gilt die Luftlinie. */
export const MAX_LINES = 36;

const lineIndex = (v: number) => Math.round((v - ROAD_OFFSET) / SP);
const lineCoord = (k: number) => ROAD_OFFSET + k * SP;

/** Nächste Straße: `ns` = Nord-Süd-Straße bei x = `line`, sonst Ost-West-Straße (auch die Autobahn) bei z = `line`. */
export function snapRoad(p: Pt): { p: Pt; ns: boolean; line: number } {
  const lx = lineCoord(lineIndex(p.x)), lz = lineCoord(lineIndex(p.z));
  let best = { p: { x: lx, z: p.z }, ns: true, line: lx, d: Math.abs(p.x - lx) };
  if (Math.abs(p.z - lz) < best.d) best = { p: { x: p.x, z: lz }, ns: false, line: lz, d: Math.abs(p.z - lz) };
  if (Math.abs(p.x) < HW_LEN && Math.abs(p.z - HW_Z) < best.d) best = { p: { x: p.x, z: HW_Z }, ns: false, line: HW_Z, d: Math.abs(p.z - HW_Z) };
  return { p: best.p, ns: best.ns, line: best.line };
}

function blocked(a: Pt, b: Pt, stretches: readonly Stretch[]): boolean {
  if (!stretches.length) return false;
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 20));
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
    if (stretches.some((s) => inStretch(s, x, z))) return true;
  }
  return false;
}

/** Straßenweg von `from` nach `to` (beide im Umland); die Punkte sind Start, Kreuzungen und Ziel. */
export function wildRoute(from: Pt, to: Pt, stretches: readonly Stretch[] = []): Pt[] {
  const a = snapRoad(from), b = snapRoad(to);
  const k0 = Math.min(lineIndex(a.p.x), lineIndex(b.p.x), lineIndex(a.p.z), lineIndex(b.p.z)) - 2;
  const k1 = Math.max(lineIndex(a.p.x), lineIndex(b.p.x), lineIndex(a.p.z), lineIndex(b.p.z)) + 2;
  if (k1 - k0 > MAX_LINES) return [from, to];
  const nsX: number[] = [], ewZ: number[] = [HW_Z];
  for (let k = k0; k <= k1; k++) { nsX.push(lineCoord(k)); ewZ.push(lineCoord(k)); }
  // Punkte je Straße: Kreuzungen plus Start- und Zielpunkt
  const id = new Map<string, number>(), pts: Pt[] = [];
  const node = (p: Pt) => { const key = `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`; let i = id.get(key); if (i === undefined) { i = pts.length; id.set(key, i); pts.push(p); } return i; };
  const onNs = new Map<number, Pt[]>(), onEw = new Map<number, Pt[]>();
  for (const x of nsX) onNs.set(x, ewZ.filter((z) => z !== HW_Z || Math.abs(x) < HW_LEN).map((z) => ({ x, z })));
  for (const z of ewZ) onEw.set(z, nsX.filter((x) => z !== HW_Z || Math.abs(x) < HW_LEN).map((x) => ({ x, z })));
  for (const s of [a, b]) (s.ns ? onNs : onEw).get(s.line)?.push(s.p);
  const adj: { to: number; w: number }[][] = [];
  const link = (list: Pt[], key: 'x' | 'z') => {
    const sorted = [...list].sort((p, q) => (key === 'x' ? p.z - q.z : p.x - q.x));
    for (let i = 1; i < sorted.length; i++) {
      const p = sorted[i - 1], q = sorted[i], u = node(p), v = node(q), w = Math.hypot(p.x - q.x, p.z - q.z);
      if (w < 0.01) continue;
      const cost = w + (blocked(p, q, stretches) ? CLOSED_PENALTY : 0);
      (adj[u] ??= []).push({ to: v, w: cost }); (adj[v] ??= []).push({ to: u, w: cost });
    }
  };
  for (const list of onNs.values()) link(list, 'x');
  for (const list of onEw.values()) link(list, 'z');
  const s = node(a.p), t = node(b.p), dist = new Array<number>(pts.length).fill(Infinity), prev = new Array<number>(pts.length).fill(-1), done = new Array<boolean>(pts.length).fill(false);
  dist[s] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < pts.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === t) break;
    done[u] = true;
    for (const e of adj[u] ?? []) if (dist[u] + e.w < dist[e.to]) { dist[e.to] = dist[u] + e.w; prev[e.to] = u; }
  }
  if (dist[t] === Infinity) return [from, to];
  const path: Pt[] = [];
  for (let u = t; u >= 0; u = prev[u]) path.unshift(pts[u]);
  // gerade durchlaufende Punkte weglassen
  const out: Pt[] = [from];
  for (let i = 0; i < path.length; i++) {
    const p = path[i], q = path[i - 1], r = path[i + 1];
    if (q && r && ((q.x === p.x && p.x === r.x) || (q.z === p.z && p.z === r.z))) continue;
    out.push(p);
  }
  out.push(to);
  return out;
}
