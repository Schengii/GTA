import { KIND, type Mesher } from '../render/mesher';
import { type SiteSpot, SIDEWALK_H } from './city';
import { footbridge, parkingDeck, type Swap } from './deckDetail';
import { PLAZA_BED } from './footbridge';
import { CONCRETE, DARK, STEEL, ZINC, acUnit, disc, shade } from './roofDetail';
import { hashCoords, makeRng } from './rng';
import { carModel } from '../vehicles/carData';
import type { NearItem } from './nearSwap';

/** Ausstattung der Sondergrundstücke (`ChunkData.sites`): Baustelle, Schrottplatz, offener Parkplatz, kleiner Platz. Rein; Zufall aus `seed`. */
type V3 = [number, number, number];
const H = SIDEWALK_H, GLASS = 0x2d4256, YELLOW = 0xe0a800;

/** Zeichnet die einfachen Teile und meldet dazu die feine Fassung aus Blender (`scripts/blender/baustelle.py`) an; (x, z) = Mitte, r = Radius. */
const swapper = (m: Mesher, items?: NearItem[]): Swap => (x, z, r, far, near) => { const from = m.tris * 3; far(); items?.push({ x, z, r, from, to: m.tris * 3, near }); };
/** So nah (m) steht die Fußgängerbrücke als Modell; Anstrich je Brücke. */
export const STEG_NEAR = 95;
const STEG_PAINT = [0x2f5d8a, 0x3f7a5c, 0x9a4632, 0x5b6670];
/** Laufkatze, Kabine und Last des Krans sind von weit unten zu sehen. */
const CRANE_R = 22;

/** Liegende Walze mit Deckeln (Reifen, Rohre) entlang der waagerechten Richtung (dx, dz). */
function drum(m: Mesher, x: number, y: number, z: number, dx: number, dz: number, len: number, r: number, color: number, seg = 8, hub = color) {
  const a: V3 = [x - dx * len / 2, y, z - dz * len / 2], b: V3 = [x + dx * len / 2, y, z + dz * len / 2];
  m.rod(a, b, r, color, seg);
  for (const [c, s] of [[a, -1], [b, 1]] as [V3, number][]) {
    const p = (i: number): V3 => { const t = s * (i / seg) * Math.PI * 2; return [c[0] + dz * Math.cos(t) * r, c[1] + Math.sin(t) * r, c[2] - dx * Math.cos(t) * r]; };
    for (let k = 0; k < seg; k += 2) m.quad(c, p(k), p(k + 1), p(k + 2), hub);
  }
}

/** Gitterträger (Kran): vier Gurte, Streben im Zickzack; `up` = entlang y, sonst entlang x (auch negativ). */
function lattice(m: Mesher, x: number, y: number, z: number, len: number, w: number, up: boolean, color = YELLOW) {
  const h = w / 2, at = (t: number, a: number, b: number): V3 => up ? [x + a * h, y + t, z + b * h] : [x + t, y + (a + 1) * h, z + b * h];
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.rod(at(0, a, b), at(len, a, b), 0.075, color, 4);
  const n = Math.max(1, Math.round(Math.abs(len) / (w * 1.25))), s = len / n;
  for (let k = 0; k < n; k++) {
    const e = k % 2 ? 1 : -1;
    for (const q of [-1, 1]) { m.rod(at(k * s, q, -e), at((k + 1) * s, q, e), 0.035, color, 3); m.rod(at(k * s, -e, q), at((k + 1) * s, e, q), 0.035, color, 3); }
  }
}

/** Schütthaufen: Kegel mit unregelmäßigem Rand. */
function heap(m: Mesher, x: number, y: number, z: number, r: number, h: number, color: number) {
  const n = 10, key = Math.round(x) * 31 + Math.round(z);
  const p = (k: number, f: number, yy: number): V3 => { const a = (-k / n) * Math.PI * 2, q = r * f * (0.82 + 0.3 * ((hashCoords(k % n, key, 9) % 100) / 100)); return [x + Math.cos(a) * q, y + yy, z + Math.sin(a) * q]; };
  for (let k = 0; k < n; k++) {
    const c = shade(color, 0.86 + 0.07 * (k % 4)), top: V3 = [x, y + h, z];
    m.quad(p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.5, h * 0.65), p(k, 0.5, h * 0.65), c, KIND.concrete); m.quad(p(k, 0.5, h * 0.65), p(k + 1, 0.5, h * 0.65), top, top, c, KIND.concrete);
  }
}

