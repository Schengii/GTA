import { KIND, type Mesher } from '../render/mesher';
import type { LotSource } from './chunkManager';
import { SIDEWALK_H } from './city';
import type { NearItem } from './nearSwap';
import { hashCoords, makeRng } from './rng';

/** Flachdächer gewöhnlicher Häuser: Attika, Klimageräte, Lichtkuppeln, Solarmodule, Schornsteine, Dachterrassen. Rein; Zufall folgt aus der Lage. */
export interface Deck { x: number; z: number; w: number; d: number; y: number; color: number; /** Wohnhaushöhe (Schornstein, Terrasse) statt Bürotechnik */ low: boolean }
export interface Rect { x: number; z: number; w: number; d: number }
export type Roofed = Pick<LotSource, 'boxes' | 'towers' | 'roofs' | 'gables'>;
type V3 = [number, number, number];

export const STEEL = 0x9aa1a8, DARK = 0x2b2f34, ZINC = 0xb9bfc4, CONCRETE = 0xa5a39c;
const PARAPET = 0.55, PARAPET_T = 0.28;

/** Überlappen sich zwei Rechtecke (mit Zugabe m)? */
export const hits = (a: Rect, b: Rect, m = 0) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + m && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + m;
/** Farbe heller oder dunkler. */
export const shade = (c: number, k: number) => [16, 8, 0].reduce((s, b) => s | (Math.min(255, Math.round(((c >> b) & 255) * k)) << b), 0);

/** Flachdächer gewöhnlicher Häuser und ihrer Oberstufen (ohne Satteldach darüber). */
export function flatRoofs(src: Roofed): Deck[] {
  const out: Deck[] = [];
  const add = (b: Rect & { h: number; color: number }, y0: number) => {
    const y = y0 + b.h;
    if (b.w < 4 || b.d < 4 || src.gables.some((g) => Math.abs(g.y - y) < 0.1 && hits(g, b, -1))) return;
    if (src.towers.some((t) => Math.abs(t.y - y) < 0.1 && t.w > b.w - 0.5 && hits(t, b, -1))) return; // ganz überbaut
    out.push({ x: b.x, z: b.z, w: b.w, d: b.d, y, color: b.color, low: y < 30 });
  };
  const rows = src.boxes.filter((b) => b.row);
  for (const b of rows) add(b, SIDEWALK_H);
  for (const t of src.towers) if (t.h > 2 && rows.some((b) => hits(b, t, -0.5))) add(t, t.y);
  return out;
}

/** Waagerechte Kreisscheibe (von oben sichtbar), `seg` gerade. */
export function disc(m: Mesher, x: number, y: number, z: number, r: number, color: number, seg = 8) {
  const p = (i: number): V3 => { const a = -(i / seg) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
  for (let k = 0; k < seg; k += 2) m.quad([x, y, z], p(k), p(k + 1), p(k + 2), color);
}

/** Waagerechtes Rechteck, von oben sichtbar. */
const flat = (m: Mesher, x: number, y: number, z: number, w: number, d: number, color: number) => m.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], color);

/** Klimagerät auf Schienen mit zwei Lüftern und Lamellen. */
export function acUnit(m: Mesher, x: number, y: number, z: number, turn: boolean) {
  const w = turn ? 1.1 : 1.8, d = turn ? 1.8 : 1.1;
  for (const s of [-1, 1]) m.box(x + (turn ? 0 : s * 0.6), y, z + (turn ? s * 0.6 : 0), turn ? 1.2 : 0.12, 0.18, turn ? 0.12 : 1.2, DARK);
  m.box(x, y + 0.18, z, w, 0.95, d, 0xc4c8c9);
  m.box(x, y + 0.34, z, w + 0.02, 0.6, d - 0.3, 0x82888c); m.box(x, y + 0.34, z, w - 0.3, 0.6, d + 0.02, 0x82888c);
  for (const s of [-1, 1]) {
    const fx = x + (turn ? 0 : s * 0.44), fz = z + (turn ? s * 0.44 : 0);
    m.rod([fx, y + 1.13, fz], [fx, y + 1.22, fz], 0.36, 0x7d8388, 8); disc(m, fx, y + 1.18, fz, 0.35, 0x24272b);
  }
}

