import type { ChunkData, PropShape } from './city';
import { terrainHeight } from './terrain';

/** Bausatz für die Orte im Umland und den Hafen (rein): Häuser, Zäune, Laternen, Bänke, Stämme und Auftragstafeln aus Chunk-Props. */
type Side = 's' | 'n' | 'e' | 'w';
type DoorKind = ChunkData['shops'][number]['kind'];
export interface Board { x: number; z: number; ry: number }
export const WOOD = 0x7a5b3a, DARKWOOD = 0x4e3a28, STONE = 0x8c8a84, WHITE = 0xf0ece0, GLASS = 0x2a3a46, WARM = 0xffd9a0;

/** Zeichen- und Bauhelfer für einen Ort mit Bodenhöhe `Y`; `board` stellt seine Auftragstafel auf. */
export function kit(data: ChunkData, Y: number, notice?: Board) {
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape, ry?: number) => { data.props.push({ x, y: Y + y, z, w, h, d, color, ...(shape ? { shape } : {}), ...(ry ? { ry } : {}) }); };
  const C = (x: number, z: number, r: number, h: number, y = 0) => { data.colliders.push({ x, z, r, h, y: Y + y }); };
  /** Fester Körper ohne eigene Fassade (Sichtbares zeichnen die Props darüber). */
  const S = (x: number, z: number, w: number, d: number, h: number, y = 0) => { data.buildings.push({ x, z, w, d, h, color: 0, y: Y + y, bare: true }); };
  const G = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => { data.glows.push({ x, y: Y + y, z, w, h, d, color }); };
  const L = (x: number, y: number, z: number, ry: number, w: number, h: number, text: string) => { data.labels.push({ x, y: Y + y, z, ry, w, h, text, style: 'poster' }); };
  const tree = (x: number, z: number, s: number, kind: 0 | 1) => { const y = terrainHeight(x, z); data.trees.push({ x, z, s, kind, y }); data.colliders.push({ x, z, r: 0.3 * s, h: 2.2 * s, y }); };
  const door = (x: number, z: number, side: Side, kind: DoorKind) => { data.shops.push({ x, z, nx: side === 'e' ? 1 : side === 'w' ? -1 : 0, nz: side === 's' ? 1 : side === 'n' ? -1 : 0, kind, own: true }); };
  /** Fläche an einer Hauswand: `a` entlang der Wand, `out` davor. */
  const wall = (b: { x: number; z: number; w: number; d: number }, side: Side) => (a: number, out: number) => side === 's' ? [b.x + a, b.z + b.d / 2 + out] : side === 'n' ? [b.x - a, b.z - b.d / 2 - out] : side === 'e' ? [b.x + b.w / 2 + out, b.z - a] : [b.x - b.w / 2 - out, b.z + a];
  const along = (side: Side) => side === 's' || side === 'n';
  /** Kasten an einer Wand: Mitte `a`, Unterkante y, Breite, Höhe, Dicke. */
  const W = (b: { x: number; z: number; w: number; d: number }, side: Side, a: number, y: number, w: number, h: number, t: number, color: number, out = 0) => { const [x, z] = wall(b, side)(a, out + t / 2 - 0.02); P(x, y, z, along(side) ? w : t, h, along(side) ? t : w, color); };
  const windowAt = (b: { x: number; z: number; w: number; d: number }, side: Side, a: number, y: number, w: number, h: number, shutter?: number) => {
    W(b, side, a, y - 0.08, w + 0.18, h + 0.16, 0.08, WHITE); W(b, side, a, y, w, h, 0.11, GLASS); W(b, side, a, y, 0.06, h, 0.13, WHITE);
    if (shutter !== undefined) for (const s of [-1, 1]) W(b, side, a + s * (w / 2 + 0.36), y - 0.05, 0.5, h + 0.1, 0.09, shutter);
  };
  /** Haus mit Satteldach: Putz oder Fachwerk, Sockel, Fenster mit Läden, Tür, Schornstein. `ridge` = Richtung des Firsts. */
  const house = (x: number, z: number, w: number, d: number, h: number, o: { wall: number; roof: number; ridge: 'x' | 'z'; front: Side; shutter?: number; timber?: boolean; floors?: number; doorColor?: number; roofH?: number; plain?: boolean }) => {
    const b = { x, z, w, d }, floors = o.floors ?? 1, fh = h / floors;
    S(x, z, w, d, h);
    P(x, 0, z, w, h, d, o.wall); P(x, 0, z, w + 0.3, 0.5, d + 0.3, STONE); // Putz, Sockel
    data.gables.push({ x, z, w: w + 1, d: d + 1, y: Y + h, h: o.roofH ?? Math.min(w, d) * 0.42, rot: o.ridge === 'x' ? 1 : 0, color: o.roof });
    if (o.timber) for (const s of ['s', 'n', 'e', 'w'] as const) {
      const len = along(s) ? w : d, n = Math.max(2, Math.round(len / 2.2));
      for (let k = 0; k <= n; k++) W(b, s, -len / 2 + (k * len) / n, fh * (floors - 1) + 0.4 * (floors === 1 ? 1 : 0), 0.18, fh - (floors === 1 ? 0.4 : 0), 0.1, DARKWOOD);
      for (const y of [fh * (floors - 1), h - 0.2, fh * (floors - 1) + fh * 0.45]) if (y > 0.5) W(b, s, 0, y, len, 0.18, 0.1, DARKWOOD);
    }
    if (!o.plain) for (const s of ['s', 'n', 'e', 'w'] as const) for (let f = 0; f < floors; f++) {
      const len = along(s) ? w : d, n = Math.max(1, Math.floor(len / 3.1));
      for (let k = 0; k < n; k++) { const a = -len / 2 + ((k + 0.5) * len) / n; if (f === 0 && s === o.front && Math.abs(a) < 1.3) continue; windowAt(b, s, a, f * fh + 1.05, 0.95, 1.15, o.shutter); }
    }
    W(b, o.front, 0, 0.1, 1.25, 2.2, 0.1, WHITE); W(b, o.front, 0, 0.1, 1.05, 2.08, 0.13, o.doorColor ?? 0x5a3a24);
    { const [sx, sz] = wall(b, o.front)(0, 0.6); P(sx, 0, sz, along(o.front) ? 1.9 : 1.2, 0.14, along(o.front) ? 1.2 : 1.9, STONE); }
    { const [gx, gz] = wall(b, o.front)(0.95, 0.16); G(gx, 2.05, gz, 0.18, 0.26, 0.18, WARM); }
    P(x + (o.ridge === 'x' ? w * 0.28 : 0.9), h, z + (o.ridge === 'x' ? 0.9 : d * 0.28), 0.7, (o.roofH ?? Math.min(w, d) * 0.42) + 0.7, 0.7, 0x7a4a3c); // Schornstein
    return b;
  };
  /** Weidezaun: Pfosten alle 2 m und zwei Latten, mit Hindernissen. */
  const fence = (x0: number, z0: number, x1: number, z1: number, color = WOOD) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2)), ax = x0 !== x1;
    for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n; P(x, 0, z, 0.12, 1.15, 0.12, color); C(x, z, 1, 1.1); }
    for (const y of [0.45, 0.9]) P((x0 + x1) / 2, y, (z0 + z1) / 2, ax ? len : 0.07, 0.13, ax ? 0.07 : len, color);
  };
  const lamp = (x: number, z: number, h = 4.2) => { P(x, 0, z, 0.14, h, 0.14, 0x2e3338, 'cyl'); P(x, h, z, 0.42, 0.12, 0.42, 0x2e3338); G(x, h - 0.32, z, 0.3, 0.32, 0.3, WARM); C(x, z, 0.16, h); (data.lit ??= []).push({ x, y: Y + 0.09, z, w: 11, d: 11 }); };
  const bench = (x: number, z: number, ax: 'x' | 'z', back: 1 | -1) => { P(x, 0.38, z, ax === 'x' ? 1.7 : 0.45, 0.1, ax === 'x' ? 0.45 : 1.7, WOOD); P(x + (ax === 'z' ? back * 0.22 : 0), 0.48, z + (ax === 'x' ? back * 0.22 : 0), ax === 'x' ? 1.7 : 0.07, 0.45, ax === 'x' ? 0.07 : 1.7, WOOD); for (const s of [-0.65, 0.65]) P(x + (ax === 'x' ? s : 0), 0, z + (ax === 'z' ? s : 0), 0.1, 0.4, 0.1, 0x3a3f46); C(x, z, 0.6, 0.6); };
  const table = (x: number, z: number) => { P(x, 0, z, 0.3, 0.72, 0.3, DARKWOOD); P(x, 0.72, z, 1.8, 0.08, 0.85, WOOD); for (const s of [-1, 1]) { P(x, 0.4, z + s * 0.85, 1.8, 0.08, 0.35, WOOD); P(x, 0, z + s * 0.85, 0.14, 0.4, 0.14, DARKWOOD); } C(x, z, 0.95, 0.8); };
  /** Liegender Stamm: Rinde mit hellen Schnittflächen, Länge entlang x oder z. */
  const log = (x: number, y: number, z: number, len: number, t: number, ax: 'x' | 'z', bark = 0x6a4a30) => { P(x, y, z, ax === 'x' ? len : t, t, ax === 'x' ? t : len, bark, 'round'); P(x, y + t * 0.13, z, ax === 'x' ? len + 0.04 : t * 0.74, t * 0.74, ax === 'x' ? t * 0.74 : len + 0.04, 0xc9a26a, 'round'); };
  const board = () => { // Auftragstafel: zwei Pfosten, Dach, Zettel
    if (!notice) return;
    const b = notice, ax = Math.abs(Math.cos(b.ry)) > 0.5, o = (a: number, out: number): [number, number] => ax ? [b.x + a, b.z + Math.cos(b.ry) * out] : [b.x + Math.sin(b.ry) * out, b.z + a];
    for (const a of [-0.95, 0.95]) { const [x, z] = o(a, 0); P(x, 0, z, 0.12, 2.3, 0.12, DARKWOOD); C(x, z, 0.12, 2.3); }
    const [x, z] = o(0, 0); P(x, 0.95, z, ax ? 1.9 : 0.08, 1.1, ax ? 0.08 : 1.9, 0x8f6b45); P(x, 2.3, z, ax ? 2.4 : 0.8, 0.1, ax ? 0.8 : 2.4, 0x6a3b2a);
    for (const [a, y, c] of [[-0.55, 1.25, 0xf4f1e6], [0.05, 1.4, 0xf2dc6a], [0.55, 1.15, 0xf4f1e6], [-0.1, 1.02, 0xd8e8f0]] as const) { const [px, pz] = o(a, 0.05); P(px, y, pz, ax ? 0.38 : 0.02, 0.5, ax ? 0.02 : 0.38, c); }
    const [lx, lz] = o(0, 0.07); L(lx, 2.12, lz, b.ry, 1.7, 0.22, 'AUFTRÄGE');
  };
  return { Y, P, C, S, G, L, tree, door, W, windowAt, house, fence, lamp, bench, table, log, board };
}
export type Kit = ReturnType<typeof kit>;