/** Minibagger mit angehobenem Arm. */
function digger(m: Mesher, x: number, z: number, ry: number) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (a: number, y: number, b: number): V3 => [x + a * c + b * s, H + y, z - a * s + b * c];
  const part = (a: number, y: number, b: number, w: number, h: number, d: number, color: number) => { const p = at(a, y, b); m.box(p[0], p[1], p[2], w, h, d, color, 0, ry); };
  for (const o of [-0.72, 0.72]) part(0, 0, o, 2.3, 0.55, 0.42, 0x23262a);
  part(0.1, 0.55, 0, 2, 0.5, 1.5, YELLOW); part(-0.75, 1.05, 0, 0.75, 0.6, 1.5, YELLOW); part(0.35, 1.05, 0.35, 0.95, 1.15, 0.8, GLASS); part(0.35, 2.2, 0.35, 1.1, 0.1, 0.95, YELLOW);
  m.rod(at(0.9, 1, -0.35), at(2.2, 2.7, -0.35), 0.16, YELLOW, 4); m.rod(at(2.2, 2.7, -0.35), at(3.2, 1.4, -0.35), 0.12, YELLOW, 4); part(3.2, 0.85, -0.35, 0.55, 0.6, 0.7, DARK);
}

/** Bauzaun aus Feldern von etwa 3,4 m mit Betonfüßen, Gitter und einzelnen Planen. */
function siteFence(m: Mesher, sw: Swap, ax: number, az: number, bx: number, bz: number, rnd: () => number) {
  const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 3.4)), alongZ = ax === bx;
  const p = (t: number, y: number): V3 => [ax + (bx - ax) * t, H + y, az + (bz - az) * t];
  sw((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) / 2, () => {
    for (let k = 0; k <= n; k++) { const q = p(k / n, 0); m.box(q[0], H, q[2], alongZ ? 0.7 : 0.24, 0.14, alongZ ? 0.24 : 0.7, CONCRETE, KIND.concrete); m.rod(q, p(k / n, 2), 0.03, STEEL, 4); }
  }, (kit) => { for (let k = 0; k <= n; k++) { const q = p(k / n, 0); kit.put('Bauzaunfuss', q[0], H, q[2], alongZ ? Math.PI / 2 : 0); } });
  m.quad(p(0, 0.18), p(1, 0.18), p(1, 1.95), p(0, 1.95), 0x9aa2a8, KIND.mesh, true);
  for (const y of [0.18, 1.95]) m.rod(p(0, y), p(1, y), 0.022, STEEL, 4);
  for (let k = 0; k < n; k++) if (rnd() < 0.45) m.quad(p((k + 0.04) / n, 0.35), p((k + 0.96) / n, 0.35), p((k + 0.96) / n, 1.8), p((k + 0.04) / n, 1.8), [0x2f6fa8, 0xd2d0c6, 0xd09a10, 0x3f7a4a][Math.floor(rnd() * 4)], 0, true);
}

