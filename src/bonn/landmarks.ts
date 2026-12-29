/**
 * Wahrzeichen von Bonn, die ein eigenes Modell aus Blender haben (`scripts/blender/bonn_*.py`). In der Nähe steht das Modell, in der Ferne das
 * einfache Haus aus den amtlichen Daten. Nur das Kachelformat als Abhängigkeit: Auch das Hintergrundprogramm und `scripts/bonn/vorlage.mjs` lesen diese Liste.
 * Maß der Modelle: Ursprung unter der Mitte der Schauseite, x von links nach rechts (von außen gesehen), z nach vorn, y = 0 auf `y`.
 */
import { AUE } from './aue.ts';
import { PARK } from './park.ts';
import { RHEINUFER } from './rhein.ts';
import { FAEHRANLEGER } from './faehren.ts';
import { AUSSEN } from './aussen.ts';
import { BAUTEN } from './bauten.ts';
import { FRIESDORF } from './friesdorf.ts';
import { BRUECKEN } from './bruecken.ts';
import { BUSBAHNHOF } from './bushof.ts';
import { BAHNSTEIGHALLE } from './bahnsteig.ts';
import { GROSSBAUTEN } from './grossbau.ts';
import { HALTESTELLEN } from './halte.ts';
import { STADION } from './stadion.ts';
import { STEG_B9 } from './steg.ts';
import { UBAHN } from './ubahn.ts';
import { ZOLL } from './zoll.ts';
import { type BonnTile, FLAECHE, LineKind, ThingKind } from './format.ts';

export interface Landmark {
  model: string;
  /** Modelldatei `src/bonn/<file>.bin`; ohne Angabe `markt`. */
  file?: 'schloss' | 'bund' | 'aue' | 'zoll' | 'bruecken' | 'aussen' | 'halte' | 'bushof' | 'steg' | 'stadion' | 'gross' | 'skyline' | 'innenstadt' | 'suedstadt' | 'bundesviertel' | 'godesberg' | 'beuel' | 'west' | 'siebengebirge' | 'ubahn' | 'unterwege' | 'bahnsteig' | 'park' | 'rhein' | 'faehren' | 'friesdorf';
  /** Linkes und rechtes Ende der Schauseite, von außen gesehen (x, z). */
  a: readonly [number, number]; b: readonly [number, number];
  /** Höhe des Vorplatzes. */
  y: number;
  /** Je ein Punkt in den Häusern, die das Modell ersetzt; leer bei Denkmälern, die frei stehen. */
  over: readonly (readonly [number, number])[];
  /** Ab diesem Abstand (m) steht das einfache Haus. */
  reach: number;
  /** Zusätzliche Hindernisse im Maß des Modells: Oberkante und Umriss [x, z, …], auf Wunsch erst ab `base` (über Durchfahrten) oder ab `unten` (Geländer eines Stegs: Wer 1,4 m tiefer steht, geht darunter hindurch). */
  solids?: readonly { top: number; ring: readonly number[]; base?: number; unten?: number }[];
  /** Die Häuser selbst sind kein Hindernis, nur `solids` (für Bauten mit offenen Durchfahrten und Höfen). */
  open?: true;
  /** Gepflasterte Höfe und Durchfahrten auf einer Wiese der Karte: Mitte und Halbmesser im Maß des Modells, dort wächst kein Gras und steht kein Fahrradbügel. */
  paved?: readonly (readonly [number, number, number])[];
  /** Kreise (Mitte und Halbmesser im Maß des Modells), in denen Mauern, Zäune, Hecken, Treppen, Brunnen, Denkmäler und Bäume der Karte entfallen: Das Modell bringt sie mit.
   * Mit einer 1 am Ende entfallen nur Zäune und Mauern, und zwar genau das Stück im Kreis, sowie Brücken, die ganz darin liegen; mit einer 2 alles außer Verkehrszeichen (Bahnsteige mit eigenem Modell), mit einer 3 nur diese Brücken. */
  clear?: readonly (readonly [number, number, number, (1 | 2 | 3)?])[];
  /** Begehbare Rampen und Podeste im Maß des Modells: Breite und Mittellinie [x, y, z, …]. */
  decks?: readonly { w: number; pts: readonly number[] }[];
}

