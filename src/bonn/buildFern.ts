/**
 * Netze der Fernfassung (`fern.worker.ts`): Aus einem Block (`fernFormat.ts`) werden Gelände, Häuser und Brücken als ein Netz, dazu Bäume und Laternen als
 * Listen. Felder ohne Bonner Kachel füllt die Geländefunktion der Spielwelt (`Wild`). Rein, ohne Three.js.
 */
import earcut from 'three/src/extras/lib/earcut.js';
import { CHUNK_SIZE } from '../world/dims';
import { treeLook, TREE_FORMS } from '../world/treeLook';
import { BLOCK, FN, Fern, type FernBlock, type FernFein, type FernHaus } from './fernFormat.ts';

/** Schritte je Meter in den Punktlisten und Versatz (m) des Ursprungs, damit alles positiv bleibt. */
export const FERN_E = 60, FERN_X = 40, FERN_Y = 30;
/** Art eines Punkts für den Shader (`fernMat.ts`), zusätzlich zu `Fern`. */
export const FernArt = { ...Fern, boden: 8, horizont: 9 } as const;
export interface FernGeo { pos: Uint16Array; nor: Int8Array; /** Kachel x, z ab der Blockecke, Art, Zufall */ art: Uint8Array; wand: Uint8Array; dach: Uint8Array; /** Fuß und Traufe wie `pos` */ haus: Uint16Array; index: Uint32Array; /** Kugel um alles (m ab Blockecke) */ kugel: [number, number, number, number] }
export interface FernWald { /** x, y, z, Form (0 bis 3) + 4 · Kachel */ ort: Uint16Array; /** Breite · 40, Höhe · 40, Zufall */ wuchs: Uint8Array; /** Tönung · 128 */ ton: Uint8Array; n: number }
export interface FernGebaut { bx: number; bz: number; netz: FernGeo; wald: FernWald; lampen: Uint16Array }
/** Gelände und Bäume außerhalb der Bonner Kacheln. */
export interface Wild { hoehe(x: number, z: number): number; farbe(x: number, z: number, h: number, slope: number): readonly number[]; baeume(cx: number, cz: number): { x: number; z: number; s: number; kind: 0 | 1 }[] }

const hash = (x: number, z: number) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };
/** Kronenfarben wie im `ChunkManager` (linear). */
const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const GRUEN = [[0x46, 0x69, 0x3f].map(lin), [0x62, 0x8d, 0x42].map(lin)];
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** Wachsende Punktliste. */
export class FernNetz {
  private n = 0; private cap = 4096; pos = new Uint16Array(this.cap * 3); nor = new Int8Array(this.cap * 4); art = new Uint8Array(this.cap * 4); wand = new Uint8Array(this.cap * 4); dach = new Uint8Array(this.cap * 4); haus = new Uint16Array(this.cap * 2); index: number[] = [];
  private lo = [Infinity, Infinity, Infinity]; private hi = [-Infinity, -Infinity, -Infinity];
  /** Gemeinsame Werte der nächsten Punkte. */
  sorte = [0, 0, 0, 0]; farben: [number, number] = [0, 0]; fuss = 0; traufe = 0;
  constructor(private e = FERN_E, private ox = FERN_X, private oy = FERN_Y) {}
  private grow() { this.cap *= 2; for (const k of ['pos', 'nor', 'art', 'wand', 'dach', 'haus'] as const) { const a = this[k], b = new (a.constructor as Uint8ArrayConstructor)(a.length * 2); b.set(a as Uint8Array); (this as Record<string, unknown>)[k] = b; } }
  p(x: number, y: number, z: number, nx = 0, ny = 0, nz = 0): number {
    if (this.n === this.cap) this.grow(); const i = this.n++, q = (v: number, o: number) => Math.max(0, Math.min(65535, Math.round((v + o) * this.e)));
    this.pos[i * 3] = q(x, this.ox); this.pos[i * 3 + 1] = q(y, this.oy); this.pos[i * 3 + 2] = q(z, this.ox); this.nor[i * 4] = nx * 127; this.nor[i * 4 + 1] = ny * 127; this.nor[i * 4 + 2] = nz * 127;
    for (let k = 0; k < 4; k++) this.art[i * 4 + k] = this.sorte[k]; const [w, d] = this.farben; for (let k = 0; k < 3; k++) { this.wand[i * 4 + k] = (w >> (16 - 8 * k)) & 255; this.dach[i * 4 + k] = (d >> (16 - 8 * k)) & 255; }
    this.haus[i * 2] = q(this.fuss, this.oy); this.haus[i * 2 + 1] = q(this.traufe, this.oy); [x, y, z].forEach((v, k) => { if (v < this.lo[k]) this.lo[k] = v; if (v > this.hi[k]) this.hi[k] = v; }); return i;
  }
  /** Vieleck aus Punktnummern, gegen den Uhrzeigersinn von außen gesehen. */
  f(...v: number[]) { for (let i = 2; i < v.length; i++) this.index.push(v[0], v[i - 1], v[i]); }
  fertig(): FernGeo {
    const n = this.n, m = this.lo.map((v, k) => (v + this.hi[k]) / 2), r = Math.hypot(...this.lo.map((v, k) => (this.hi[k] - v) / 2));
    return { pos: this.pos.slice(0, n * 3), nor: this.nor.slice(0, n * 4), art: this.art.slice(0, n * 4), wand: this.wand.slice(0, n * 4), dach: this.dach.slice(0, n * 4), haus: this.haus.slice(0, n * 2), index: Uint32Array.from(this.index), kugel: [m[0], m[1], m[2], n ? r : 0] };
  }
}