/** Baustelle: Bauzaun, Turmdrehkran, Gerüst, Schalung und Bewehrung am Rohbau, Bagger, Erdhaufen, Rohre, Bautoilette. */
function construction(m: Mesher, s: SiteSpot, sw: Swap) {
  const { x, z } = s, half = s.w / 2, rnd = makeRng(s.seed);
  siteFence(m, sw, x - half, z - half, x + half, z - half, rnd); siteFence(m, sw, x - half, z - half, x - half, z + half, rnd); siteFence(m, sw, x + half, z - half, x + half, z + half, rnd);
  siteFence(m, sw, x - half, z + half, x - 3.2, z + half, rnd); siteFence(m, sw, x + 3.2, z + half, x + half, z + half, rnd);
  // Turmdrehkran
  const kx = x + half - 2.2, kz = z - half + 2.2, top = H + 23.4, hx = kx - 10.6;
  lattice(m, kx, H + 0.5, kz, 22.9, 1.1, true);
  sw(kx, kz, 2, () => m.box(kx, H, kz, 2.6, 0.5, 2.6, CONCRETE, KIND.concrete), (k) => k.put('Kranfuss', kx, H, kz).put('Kranleiter', kx, H + 0.5, kz - 0.32));
  const crane = () => {
    m.box(kx, top, kz, 1.5, 0.5, 1.5, DARK); m.box(kx - 0.2, top - 1.6, kz + 1.35, 1.3, 1.7, 1.2, 0xd2d0c6); m.box(kx - 0.87, top - 1.0, kz + 1.35, 0.04, 0.9, 1.0, GLASS); m.box(kx - 0.2, top - 1.0, kz + 1.96, 1.1, 0.9, 0.04, GLASS);
    m.box(kx + 4.6, top - 0.9, kz, 1.7, 1.8, 1.2, 0x8b8d8a, KIND.concrete, 0, true); // Gegengewicht
    for (const o of [-0.15, 0.15]) m.rod([hx + o, top + 0.5, kz], [hx + o, H + 16.6, kz], 0.02, DARK, 3);
    m.box(hx, top + 0.2, kz, 1, 0.3, 0.8, DARK, 0, 0, true); m.box(hx, H + 16.1, kz, 0.5, 0.6, 0.4, 0xc0392b, 0, 0, true);
    for (const o of [-1.1, 1.1]) m.rod([hx, H + 16.1, kz], [hx + o, H + 14.6, kz], 0.02, DARK, 3);
    for (let k = 0; k < 5; k++) m.box(hx, H + 14.3 + (k % 2) * 0.14, kz - 0.4 + k * 0.2, 3.4, 0.12, 0.16, 0x9a6b42, 0, 0, true); // Bohlen am Haken
  };
  sw(kx, kz, CRANE_R, crane, (k) => k.put('Krankopf', kx, top, kz).put('Krankabine', kx - 0.2, top - 1.6, kz + 1.35, -Math.PI / 2));
  lattice(m, kx + 0.5, top + 0.5, kz, -15.5, 0.9, false); lattice(m, kx + 0.5, top + 0.5, kz, 5, 0.9, false); lattice(m, kx, top + 0.5, kz, 4, 0.8, true);
  m.rod([kx, top + 4.4, kz], [kx - 11.5, top + 1.4, kz], 0.035, DARK, 3); m.rod([kx, top + 4.4, kz], [kx + 4.4, top + 1.4, kz], 0.035, DARK, 3);
  // Rohbau (Stützen und Decken stehen als Props): Bewehrung, Schalungsstützen, Ziegelwand, Absturzsicherung
  const rz = z - 1;
  for (const a of [-4, 4]) for (const b of [-4, 4]) for (const p of [-0.2, 0.2]) for (const q of [-0.2, 0.2]) m.rod([x + a + p, H + 7.5, rz + b + q], [x + a + p, H + 8.6, rz + b + q], 0.025, 0x7a4a34, 3);
  for (let a = -3; a <= 3; a += 2) for (let b = -3; b <= 3; b += 2) m.rod([x + a, H + 3.8, rz + b], [x + a, H + 7.1, rz + b], 0.05, 0xc9472f, 4);
  sw(x, rz - 4.3, 3.6, () => { for (let a = 0; a < 7; a++) m.box(x - 3.1 + a * 1.03, H, rz - 4.3, 1.04, [2.8, 2.8, 2.1, 1.7, 1.7, 1.0, 0.6][a], 0.28, a % 2 ? 0xa65b43 : 0x9c523c, KIND.concrete); }, (k) => k.put('Ziegelwand', x, H, rz - 4.3));
  // Material im Rohbau (Hindernisse in city.ts): Ziegel, Zement, Betonmischer, Schubkarre
  sw(x, rz, 3.4, () => {
    m.box(x - 2.4, H, rz - 2.9, 1.2, 1.0, 0.86, 0x9c523c, KIND.concrete); m.box(x + 3, H, rz + 1.6, 1.1, 0.6, 0.76, 0xc2b79c);
    m.rod([x + 1.4, H + 0.5, rz + 2.2], [x + 1.4, H + 1.25, rz + 2.6], 0.38, 0xd8641c, 8); m.box(x + 1.4, H, rz + 2.2, 0.9, 0.5, 0.8, 0x3a6f9c); m.box(x - 0.3, H + 0.3, rz + 2.6, 0.6, 0.28, 1, 0x4a7a52, 0, 0.5, true);
  }, (k) => k.put('Ziegelpalette', x - 2.4, H, rz - 2.9, 0.08).put('Zementpalette', x + 3, H, rz + 1.6, Math.PI / 2 - 0.1).put('Betonmischer', x + 1.4, H, rz + 2.2, 0.3).put('Schubkarre', x - 0.3, H, rz + 2.6, 0.9));
  for (const b of [-4.6, 4.6]) {
    for (const yy of [4.2, 4.7]) m.box(x, H + yy, rz + b, 9.4, 0.12, 0.04, 0xb98a58, 0, 0, true);
    for (let a = -4.4; a <= 4.5; a += 2.2) m.rod([x + a, H + 3.8, rz + b], [x + a, H + 4.9, rz + b], 0.03, STEEL, 4);
  }
  // Gerüst an der Westseite
  const gx = x - 5.7;
  sw(gx, rz, 4.4, () => {
  for (let a = -4.4; a <= 4.5; a += 2.2) {
    for (const o of [-0.4, 0.4]) m.rod([gx + o, H, rz + a], [gx + o, H + 8.4, rz + a], 0.035, ZINC, 4);
    if (a < 4) { const y0 = H + (a < -1 ? 0.2 : 4); m.rod([gx - 0.4, y0, rz + a], [gx - 0.4, y0 + 2, rz + a + 2.2], 0.025, ZINC, 3); }
  }
  for (const yy of [2.1, 4.1, 6.1]) { m.box(gx, H + yy, rz, 0.75, 0.06, 9, 0xa87a4a, 0, 0, true); m.rod([gx - 0.4, H + yy + 1, rz - 4.4], [gx - 0.4, H + yy + 1, rz + 4.4], 0.025, ZINC, 4); }
  }, (k) => k.put('Geruest', gx, H, rz));
  sw(x + 6.2, z + 5.2, 2, () => digger(m, x + 6.2, z + 5.2, 2.4), (k) => k.put('Minibagger', x + 6.2, H, z + 5.2, 2.4 + Math.PI / 2));
  sw(x + 6.6, z + 1, 1.6, () => heap(m, x + 6.6, H, z + 1, 1.6, 1, 0x7a6549), (k) => k.put('Haufen', x + 6.6, H, z + 1, 0.4, 0x7a6549, [1.6, 1, 1.6]));
  sw(x - 0.5, z + 6.2, 1.3, () => heap(m, x - 0.5, H, z + 6.2, 1.3, 0.7, 0x9d9688), (k) => k.put('Haufen', x - 0.5, H, z + 6.2, 2.6, 0x9d9688, [1.3, 0.7, 1.3]));
  sw(x - 0.2, z + half - 1.6, 1.4, () => { for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) drum(m, x - 0.2, H + 0.22 + k * 0.33, z + half - 1.6 + (i + k / 2) * 0.4 - 0.4, 1, 0, 2.6, 0.19, 0xc76b2e, 6, 0x3a2a20); }, (k) => k.put('Rohrstapel', x - 0.2, H, z + half - 1.6));
  const wx = x + half - 1.2, wz = z + half - 1.2; // Bautoilette
  sw(wx, wz, 0.8, () => { m.box(wx, H, wz, 1.1, 2.1, 1.1, 0x2f7fb0); m.box(wx, H + 2.1, wz, 1.2, 0.12, 1.2, 0xd2d0c6); m.box(wx, H + 0.15, wz - 0.57, 0.7, 1.75, 0.04, 0x245f85); }, (k) => k.put('Bautoilette', wx, H, wz, Math.PI));
  sw(x - half + 3.6, z + half - 1.2, 3, () => { for (const yy of [0, 2.6]) for (let k = 0; k < 12; k++) m.box(x - half + 0.9 + k * 0.49, H + yy + 0.12, z + half - 1.2, 0.05, 2.36, 0.04, 0x3b3f43); }, (k) => k.put('Containerfront', x - half + 3.6, H, z + half - 1.2).put('Containerseite', x - half + 3.6, H, z + half - 3.6, Math.PI).put('Containertueren', x - half + 6.6, H, z + half - 2.4, Math.PI / 2).put('Containertueren', x - half + 0.6, H, z + half - 2.4, -Math.PI / 2)); // Sicken der Container
}