type Parts = Required<Pick<Landmark, 'solids' | 'decks'>>;
const box = (x0: number, x1: number, z0: number, z1: number, top: number, base?: number) => ({ top, base, ring: [x0, z0, x1, z0, x1, z1, x0, z1] });
/** Lauf einer Treppe entlang x: begehbare Rampe, darunter Mauerwerk in Scheiben unter den Stufen (bei steilen Läufen tiefer, sonst hält die nächste Scheibe die Figur auf); `rail`: Geländer an diesen z. */
function flight(p: Parts, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, rail: readonly number[]) {
  (p.decks as object[]).push({ w: z1 - z0, pts: [x0, y0, (z0 + z1) / 2, x1, y1, (z0 + z1) / 2] }); const n = Math.ceil(Math.abs(x1 - x0) / 0.4), under = Math.max(0.3, 0.72 * Math.abs((y1 - y0) / (x1 - x0))), out = p.solids as { top: number; ring: number[] }[];
  for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, y = Math.min(y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n); if (y > 0.35) out.push(box(Math.min(a, b), Math.max(a, b), z0, z1, y - under)); for (const z of rail) out.push(box(Math.min(a, b), Math.max(a, b), z - 0.05, z + 0.05, y + 0.95)); }
}
/** Stockentor im westlichen Flügel (schräg, Maße wie in `bonn_stockentor.py`): Pfeiler, zwei Säulenreihen, darüber der Flügel. */
function stockentor() {
  const x = (u: number, z: number) => u + ((z + 6.16) * 5.34) / 11.17, block = (a: number, b: number, z0: number, z1: number, top: number) => ({ top, ring: [x(a, z0), z0, x(b, z0), z0, x(b, z1), z1, x(a, z1), z1] });
  const reihe = (a: number, b: number) => [block(a, b, -7.5, -6.1, 5), block(a, b, -17.4, -16, 5), ...[-9.24, -11.75, -14.25].map((z) => block((a + b) / 2 - 0.28, (a + b) / 2 + 0.28, z - 0.28, z + 0.28, 5))];
  return [{ top: 17.8, ring: [-61.3, -6.1, -61.3, -17.4, x(-109.67, -17.4), -17.4, x(-109.67, -6.1), -6.1] }, block(-121.6, -120.7, -17.4, -6.1, 17.8), ...reihe(-119.2, -118.1), ...reihe(-111.7, -111.03), { top: 17.8, unten: 4.6, ring: [-121.4, -6.1, -121.4, -17.4, x(-109.67, -17.4), -17.4, x(-109.67, -6.1), -6.1] }];
}
/** Koblenzer Tor: Mauern zwischen den vier Durchgängen, Säulenpaare davor, darüber alles ab 9 m. */
const gateSolids = () => [...stockentor(), box(-61.4, -16.3, -18.3, -1, 17.8), box(-11.6, -6.88, -19.4, -0.2, 16.4), box(-5.28, -2.27, -19.4, -0.2, 16.4), box(2.57, 5.6, -19.4, -0.2, 16.4), box(7.2, 61.7, -18.3, -1, 17.8), box(7.2, 10.35, -19.4, -0.2, 16.4),
  ...[-8.65, -3.25, 3.55, 8.98].map((x) => box(x - 1, x + 1, -0.3, 1.25, 12.3)), box(-16.4, -10, -18.3, -1, 17.8, 9), box(-10, 10.35, -19.4, -0.2, 17.5, 9)];
