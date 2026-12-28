/**
 * Bonn auf der Karte (nachgeladen mit `karte.bin`): zeichnet Straßen, Rhein, Parks und Häuser für Minikarte und große Karte, kennt Straßen-
 * und Ortsnamen und sucht Wege fürs Navi.
 */
import { CHUNK_SIZE } from '../world/dims';
import { type MapData, type MapQuarter, type MapWay, Way, WayFlag, readMap } from './mapFormat';
import { Crossings } from './crossings';
import { CZ0, ZEILEN } from './gebiet';
import { BONN_BOX, bonnHeight, bonnSurface, bonnTown, inBonn } from './region';
import { RoadGraph, type P2 } from './roadGraph';
import { SIGHTS } from './sights';
import type { SolidData } from './solids';

const OX = BONN_BOX.x0, OZ = BONN_BOX.z0, CELL = CHUNK_SIZE;
const GROUND = '#35443a', AREA = ['#3b86b0', '#3b6440', '#2c5231', '#4a4741', '#41604a', '#5a5f3c'], SQUARE = '#746f64', HOUSE = '#4a5a50';
/** Farbe und kleinste Breite (Pixel) je Straßenklasse. */
const LOOK: readonly (readonly [color: string, px: number])[] = [['#d9a441', 3], ['#d9a441', 2.4], ['#b9a779', 2.2], ['#8d949d', 2], ['#747b84', 1.6], ['#646a72', 1.2], ['#646a72', 1], ['#525860', 0.8], ['#857e70', 1.2], ['#66705f', 0.7], ['#66705f', 0.7], ['#66705f', 0.9]];
/** Zeichenfolge: unwichtige Wege zuerst. */
const ORDER = [9, 10, 11, 7, 8, 6, 5, 4, 3, 2, 1, 0];
/** Bis zu diesem Kartenausschnitt (halbe Breite, m) sind die Klassen zu sehen. */
const UPTO = [1e9, 1e9, 1e9, 1e9, 3200, 1600, 1600, 520, 1100, 420, 420, 300];

interface Stroke { cls: number; w: number; path: Path2D }
export interface MapLabel { name: string; x: number; z: number; /** Drehung entlang der Straße (rad) */ rot: number; /** gerade Länge (m) */ len: number; cls: number }
const inside = (r: readonly number[], x: number, z: number) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };

export class BonnTown {
  readonly data: MapData;
  private strokes = new Map<number, Stroke[]>();
  private areas: { x0: number; z0: number; x1: number; z1: number; kind: number; path: Path2D }[] = [];
  private rails: Path2D | null = null;
  private ground: Path2D | null = null;
  private byCell = new Map<number, number[]>();
  private car: RoadGraph | null = null; private walk: RoadGraph | null = null; private rules: Crossings | null = null;
  private quarter: MapQuarter | null = null;
  private labelKey = ''; private labelList: MapLabel[] = [];
  /** Grundrisse der geladenen Häuser je Kachel (setzt `bonnScene.ts`). */
  houses: ((cx: number, cz: number) => SolidData | null) | null = null;
  private housePaths = new Map<number, Path2D>();

  constructor(bytes: Uint8Array) {
    this.data = readMap(bytes);
    this.data.ways.forEach((w, n) => { for (let i = 2; i < w.pts.length; i += 2) { const k = this.cell(OX + (w.pts[i - 2] + w.pts[i]) / 20, OZ + (w.pts[i - 1] + w.pts[i + 1]) / 20), l = this.byCell.get(k); if (!l) this.byCell.set(k, [n]); else if (l[l.length - 1] !== n) l.push(n); } });
  }
  get drive() { if (!this.car) { this.car = new RoadGraph(this.data.ways, OX, OZ); this.car.hoehe = strassenHoehe; } return this.car; }
  get foot() { return (this.walk ??= new RoadGraph(this.data.ways, OX, OZ, true)); }
  /** Ampeln, Haltelinien und Vorfahrt. */
  get crossings() { return (this.rules ??= new Crossings(this.drive, this.data.halts, OX, OZ)); }
  private cell(x: number, z: number) { return Math.floor((x - OX) / CELL) * 1000 + Math.floor((z - OZ) / CELL); }