/** Ausgeschlachtetes Auto: zerbeulter Aufbau mit eingedrücktem Dach, leeren Fenstern und teils fehlenden Rädern; 0,7 bis 0,8 m hoch. */
function wreck(m: Mesher, x: number, y: number, z: number, ry: number, color: number, rnd: () => number) {
  const c = Math.cos(ry), s = Math.sin(ry), dent = () => (rnd() - 0.5) * 0.14, w = 0.84, roof = 0.62 + rnd() * 0.18;
  const p = (a: number, yy: number, b: number): V3 => [x + a * c + b * s, y + yy, z - a * s + b * c];
  /** Körper aus Querschnitten [Längslage, Höhe, halbe Breite], unten und oben. */
  const solid = (low: V3[], high: V3[], col: number, side: number) => {
    const L = (i: number, k: number, up: boolean) => { const v = (up ? high : low)[i]; return p(v[0], v[1], k * v[2]); }, e = low.length - 1;
    for (let i = 0; i < e; i++) {
      m.quad(L(i, 1, false), L(i + 1, 1, false), L(i + 1, 1, true), L(i, 1, true), side); m.quad(L(i + 1, -1, false), L(i, -1, false), L(i, -1, true), L(i + 1, -1, true), side);
      m.quad(L(i, 1, true), L(i + 1, 1, true), L(i + 1, -1, true), L(i, -1, true), col);
    }
    m.quad(L(0, -1, false), L(0, 1, false), L(0, 1, true), L(0, -1, true), side); m.quad(L(e, 1, false), L(e, -1, false), L(e, -1, true), L(e, 1, true), side);
  };
  const xs = [-2, -1.2, 0, 1.1, 2];
  solid(xs.map((a) => [a, 0.12, w]), xs.map((a, i) => [a, (i === 4 || i === 0 ? 0.4 : 0.47) + dent(), w + dent() * 0.5]), color, shade(color, 0.85));
  solid([[-1.3, 0.42, w - 0.06], [-0.2, 0.42, w - 0.06], [0.85, 0.42, w - 0.06]], [[-0.95, roof - 0.02, w - 0.2], [-0.2, roof + dent() * 0.5, w - 0.18], [0.35, roof - 0.04, w - 0.2]], color, 0x15181b); // leere Fensterhöhlen
  for (const a of [-1.25, 1.25]) for (const b of [-1, 1]) { const q = p(a, 0.2, b * w); if (rnd() < 0.35) drum(m, q[0], q[1], q[2], s, c, 0.2, 0.28, 0x17181a, 8, 0x6b6f73); else drum(m, q[0], q[1], q[2], s, c, 0.06, 0.26, 0x101214); }
  for (const b of [-0.55, 0.55]) { const q = p(2.0, 0.22, b); m.box(q[0], q[1], q[2], 0.06, 0.13, 0.28, 0x2a2d30, 0, ry); }
}