/** Poppelsdorfer Schloss: vier Flügel um den Rundhof mit Arkaden, vorn die Durchfahrt; links die Gartenterrasse mit zwei Treppenläufen. */
function roundCourt(): Parts {
  const X = 0.2, Z = -35.2, on = (g: number, r: number) => [X + r * Math.sin(g), Z + r * Math.cos(g)], q = Math.PI / 2, rad = Math.PI / 180;
  const p: Parts = { solids: [box(-35, -1.62, -13.2, -0.1, 16), box(1.78, 35.2, -13.2, 0, 16), box(-1.7, 1.9, -13.2, -0.1, 21, 8), box(-35, 35.3, -70.4, -57.1, 16), box(-34.9, -21.8, -57.2, -13.1, 16), box(22.1, 35, -57.1, -12.9, 16), box(-6.9, -1.62, -0.2, 0.95, 15), box(1.78, 7, -0.2, 0.95, 15)], decks: [{ w: 3.7, pts: [-36.75, 1.92, -42.6, -36.75, 1.92, -27.9] }] };
  const s = p.solids as { top: number; ring: number[] }[], gap = Math.asin(1.7 / 21);
  for (let k = 0; k < 4; k++) { // Ecken zwischen Hofrund und Flügeln
    const a = k * q + (k ? 0 : gap), b = (k + 1) * q - (k === 3 ? gap : 0), ring: number[] = []; for (let i = 0; i <= 8; i++) ring.push(...on(a + ((b - a) * i) / 8, 21));
    if (k === 3) ring.push(X - 1.7, -13); if (k === 0) { ring.push(22.2, Z, 22.2, -13, X + 1.7, -13); } else if (k === 1) ring.push(X, -57.2, 22.2, -57.2, 22.2, Z); else if (k === 2) ring.push(-21.8, Z, -21.8, -57.2, X, -57.2); else ring.push(-21.8, -13, -21.8, Z); s.push({ top: 13, ring });
  }
  const open: [number, number][] = []; for (let k = 0; k < 4; k++) { open.push([k * q, k ? 1.5 : 1.7]); for (let i = 0; i < 5; i++) open.push([k * q + (9.75 + 14.1 * (i + 0.5)) * rad, 1.4]); }
  open.forEach(([g, r], i) => { const [h, e] = open[(i + 1) % open.length], a = g + r / 17.45, b = h + (h < g ? 4 * q : 0) - e / 17.45, inner = i % 6 === 0 || i % 6 === 5 ? 16.7 : 17.4; s.push({ top: 8.7, ring: [...on(a, inner), ...on(b, inner), ...on(b, 18.2), ...on(a, 18.2)] }); });
  s.push(box(-38.6, -34.9, -42.6, -27.9, 1.6));
  for (const [z, d] of [[-27.9, 1], [-42.6, -1]]) { (p.decks as object[]).push({ w: 2.3, pts: [-37.3, 1.92, z, -37.3, -0.25, z + d * 4.7] }); for (let i = 0; i < 9; i++) s.push(box(-38.5, -36.2, Math.min(z + d * 0.4 * i, z + d * 0.4 * (i + 1)), Math.max(z + d * 0.4 * i, z + d * 0.4 * (i + 1)), 1.92 - 0.185 * (i + 1) - 0.3)); }
  return p;
}
/** Freitreppe des Alten Rathauses: von der Mitte nach außen auf die Podeste, zurück zum Balkon. */
function townHallStairs(): Parts {
  const p: Parts = { solids: [box(-2.2, 2.2, 0, 2.3, 4.05), box(-2.2, 2.2, 2.27, 2.37, 5.3)], decks: [{ w: 2.4, pts: [-2.2, 4.35, 1.2, 2.2, 4.35, 1.2] }] };
  for (const s of [-1, 1]) {
    flight(p, s * 6, 2.4, s * 2.2, 4.35, 0, 2.3, [2.3]); flight(p, s * 2.2, 0, s * 6, 2.4, 2.3, 4.2, [4.2]);
    const a = Math.min(s * 6, s * 9.2), b = Math.max(s * 6, s * 9.2); (p.decks as object[]).push({ w: 4.2, pts: [a, 2.4, 2.1, b, 2.4, 2.1] });
    (p.solids as object[]).push(box(a, b, 0, 4.2, 2.1), box(a, b, 4.15, 4.25, 3.35), box(s * 9.2 - 0.05, s * 9.2 + 0.05, 0, 4.25, 3.35), box(s * 7.45 - 0.42, s * 7.45 + 0.42, 4.4, 5.25, 4.3));
  }
  return p;
}

/** Kunstmuseum: Mauern um den diagonalen Durchgang, Säulen, Café mit Terrasse und Treppe; die Dachplatte liegt ab 14,3 m darüber. */
function artMuseum(): Parts {
  const p: Parts = { solids: [], decks: [] }, s = p.solids as { top: number; ring: number[]; base?: number }[], rund = (x: number, z: number, r: number, top: number) => s.push({ top, ring: Array.from({ length: 8 }, (_, i) => [x + r * Math.cos((i + 0.5) * Math.PI / 4), z + r * Math.sin((i + 0.5) * Math.PI / 4)]).flat() });
  s.push({ top: 15.1, ring: [-8, -17.9, 21.5, -17.9, 21.5, -19.4, 30.3, -19.4, 30.3, -26.1, 31.6, -26.1, 31.7, -57.6, 10.2, -57.7, 10.2, -66.1, 20.7, -66.1, 20.7, -80.8, 34.4, -80.8, 35.4, -82.4, 35.4, -91.3, 44.8, -91.3, 44.8, -93.2, -43.8, -93.2, -43.8, -3.3, -41.6, -5.3, -41.6, -14.2, -33, -14.2, -31.2, -15.7, -31.2, -28.9, -18.3, -28.9, -16.4, -30.4, -16.4, -39.4, -8, -39.4] },
    { top: 6.1, ring: [-6, -7.2, 12.3, -10.4, 12.8, -12.2, 13.1, -14, 12.9, -17.9, -8, -17.9, -6, -11] }, { top: 7.6, base: 6.6, ring: [-6, -7.2, 12.3, -10.4, 13, -14, 12.9, -15.4, 12.7, -15.4, 12.8, -14, 12.1, -10.6, -6, -7.4] }, { top: 15.1, ring: [-13.6, -11, -1.6, -11, 2.4, -12.6, 4.8, -14, 4.6, -16, 3.6, -16.7, -8, -16.7] }, { top: 5.2, ring: [-6.4, -9.2, -14.3, -7.6, -14.7, -6.8, -14.6, -5.8, -13.8, -4.8, -12.5, -4.6, -6, -5.7] },
    { top: 8, ring: [32, -58.6, 35.4, -51, 37.4, -41.8, 34.4, -47, 32, -54] }, { top: 3, ring: [-52.7, -43.2, -50.4, -43.2, -50.4, -74, -51.1, -80, -52.6, -86.2] }, { top: 2.7, ring: [-52.6, -12, -51.2, -16, -50.4, -21, -50.4, -38.7, -52.7, -38.7] },
    { base: 14.3, top: 15.1, ring: [-14.2, -0.2, 49.6, -0.2, 49.6, -31.2, 44.3, -31, 40, -30, 36.5, -28.4, 31.7, -24.7, 22.7, -17.2, 16, -14.9, 3, -11.6, -0.4, -10.3, -8.2, -6] });
  s.push(box(44.5, 46, -31.2, -0.6, 12.7), box(48.9, 49.6, -80.3, -0.2, 15.1), box(46, 48.9, -31.2, -12, 15.1), box(44.4, 48.9, -78.4, -31.2, 15.1), box(48.7, 49.6, -93.2, -90.9, 15.1)); rund(46.3, -79.2, 1.95, 12.4);
  for (const [x, z] of [[-8.5, -25], [-8.5, -21.7], [27.6, -19], [30.8, -22.2]]) rund(x, z, 1.6, 6.4);
  for (const [x, z] of [[-7, -2.9], [-4.9, -2.9], [-1.7, -5], [13.9, -2.9], [16, -5.1], [16, -13.3], [22.3, -5.1], [23.4, -2.9], [25.4, -2.9], [29.6, -7.2], [31.7, -5.1], [42.2, -16.7], [43, -18.7], [-14.4, -24.4], [-13.3, -26.6], [24.9, -64], [22.7, -62.9], [46, -85.8], [46, -83.8], [48, -82.7]]) rund(x, z, 0.36, 14.3);
  flight(p, 12.9, 6.6, 21.4, 2.2, -17.8, -15.5, [-15.5]); (p.decks as object[]).push({ w: 7.4, pts: [-5, 6.6, -14.2, 12.9, 6.6, -14.2] }, { w: 2.6, pts: [-5.6, 6.6, -9.3, 5, 6.6, -9.3] }); return p; // Treppe und Terrasse über dem Café
}