/** Haus mit Rechteck oder Umriss als Grundriss (Maße in Dezimetern). */
export function haus(b: FernNetz, h: FernHaus) {
  const y0 = h.base / 10, y1 = h.eave / 10, y2 = h.top / 10;
  if (h.ring) { const r = h.ring.map((v) => v / 10), n = r.length / 2, u: number[] = [], o: number[] = []; let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
    for (let i = 0; i < n; i++) { u.push(b.p(r[i * 2], y0, r[i * 2 + 1])); o.push(b.p(r[i * 2], y1, r[i * 2 + 1])); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (a > 0) b.f(u[j], u[i], o[i], o[j]); else b.f(u[i], u[j], o[j], o[i]); }
    const t = earcut(r); for (let i = 0; i < t.length; i += 3) b.f(o[t[i]], o[t[i + 2]], o[t[i + 1]]); return; }
  const a = (h.ang / 256) * Math.PI, c = Math.cos(a), s = Math.sin(a), x = h.x / 10, z = h.z / 10, w = h.w / 20, d = h.d / 20, at = (p: number, q: number, y: number) => b.p(x + p * c - q * s, y, z + p * s + q * c), E = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const u = E.map(([p, q]) => at(p * w, q * d, y0)), o = E.map(([p, q]) => at(p * w, q * d, y1)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.f(u[j], u[i], o[i], o[j]); }
  if (y2 - y1 < 0.5) { b.f(o[3], o[2], o[1], o[0]); return; } const l = (w * h.first) / 15;
  if (l < 0.4) { const g = at(0, 0, y2); for (let i = 0; i < 4; i++) b.f(o[(i + 1) % 4], o[i], g); return; }
  const g0 = at(-l, 0, y2), g1 = at(l, 0, y2); b.f(o[1], o[0], g0, g1); b.f(o[3], o[2], g1, g0); b.f(o[0], o[3], g0); b.f(o[2], o[1], g1);
}
/** Turm, Kirche, Hochhaus: ebene Flächen im Raum. */
export function fein(b: FernNetz, h: FernFein) {
  for (const q of h.flaechen) { const n = q.length / 3; let nx = 0, ny = 0, nz = 0; for (let i = 0, j = n - 1; i < n; j = i++) { nx += (q[j * 3 + 1] - q[i * 3 + 1]) * (q[j * 3 + 2] + q[i * 3 + 2]); ny += (q[j * 3 + 2] - q[i * 3 + 2]) * (q[j * 3] + q[i * 3]); nz += (q[j * 3] - q[i * 3]) * (q[j * 3 + 1] + q[i * 3 + 1]); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), [i0, i1] = ay >= ax && ay >= az ? [0, 2] : ax >= az ? [2, 1] : [0, 1], v: number[] = [], flach: number[] = []; for (let i = 0; i < n; i++) { v.push(b.p(q[i * 3] / 10, q[i * 3 + 1] / 10, q[i * 3 + 2] / 10)); flach.push(q[i * 3 + i0], q[i * 3 + i1]); }
    const t = earcut(flach); for (let i = 0; i < t.length; i += 3) b.f(v[t[i]], v[t[i + 1]], v[t[i + 2]]); }
}

