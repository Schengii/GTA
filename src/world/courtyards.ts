import type { Box, ChunkData } from './city';
import { BLOCK, CELL, CHUNK_CELLS } from './dims';
import { footbridgeHeight } from './footbridge';
import { overpassHeight } from './overpass';
import { RAIL_J } from './rail';
import { inCityRiver } from './river';
import { hashCoords, makeRng } from './rng';

/*
 * Innenhöfe zwischen den vier Häusern eines Blocks (rein, Zufall nur aus der Lage): Mülltonnen, Container, Fahrräder, Paletten,
 * Bänke und Kübel an den Rückwänden, Feuertreppen, Lüftungsrohre, Wäscheleinen und ein Hofbaum. Hier entstehen Lage und
 * Hindernisse, gezeichnet wird in `yardDetail.ts` (nachgeladen).
 */
export type YardKind = 'bins' | 'dumpster' | 'bikes' | 'crates' | 'bench' | 'planter' | 'escape' | 'duct' | 'line' | 'bed';
/** Wandpunkt (x, z), (nx, nz) zeigt in den Hof; `h` Haushöhe (Treppe, Rohr), `len` Abstand zur Wand gegenüber (Leine). `bed`: Mitte des Beets. */
export interface YardSpot { kind: YardKind; x: number; z: number; nx: number; nz: number; h: number; len: number; seed: number }

const mod = (v: number) => ((v % CELL) + CELL) % CELL;
/** Zeigt die Wand mit Koordinate q (entlang ihrer Normalen, Vorzeichen s) zur Blockmitte? Dieselbe Regel steht als `yardFace` im Shader (Rückfassade statt Laden). */
export const facesYard = (q: number, s: number) => (BLOCK / 2 - mod(q)) * s > 0;

/** Grundfläche (entlang der Wand, Tiefe) und Höhe der Hindernisse am Boden. */
export const YARD_SIZE = { bins: [2.4, 0.95, 1.2], dumpster: [1.9, 1.25, 1.4], bikes: [2.3, 0.75, 1.1], crates: [1.7, 1.1, 1.3], bench: [2.3, 0.75, 0.9], planter: [1.9, 0.7, 0.9] } as const;
type Ground = keyof typeof YARD_SIZE;
const GROUND: Ground[] = ['bins', 'bins', 'dumpster', 'bikes', 'crates', 'bench', 'planter'];
/** Freier Durchgang vor jedem Gegenstand, Abstand zum Bordstein, Seitenlänge des Hofbeets. */
export const PASSAGE = 1.7, CURB_CLEAR = 4, BED = 2.4;