/** Schrottplatz: Autostapel, Säulenkran mit Greifer über dem Schrotthaufen, Presspakete, Reifenstapel, Bürocontainer. */
function scrapyard(m: Mesher, s: SiteSpot, sw: Swap) {
  const { x, z } = s, out = s.out ?? 1, rnd = makeRng(s.seed), col = [0x7a3b2e, 0x8d9296, 0x3a5a7a, 0x9a8440, 0x5a2f2f, 0x4a4f55, 0x4f6b4a, 0xb9b4a6];
  const pick = () => col[Math.floor(rnd() * col.length)];
  for (const [i, [dx, dz, n]] of (s.stacks ?? []).entries()) {
    const cars = Array.from({ length: n }, (_, k) => ({ x: x + dx + (rnd() - 0.5) * 0.4, y: H + 0.04 + k * 0.72, z: z + dz + (rnd() - 0.5) * 0.3, ry: (rnd() - 0.5) * 0.22 + (rnd() < 0.5 ? Math.PI : 0), color: pick(), model: `Wrack-${((i + k) % 3) + 1}` }));
    sw(x + dx, z + dz, 2, () => { for (const c of cars) wreck(m, c.x, c.y, c.z, c.ry, c.color, rnd); }, (k) => { for (const c of cars) k.put(c.model, c.x, c.y, c.z, c.ry + Math.PI / 2, c.color); });
  }
  // Säulenkran mit Mehrschalengreifer
  const kx = x + 8, kz = z - out * 8, gx = x + 1, gz = z - out * 8.2;
  lattice(m, kx, H + 0.45, kz, 8.6, 0.7, true); lattice(m, kx + 0.4, H + 8.6, kz, -8.4, 0.6, false);
  sw(kx - 3.5, kz, 5, () => {
  m.box(kx, H, kz, 1.8, 0.45, 1.8, CONCRETE, KIND.concrete); m.box(kx + 0.9, H + 8.2, kz, 1, 1, 0.9, 0x55595d, 0, 0, true);
  m.box(kx - 0.3, H + 6.6, kz + out * 0.9, 1.1, 1.5, 1, 0xd8b23a, 0, 0, true); m.box(kx - 0.87, H + 7.1, kz + out * 0.9, 0.04, 0.8, 0.8, GLASS);
  for (const o of [-0.1, 0.1]) m.rod([gx + o, H + 8.6, kz], [gx + o, H + 3.9, kz], 0.02, DARK, 3);
  m.box(gx, H + 3.4, kz, 0.7, 0.5, 0.7, 0xc0392b, 0, 0, true);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), q = (r: number, y: number): V3 => [gx + u * r, H + y, kz + v * r];
    m.rod(q(0.25, 3.4), q(0.75, 2.8), 0.09, 0x3a3d41, 4); m.rod(q(0.75, 2.8), q(0.3, 2.2), 0.08, 0x3a3d41, 4, 0.02);
  }
  }, (k) => k.put('Schrottkran', kx, H, kz).put('Krankabine', kx - 0.3, H + 6.6, kz + out * 0.9, -Math.PI / 2).put('Greifer', gx, H + 2.15, kz, 0.3));
  sw(gx, gz, 1.5, () => {
  heap(m, gx, H, gz, 1.5, 0.9, 0x5b4a40);
  for (let k = 0; k < 22; k++) { const a = rnd() * 6.28, q = rnd() * 1.25; m.box(gx + Math.cos(a) * q, H + 0.75 * (1 - q / 1.5), gz + Math.sin(a) * q, 0.3 + rnd() * 0.6, 0.1 + rnd() * 0.25, 0.2 + rnd() * 0.4, pick(), 0, rnd() * 3); } // Blechteile
  }, (k) => k.put('Schrotthaufen', gx, H, gz));
  const bales = Array.from({ length: 9 }, (_, k) => ({ x: x - 8.6 + (k % 3) * 1.05, y: H + 0.04 + Math.floor(k / 6) * 0.72, z: z - out * (8.6 - Math.floor((k % 6) / 3) * 0.85), color: shade(pick(), 0.75), ry: (rnd() - 0.5) * 0.12 })); // Presspakete am Zaun
  sw(x - 7.6, z - out * 8.2, 1.6, () => { for (const b of bales) m.box(b.x, b.y, b.z, 0.95, 0.7, 0.75, b.color, KIND.concrete, b.ry); }, (k) => bales.forEach((b, i) => k.put('Presspaket', b.x, b.y, b.z, b.ry + (i % 2) * Math.PI, b.color)));
  const tyres = [[8.6, 0, 5], [8.9, 1.1, 3], [8, 1.2, 4]];
  sw(x + 8.5, z + out * 0.8, 1, () => { for (const [dx, dz, n] of tyres) {
    for (let k = 0; k < n; k++) { const y0 = H + 0.04 + k * 0.22; m.rod([x + dx, y0, z + out * dz], [x + dx, y0 + 0.2, z + out * dz], 0.34 - (k % 2) * 0.02, k % 2 ? 0x202225 : 0x17181a, 8); }
    disc(m, x + dx, H + 0.04 + n * 0.22 - 0.02, z + out * dz, 0.34, 0x1e2022); disc(m, x + dx, H + 0.045 + n * 0.22 - 0.02, z + out * dz, 0.19, 0x070808);
  } }, (kit) => { for (const [dx, dz, n] of tyres) for (let k = 0; k < n; k++) kit.put('Altreifen', x + dx + ((k * 7) % 3 - 1) * 0.03, H + 0.04 + k * 0.205, z + out * dz + ((k * 5) % 3 - 1) * 0.03, k * 1.3); });
  for (const [dx, dz, r] of [[2, 2, 0.6], [-3, 4, 0.45], [5, 1, 0.5]]) disc(m, x + dx, H + 0.05, z + out * dz, r, 0x2a2724, 12); // Ölflecken
  // Bürocontainer (das Haus steht in den Chunk-Daten): Trapezblech, Fenster, Tür, Stufe, Klimagerät
  const cx = x - 7, cz = z + out * ((s.d + 2) / 2 - 3), W = 5.6, D = 5.2, h = 2.6, fx = cx + W / 2 + 0.1;
  sw(cx, cz, 2.6, () => {
  for (const e of [-1, 1]) {
    m.box(cx, H, cz + e * (D / 2 + 0.03), W + 0.12, h, 0.06, 0x3f6f9c); m.box(cx + e * (W / 2 + 0.03), H, cz, 0.06, h, D + 0.12, 0x3f6f9c);
    for (let k = 0; k <= 13; k++) m.box(cx - W / 2 + (k * W) / 13, H + 0.1, cz + e * (D / 2 + 0.07), 0.14, h - 0.2, 0.04, 0x35608a);
    for (let k = 0; k <= 12; k++) m.box(cx + e * (W / 2 + 0.07), H + 0.1, cz - D / 2 + (k * D) / 12, 0.04, h - 0.2, 0.14, 0x35608a);
  }
  m.box(cx, H + h, cz, W + 0.2, 0.1, D + 0.2, 0xb9bcbe); acUnit(m, cx - 1.4, H + h + 0.1, cz, false);
  m.box(fx, H + 0.12, cz - out * 1.4, 0.06, 2.05, 0.95, 0xd2d0c6); m.box(fx + 0.4, H, cz - out * 1.4, 0.8, 0.14, 1.2, 0x7d8286); m.box(fx, H + 0.95, cz + out * 0.8, 0.06, 1.15, 1.9, 0xd2d0c6); m.box(fx + 0.03, H + 1.03, cz + out * 0.8, 0.04, 0.99, 1.7, GLASS);
  m.box(cx, H + 0.95, cz + out * (D / 2 + 0.1), 2, 1.15, 0.06, 0xd2d0c6); m.box(cx, H + 1.03, cz + out * (D / 2 + 0.12), 1.8, 0.99, 0.06, GLASS);
  }, (k) => { k.put(out > 0 ? 'Buerocontainer' : 'Buerocontainer-r', cx, H, cz); if (carModel('Klimageraet')) k.put('Klimageraet', cx - 1.4, H + h + 0.09, cz); });
}