const M = BLOCK * (FN - 1) + 1, FELD = CHUNK_SIZE / (FN - 1), GROB = 8;
/** Baut einen Block. `da` = Kacheln ab der Blockecke, die zu Bonn gehören, aber in der Datei stehen; alle übrigen kommen aus `wild`. */
export function buildFern(d: FernBlock | null, bx: number, bz: number, wild: Wild): FernGebaut {
  const b = new FernNetz(), ox = bx * BLOCK * CHUNK_SIZE, oz = bz * BLOCK * CHUNK_SIZE, H = new Float32Array(M * M), C = new Float32Array(M * M * 3), da = new Map((d?.kacheln ?? []).map((k) => [k.i, k])), leer: [number, number][] = [];
  for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) if (!da.has(j * BLOCK + i)) leer.push([i, j]);
  for (const [i, j] of leer) { // Umland: alle 31 m eine Höhe, dazwischen gemittelt
    const S = CHUNK_SIZE / GROB, W = GROB + 3, g = new Float32Array(W * W), x0 = ox + i * CHUNK_SIZE, z0 = oz + j * CHUNK_SIZE; for (let q = 0; q < W; q++) for (let p = 0; p < W; p++) g[q * W + p] = wild.hoehe(x0 + (p - 1) * S, z0 + (q - 1) * S);
    const f = new Float32Array((GROB + 1) ** 2 * 3); for (let q = 0; q <= GROB; q++) for (let p = 0; p <= GROB; p++) { const k = (q + 1) * W + p + 1, c = wild.farbe(x0 + p * S, z0 + q * S, g[k], Math.hypot(g[k + 1] - g[k - 1], g[k + W] - g[k - W]) / (2 * S)); for (let e = 0; e < 3; e++) f[(q * (GROB + 1) + p) * 3 + e] = Math.max(0, Math.min(1, c[e])) ** (1 / 2.2) * 255; }
    const r = GROB / (FN - 1); for (let q = 0; q < FN; q++) for (let p = 0; p < FN; p++) { const u = Math.min(GROB - 1, Math.floor(p * r)), v = Math.min(GROB - 1, Math.floor(q * r)), s = p * r - u, t = q * r - v, mix = (a: ArrayLike<number>, w: number, o: number, n = 1, e = 0) => (a[(v + o) * w * n + (u + o) * n + e] * (1 - s) + a[(v + o) * w * n + (u + o + 1) * n + e] * s) * (1 - t) + (a[(v + o + 1) * w * n + (u + o) * n + e] * (1 - s) + a[(v + o + 1) * w * n + (u + o + 1) * n + e] * s) * t, k = (j * (FN - 1) + q) * M + i * (FN - 1) + p; H[k] = mix(g, W, 1); for (let e = 0; e < 3; e++) C[k * 3 + e] = mix(f, GROB + 1, 0, 3, e); }
  }
  for (const [n, t] of da) for (let q = 0; q < FN; q++) for (let p = 0; p < FN; p++) { const k = (Math.floor(n / BLOCK) * (FN - 1) + q) * M + (n % BLOCK) * (FN - 1) + p, o = q * FN + p; H[k] = t.h[o] / 10; for (let e = 0; e < 3; e++) C[k * 3 + e] = t.c[o * 3 + e]; }
  // Gelände je Kachel mit nach unten gezogenem Rand, damit zu den feinen Nachbarn keine Ritzen bleiben
  for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) {
    b.sorte = [i, j, FernArt.boden, 0]; const v: number[] = [], W = FN + 2;
    for (let q = 0; q < W; q++) for (let p = 0; p < W; p++) { const P = Math.max(0, Math.min(FN - 1, p - 1)), Q = Math.max(0, Math.min(FN - 1, q - 1)), I = i * (FN - 1) + P, J = j * (FN - 1) + Q, k = J * M + I, l = Math.max(0, I - 1), r = Math.min(M - 1, I + 1), o = Math.max(0, J - 1), u = Math.min(M - 1, J + 1), dx = (H[J * M + r] - H[J * M + l]) / ((r - l) * FELD), dz = (H[u * M + I] - H[o * M + I]) / ((u - o) * FELD), len = 1 / Math.hypot(dx, 1, dz), rand = p !== P + 1 || q !== Q + 1;
      b.farben = [(u8(C[k * 3]) << 16) | (u8(C[k * 3 + 1]) << 8) | u8(C[k * 3 + 2]), 0]; v.push(b.p(I * FELD, H[k] - (rand ? 3 : 0), J * FELD, -dx * len, len, -dz * len)); }
    for (let q = 0; q < W - 1; q++) for (let p = 0; p < W - 1; p++) { const a = v[q * W + p], c = v[q * W + p + 1], e = v[(q + 1) * W + p], g = v[(q + 1) * W + p + 1]; if ((p === 0 || p === W - 2) && (q === 0 || q === W - 2)) continue; b.f(a, e, c); b.f(c, e, g); }
  }
  const boden = (x: number, z: number) => { const fx = Math.max(0, Math.min(M - 1.001, x / FELD)), fz = Math.max(0, Math.min(M - 1.001, z / FELD)), i = Math.floor(fx), j = Math.floor(fz), s = fx - i, t = fz - j, k = j * M + i; return (H[k] * (1 - s) + H[k + 1] * s) * (1 - t) + (H[k + M] * (1 - s) + H[k + M + 1] * s) * t; }, feld = (v: number) => Math.max(0, Math.min(BLOCK - 1, Math.floor(v / CHUNK_SIZE)));
  const an = (k: { base: number; eave: number; wand: number; dach: number; art: number }, x: number, z: number) => { b.sorte = [feld(x), feld(z), k.art, u8(hash(x, z) * 255)]; b.farben = [k.wand, k.dach]; b.fuss = k.base / 10; b.traufe = k.eave / 10; };
  for (const h of d?.haeuser ?? []) { an(h, h.x / 10, h.z / 10); haus(b, h); }
  for (const h of d?.fein ?? []) { if (!h.flaechen.length) continue; let x = 0, z = 0, n = 0; for (const f of h.flaechen) for (let i = 0; i < f.length; i += 3) { x += f[i]; z += f[i + 2]; n++; } an(h, x / n / 10, z / n / 10); fein(b, h); }
  const beton = (x: number, z: number, farbe?: number) => an({ base: 0, eave: 0, wand: farbe ?? 0xb4b0a6, dach: farbe ?? 0x74757a, art: Fern.blind }, x, z); for (const q of d?.decks ?? []) bruecke(b, q, (x, z) => (amRhein(x + ox, z + oz) ? 1e4 : boden(x, z)), beton);
  for (const r of RHEIN) if (Math.floor(r.um[0] / CHUNK_SIZE / BLOCK) === bx && Math.floor(r.um[1] / CHUNK_SIZE / BLOCK) === bz) rheinbruecke(b, r, ox, oz, beton);
  // Bäume: Art, Wuchs und Farbe wie bei den nahen (`chunkManager.ts`), damit beim Näherkommen nichts umspringt
  const T = d?.baeume ?? [], fremd = leer.flatMap(([i, j]) => wild.baeume(bx * BLOCK + i, bz * BLOCK + j)), n = T.length / 3 + fremd.length, wald: FernWald = { ort: new Uint16Array(n * 4), wuchs: new Uint8Array(n * 4), ton: new Uint8Array(n * 4), n };
  // jeder dritte bis achte Baum weiter vorn in der Liste: In der Ferne zeichnet `fern.ts` nur den Anfang, dort stehen die höchsten und gleichmäßig verteilte
  const reihe = Array.from({ length: n }, (_, i) => i), rang = (i: number) => (i < T.length / 3 ? (T[i * 3 + 2] >> 1) / 200 : fremd[i - T.length / 3].s / 4) * 0.35 + hash(i * 0.731, 7.3); const R = reihe.map(rang); reihe.sort((p, q) => R[q] - R[p]);
  reihe.forEach((i, k) => {
    let x: number, z: number, s: number, kind: 0 | 1; if (i < T.length / 3) { x = T[i * 3] / 10; z = T[i * 3 + 1] / 10; const v = T[i * 3 + 2]; kind = v & 1 ? 0 : 1; s = Math.max(0.6, Math.min(4.6, (v >> 1) / 10 / 5.6)); } else { const t = fremd[i - T.length / 3]; x = t.x - ox; z = t.z - oz; s = t.s; kind = t.kind; }
    const wx = x + ox, wz = z + oz, l = treeLook(kind, hash(wz, wx), false, false, s), a = hash(wx * 1.7, wz * 0.9), c = hash(wz * 2.3, wx * 1.3);
    wald.ort.set([(x + FERN_X) * FERN_E, Math.max(0, boden(x, z) + FERN_Y) * FERN_E, (z + FERN_X) * FERN_E, TREE_FORMS.indexOf(l.form) + 16 * (feld(z) * BLOCK + feld(x))], k * 4);
    wald.wuchs.set([u8(s * l.w * (0.95 + 0.1 * c) * 40), u8(s * l.h * (0.88 + 0.24 * a) * 40), u8(a * 255), 0], k * 4); wald.ton.set([0, 1, 2].map((e) => u8(l.crown[e] * GRUEN[kind][e] * 512)), k * 4);
  });
  const L = d?.lampen ?? [], lampen = new Uint16Array((L.length / 2) * 4); for (let i = 0; i < L.length / 2; i++) { const x = L[i * 2] / 10, z = L[i * 2 + 1] / 10; lampen.set([(x + FERN_X) * FERN_E, ((amRhein(x + ox, z + oz) ? 27 : boden(x, z) + 5.6) + FERN_Y) * FERN_E, (z + FERN_X) * FERN_E, feld(z) * BLOCK + feld(x)], i * 4); }
  return { bx, bz, netz: b.fertig(), wald, lampen };
}
/**
 * Rheinbrücken: Mitte über dem Strom, Richtung, halbe Länge des Tragwerks, Oberkante und halbe Breite des Kastens, seine Höhe in Feldmitte und an den
 * Pfeilern, Pfeiler (Lage, halbe Dicke, halbe Länge quer) und bei der Nordbrücke Gefälle, auskragende Fahrbahn und zwei Pylone mit Seilen.
 * Maße wie in `bruecken.ts` und `bonn_bruecken.py`.
 */