function solar(m: Mesher, x: number, y: number, z: number) { // drei Reihen, nach Süden geneigt
  for (let k = -1; k <= 1; k++) {
    const z0 = z + k * 1.15, lo = y + 0.2, hi = y + 0.62;
    m.quad([x - 1.5, lo, z0 + 0.4], [x + 1.5, lo, z0 + 0.4], [x + 1.5, hi, z0 - 0.4], [x - 1.5, hi, z0 - 0.4], 0x1b2d4d, 0, true);
    for (let i = -1; i <= 1; i++) m.quad([x + i - 0.02, lo + 0.01, z0 + 0.4], [x + i + 0.02, lo + 0.01, z0 + 0.4], [x + i + 0.02, hi + 0.01, z0 - 0.4], [x + i - 0.02, hi + 0.01, z0 - 0.4], 0xb9c3cf);
    for (const s of [-1.2, 1.2]) m.box(x + s, y, z0 - 0.34, 0.06, 0.58, 0.06, STEEL);
  }
}

function skylight(m: Mesher, x: number, y: number, z: number) {
  const t = y + 0.35, p = y + 0.75, c = 0x7fa6bd;
  const a: V3 = [x - 0.75, t, z + 0.55], b: V3 = [x + 0.75, t, z + 0.55], e: V3 = [x + 0.75, t, z - 0.55], f: V3 = [x - 0.75, t, z - 0.55], r0: V3 = [x - 0.35, p, z], r1: V3 = [x + 0.35, p, z];
  m.box(x, y, z, 1.7, 0.35, 1.3, 0xd6d8d6);
  m.quad(a, b, r1, r0, c).quad(e, f, r0, r1, c).quad(b, e, r1, r1, shade(c, 0.85)).quad(f, a, r0, r0, shade(c, 0.85));
}

function chimney(m: Mesher, x: number, y: number, z: number) {
  m.box(x, y, z, 1.1, 1.5, 0.7, 0x8a4c3a); m.box(x, y + 1.5, z, 1.3, 0.12, 0.9, CONCRETE);
  for (const s of [-0.28, 0.28]) m.rod([x + s, y + 1.6, z], [x + s, y + 2.0, z], 0.14, 0xb5674a, 6);
}

function vents(m: Mesher, x: number, y: number, z: number) {
  for (const [dx, dz, h] of [[-0.5, 0.2, 0.8], [0.1, -0.3, 1.15], [0.6, 0.3, 0.7]]) {
    m.rod([x + dx, y, z + dz], [x + dx, y + h, z + dz], 0.1, ZINC, 6); m.rod([x + dx, y + h, z + dz], [x + dx, y + h + 0.16, z + dz], 0.2, 0x8d949a, 6, 0.04);
  }
}

function dish(m: Mesher, x: number, y: number, z: number) {
  m.rod([x, y, z], [x, y + 0.95, z], 0.05, STEEL, 5);
  const n = 8, q = (k: number): V3 => { const a = (k / n) * Math.PI * 2, u = Math.cos(a) * 0.48, v = Math.sin(a) * 0.48; return [x + u, y + 1.1 + v * 0.87, z + 0.25 - v * 0.5]; };
  for (let k = 0; k < n; k += 2) m.quad([x, y + 0.98, z], q(k), q(k + 1), q(k + 2), 0xd9dcdd, 0, true);
  m.rod([x, y + 0.98, z], [x, y + 1.4, z + 0.62], 0.02, DARK, 3);
}

function duct(m: Mesher, x: number, y: number, z: number, len: number, alongX: boolean) {
  m.box(x, y + 0.25, z, alongX ? len : 0.6, 0.5, alongX ? 0.6 : len, ZINC);
  const n = Math.max(2, Math.round(len / 1.4));
  for (let k = 0; k <= n; k++) { const o = (k / n - 0.5) * (len - 0.1); m.box(x + (alongX ? o : 0), y, z + (alongX ? 0 : o), alongX ? 0.08 : 0.68, 0.8, alongX ? 0.68 : 0.08, 0x8f969b); }
}