/** Bundeskunsthalle: Quadrat mit Eingangshof hinter dem Durchgang, Freitreppen vorn und hinten, begehbarer Dachgarten auf 11,3 m. */
function artHall(): Parts {
  const p: Parts = { solids: [], decks: [] }, s = p.solids as { top: number; ring: number[]; base?: number }[], d = p.decks as { w: number; pts: number[] }[], R = 11, A = 12.6;
  const rund = (x: number, z: number, r: number, top: number, base?: number) => s.push({ top, base, ring: Array.from({ length: 10 }, (_, i) => [x + r * Math.cos(i * Math.PI / 5), z + r * Math.sin(i * Math.PI / 5)]).flat() });
  const wave = Array.from({ length: 31 }, (_, i) => { const g = 0.44 * Math.sin((i / 30) * 6.75 * 2 * Math.PI); return [-36.6 + (23.2 * i) / 30 + g, -31.2 + (23.3 * i) / 30 - g]; });
  s.push({ top: R, ring: [...wave.flat(), 48.1, -7.9, 48.1, -94.5, -36.6, -94.5] }, { top: A, base: R, ring: [...wave.flat(), ...wave.map(([x, z]) => [x + 0.35, z - 0.35]).reverse().flat()] });
  s.push(box(-48.1, -36.6, -96.3, 0, R), box(-36.6, -30.3, -7.9, 0, R), box(-27, -1.3, -7.9, 0, R), box(1.3, 48.1, -7.9, 0, R), box(-30.3, -27, -7.9, 0, A, 8.3));
  for (const q of [-1, 1]) {
    const b = (x0: number, x1: number, z0: number, z1: number, top: number, base?: number) => s.push(box(Math.min(q * x0, q * x1), Math.max(q * x0, q * x1), z0, z1, top, base));
    b(11.3, 48.1, -96.3, -94.4, 10.6); b(1, 11.3, -96.3, -95.95, A); b(1, 11.3, -94.5, -94.05, A, R); b(11.3, 48.1, -96.3, -95.85, A, R); b(47.65, 48.1, -96.3, 0, A, R); b(1.3, 48.1, -0.45, 0, A, R); b(48.1, 48.7, -96.8, 0.5, 0.7); b(12.9, 48.1, -96.8, -96.3, 0.7);
    b(1, 37.3, -86.5, -82, 13.3, R); b(34, 37.3, -86.5, -42.4, 13.3, R); b(5.3, 8.2, -11.7, -7, 13.6, R);
    flight(p, q * 12.1, 0.15, q * 1, 5.65, -97.72, -96.35, [-97.86]); flight(p, q * 1, 5.65, q * 11.3, 11.3, -95.95, -94.5, []);
  }
  s.push(box(-37.05, -36.6, -31.2, -7.9, A, R), box(-36.6, -13.4, -7.9, -7.45, A, R), box(15.25, 25.85, -74.15, -53.85, A, R), box(-1, 1, -98, -96.3, 5.35), box(-1, 1, -98, -97.72, 6.6), box(-12.2, -8.2, -11.6, -7.6, 14.2, R), box(38.2, 41.9, -95.2, -90.2, 16.1, R), box(-2.3, 2.3, -29.3, -24.7, 13, R), box(18.2, 24.2, -30, -24, 12.2, R), box(-22.4, -20, -39.9, -35.1, 12.2, R), box(-17.3, -15.4, -26, -14.1, A, R), box(-7.1, -5.6, -26, -14.3, A, R), box(-35.4, -33.9, -19.3, -17.8, 1.95));
  d.push({ w: 2, pts: [0, 5.65, -97.7, 0, 5.65, -94.5] }, { w: 1.7, pts: [0, 0.15, 15, 0, 11.3, -7.2] });
  for (let i = 0; i < 56; i++) { const z = 15 - (22.2 * i) / 56, e = z - 22.2 / 56, y = 0.15 + (11.15 * i) / 56; if (y > 0.5) s.push(box(-1.3, 1.3, e, z, y - 0.4)); for (const q of [-1.08, 1.08]) s.push(box(q - 0.2, q + 0.2, e, z, Math.min(A, y + 1.25))); }
  d.push({ w: 11.5, pts: [-42.35, 11.3, 0, -42.35, 11.3, -96.3] }, { w: 7.9, pts: [-36.6, 11.3, -3.95, -2, 11.3, -3.95] }, { w: 7.2, pts: [2.2, 11.3, -3.6, 48.1, 11.3, -3.6] }, { w: 24, pts: [-13.4, 11.3, -19.2, 48.1, 11.3, -19.2] }, { w: 62.8, pts: [-36.6, 11.3, -62.6, 48.1, 11.3, -62.6] }, { w: 2.4, pts: [12, 11.3, -95.1, 48.1, 11.3, -95.1] }, { w: 2.4, pts: [-12, 11.3, -95.1, -48.1, 11.3, -95.1] });
  for (let i = 0; i < 16; i++) { const z = -31.2 + 1.456 * i, x = -36.6 + 1.45 * i; d.push({ w: 1.5, pts: [x, 11.3, z + 0.73, -13, 11.3, z + 0.73] }); }
  rund(-15.9, -53.6, 5.6, 26, R); rund(5.2, -58.8, 4.6, 24, R); rund(0, -42.7, 3.8, 22, R); for (const x of [-31.7, -25.5]) rund(x, -6.35, 0.85, 13.1, R); rund(8.4, -14.8, 0.2, 15, R);
  for (let k = 0; k < 16; k++) rund(-52.5, -85.5 + (119 * k) / 15, 0.62, 14);
  return p;
}