interface Rect { x: number; z: number; w: number; d: number }
const over = (a: Rect, b: Rect, m: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + m && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + m;
/** Einträge nach Block sortiert; was über den Rand ragt (Zugabe m), steht in beiden. So prüft jeder Hof nur seine eigenen Hindernisse. */
function byBlock<T extends { x: number; z: number }>(list: readonly T[], size: (t: T) => number) {
  const map = new Map<number, T[]>(), key = (i: number, j: number) => i * 100_003 + j;
  for (const t of list) {
    const m = size(t);
    for (let i = Math.floor((t.x - m) / CELL); i <= Math.floor((t.x + m) / CELL); i++) for (let j = Math.floor((t.z - m) / CELL); j <= Math.floor((t.z + m) / CELL); j++) {
      const l = map.get(key(i, j)); if (l) l.push(t); else map.set(key(i, j), [t]);
    }
  }
  return (x: number, z: number): readonly T[] => map.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
}
const gap = (r: Rect, x: number, z: number) => Math.hypot(Math.max(Math.abs(x - r.x) - r.w / 2, 0), Math.max(Math.abs(z - r.z) - r.d / 2, 0));

export function furnishYards(data: ChunkData, cx: number, cz: number) {
  const out: YardSpot[] = data.yards = [], takenIn = new Map<string, Rect[]>(), houses = data.buildings.filter((b) => (b.y ?? 0) < 4);
  const rim = (o: { w: number; d: number }) => Math.max(o.w, o.d) / 2 + 4, housesAt = byBlock(houses, rim), sitesAt = byBlock(data.sites, rim);
  const propsAt = byBlock(data.props.filter((p) => p.y < 2 && p.y + p.h > 0.36), rim), baseAt = byBlock(data.colliders.filter((c) => c.r > 0 && (c.y ?? 0) < 2), (c) => c.r + 3);
  const treesAt = byBlock(data.trees, () => 3), shopsAt = byBlock(data.shops, () => 5), parkingAt = byBlock(data.parking, () => 6);
  /** Bisher im Block aufgestellte Gegenstände. */
  const takenAt = (x: number, z: number) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; let l = takenIn.get(k); if (!l) takenIn.set(k, (l = [])); return l; };
  const solid = (r: Rect, self?: Box) => housesAt(r.x, r.z).some((b) => b !== self && over(b, r, 0.25));
  const clear = (r: Rect) => {
    const e = Math.min(mod(r.x) - r.w / 2, BLOCK - mod(r.x) - r.w / 2, mod(r.z) - r.d / 2, BLOCK - mod(r.z) - r.d / 2);
    if (e < CURB_CLEAR || Math.floor(r.z / CELL) === RAIL_J || inCityRiver(r.x, r.z) || overpassHeight(r.x, r.z) > 0 || footbridgeHeight(r.x, r.z) > 0) return false;
    return !propsAt(r.x, r.z).some((p) => over(p, r, 0.3)) && !sitesAt(r.x, r.z).some((s) => over(s, r, 0.3)) && !baseAt(r.x, r.z).some((c) => gap(r, c.x, c.z) < c.r + 0.5)
      && !treesAt(r.x, r.z).some((t) => gap(r, t.x, t.z) < 1.2) && !shopsAt(r.x, r.z).some((s) => gap(r, s.x, s.z) < 3) && !parkingAt(r.x, r.z).some((p) => gap(r, p.x, p.z) < 4);
  };
  // Hofbaum in der Blockmitte, wenn rundum Platz zum Vorbeigehen bleibt
  for (let a = 0; a < CHUNK_CELLS; a++) for (let b = 0; b < CHUNK_CELLS; b++) {
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b, r: Rect = { x: i * CELL + BLOCK / 2, z: j * CELL + BLOCK / 2, w: BED, d: BED };
    const near = housesAt(r.x, r.z).filter((h) => h.row && over(h, r, 12)).length;
    if (near < 3 || solid({ ...r, w: BED + 2 * PASSAGE, d: BED + 2 * PASSAGE }) || !clear(r)) continue;
    out.push({ kind: 'bed', x: r.x, z: r.z, nx: 0, nz: 1, h: 0, len: 0, seed: hashCoords(i, j, 8101) });
    takenAt(r.x, r.z).push(r);
    data.trees.push({ x: r.x, z: r.z, s: 0.85, kind: 1 });
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) if (u || v) data.colliders.push({ x: r.x + u * 0.8, z: r.z + v * 0.8, r: 0.42, h: 0.55 });
  }
  for (const b of houses) {
    if (!b.row) continue;
    const taken = takenAt(b.x, b.z);
    for (const [side, nx, nz] of [[0, 1, 0], [1, -1, 0], [2, 0, 1], [3, 0, -1]] as const) {
      const fx = b.x + nx * b.w / 2, fz = b.z + nz * b.d / 2, fw = nx ? b.d : b.w;
      if (!facesYard(nx ? fx : fz, nx || nz) || fw < 4) continue;
      const seed = hashCoords(Math.round(b.x * 4) + side, Math.round(b.z * 4), 8100), rnd = makeRng(seed);
      /** Rechteck an der Wand: t entlang der Wand, Breite w, von o0 bis o1 in den Hof. */
      const rect = (t: number, w: number, o0: number, o1: number): Rect => { const o = (o0 + o1) / 2, q = o1 - o0; return nx ? { x: fx + nx * o, z: fz + t, w: q, d: w } : { x: fx + t, z: fz + nz * o, w, d: q }; };
      const push = (kind: YardKind, t: number, len = 0) => out.push({ kind, x: fx + (nx ? 0 : t), z: fz + (nx ? t : 0), nx, nz, h: b.h, len, seed: hashCoords(seed, Math.round(t * 8), 3) });
      // Am Boden: zwischen den Einheiten der Rückfassade (rund 5 m), deren Türen und Tore in der Mitte liegen
      const span = fw - 1, nu = Math.max(1, Math.floor(span / 5)), uw = span / nu;
      for (let k = 0; k <= nu; k++) {
        const kind = GROUND[Math.floor(rnd() * GROUND.length)], skip = rnd() < 0.3, [w, d, h] = YARD_SIZE[kind];
        const t = Math.max(-fw / 2 + w / 2 + 0.3, Math.min(fw / 2 - w / 2 - 0.3, -span / 2 + k * uw)), r = rect(t, w, 0.08, d), way = rect(t, w, 0.08, d + PASSAGE);
        if (skip || solid(way, b) || taken.some((q) => over(q, way, 0.35)) || !clear(r) || baseAt(r.x, r.z).some((c) => gap(way, c.x, c.z) < c.r)) continue;
        taken.push(r); push(kind, t);
        const n = Math.ceil(w / 0.8), cr = Math.min(0.6, d / 2);
        for (let i = 0; i < n; i++) { const u = n > 1 ? -w / 2 + cr + (i * (w - 2 * cr)) / (n - 1) : 0, q = rect(t + u, 0, d / 2, d / 2); data.colliders.push({ x: q.x, z: q.z, r: cr, h }); }
      }
      // An der Wand: Feuertreppe oder Abluftrohr
      const up = rnd(), ut = (rnd() - 0.5) * (fw - 5);
      if (fw > 8 && b.h > 11 && b.h < 34 && up < 0.4 && !solid(rect(ut, 4.2, 0.1, 1.6), b)) push('escape', ut);
      else if (b.h > 7 && b.h < 30 && up > 0.6 && !solid(rect(ut, 0.8, 0.1, 0.9), b)) push('duct', ut);
      // Wäscheleine zur Wand gegenüber (nur eine Seite legt sie)
      if ((nx || nz) > 0 && b.h > 9 && b.h < 30 && rnd() < 0.5) {
        const t = (rnd() - 0.5) * (fw - 3), line = rect(t, 0.1, 0, 12);
        let len = 99;
        for (const o of housesAt(b.x, b.z)) if (o !== b && o.row && o.h > 8 && over(o, line, 0)) len = Math.min(len, nx ? o.x - o.w / 2 - fx : o.z - o.d / 2 - fz);
        if (len > 3 && len < 9.5 && !solid(rect(t, 1, 0.1, len - 0.4), b)) push('line', t, len);
      }
    }
  }
}