function stairHouse(m: Mesher, x: number, y: number, z: number, color: number) {
  m.box(x, y, z, 2.6, 2.3, 3, shade(color, 0.85), KIND.concrete); m.box(x, y + 2.3, z, 2.8, 0.12, 3.2, 0x6f757a);
  m.box(x, y + 0.05, z + 1.5, 0.95, 1.95, 0.06, 0x4c5a63); m.box(x + 0.32, y + 1, z + 1.54, 0.06, 0.06, 0.05, ZINC); m.box(x, y + 2.08, z + 1.55, 0.4, 0.1, 0.12, 0xffe2a8, KIND.glow);
}

/** Farben des Sonnenschirms. */
const SHADES = [0xc9472f, 0xe6dcc0, 0x2f6f8f, 0x3f7a4a];
/** Dachterrasse: Holzdeck, Tisch mit Schirm, zwei Hocker, Pflanzkübel. */
function terrace(m: Mesher, x: number, y: number, z: number, seed: number) {
  const c = SHADES[seed % 4];
  m.box(x, y, z, 4.2, 0.12, 3.6, 0x8a6544);
  for (let k = -3; k <= 3; k++) m.box(x + k * 0.6, y + 0.12, z, 0.04, 0.005, 3.6, 0x5c4330);
  for (const s of [-1, 1]) {
    m.box(x + s * 1.75, y + 0.12, z - 1.4, 0.6, 0.5, 0.6, 0x9a5a40); m.box(x + s * 1.75, y + 0.62, z - 1.4, 0.7, 0.55, 0.7, 0x3f6b34, KIND.grass);
    m.box(x + s * 0.95, y + 0.12, z + 0.2, 0.45, 0.42, 0.45, 0xd8d4c8); m.box(x + s * 1.15, y + 0.5, z + 0.2, 0.06, 0.45, 0.45, 0xd8d4c8);
  }
  m.rod([x, y + 0.12, z + 0.2], [x, y + 2.3, z + 0.2], 0.035, 0xd8d8d2, 5);
  m.rod([x, y + 1.95, z + 0.2], [x, y + 2.4, z + 0.2], 1.35, c, 8, 0.02);
  disc(m, x, y + 0.85, z + 0.2, 0.55, 0xe4e2da);
}