export const LANDMARKS: readonly Landmark[] = [
  { ...townHallStairs(), model: 'Altes-Rathaus', a: [-9870.2, -396.4], b: [-9882.9, -373.4], y: 13.15, over: [[-9865, -380], [-9847.6, -383.3]], reach: 260 },
  { model: 'Muenster', a: [-10139.64, -217.02], b: [-10070.76, -204.52], y: 11.2, over: [[-10106, -212], [-10091.5, -217]], reach: 420 },
  { model: 'Beethoven-Haus', a: [-9988.9, -590.0], b: [-9989.1, -583.0], y: 9.9, over: [[-9983, -586.5]], reach: 200 },
  { model: 'Sterntor', a: [-10188.31, -426.51], b: [-10177.79, -409.49], y: 12, over: [[-10186, -423], [-10182.7, -411], [-10183, -420]], reach: 240 },
  { model: 'Postpalais', a: [-10169.3, -316.7], b: [-10151.7, -336.1], y: 12.5, over: [[-10166, -329]], reach: 260 },
  { model: 'Bonn-Hauptbahnhof', a: [-10261.85, -74.59], b: [-10323.95, -106.91], y: 9.2, over: [[-10278, -69]], reach: 320, clear: [[0, -23.5, 9, 1], [-5.5, -7, 4.2, 2], [5.5, -7, 4.2, 2], [-5.3, -14.6, 4, 2], [0, -13, 4, 2], [5.3, -14.6, 4, 2]], decks: [{ w: 18, pts: [0, 1.86, -18.4, 0, 1.86, -20.4] }, { w: 11.3, pts: [0, 0, 2.5, 0, 0.9, 0.4] }, { w: 9.5, pts: [0, 0.9, 0.45, 0, 0.9, 0] }] },
  { model: 'Kurfuerstliches-Schloss', file: 'schloss', a: [-9934.5, -163.5], b: [-9844.5, -271], y: 13.6, over: [[-9936, -258], [-9983, -206], [-9937, -176], [-9949.6, -220.2], [-9940.9, -212.5]], reach: 420 },
  { model: 'Koblenzer-Tor', file: 'schloss', open: true, solids: gateSolids(), a: [-9689.05, -308.72], b: [-9662.15, -316.48], y: 13.4, over: [[-9678.2, -322.2], [-9681, -320], [-9640, -331], [-9760, -297]], reach: 380 },
  { ...roundCourt(), model: 'Poppelsdorfer-Schloss', file: 'schloss', open: true, paved: [[0.2, -35.2, 21], ...[-1.5, -4.5, -7.5, -10.5, -13.5].map((z) => [0.1, z, 2.3] as const)], a: [-10611.3, 707.2], b: [-10664.6, 662.1], y: 14.6, over: [[-10682, 693]], reach: 420 },
  { model: 'Langer-Eugen', file: 'bund', a: [-8186.1, 1558.7], b: [-8150.4, 1526.2], y: 6.3, over: [[-8170, 1530], [-8151, 1516]], reach: 600 },
  { model: 'Post-Tower', file: 'bund', a: [-7971.5, 1829], b: [-8048.6, 1859.6], y: 13.3, over: [[-8011, 1844], [-8018, 1800], [-8040, 1812], [-7974.6, 1798]], reach: 700 },
  { model: 'Museum-Koenig', file: 'bund', a: [-9117, 1106.2], b: [-9156.5, 1025.4], y: 14.4, over: [[-9150, 1080]], reach: 360 },
  { model: 'Villa-Hammerschmidt', file: 'bund', a: [-8864.6, 1028.9], b: [-8885.3, 999.8], y: 11.9, over: [[-8881, 1018]], reach: 320, clear: [[0, 14, 8.6], [0, -55, 3]] },
  { model: 'Palais-Schaumburg', file: 'bund', a: [-8876.2, 1305.6], b: [-8900.6, 1264.8], y: 13.8, over: [[-8900, 1290], [-8880, 1297], [-8911.1, 1279.3]], reach: 320 },
  { model: 'Haus-der-Geschichte', file: 'bund', a: [-8757.4, 1624.5], b: [-8825.4, 1539.3], y: 11.4, over: [[-8800, 1600]], reach: 360 },
  { ...artMuseum(), model: 'Kunstmuseum', file: 'bund', open: true, a: [-8669.7, 1925.2], b: [-8594.8, 1871.8], y: 13.2, reach: 360,
    over: [[-8683.4, 1861.3], [-8655.1, 1885.3], [-8618.3, 1883.6], [-8623.0, 1830.5], [-8656.8, 1822.7], [-8652.8, 1805.1], [-8669.0, 1895.2], [-8670.2, 1910.8], [-8641.8, 1831.6], [-8638.8, 1804.9], [-8661.6, 1803.1], [-8667.3, 1807.2]], clear: [[34.2, -51.8, 3], ...[-28.3, -47.5, -54.7, -59.7, -68.3].map((z) => [-51, z, 3] as const)] },
  { ...artHall(), model: 'Bundeskunsthalle', file: 'bund', open: true, a: [-8568.8, 1909.8], b: [-8647.2, 1965.7], y: 15.3, over: [[-8580, 1977], [-8582.4, 1924.8]], reach: 420, clear: [[0, 15, 3], [-0.5, 2, 3], [-0.9, -6.6, 1.5], [-34.8, -18.6, 3], [-31.3, 30.1, 1], [-11.5, -97, 1.5], [0.6, -96.7, 1.5], [11.5, -97, 1.5]] },
  { model: 'Beethoven-Denkmal', a: [-10140.09, -301.59], b: [-10133.91, -308.41], y: 13, over: [], reach: 220, solids: [box(-4.6, 4.6, -4.6, 4.6, 0.95), box(-1.75, 1.75, -1.75, 1.75, 8)] },
  ...AUE, ...PARK, ...RHEINUFER, ...FAEHRANLEGER,
  ...ZOLL,
  ...BRUECKEN,
  ...AUSSEN,
  ...HALTESTELLEN, BUSBAHNHOF, BAHNSTEIGHALLE, STEG_B9, STADION, ...GROSSBAUTEN, ...BAUTEN, ...UBAHN, ...FRIESDORF,
];