/** Offener Parkplatz: Pflanzstreifen hinter den Reihen, Radstopper, Pfeile, Ölflecken und Parkscheinautomat. */
function carPark(m: Mesher, s: SiteSpot, sw: Swap) {
  const { x, z } = s, half = s.w / 2, n = Math.floor((s.w - 2) / 2.6), x0 = x - n * 1.3;
  for (const r of [-1, 1]) {
    const bz = z + r * (half - 0.75);
    m.box(x, H, bz, s.w - 0.6, 0.16, 1.1, 0xa9a69e, KIND.concrete); m.box(x, H + 0.16, bz, s.w - 0.8, 0.06, 0.9, 0x4f7a3e, KIND.grass);
    for (let q = 0; q < 3; q++) { // je Drittel der Reihe eine Gruppe
      const bush = [q * 3, q * 3 + 1, q * 3 + 2].map((k) => ({ x: x - half + 1.2 + k * ((s.w - 2.4) / 8), h: hashCoords(k, s.seed % 997, 61 + r) % 100 }));
      const stops = Array.from({ length: n }, (_, k) => k).filter((k) => Math.floor((k * 3) / n) === q).map((k) => x0 + k * 2.6 + 1.3);
      sw(bush[1].x, bz, 2.5, () => {
        for (const b of bush) m.box(b.x, H + 0.2, bz, 1.1 + b.h * 0.004, 0.35 + b.h * 0.003, 0.62, b.h % 2 ? 0x3b6530 : 0x4a7438, KIND.grass, b.h * 0.004);
        for (const sx of stops) m.box(sx, H + 0.04, z + r * 7.55, 1.7, 0.12, 0.16, 0xb4b1a7, KIND.concrete);
      }, (k) => { for (const b of bush) k.put('Heckenbusch', b.x, H + 0.2, bz, b.h * 0.004 + (b.h % 2) * Math.PI, undefined, [1.1 + b.h * 0.003, 0.9 + b.h * 0.005, 1]); for (const sx of stops) k.put('Radstopp', sx, H + 0.04, z + r * 7.55); });
    }
  }
  for (const e of [-1, 1]) { // Richtungspfeile in der Gasse
    const ax = x + e * 4.5, az = z + e * 1.2, y = H + 0.05, tip: V3 = [ax + e * 1.7, y, az];
    m.box(ax, H + 0.04, az, 1.6, 0.01, 0.16, 0xd8d8d0); m.quad([ax + e * 0.8, y, az + 0.4], tip, tip, [ax + e * 0.8, y, az - 0.4], 0xd8d8d0, 0, true);
  }
  for (const [dx, dz] of [[4, 2], [-5, -1.5], [1.5, 6]]) disc(m, x + dx, H + 0.046, z + dz, 0.28, 0x232428);
  const tx = x + half - 2, tz = z + half - 0.75;
  sw(tx, tz, 0.5, () => { m.box(tx, H + 0.16, tz, 0.5, 1.5, 0.4, 0x2f5f94); m.box(tx, H + 1.1, tz - 0.2, 0.34, 0.3, 0.03, 0xbfe0d0, KIND.glow); m.box(tx, H + 1.66, tz, 0.56, 0.06, 0.46, 0xd2d0c6); }, (k) => k.put('Parkautomat', tx, H + 0.16, tz, Math.PI));
}