/** Attika und Ausstattung eines Flachdachs; `blocked` = Dachkästen und Oberstufen auf diesem Dach. `items` sammelt die Fassung für die Nähe (Modelle aus `scripts/blender/hof.py`). */
export function furnishRoof(m: Mesher, r: Deck, blocked: readonly Rect[], items?: NearItem[]) {
  const seed = hashCoords(Math.round(r.x * 2), Math.round(r.z * 2), 4711), y = r.y, o = 0.25, wall = shade(r.color, 0.82), cap = 0xb4b8ba;
  const X = r.w / 2 + o - PARAPET_T / 2, Z = r.d / 2 + o - PARAPET_T / 2, dz = r.d + 2 * o - 2 * PARAPET_T;
  for (const s of [-1, 1]) {
    m.box(r.x, y, r.z + s * Z, r.w + 2 * o, PARAPET, PARAPET_T, wall); m.box(r.x + s * X, y, r.z, PARAPET_T, PARAPET, dz, wall);
    flat(m, r.x, y + PARAPET + 0.015, r.z + s * Z, r.w + 2 * o + 0.06, PARAPET_T + 0.06, cap); flat(m, r.x + s * X, y + PARAPET + 0.015, r.z, PARAPET_T + 0.06, dz - 0.06, cap); // Blechabdeckung: nur die Fläche von oben
  }
  const from = m.tris * 3, near: [model: string, x: number, z: number, ry?: number, tint?: number][] = [];
  const rnd = makeRng(seed), used: Rect[] = [...blocked], iw = r.w - 1.6, id = r.d - 1.6, area = iw * id;
  /** Freie Stelle für ein Teil der Größe w × d suchen (höchstens acht Versuche). */
  const put = (w: number, d: number, draw: (x: number, z: number) => void) => {
    for (let k = 0; k < 8; k++) {
      const a = rnd(), b = rnd();
      if (w > iw || d > id) return;
      const q = { x: r.x + (a - 0.5) * (iw - w), z: r.z + (b - 0.5) * (id - d), w, d };
      if (used.some((u) => hits(u, q, 0.35))) continue;
      used.push(q); draw(q.x, q.z);
      return;
    }
  };
  const dome = (x: number, z: number) => { skylight(m, x, y, z); near.push(['Lichtkuppel', x, z]); };
  const want = rnd();
  if (!blocked.length && area > 60) put(2.8, 3.2, (x, z) => { stairHouse(m, x, y, z, r.color); near.push(['Dachhaus', x, z, 0, shade(r.color, 0.85)]); });
  if (r.low) {
    if (want < 0.35 && area > 45) put(4.4, 3.8, (x, z) => { terrace(m, x, y, z, seed); near.push(['Dachterrasse', x, z, 0, SHADES[seed % 4]]); });
    else if (want < 0.7) for (let k = 0; k < (area > 90 ? 2 : 1); k++) put(3.2, 3.6, (x, z) => { solar(m, x, y, z); near.push(['Solarfeld', x, z]); });
    put(1.4, 1, (x, z) => { chimney(m, x, y, z); near.push(['Schornstein', x, z]); });
    if (rnd() < 0.5) put(1.8, 1.4, dome);
    if (rnd() < 0.5) put(1, 1.4, (x, z) => { dish(m, x, y, z); near.push(['Dachschuessel', x, z]); });
  } else {
    const turn = rnd() < 0.5;
    for (let k = 0; k < 2 + (seed % 3); k++) put(2, 2, (x, z) => { acUnit(m, x, y, z, turn); near.push(['Klimageraet', x, z, turn ? Math.PI / 2 : 0]); });
    put(turn ? 1 : 5, turn ? 5 : 1, (x, z) => { duct(m, x, y, z, 4.6, !turn); near.push(['Lueftungskanal', x, z, turn ? Math.PI / 2 : 0]); });
    if (rnd() < 0.6) put(1.8, 1.4, dome);
  }
  if (rnd() < 0.7) put(1.6, 1.2, (x, z) => { vents(m, x, y, z); near.push(['Dachluefter', x, z]); });
  if (items && near.length) items.push({ x: r.x, z: r.z, r: Math.min(r.w, r.d) / 2, y: y - 0.5, from, to: m.tris * 3, near: (k) => { for (const [model, x, z, ry, tint] of near) k.put(model, x, y, z, ry, tint); } });
}

/** Ab dieser Dachhöhe sieht man die Ausstattung von der Straße aus nicht. */
export const HIGH_ROOF = 14;
/** Flachdächer eines Chunks ausstatten: niedrige oder hohe (eigene Netze, weil die hohen nur aus der Höhe zu sehen sind). */
export function buildRoofs(m: Mesher, src: Roofed, high: boolean, items?: NearItem[]) {
  for (const r of flatRoofs(src)) if (r.y >= HIGH_ROOF === high) furnishRoof(m, r, [...src.roofs, ...src.towers].filter((b) => Math.abs(b.y - r.y) < 0.1 && hits(b, r)), items);
  for (const b of src.roofs) { // Tür und Blechdeckel am Technikaufbau
    if (b.w < 2 || b.d < 2 || b.y < 3 || b.y >= HIGH_ROOF !== high) continue;
    m.box(b.x, b.y + b.h, b.z, b.w + 0.16, 0.08, b.d + 0.16, 0x9ba1a5);
    if (b.h > 1.9) m.box(b.x, b.y + 0.02, b.z + b.d / 2, 0.9, Math.min(1.9, b.h - 0.2), 0.06, 0x4c5a63);
  }
}