/** Lage des Modells in der Welt. */
export function frame(l: Landmark) {
  const dx = l.b[0] - l.a[0], dz = l.b[1] - l.a[1], w = Math.hypot(dx, dz), c = dx / w, s = -dz / w; // Drehung um y: x' = (c, −s), z' = (s, c)
  return { x: (l.a[0] + l.b[0]) / 2, y: l.y, z: (l.a[1] + l.b[1]) / 2, w, c, s, ry: Math.atan2(s, c) };
}
export type Frame = ReturnType<typeof frame>;
export const toWorld = (f: Frame, x: number, z: number): [number, number] => [f.x + x * f.c + z * f.s, f.z - x * f.s + z * f.c];
export const toLocal = (f: Frame, x: number, z: number): [number, number] => [(x - f.x) * f.c - (z - f.z) * f.s, (x - f.x) * f.s + (z - f.z) * f.c];

/** Hindernisse und begehbare Flächen aller Wahrzeichen, die eine Kachel berühren, in Zentimetern ab ihrer Ecke (`size` = Kachelgröße in m). */
export function sightParts(ox: number, oz: number, size: number) {
  const solids: { base: number; top: number; ring: number[]; unten?: number }[] = [], decks: { kind: number; w: number; pts: number[] }[] = [], cm = (v: number) => Math.round(v * 100);
  const hits = (p: number[], step: number, r: number) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += step) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + step - 1]); z1 = Math.max(z1, p[i + step - 1]); } return x1 > -r && z1 > -r && x0 < cm(size) + r && z0 < cm(size) + r; };
  for (const l of LANDMARKS) {
    const f = frame(l); if (Math.abs(f.x - ox - size / 2) > size * 1.5 || Math.abs(f.z - oz - size / 2) > size * 1.5) continue;
    for (const s of l.solids ?? []) { const ring: number[] = []; for (let i = 0; i < s.ring.length; i += 2) { const [x, z] = toWorld(f, s.ring[i], s.ring[i + 1]); ring.push(cm(x - ox), cm(z - oz)); } if (hits(ring, 2, 0)) solids.push({ base: cm(l.y + (s.base ?? -0.5)), top: cm(l.y + s.top), ring, ...(s.unten !== undefined && { base: cm(l.y + s.unten) - 30, unten: cm(l.y + s.unten) }) }); }
    for (const d of l.decks ?? []) { const pts: number[] = []; for (let i = 0; i < d.pts.length; i += 3) { const [x, z] = toWorld(f, d.pts[i], d.pts[i + 2]); pts.push(cm(x - ox), cm(l.y + d.pts[i + 1]), cm(z - oz)); } if (hits(pts, 3, cm(d.w))) decks.push({ kind: FLAECHE, w: cm(d.w), pts }); }
  }
  return { solids, decks };
}