/** Kleiner Platz neben einer Brückentreppe: Pflaster, Beet mit Stauden unter zwei Bäumen, zwei Bänke, Abfallkorb. */
function plaza(m: Mesher, s: SiteSpot, sw: Swap) {
  const side = s.stair ?? 1, y = H + 0.012, bed = s.x + side * (s.w / 2 - PLAZA_BED / 2), d = s.d - 1, bx = bed - side * (PLAZA_BED / 2 + 0.5);
  m.box(s.x, H, s.z, s.w, 0.012, s.d, 0xa8937c, KIND.paving);
  m.box(bed, y, s.z, PLAZA_BED, 0.34, d, 0x9a968c, KIND.concrete); m.box(bed, y + 0.34, s.z, PLAZA_BED - 0.4, 0.05, d - 0.4, 0x55803f, KIND.grass);
  const plants = Array.from({ length: 16 }, (_, k) => { const h = hashCoords(k, s.seed % 4001, 71) >>> 0; return { h, q: 0.35 + (h % 7) * 0.05, x: bed + (((h % 97) / 97) - 0.5) * (PLAZA_BED - 1.1), z: s.z + ((((h >>> 7) % 97) / 97) - 0.5) * (d - 1.4) }; });
  sw(bed, s.z, d / 2, () => { for (const { h, q, x, z } of plants) m.box(x, y + 0.38, z, q, q * 0.8, q, [0x3d6a30, 0x557f3b, 0xb05a7a, 0xd0a83a, 0x6f5fa0][h % 5], KIND.grass, h % 3); },
    (k) => { for (const { h, q, x, z } of plants) k.put(['Staude', 'Staude', 'Staude-rosa', 'Staude-gelb', 'Staude-rosa'][h % 5], x, y + 0.37, z, h % 7, undefined, 0.8 + q); });
  sw(bx, s.z, s.d * 0.27, () => {
  for (const k of [-1, 1]) { // Bänke vor dem Beet
    const bz = s.z + k * s.d * 0.27;
    for (let i = 0; i < 3; i++) m.box(bx - 0.16 + i * 0.16, y + 0.43, bz, 0.13, 0.05, 1.8, 0x8a6240, 0, 0, true);
    for (let i = 0; i < 2; i++) m.box(bx + side * 0.27, y + 0.62 + i * 0.17, bz, 0.05, 0.12, 1.8, 0x8a6240);
    for (const o of [-0.7, 0.7]) m.box(bx, y, bz + o, 0.46, 0.43, 0.07, DARK);
  }
  m.rod([bx, y, s.z], [bx, y + 0.85, s.z], 0.24, 0x3b4a42, 8); disc(m, bx, y + 0.8, s.z, 0.23, 0x141816);
  }, (k) => { for (const e of [-1, 1]) k.put('Bank', bx, y, s.z + e * s.d * 0.27, side > 0 ? -Math.PI / 2 : Math.PI / 2); k.put('Muelleimer', bx, y, s.z, side > 0 ? -Math.PI / 2 : Math.PI / 2); });
}

/** `items`: nimmt die Gruppen auf, die in der Nähe als Modell erscheinen (`NearSwap`). */
export function buildSite(m: Mesher, s: SiteSpot, items?: NearItem[]) {
  const sw = swapper(m, items);
  if (s.kind === 'deck') parkingDeck(m, s, carModel('Radstopper') ? sw : undefined); else if (s.kind === 'steg') {
    const from = m.tris * 3;
    footbridge(m, s);
    items?.push({ x: s.x, z: s.z, r: 0, from, to: m.tris * 3, reach: STEG_NEAR, ready: () => !!carModel('Fussgaengersteg'), near: (k) => k.put('Fussgaengersteg', s.x, 0, s.z, 0, STEG_PAINT[Math.abs(Math.round(s.x / 62) + Math.round(s.z / 62)) % 4]) });
  }
  else if (s.kind === 'build') construction(m, s, sw); else if (s.kind === 'scrap') scrapyard(m, s, sw); else if (s.kind === 'park') carPark(m, s, sw); else plaza(m, s, sw);
}
