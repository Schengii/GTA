import { KIND, type Mesher } from '../render/mesher';
import { SIDEWALK_H } from './city';
import { BED, type YardSpot } from './courtyards';
import { DARK, STEEL, ZINC, shade } from './roofDetail';
import { makeRng } from './rng';
import type { ModelKit } from './modelKit';

/**
 * Geometrie der Hofausstattung (`courtyards.ts`), rein; Zufall aus `seed`. Bauraum: t entlang der Wand, o von der Wand weg.
 * Gibt zurück, was in der Nähe an die Stelle der Kästen tritt (Modelle aus `scripts/blender/hof.py`); Feuertreppe, Rohr und Leine bleiben, wie sie sind.
 */
type V3 = [number, number, number];
const H = SIDEWALK_H, WOOD = 0x8a6238, LEAF = [0x66805a, 0x728a5e, 0x5a7452];
const LIDS = [0x5a7596, 0xb8a052, 0x55585b, 0x7a6450], CLOTH = [0xe4e1d8, 0xe4e1d8, 0xc08a84, 0x8fa6bc, 0xd6c496, 0xc6c2cc];

export const hasModel = (s: YardSpot) => s.kind !== 'escape' && s.kind !== 'duct' && s.kind !== 'line';
export function buildYard(m: Mesher, s: YardSpot): (k: ModelKit) => void {
  const rnd = makeRng(s.seed), ry = Math.atan2(s.nx, s.nz), c = Math.cos(ry), sn = Math.sin(ry);
  const at = (t: number, y: number, o: number): V3 => [s.x + t * c + o * sn, H + y, s.z - t * sn + o * c];
  const box = (t: number, y: number, o: number, w: number, h: number, d: number, color: number, kind: 0 | 2 = 0, turn = 0, bottom = false) => { const p = at(t, y, o); m.box(p[0], p[1], p[2], w, h, d, color, kind, ry + turn, bottom); };
  const near: [model: string, t: number, y: number, o: number, turn: number, tint?: number, size?: number][] = [];
  const pick = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
  /** Busch aus drei verdrehten Quadern. */
  const bush = (t: number, y: number, o: number, r: number) => { for (let k = 0; k < 3; k++) box(t + (rnd() - 0.5) * r * 0.6, y + k * r * 0.35, o + (rnd() - 0.5) * r * 0.4, r * (1.5 - k * 0.35), r * 0.7, r * (1.3 - k * 0.3), pick(LEAF), 0, k * 0.7 + rnd()); };

  if (s.kind === 'bins') {
    for (let k = 0; k < 3; k++) {
      const t = -0.8 + k * 0.8 + (rnd() - 0.5) * 0.08, turn = (rnd() - 0.5) * 0.16, lid = pick(LIDS);
      box(t, 0.1, 0.5, 0.56, 0.9, 0.62, 0x43474b, 0, turn); box(t, 1.0, 0.5, 0.62, 0.07, 0.72, lid, 0, turn); box(t, 0.86, 0.86, 0.5, 0.06, 0.1, 0x35383b, 0, turn);
      m.rod(at(t - 0.3, 0.12, 0.22), at(t + 0.3, 0.12, 0.22), 0.11, 0x1c1d1f, 6);
      near.push(['Muelltonne', t, 0, 0.5, turn, lid]);
    }
    if (rnd() < 0.5) { near.push(['Muellsack', 1.12, 0, 0.5, 0.5], ['Muellsack', 1.1, 0, 0.88, 2.4, 0, 0.85]); box(1.12, 0, 0.5, 0.34, 0.32, 0.4, 0x26282b, 0, 0.5); box(1.1, 0, 0.82, 0.3, 0.26, 0.28, 0x2d3034, 0, 1); } // Müllsäcke
  } else if (s.kind === 'dumpster') {
    const col = pick([0x6a7f6c, 0x66788e, 0x85898b]), a = at(-0.9, 1.22, 1.12), b = at(0.9, 1.22, 1.12), e = at(0.9, 1.42, 0.14), f = at(-0.9, 1.42, 0.14);
    near.push(['Muellcontainer', 0, 0, 0.63, 0, col]);
    box(0, 0.16, 0.63, 1.7, 1.02, 0.9, col); box(0, 1.1, 0.63, 1.84, 0.1, 1.04, shade(col, 0.8)); m.quad(a, b, e, f, shade(col, 0.6)); m.quad(at(-0.9, 1.18, 1.12), at(0.9, 1.18, 1.12), b, a, shade(col, 0.6));
    for (const q of [-0.45, 0.45]) box(q, 0.3, 1.09, 0.07, 0.75, 0.05, shade(col, 0.75));
    for (const q of [-0.7, 0.7]) for (const o of [0.3, 0.96]) box(q, 0, o, 0.08, 0.17, 0.16, 0x1c1d1f);
  } else if (s.kind === 'bikes') {
    for (let k = 0; k < 2; k++) { // zwei Räder, an einem Bügel längs der Wand
      const o = 0.3 + k * 0.3, dt = k ? 0.35 : -0.3, d = k ? -1 : 1, col = pick([0x9c2f2a, 0x2d5f8c, 0x2f3236, 0x3f7a55, 0xc2b8a0]);
      near.push(['Fahrrad', dt, 0, o, k ? Math.PI : 0, col]);
      const p = (t: number, y: number, q = 0): V3 => at(dt + t * d, y, o + q);
      for (const w of [-0.52, 0.52]) for (let i = 0; i < 8; i++) { const r = (g: number): V3 => p(w + Math.cos(g * Math.PI / 4) * 0.33, 0.34 + Math.sin(g * Math.PI / 4) * 0.33); m.rod(r(i), r(i + 1), 0.022, 0x17181a, 3); }
      const seat = p(-0.2, 0.86), crank = p(-0.06, 0.32), head = p(0.36, 0.84), rear = p(-0.52, 0.34), front = p(0.52, 0.34);
      for (const [x, y] of [[seat, crank], [crank, head], [p(-0.17, 0.74), p(0.35, 0.78)], [rear, crank], [rear, p(-0.17, 0.74)], [p(0.34, 0.98), front]] as [V3, V3][]) m.rod(x, y, 0.02, col, 4);
      m.rod(p(0.34, 0.98, -0.24), p(0.34, 0.98, 0.24), 0.016, 0x17181a, 3); box(dt - 0.21 * d, 0.87, o, 0.26, 0.05, 0.14, 0x17181a);
    }
    near.push(['Radbuegel', 0, 0, 0.45, Math.PI / 2]);
    for (const t of [-0.35, 0.35]) m.rod(at(t, 0, 0.45), at(t, 0.8, 0.45), 0.025, STEEL, 5);
    m.rod(at(-0.36, 0.8, 0.45), at(0.36, 0.8, 0.45), 0.025, STEEL, 5);
  } else if (s.kind === 'crates') {
    const n = 2 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) { // Palettenstapel: Deck, Klötze
      const y = k * 0.145, turn = (rnd() - 0.5) * 0.1;
      near.push(['Europalette', -0.25, y, 0.6, turn]);
      box(-0.25, y + 0.1, 0.6, 1.15, 0.035, 0.85, shade(0xa57c4c, 0.85 + rnd() * 0.3), 0, turn);
      for (const t of [-0.5, 0, 0.5]) box(-0.25 + t, y, 0.6, 0.1, 0.1, 0.8, 0x6f5233, 0, turn);
    }
    for (let k = 0; k < 3; k++) { // Getränkekisten
      const c = pick([0x9c3a34, 0x3d6590, 0x4f7f5a, 0xb08a2e]), turn = (rnd() - 0.5) * 0.2;
      box(0.62, k * 0.29, 0.45, 0.42, 0.27, 0.36, c, 0, turn); near.push(['Getraenkekiste', 0.62, k * 0.275, 0.45, turn, c]);
    }
    if (rnd() < 0.6) { const turn = rnd(); box(-0.3, n * 0.145, 0.6, 0.55, 0.4, 0.42, 0xb08d60, 0, turn); near.push(['Karton', -0.3, n * 0.145, 0.6, turn]); }
  } else if (s.kind === 'bench') {
    near.push(['Bank', 0, 0, 0.42, 0, 0, 0.88], ['Topfpflanze', 1.0, 0, 0.4, s.seed % 6]);
    for (const t of [-0.6, 0.6]) box(t, 0, 0.42, 0.07, 0.42, 0.42, DARK);
    for (const o of [0.27, 0.42, 0.57]) box(0, 0.42, o, 1.5, 0.045, 0.12, WOOD);
    for (const y of [0.62, 0.8]) box(0, y, 0.2, 1.5, 0.12, 0.04, WOOD);
    for (const t of [-0.6, 0.6]) box(t, 0.42, 0.17, 0.05, 0.52, 0.04, DARK);
    box(1.0, 0, 0.4, 0.4, 0.4, 0.4, 0xa0583a, 2); bush(1.0, 0.38, 0.4, 0.34);
  } else if (s.kind === 'planter') {
    const col = pick([0x8f8b82, 0x7a5a3a, 0x5c6166]);
    near.push(['Pflanzkasten', 0, 0, 0.42, s.seed % 2 ? Math.PI : 0, col]);
    box(0, 0, 0.42, 1.8, 0.46, 0.56, col, 2); box(0, 0.4, 0.42, 1.68, 0.07, 0.44, 0x3a2c20);
    for (const t of [-0.58, 0, 0.58]) bush(t, 0.45, 0.42, 0.3 + rnd() * 0.1);
    for (let k = 0; k < 7; k++) box((rnd() - 0.5) * 1.5, 0.66 + rnd() * 0.2, 0.42 + (rnd() - 0.4) * 0.45, 0.08, 0.08, 0.08, pick([0xc2405a, 0xd9b13a, 0xd8d4dc]), 0, rnd());
  } else if (s.kind === 'bed') {
    const r = BED / 2, pv = r + 1.1, q = (x: number, y: number, z: number): V3 => at(x, y, z);
    m.quad(q(-pv, 0.012, pv), q(pv, 0.012, pv), q(pv, 0.012, -pv), q(-pv, 0.012, -pv), 0x8d857a, KIND.paving);
    near.push(['Hofbeet', 0, 0, 0, (s.seed % 4) * Math.PI / 2]);
    for (const k of [-1, 1]) { box(k * (r - 0.14), 0, 0, 0.28, 0.4, BED, 0x8f8b82, 2); box(0, 0, k * (r - 0.14), BED - 0.56, 0.4, 0.28, 0x8f8b82, 2); box(0, 0.4, k * (r - 0.16), BED - 0.2, 0.06, 0.34, WOOD); }
    box(0, 0, 0, BED - 0.5, 0.33, BED - 0.5, 0x3a2c20);
    for (let k = 0; k < 6; k++) { const g = k * 1.047 + rnd() * 0.5; bush(Math.cos(g) * 0.62, 0.3, Math.sin(g) * 0.62, 0.22 + rnd() * 0.1); }
  } else if (s.kind === 'escape') {
    const floors = Math.min(5, Math.floor((s.h - 5.2) / 3)), F = 4.9, W = 3.6, D = 1.15, col = 0x3a3f44, rail = 0x4a5056;
    for (let k = 0; k <= floors; k++) {
      const y = F + k * 3;
      box(0, y, D / 2 + 0.05, W, 0.07, D, col, 0, 0, true);
      for (const yy of [0.5, 1]) { m.rod(at(-W / 2, y + yy, D), at(W / 2, y + yy, D), 0.024, rail, 3); for (const t of [-1, 1]) m.rod(at(t * W / 2, y + yy, 0.02), at(t * W / 2, y + yy, D), 0.024, rail, 3); }
      for (let i = 0; i <= 4; i++) m.rod(at(-W / 2 + i * W / 4, y, D), at(-W / 2 + i * W / 4, y + 1, D), 0.024, rail, 3);
      for (const t of [-1, 1]) m.rod(at(t * W / 2, y - 0.8, 0.02), at(t * W / 2, y, D * 0.85), 0.03, col, 4); // Streben zur Wand
      if (k < floors) { // Treppenlauf zum nächsten Podest, abwechselnd
        const e = k % 2 ? -1 : 1, a = -e * 1.4, b = e * 1.4;
        for (const o of [0.5, 1.05]) m.quad(at(a, y, o), at(b, y + 2.95, o), at(b, y + 3.12, o), at(a, y + 0.2, o), col, 0, true);
        for (let i = 1; i < 10; i++) { const u = i / 10, t = a + (b - a) * u; m.quad(at(t - 0.13, y + u * 3, 1.05), at(t + 0.13, y + u * 3, 1.05), at(t + 0.13, y + u * 3, 0.5), at(t - 0.13, y + u * 3, 0.5), rail, 0, true); }
      }
    }
    for (const t of [-1.6, -1.2]) m.rod(at(t, 2.5, D), at(t, F + 1, D), 0.024, rail, 3); // hochgeschobene Leiter
    for (let y = 2.7; y < F; y += 0.36) m.rod(at(-1.6, y, D), at(-1.2, y, D), 0.016, rail, 3);
  } else if (s.kind === 'duct') {
    const top = s.h + 0.9;
    box(0, 2.95, 0.3, 0.75, 0.6, 0.55, ZINC); m.rod(at(0, 3.5, 0.32), at(0, top, 0.32), 0.19, 0xa4abb0, 8);
    for (let y = 4.6; y < s.h; y += 3) { m.rod(at(0, y, 0.32), at(0, y + 0.07, 0.32), 0.215, 0x7c8388, 8); box(0, y, 0.1, 0.1, 0.07, 0.2, DARK); }
    m.rod(at(0, top, 0.32), at(0, top + 0.22, 0.32), 0.3, 0x7c8388, 8, 0.08);
  } else if (s.kind === 'line') {
    const y = 5.9, sag = (o: number) => y - 0.3 * Math.sin((o / s.len) * Math.PI);
    for (let i = 0; i < 4; i++) m.rod(at(0, sag(i * s.len / 4), i * s.len / 4), at(0, sag((i + 1) * s.len / 4), (i + 1) * s.len / 4), 0.012, 0xc9c9c4, 3);
    for (let o = 0.7; o < s.len - 1; ) { // Hemden, Handtücher, Laken
      const w = 0.35 + rnd() * 0.6, h = 0.5 + rnd() * 0.6, sway = (rnd() - 0.5) * 0.16;
      m.quad(at(sway, sag(o) - h, o), at(sway, sag(o + w) - h, o + w), at(0, sag(o + w), o + w), at(0, sag(o), o), pick(CLOTH), 0, true);
      o += w + 0.12 + rnd() * 0.5;
    }
  }
  return (k) => { for (const [model, t, y, o, turn, tint, size] of near) { const p = at(t, y, o); k.put(model, p[0], p[1], p[2], ry + turn, tint, size); } };
}