/** Nimmt das Gras (Bit 7 von `raise`, `n` × `n` Felder zu 0,5 m) aus gepflasterten Höfen. */
export function clearCourts(raise: Uint8Array, n: number, ox: number, oz: number) {
  for (const l of LANDMARKS) for (const [px, pz, r] of l.paved ?? []) {
    const [x, z] = toWorld(frame(l), px, pz), i0 = Math.max(0, Math.floor((x - ox - r) * 2)), i1 = Math.min(n - 1, Math.ceil((x - ox + r) * 2));
    for (let j = Math.max(0, Math.floor((z - oz - r) * 2)); j <= Math.min(n - 1, Math.ceil((z - oz + r) * 2)); j++) for (let i = i0; i <= i1; i++) if (Math.hypot(ox + (i + 0.5) / 2 - x, oz + (j + 0.5) / 2 - z) < r) raise[j * n + i] &= 127;
  }
}

/** Stücke einer Linie (cm) außerhalb der Kreise; Strecken werden dafür alle 40 cm unterteilt. */
function cutLine(p: readonly number[], weg: (x: number, z: number) => boolean): number[][] {
  const out: number[][] = []; let cur: number[] = [], cut = false;
  for (let i = 0; i < p.length; i += 2) { const n = i ? Math.max(1, Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 40)) : 1; for (let k = 1; k <= n; k++) { const x = i ? p[i - 2] + ((p[i] - p[i - 2]) * k) / n : p[0], z = i ? p[i - 1] + ((p[i + 1] - p[i - 1]) * k) / n : p[1]; if (weg(x, z)) { cut = true; if (cur.length > 2) out.push(cur); cur = []; } else if (k === n || !cur.length) cur.push(x, z); else if (weg(p[i - 2] + ((p[i] - p[i - 2]) * (k + 1)) / n, p[i - 1] + ((p[i + 1] - p[i - 1]) * (k + 1)) / n)) cur.push(x, z); } }
  if (cur.length > 2) out.push(cur); return cut ? out : [p as number[]];
}
/** Nimmt Mauern, Hecken, Treppen und Brunnen aus der Kachel, die das Modell eines Wahrzeichens schon enthält (`clear`). */
export function clearThings(t: Pick<BonnTile, 'lines' | 'things' | 'decks'>, ox: number, oz: number) {
  const c: [number, number, number][] = [], nur: [number, number, number][] = [], alles: [number, number, number][] = [], steg: [number, number, number][] = []; for (const l of LANDMARKS) for (const [px, pz, r, linie] of l.clear ?? []) { const [x, z] = toWorld(frame(l), px, pz); if (x > ox - 300 && x < ox + 600 && z > oz - 300 && z < oz + 600) (linie === 3 ? steg : linie === 2 ? alles : linie ? nur : c).push([(x - ox) * 100, (z - oz) * 100, r * 100]); }
  if (alles.length) { // Bahnsteige mit eigenem Modell: Mauern, Geländer und Möbel der Karte weichen, Verkehrszeichen bleiben
    const da = (x: number, z: number) => alles.some(([a, b, r]) => Math.hypot(x - a, z - b) < r), art: number[] = [LineKind.mauer, LineKind.zaun, LineKind.hecke, LineKind.treppe], bleibt: number[] = [ThingKind.zeichen, ThingKind.bodenzeichen, ThingKind.ampel, ThingKind.senke, ThingKind.lichtrand, ThingKind.wegweiser, ThingKind.stellplatz];
    t.lines = t.lines.flatMap((l) => (art.includes(l.kind) ? cutLine(l.pts, da).filter((p) => p.length > 2 && !p.every((_, i) => i % 2 || da(p[i], p[i + 1]))).map((pts) => ({ ...l, pts })) : [l])); t.things = t.things.filter((o) => bleibt.includes(o.kind) || !da(o.x, o.z));
  }
  if (nur.length) {
    const da = (x: number, z: number) => nur.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
    t.lines = t.lines.flatMap((l) => (l.kind === LineKind.zaun || l.kind === LineKind.mauer ? cutLine(l.pts, da).map((pts) => ({ ...l, pts })) : [l]));
  }
  if (nur.length || steg.length) {
    t.decks = t.decks.filter((d) => ![...nur, ...steg].some(([a, b, r]) => d.pts.every((_, i) => i % 3 || Math.hypot(d.pts[i] - a, d.pts[i + 2] - b) < r)));
  }
  // Allgemeine Denkmäler weichen dem eigenen Modell desselben Standorts
  const eigen = LANDMARKS.filter((l) => !l.over.length).map((l) => { const f = frame(l); return [(f.x - ox) * 100, (f.z - oz) * 100]; }).filter(([x, z]) => x > -1000 && z > -1000 && x < 26000 && z < 26000);
  if (eigen.length) t.things = t.things.filter((o) => o.kind !== ThingKind.mal || !eigen.some(([x, z]) => Math.hypot(o.x - x, o.z - z) < 800));
  if (!c.length) return; const weg = (x: number, z: number) => c.some(([a, b, r]) => Math.hypot(x - a, z - b) < r), art: number[] = [LineKind.mauer, LineKind.zaun, LineKind.hecke, LineKind.treppe], ding: number[] = [ThingKind.mal, ThingKind.laubbaum, ThingKind.nadelbaum, ThingKind.busch];
  t.lines = t.lines.filter((l) => { if (!art.includes(l.kind)) return true; for (let i = 0; i < l.pts.length; i += 2) if (!weg(l.pts[i], l.pts[i + 1])) return true; return false; });
  t.things = t.things.filter((o) => !ding.includes(o.kind) || !weg(o.x, o.z));
}