interface Rheinbruecke { um: readonly [number, number]; achse: readonly [number, number]; halb: number; y: number; w: number; mitte: number; pfeiler: number; an: readonly [number, number, number][]; fall?: number; breit?: number; mast?: number }
/** Die Seile der Nordbrücke sind rot gestrichen (wie `SEIL` im Blender-Skript). */
const SEILROT = 0xb93e2c;
const RHEIN: readonly Rheinbruecke[] = [
  { um: [-9344.2, -718], achse: [0.981896, -0.189419], halb: 200, y: 17, w: 9, mitte: 2.8, pfeiler: 8.5, an: [[-97.9, 5, 13], [97.9, 5, 13]] },
  { um: [-7063.2, 1633.6], achse: [0.427702, -0.90392], halb: 240, y: 20.8, w: 13, mitte: 3.4, pfeiler: 7, an: [[-115, 3.5, 14.5], [115, 3.5, 14.5]] },
  { um: [-10036.83, -2779.56], achse: [0.782028, -0.623243], halb: 261.5, y: 17.4, w: 6.5, mitte: 4.4, pfeiler: 4.4, an: [[-140, 2.2, 11.9], [140, 2.2, 11.9]], fall: 0.0072, breit: 18, mast: 49 },
];
const amRhein = (x: number, z: number) => RHEIN.some((r) => { const dx = x - r.um[0], dz = z - r.um[1]; return Math.abs(dx * r.achse[0] + dz * r.achse[1]) < r.halb && Math.abs(dz * r.achse[0] - dx * r.achse[1]) < 30; });
function rheinbruecke(b: FernNetz, r: Rheinbruecke, ox: number, oz: number, an: (x: number, z: number, farbe?: number) => void) {
  const [cx, cz] = r.achse, X = (s: number, v: number) => r.um[0] - ox + cx * s - cz * v, Z = (s: number, v: number) => r.um[1] - oz + cz * s + cx * v, N = 16;
  const kasten = (s0: number, s1: number, v0: number, v1: number, u0: number, u1: number, o0: number, o1: number, ort = (s0 + s1) / 2, farbe?: number) => { an(X(ort, 0), Z(ort, 0), farbe); const p = [[s0, v0], [s1, v0], [s1, v1], [s0, v1]], u = p.map(([s, v], i) => b.p(X(s, v), i % 3 ? u1 : u0, Z(s, v))), o = p.map(([s, v], i) => b.p(X(s, v), i % 3 ? o1 : o0, Z(s, v))); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; b.f(u[j], u[k], o[k], o[j]); } b.f(o[3], o[2], o[1], o[0]); b.f(u[0], u[1], u[2], u[3]); };
  /** Fahrbahnhöhe: Die Nordbrücke fällt von Bonn nach Beuel um fast 4 m, zu den Enden etwas steiler. */
  const h = (s: number) => r.y - (r.fall ? r.fall * s + 5.6e-6 * s * s : 0);
  /** Höhe des Kastens: gevoutet, an den Pfeilern am dicksten. */
  const dick = (s: number) => { const d = Math.min(...r.an.map((q) => Math.abs(q[0] - s))) / Math.abs(r.an[0][0]); return r.mitte + (r.pfeiler - r.mitte) * Math.max(0, 1 - d) ** 2; };
  for (let i = 0; i < N; i++) { const s0 = -r.halb + (2 * r.halb * i) / N, s1 = s0 + (2 * r.halb) / N; kasten(s0, s1, -r.w, r.w, h(s0) - dick(s0), h(s1) - dick(s1), h(s0) - 0.6, h(s1) - 0.6); if (r.breit) kasten(s0, s1, -r.breit, r.breit, h(s0) - 1.3, h(s1) - 1.3, h(s0) - 0.5, h(s1) - 0.5); }
  for (const [s, a, q] of r.an) kasten(s - a, s + a, -q, q, -8, -8, h(s) - r.pfeiler + 0.3, h(s) - r.pfeiler + 0.3);
  if (r.mast) for (const [s] of r.an) {
    const o = h(s) + r.mast; kasten(s - 1.45, s + 1.45, -1.05, 0.8, h(s) - 1, h(s) - 1, o, o, s);
    // Seile: im Modell 20 je Seite, hier jedes zweite als dünner Streifen; alles gehört zur Kachel des Pylons, damit Nah- und Fernbild zusammen wechseln.
    for (const d of [-1, 1]) for (let k = 0; k < 10; k++) { const t = k / 9, e = s + d * (35 + 85 * t), am = h(s) + 24 + 21.3 * t, fuss = h(e); kasten(Math.min(s, e), Math.max(s, e), -0.23, -0.07, (d > 0 ? am : fuss) - 0.28, (d > 0 ? fuss : am) - 0.28, d > 0 ? am : fuss, d > 0 ? fuss : am, s, SEILROT); }
  }
}
/** Überbau als Kasten entlang der Mittellinie, dazu Pfeiler, wo er hoch über dem Boden liegt. */
function bruecke(b: FernNetz, d: { w: number; pts: number[] }, boden: (x: number, z: number) => number, an: (x: number, z: number) => void) {
  const p = d.pts.map((v) => v / 10), n = p.length / 3, w = d.w / 20, dick = Math.min(2, 0.5 + w * 0.08); let alt: number[] | null = null, lauf = 0; an(p[0], p[2]);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), dx = p[c * 3] - p[a * 3], dz = p[c * 3 + 2] - p[a * 3 + 2], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], v = [b.p(x + nx, y, z + nz), b.p(x - nx, y, z - nz), b.p(x - nx, y - dick, z - nz), b.p(x + nx, y - dick, z + nz)];
    if (alt) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; b.f(alt[k], v[k], v[j], alt[j]); } alt = v;
    if (i) lauf += Math.hypot(x - p[i * 3 - 3], z - p[i * 3 - 1]); if (lauf > 35 && i < n - 1) { const g = boden(x, z); if (y - g > 4.5) { lauf = 0; const e = Math.min(1.2, w * 0.3), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + (nx * s * 0.7) + (dx / l) * e * t, z + (nz * s * 0.7) + (dz / l) * e * t]), u = q.map(([X, Z]) => b.p(X, g - 2, Z)), o = q.map(([X, Z]) => b.p(X, y - dick * 0.5, Z)); for (let k = 0; k < 4; k++) b.f(u[k], u[(k + 1) % 4], o[(k + 1) % 4], o[k]); } } }
}

