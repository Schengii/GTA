/**
 * Dateiformat der Fernfassung (`public/bonn/fern/<bx>_<bz>.bin`, geschrieben von `scripts/bonn/fern.mjs`): je Block aus `BLOCK` × `BLOCK` Kacheln grobes
 * Gelände mit Bodenfarbe, Häuser als Körper mit Dach, Kirchen und Hochhäuser mit ihren wahren Flächen, Brücken, Baumkronen und Laternen.
 * Lagen in Dezimetern ab der Nordwestecke des Blocks, Höhen in Dezimetern. Ohne Abhängigkeiten, damit Node die Datei direkt einlesen kann.
 */
import { Reader, Writer } from './format.ts';

/** Kacheln je Seite eines Blocks; Höhenpunkte je Kachelseite (15,5 m). */
export const BLOCK = 4, FN = 17;
/** Art eines Körpers für das Fensterraster: ohne Fenster, Wohnhaus, Büro mit Bändern, Halle. */
export const Fern = { blind: 0, wohnen: 1, buero: 2, glas: 3 } as const;

export interface FernKachel { /** Stelle im Block: x + 4 · z */ i: number; h: Int16Array; /** Farbe je Punkt (r, g, b) */ c: Uint8Array }
interface Koerper { base: number; eave: number; top: number; wand: number; dach: number; art: number }
export interface FernHaus extends Koerper { /** Mitte, Länge entlang des Firsts, Tiefe, Drehung (256 = halbe Umdrehung) */ x: number; z: number; w: number; d: number; ang: number; /** Länge des Firsts in Fünfzehnteln der Hauslänge: 15 Giebel, darunter Walm, 0 Zeltdach */ first: number; /** Umriss, falls kein Rechteck */ ring: number[] | null }
export interface FernFein extends Koerper { flaechen: number[][] }
export interface FernBlock {
  kacheln: FernKachel[]; haeuser: FernHaus[]; fein: FernFein[]; decks: { w: number; pts: number[] }[];
  /** Je Baum x, z, Höhe · 2 + Nadelbaum (dm); die höchsten zuerst */ baeume: number[]; /** Je Laterne x, z */ lampen: number[];
}
const rgb565 = (c: number) => (((c >> 19) & 31) << 11) | (((c >> 10) & 63) << 5) | ((c >> 3) & 31), zurueck = (v: number) => ((((v >> 11) & 31) * 255) / 31 << 16) | ((((v >> 5) & 63) * 255) / 63 << 8) | ((v & 31) * 255) / 31;

export function writeFern(b: FernBlock): Uint8Array {
  const w = new Writer(), list = <T>(l: readonly T[], f: (v: T) => void) => { w.u(l.length); l.forEach(f); }, koerper = (k: Koerper) => { w.i(k.base); w.u(k.eave - k.base); w.u(k.top - k.eave); w.u(rgb565(k.wand)); w.u(rgb565(k.dach)); w.u8(k.art); };
  list(b.kacheln, (k) => { w.u8(k.i); for (let i = 0; i < k.h.length; i++) w.i(k.h[i] - (i ? k.h[i - 1] : 0)); for (let q = 0; q < 3; q++) for (let i = q; i < k.c.length; i += 3) w.i((k.c[i] >> 2) - (i > 2 ? k.c[i - 3] >> 2 : 0)); });
  let x = 0, z = 0; list(b.haeuser, (h) => { koerper(h); w.i(h.x - x); w.i(h.z - z); x = h.x; z = h.z; w.u8(h.first | (h.ring ? 16 : 0)); if (h.ring) { w.ring(h.ring.map((v, i) => v - (i % 2 ? h.z : h.x))); return; } w.u(h.w); w.u(h.d); w.u8(h.ang); });
  list(b.fein, (h) => { koerper(h); list(h.flaechen, (p) => w.ring(p, 3)); });
  list(b.decks, (d) => { w.u(d.w); w.ring(d.pts, 3); });
  w.u(b.baeume.length / 3); for (let k = 0; k < 3; k++) for (let i = k; i < b.baeume.length; i += 3) if (k < 2) { const v = Math.round(b.baeume[i] / 10); w.u8(v & 255); w.u8(v >> 8); } else w.i(b.baeume[i] - (i > 2 ? b.baeume[i - 3] : 0));
  w.ring(b.lampen); return w.done();
}

export function readFern(bytes: Uint8Array): FernBlock {
  const r = new Reader(bytes), koerper = (): Koerper => { const base = r.i(), eave = base + r.u(), top = eave + r.u(); return { base, eave, top, wand: zurueck(r.u()), dach: zurueck(r.u()), art: r.u8() }; };
  const kacheln = r.list((): FernKachel => { const i = r.u8(), h = new Int16Array(FN * FN), c = new Uint8Array(FN * FN * 3); for (let k = 0; k < h.length; k++) h[k] = r.i() + (k ? h[k - 1] : 0); for (let q = 0; q < 3; q++) { let v = 0; for (let k = q; k < c.length; k += 3) { v += r.i(); c[k] = v << 2; } } return { i, h, c }; });
  let x = 0, z = 0; const haeuser = r.list((): FernHaus => { const k = koerper(); x += r.i(); z += r.i(); const f = r.u8(), mx = x, mz = z; if (f & 16) return { ...k, x, z, w: 0, d: 0, ang: 0, first: f & 15, ring: r.ring().map((v, i) => v + (i % 2 ? mz : mx)) }; return { ...k, x, z, w: r.u(), d: r.u(), ang: r.u8(), first: f & 15, ring: null }; });
  const fein = r.list((): FernFein => ({ ...koerper(), flaechen: r.list(() => r.ring(3)) })), decks = r.list(() => ({ w: r.u(), pts: r.ring(3) }));
  const n = r.u(), baeume = new Array<number>(n * 3); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) baeume[i * 3 + k] = (r.u8() + r.u8() * 256) * 10; let v = 0; for (let i = 0; i < n; i++) { v += r.i(); baeume[i * 3 + 2] = v; }
  return { kacheln, haeuser, fein, decks, baeume, lampen: r.ring() };
}