  // ------------------------------------------------------------ Zeichnen
  /** Linien eines Felds, einmal gebaut: jedes Teilstück gehört zu dem Feld, in dem seine Mitte liegt. */
  private cellStrokes(k: number): Stroke[] {
    let l = this.strokes.get(k); if (l) return l; l = []; const by = new Map<string, Stroke>();
    for (const n of this.byCell.get(k) ?? []) {
      const w = this.data.ways[n]; if (w.flags & WayFlag.tunnel) continue; const wide = Math.max(2, Math.round(w.w / 10)), id = `${w.cls}:${wide}`; let s = by.get(id); if (!s) { s = { cls: w.cls, w: wide, path: new Path2D() }; by.set(id, s); l.push(s); } let on = false;
      for (let i = 2; i < w.pts.length; i += 2) { const ax = OX + w.pts[i - 2] / 10, az = OZ + w.pts[i - 1] / 10, bx = OX + w.pts[i] / 10, bz = OZ + w.pts[i + 1] / 10; if (this.cell((ax + bx) / 2, (az + bz) / 2) !== k) { on = false; continue; } if (!on) s.path.moveTo(ax, az); s.path.lineTo(bx, bz); on = true; }
    }
    this.strokes.set(k, l); return l;
  }
  private buildAreas() {
    this.ground = new Path2D(); ZEILEN.forEach((r, j) => { for (let i = 0; i < r.length; i += 2) this.ground!.rect(r[i] * CELL - 0.5, (CZ0 + j) * CELL - 0.5, (r[i + 1] + 1 - r[i]) * CELL + 1, CELL + 1); });
    const add = (kind: number, rings: number[][]) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const path = new Path2D(); for (const r of rings) { for (let i = 0; i < r.length; i += 2) { const x = OX + r[i] / 10, z = OZ + r[i + 1] / 10; if (i) path.lineTo(x, z); else path.moveTo(x, z); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } path.closePath(); } this.areas.push({ x0, z0, x1, z1, kind, path }); };
    for (const k of [5, 1, 2, 4, 3, 0]) for (const a of this.data.areas) if (a.kind === k) add(k, a.rings);
    for (const s of this.data.spots) if (s.kind === 0) add(6, s.rings);
    this.rails = new Path2D(); for (const r of this.data.rails) for (let i = 0; i < r.pts.length; i += 2) { const x = OX + r.pts[i] / 10, z = OZ + r.pts[i + 1] / 10; if (i) this.rails.lineTo(x, z); else this.rails.moveTo(x, z); }
  }
  /** Zeichnet den Ausschnitt in Weltkoordinaten; `k` = Pixel je Meter, `range` = halbe Breite des Ausschnitts (m). */
  draw(ctx: CanvasRenderingContext2D, x0: number, x1: number, z0: number, z1: number, k: number, range: number) {
    if (x0 > BONN_BOX.x1 || x1 < BONN_BOX.x0 || z0 > BONN_BOX.z1 || z1 < BONN_BOX.z0) return; if (!this.rails) this.buildAreas();
    ctx.save(); ctx.clip(this.ground!);
    ctx.fillStyle = GROUND; ctx.fill(this.ground!);
    for (const a of this.areas) if (a.x1 > x0 && a.x0 < x1 && a.z1 > z0 && a.z0 < z1 && (range < 1500 || (a.x1 - a.x0) * k > 3)) { ctx.fillStyle = a.kind === 6 ? SQUARE : AREA[a.kind]; ctx.fill(a.path, 'evenodd'); }
    const i0 = Math.max(0, Math.floor((x0 - OX) / CELL)), i1 = Math.floor((Math.min(x1, BONN_BOX.x1 - 1) - OX) / CELL), j0 = Math.max(0, Math.floor((z0 - OZ) / CELL)), j1 = Math.floor((Math.min(z1, BONN_BOX.z1 - 1) - OZ) / CELL), cells: Stroke[][] = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { if (range < 700) this.drawHouses(ctx, i, j); cells.push(this.cellStrokes(i * 1000 + j)); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const cls of ORDER) { if (range > UPTO[cls]) continue; const [color, px] = LOOK[cls]; ctx.strokeStyle = color; for (const l of cells) for (const s of l) if (s.cls === cls) { ctx.lineWidth = Math.max(s.w, px / k); ctx.stroke(s.path); } }
    ctx.lineCap = 'butt'; ctx.strokeStyle = '#1c1f22'; ctx.lineWidth = Math.max(1.6, 2 / k); ctx.stroke(this.rails!);
    if (range < 1600) { ctx.strokeStyle = '#c9cbd2'; ctx.lineWidth = Math.max(0.9, 1 / k); ctx.setLineDash([6 / k, 5 / k]); ctx.stroke(this.rails!); }
    ctx.restore();
  }
  private drawHouses(ctx: CanvasRenderingContext2D, i: number, j: number) {
    const k = i * 1000 + j; let p = this.housePaths.get(k);
    if (!p) { const cx = OX / CHUNK_SIZE + i, cz = OZ / CHUNK_SIZE + j, l = this.houses?.(cx, cz); if (!l) return; p = new Path2D(); for (let q = 0; q + 1 < l.at.length; q++) { for (let n = l.at[q]; n < l.at[q + 1]; n++) { if (n > l.at[q]) p.lineTo(l.ring[n * 2], l.ring[n * 2 + 1]); else p.moveTo(l.ring[n * 2], l.ring[n * 2 + 1]); } p.closePath(); } this.housePaths.set(k, p); if (this.housePaths.size > 80) this.housePaths.delete(this.housePaths.keys().next().value!); }
    ctx.fillStyle = HOUSE; ctx.fill(p, 'nonzero');
  }

  // ------------------------------------------------------------ Namen
  /** Straßennamen im Ausschnitt: je Weg das längste gerade Stück, wichtige und lange zuerst; `cls` = bis zu welcher Klasse. */
  labels(x0: number, x1: number, z0: number, z1: number, cls: number): MapLabel[] {
    const key = [x0, x1, z0, z1].map((v) => Math.round(v / 40)).join() + cls; if (key === this.labelKey) return this.labelList; this.labelKey = key; const seen = new Set<number>(), out: MapLabel[] = [];
    for (let i = Math.max(0, Math.floor((x0 - OX) / CELL)); i <= Math.floor((x1 - OX) / CELL); i++) for (let j = Math.max(0, Math.floor((z0 - OZ) / CELL)); j <= Math.floor((z1 - OZ) / CELL); j++) for (const n of this.byCell.get(i * 1000 + j) ?? []) {
      if (seen.has(n)) continue; seen.add(n); const w = this.data.ways[n]; if (!w.name || (w.cls > cls && w.cls !== Way.zone) || w.flags & WayFlag.tunnel || w.cls > Way.zone) continue;
      const p = w.pts; let best = 0, a = 0, b = 2; for (let s = 0, e = 2; e < p.length; e += 2) { // Strecke, die höchstens leicht knickt
        const dx = p[e] - p[e - 2], dz = p[e + 1] - p[e - 1], hx = p[s + 2] - p[s], hz = p[s + 3] - p[s + 1]; if ((dx * hx + dz * hz) / (Math.hypot(dx, dz) * Math.hypot(hx, hz) || 1) < 0.985) s = e - 2;
        const l = Math.hypot(p[e] - p[s], p[e + 1] - p[s + 1]); if (l > best) { best = l; a = s; b = e; } }
      const x = OX + (p[a] + p[b]) / 20, z = OZ + (p[a + 1] + p[b + 1]) / 20; if (x < x0 || x > x1 || z < z0 || z > z1) continue; let rot = Math.atan2(p[b + 1] - p[a + 1], p[b] - p[a]); if (rot > Math.PI / 2) rot -= Math.PI; if (rot < -Math.PI / 2) rot += Math.PI;
      out.push({ name: w.name, x, z, rot, len: best / 10, cls: w.cls === Way.zone ? 4 : w.cls });
    }
    return (this.labelList = out.sort((p, q) => p.cls - q.cls || q.len - p.len));
  }
  /** Große Namen: Ortsteile, Sehenswürdigkeiten, Plätze und Parks. */
  places(range: number): { name: string; x: number; z: number; big: boolean }[] {
    const m = (q: MapQuarter) => ({ name: q.name, x: OX + q.x / 10, z: OZ + q.z / 10 });
    return [...(range > 450 ? this.data.quarters.map((q) => ({ ...m(q), big: true })) : []), ...(range < 1500 ? SIGHTS.map((s) => ({ ...s, big: false })) : []), ...(range < 700 ? this.data.spots.filter((s) => !SIGHTS.some((q) => q.name === s.name)).map((q) => ({ ...m(q), big: false })) : [])];
  }
  /** Straße, Platz oder Park an einer Stelle ('' = nichts Bekanntes). */
  streetAt(x: number, z: number): string {
    const lx = (x - OX) * 10, lz = (z - OZ) * 10; for (const s of this.data.spots) if (s.kind === 0 && s.rings.some((r) => inside(r, lx, lz))) return s.name;
    let best = '', d0 = 26; for (const e of this.foot.near(x, z, 30)) { const w = this.data.ways[this.foot.edges[e].way]; if (!w.name) continue; const d = this.foot.project(e, x, z).d - w.w / 20 + (w.cls >= Way.zufahrt && w.cls !== Way.zone ? 6 : 0); if (d < d0) { d0 = d; best = w.name; } }
    if (d0 > 8) for (const s of this.data.spots) if (s.kind === 1 && s.rings.some((r) => inside(r, lx, lz))) return s.name;
    return best;
  }
  quarterAt(x: number, z: number): string {
    const lx = (x - OX) * 10, lz = (z - OZ) * 10, hit = (q: MapQuarter) => q.rings.some((r) => inside(r, lx, lz)); if (!this.quarter || !hit(this.quarter)) this.quarter = this.data.quarters.find(hit) ?? null; return this.quarter?.name ?? '';
  }

  // ------------------------------------------------------------ Navi
  /** Weg zwischen zwei Stellen in Bonn; `heading` beim Fahren, null zu Fuß (Autofahrer kommen in Fußgängerzonen nur bis an den Rand). */
  route(from: P2, to: P2, heading: number | null): P2[] { return (heading === null ? this.foot : this.drive).route(from, to, heading); }
}
/** Startplatz eines Einsatzwagens in Bonn: auf einer Straße in `range` m Abstand, in Fahrtrichtung zum Ziel; von mehreren Stellen die mit kurzer Anfahrt. */
export function bonnSpawn(t: BonnTown, ax: number, az: number, range: [number, number], free: (x: number, z: number) => boolean, rnd: () => number): { x: number; z: number; heading: number; y?: number } | null {
  let best: { x: number; z: number; heading: number; y?: number } | null = null, kurz = Infinity; const ziel = { x: ax, z: az, y: bonnTown.ziel?.(ax, az) };
  for (let i = 0, gut = 0; i < 30 && gut < 6; i++) {
    const a = rnd() * Math.PI * 2, r = range[0] + rnd() * (range[1] - range[0]), s = t.drive.snap(ax + Math.sin(a) * r, az + Math.cos(a) * r, 80, (w) => w.cls >= Way.bundes && w.cls <= Way.spiel && !(w.flags & (WayFlag.tunnel | WayFlag.bruecke))); // auf und unter Brücken wäre die Höhe nicht eindeutig
    if (!s || Math.hypot(s.x - ax, s.z - az) < range[0] * 0.6 || !free(s.x, s.z)) continue; const w = t.drive.spur(s, ziel, null, () => 0); if (!w) continue; gut++;
    const E = t.drive.edges, L = w.lanes, e = E[L[0] >> 1], back = L[0] & 1, len = L.length === 1 ? Math.abs(w.to - w.from) : (back ? w.from : e.len - w.from) + L.slice(1, -1).reduce((q, l) => q + E[l >> 1].len, 0) + (L[L.length - 1] & 1 ? E[L[L.length - 1] >> 1].len - w.to : w.to); if (len >= kurz) continue;
    const c = t.drive.cut(e, w.from, back ? Math.max(0, w.from - 4) : Math.min(e.len, w.from + 4)), n = c[c.length - 1], l = Math.hypot(n.x - s.x, n.z - s.z); if (l < 0.5) continue; const ux = (n.x - s.x) / l, uz = (n.z - s.z) / l, q = t.data.ways[e.way], k = q.flags & WayFlag.einbahn ? 0 : Math.min(1.9, q.w / 40);
    kurz = len; best = { x: s.x - uz * k, z: s.z + ux * k, heading: Math.atan2(ux, uz) }; if (len < range[1] * 1.4) break;
  }
  if (kurz > range[1] * 3) for (let i = 0; i < 24; i++) { // Autobahn und Brücken: Von den Nebenstraßen führt nur ein weiter Umweg dorthin, also kommt er auf derselben Fahrbahn
    const p = t.drive.davor(ziel, range[0] + rnd() * (range[1] - range[0]) * (1 + i / 12), rnd); if (!p || Math.hypot(p.x - ax, p.z - az) < range[0] * 0.5 || !free(p.x, p.z)) continue; const e = t.drive.edges[p.edge], q = t.data.ways[e.way], c = t.drive.cut(e, p.s, p.rueck ? Math.max(0, p.s - 4) : Math.min(e.len, p.s + 4)), n = c[c.length - 1], l = Math.hypot(n.x - p.x, n.z - p.z); if (l < 0.5 || q.flags & WayFlag.tunnel) continue;
    const ux = (n.x - p.x) / l, uz = (n.z - p.z) / l, k = q.flags & WayFlag.einbahn ? 0 : Math.min(1.9, q.w / 40), x = p.x - uz * k, z = p.z + ux * k; return { x, z, heading: Math.atan2(ux, uz), y: strassenHoehe(q, x, z) };
  }
  return best;
}
/** Höhe der Fahrbahn eines Wegs: auf der Brücke deren Oberkante, im Tunnel der Boden darunter, sonst das Gelände. */
export const strassenHoehe = (w: MapWay, x: number, z: number) => (w.flags & WayFlag.bruecke ? bonnSurface(x, z, 1e6) : w.flags & WayFlag.tunnel ? bonnSurface(x, z, bonnHeight(x, z) - 3) : bonnHeight(x, z));
/** Punkt auf einer Straße im Abstand `min`..`max` (m), von der Mitte aus erreichbar; dient Aufträgen, Fahrgästen und Lieferungen als Ziel. */
export function bonnSpot(t: BonnTown, x: number, z: number, min: number, max: number, rnd: () => number): P2 | null {
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, r = min + rnd() * (max - min), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (!inBonn(px, pz)) continue;
    const s = t.drive.snap(px, pz, 80, (w) => w.cls >= Way.bundes && w.cls <= Way.spiel); if (s && Math.hypot(s.x - x, s.z - z) >= min * 0.5) return { x: s.x, z: s.z };
  }
  return null;
}
/** Weg eines Wagens als Fahrlinie: rechts der Mitte, Punkte höchstens 14 m auseinander, am Schluss das Ziel selbst. */
export function bonnDrive(t: BonnTown, from: P2, to: P2, heading: number | null): P2[] {
  const r = t.drive.route(from, to, heading), out: P2[] = []; if (r.length < 2) return [to];
  for (let i = 0; i < r.length; i++) {
    const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, w = i % 4 === 0 || !out.length ? wayAt(t, r[i].x, r[i].z) : null, k = w ? (w.flags & WayFlag.einbahn ? 0 : Math.min(1.9, w.w / 40)) : out.length ? last : 1.4; last = k;
    const q = { x: r[i].x - ((b.z - a.z) / l) * k, z: r[i].z + ((b.x - a.x) / l) * k }, p = out[out.length - 1], d = p ? Math.hypot(q.x - p.x, q.z - p.z) : 0; if (p && d < 2.5 && i < r.length - 1) continue;
    for (let s = 1; p && s < Math.ceil(d / 14); s++) { const f = s / Math.ceil(d / 14); out.push({ x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f }); } out.push(q);
  }
  return out;
}
let last = 1.4;
export const wayAt = (t: BonnTown, x: number, z: number): MapWay | null => { if (!inBonn(x, z)) return null; const s = t.drive.snap(x, z, 40); return s ? t.data.ways[t.drive.edges[s.edge].way] : null; };