/** Liegt (x, z) in einem gepflasterten Hof, einer Durchfahrt oder dem Mauerwerk daneben? Dort stehen keine Fahrradbügel. */
export const inCourt = (x: number, z: number) => LANDMARKS.some((l) => { if (!l.paved) return false; const [a, b] = toLocal(frame(l), x, z); return l.paved.some(([px, pz, r]) => Math.hypot(a - px, b - pz) < r) || !!l.solids?.some((s) => inRing(s.ring, a, b)); });

/** Denkmäler ohne Haus, die in dieser Kachel stehen. */
export const freeSights = (ox: number, oz: number, size: number) => LANDMARKS.filter((l) => { const f = frame(l); return !l.over.length && f.x >= ox && f.x < ox + size && f.z >= oz && f.z < oz + size; });

/** Liegt (x, z) in diesem Umriss [x, z, …]? */
export function inRing(r: ArrayLike<number>, x: number, z: number): boolean {
  let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[j + 1] > z) !== (r[i + 1] > z) && x < ((r[i] - r[j]) * (z - r[j + 1])) / (r[i + 1] - r[j + 1]) + r[j]) on = !on; return on;
}
/** Wahrzeichen, zu dem ein Haus gehört (Umrisse in Zentimetern ab der Kachelecke), sonst null. */
export function landmarkOf(solids: readonly { ring: readonly number[] }[], ox: number, oz: number): Landmark | null {
  for (const l of LANDMARKS) for (const [x, z] of l.over) if (solids.some((s) => inRing(s.ring, (x - ox) * 100, (z - oz) * 100))) return l; return null;
}
