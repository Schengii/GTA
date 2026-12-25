/**
 * Tragwerke der drei Rheinbrücken (`scripts/blender/bonn_bruecken.py` → `bruecken.bin`). Fahrbahn, Gehwege, Gleise und Geländer liefert die Kachel
 * (`QUERSCHNITT` in `scripts/bonn/korrektur.mjs`). In Stücke geteilt, weil nur Wahrzeichen aus geladenen Kacheln stehen. x = Meter entlang der Brücke ab der
 * Mitte des Stücks, z = quer, y = Spielhöhe.
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, box } from './aue.ts';

interface Bruecke { um: readonly [number, number]; achse: readonly [number, number] }
const KENNEDY: Bruecke = { um: [-9344.2, -718], achse: [0.981896, -0.189419] }, SUED: Bruecke = { um: [-7063.2, 1633.6], achse: [0.427702, -0.90392] }, NORD: Bruecke = { um: [-10036.83, -2779.56], achse: [0.782028, -0.623243] };
/** Stück einer Brücke mit Mitte bei `s` Metern ab der Brückenmitte; Hindernisse in Metern längs der ganzen Brücke. */
const stueck = (b: Bruecke, s: number, model: string, solids: readonly Solid[]): Landmark => {
  const x = b.um[0] + b.achse[0] * s, z = b.um[1] + b.achse[1] * s;
  return { model, file: 'bruecken', a: [x - b.achse[0], z - b.achse[1]], b: [x + b.achse[0], z + b.achse[1]], y: 0, over: [], reach: 900, solids: solids.map((q) => ({ ...q, ring: q.ring.map((v, i) => (i % 2 ? v : v - s)) })) };
};
/** Pfeiler mit runden Köpfen: halbe Dicke längs, halbe Länge quer. */
const pfeiler = (s: number, a: number, b: number, top: number): Solid => ({ top, base: -6, ring: [s - a, -b * 0.6, s - a * 0.55, -b, s + a * 0.55, -b, s + a, -b * 0.6, s + a, b * 0.6, s + a * 0.55, b, s - a * 0.55, b, s - a, b * 0.6] });
/** Steinbau unter der Rampe von `s0` bis `s1`, unter der Fahrbahn (dort `y0` und `y1` hoch) in Stücken von höchstens 12 m. */
const mauer = (s0: number, s1: number, y0: number, y1: number, v = 13.35): Solid[] => { const n = Math.ceil((s1 - s0) / 12); return Array.from({ length: n }, (_, i) => box(s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n, -v, v, Math.min(y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n) - 0.5, -6)); };
/** Betonleitwände der Autobahn zwischen Gleisen, Fahrbahnen und Gehwegen; `h` = Fahrbahnhöhe an Anfang und Ende. */
const leitwand = (s0: number, s1: number, h0: number, h1: number, mitte: (s: number) => number = () => 0): Solid[] => {
  const n = Math.ceil((s1 - s0) / 24), out: Solid[] = [];
  for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n, h = h0 + ((h1 - h0) * (i + 0.5)) / n, m = mitte((a + b) / 2); for (const v of [-15.72, -3.92, 3.92, 15.72]) out.push(box(a, b, m + v - 0.2, m + v + 0.2, h + 0.95, h - 0.5)); }
  return out;
};
/** Nordbrücke: Schutzplanken neben den Fahrbahnen zwischen `s0` und `s1`; die Fahrbahn fällt nach Beuel um 7 mm je Meter. */
const nordHoch = (s: number) => 17.4 - 0.0067 * s - 0.0000045 * s * Math.abs(s), planken = (s0: number, s1: number): Solid[] => { const n = Math.ceil((s1 - s0) / 24), out: Solid[] = []; for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n, h = nordHoch((a + b) / 2), m = a < -214 ? -0.00035 * (214 + (a + b) / 2) ** 2 : 0; for (const v of [-14.95, -2.15, 1.2, 14.75]) out.push(box(a, b, m + v - 0.18, m + v + 0.18, h + 0.95, h - 0.5)); } return out; };
const aus = (s: number) => (2 * (-126 - s)) / 214;

export const BRUECKEN: readonly Landmark[] = [
  stueck(KENNEDY, -182, 'Kennedybruecke-West', [...mauer(-267, -236.8, 12.6, 13.6), ...mauer(-209.6, -197, 14.4, 14.7)]),
  stueck(KENNEDY, 0, 'Kennedybruecke-Mitte', [pfeiler(-97.9, 7.2, 14.4, 5.8), pfeiler(97.9, 7.2, 14.4, 5.8)]),
  stueck(KENNEDY, 208, 'Kennedybruecke-Ost', [...mauer(197, 205.3, 14.75, 14.5), ...mauer(217.5, 253, 14.1, 12.95), ...mauer(270.2, 321, 12.4, 10.4)]),
  stueck(SUED, -292, 'Suedbruecke-Vorland', [...leitwand(-344, -240, 20.1, 20.9, aus), ...[-337, -305, -273].flatMap((s) => [-9.6, 9.6].map((v) => box(s - 0.95, s + 0.95, aus(s) + v - 0.95, aus(s) + v + 0.95, 17))), box(-241.4, -238.8, aus(-240) - 12.4, aus(-240) + 12.4, 14.5, 1)]),
  stueck(SUED, -177.5, 'Suedbruecke-West', leitwand(-240, -115, 20.9, 21.35)),
  stueck(SUED, 0, 'Suedbruecke-Mitte', [pfeiler(-115, 4.2, 15.2, 7.3), pfeiler(115, 4.2, 15.2, 7.2), ...leitwand(-115, 115, 21.4, 21.4)]),
  stueck(SUED, 188, 'Suedbruecke-Ost', [...leitwand(115, 262, 21.1, 20.4), box(238.6, 241.3, -19.6, 19.6, 15.7, 2), box(240.2, 262, -19.9, 19.9, 19.9, 6), box(255.7, 256.3, -24, -19.8, 22.4, 18)]),
  stueck(NORD, -200.75, 'Nordbruecke-West', [...planken(-261.5, -140), box(-262.8, -260, -15.6, 14.4, 14.2, 2)]),
  stueck(NORD, -70, 'Nordbruecke-Mitte-W', planken(-140, 0)), stueck(NORD, 70, 'Nordbruecke-Mitte-O', planken(0, 140)),
  stueck(NORD, 200.75, 'Nordbruecke-Ost', [...planken(140, 261.5), box(260, 262.8, -15, 15, 10.4, -3)]),
  stueck(NORD, -140, 'Nordpylon-West', [pfeiler(-140, 4.4, 11.9, 13.3), box(-141.8, -138.2, -1.2, 0.9, 67, 17)]),
  stueck(NORD, 140, 'Nordpylon-Ost', [pfeiler(140, 4.4, 11.9, 11.3), box(138.2, 141.8, -1.2, 0.9, 65, 15)]),
];