/** Schritte je Meter und Versatz des Horizonts (ganze Umgebung als ein Netz, ein Punkt alle 124 m). */
export const HORIZONT = { e: 3, x: 0, y: 60, schritt: CHUNK_SIZE / 2 } as const;
/** Grobes Gelände von Feld (cx0, cz0) an über `nx` × `nz` Kacheln; `bunt` = mittlere Farbe je Viertel einer Bonner Kachel samt Häusern und Bäumen (`farben.bin`). */
export function buildHorizont(cx0: number, cz0: number, nx: number, nz: number, wild: Wild, bunt?: (vx: number, vz: number) => readonly number[] | null): FernGeo {
  const b = new FernNetz(HORIZONT.e, HORIZONT.x, HORIZONT.y), S = HORIZONT.schritt, W = nx * 2 + 1, Z = nz * 2 + 1, H = new Float32Array(W * Z); for (let j = 0; j < Z; j++) for (let i = 0; i < W; i++) H[j * W + i] = wild.hoehe(cx0 * CHUNK_SIZE + i * S, cz0 * CHUNK_SIZE + j * S);
  for (let j = 0; j < Z; j++) for (let i = 0; i < W; i++) { const h = H[j * W + i], l = Math.max(0, i - 1), r = Math.min(W - 1, i + 1), o = Math.max(0, j - 1), u = Math.min(Z - 1, j + 1), dx = (H[j * W + r] - H[j * W + l]) / ((r - l) * S), dz = (H[u * W + i] - H[o * W + i]) / ((u - o) * S), n = 1 / Math.hypot(dx, 1, dz), c = wild.farbe(cx0 * CHUNK_SIZE + i * S, cz0 * CHUNK_SIZE + j * S, h, Math.hypot(dx, dz)).map((v) => u8(Math.max(0, v) ** (1 / 2.2) * 255)), v = [[0, 0], [-1, 0], [0, -1], [-1, -1]].flatMap(([p, q]) => { const f = bunt?.(cx0 * 2 + i + p, cz0 * 2 + j + q); return f ? [f] : []; }); if (v.length) for (let e = 0; e < 3; e++) c[e] = u8((v.reduce((s, f) => s + f[e], 0) + c[e] * (4 - v.length)) / 4); b.sorte = [i >> 1, j >> 1, FernArt.horizont, (i & 1) | ((j & 1) << 1)]; b.farben = [(c[0] << 16) | (c[1] << 8) | c[2], 0]; b.p(i * S, h, j * S, -dx * n, n, -dz * n); }
  for (let j = 0; j < Z - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; b.f(a, a + W, a + 1); b.f(a + 1, a + W, a + W + 1); }
  return b.fertig();
}
export function fernTransfers(...l: (FernGeo | FernWald | Uint16Array)[]): ArrayBuffer[] { return l.flatMap((q): unknown[] => (q instanceof Uint16Array ? [q] : Object.values(q))).filter((v): v is Uint8Array => ArrayBuffer.isView(v)).map((a) => a.buffer as ArrayBuffer); }
