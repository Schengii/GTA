/**
 * Busbahnhof vor dem Hauptbahnhof (`scripts/blender/bonn_bushof.py` → `bushof.bin`): Pavillons mit Ladenzeile auf der Mittelinsel, Wartehallen mit Gründach, Fahrplansäulen,
 * Masten mit Scheibenleuchte. Lage und Maße aus dem amtlichen Luftbild (Stand 2026: Die großen Dächer von 2022 sind abgebaut). Maß: x nach Osten, z nach Süden, Mitte bei `PLATZ`.
 * Der Kachelbau legt die Bussteige und die Fahrgassen an (`FLAECHEN`) und ebnet den Platz auf `ebene` (`HOEHEN` in `scripts/bonn/korrektur.mjs`).
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, rund } from './aue.ts';

type P = readonly [number, number]; export type Ring = readonly P[];
export const PLATZ: P = [-10120, -40];
/** Der Platz ist eine schiefe Ebene: Höhe in der Mitte, Steigung nach Osten und nach Süden (ein bis zwei Prozent). */
export const EBENE = [9.02, 0.0133, -0.0064] as const;
/** So viel liegt das Pflaster über den Fahrgassen. */
export const BORD = 0.1;
/** Höhe der Bussteige über y = 0 des Modells. */
export const steig = (x: number, z: number) => EBENE[1] * x + EBENE[2] * z;
/** Umriss des Platzes mit allen Fahrgassen. */
export const UMRISS: Ring = [[-51, 4.4], [-15.4, 26.2], [11.2, 36.3], [30, 38.9], [36.3, 38.4], [41.6, 37.1], [46.9, 34.8], [51.5, 31.9], [56.3, 28.6], [57.8, 25.3], [62.7, 20.1], [64.8, 18.9], [68.5, 10.1], [69.4, 8], [64.1, 5], [48, -2], [29.4, -10.3], [11.5, -16.9], [-4.2, -21.7], [-3.9, -23], [-37, -34.4], [-37.3, -33.5], [-42.2, -35], [-72, -22.2], [-72.5, -17.6], [-73.1, -13]];
/** Bussteige: A im Norden, B/C, die Mittelinsel C/D mit den Pavillons, E an der Mauer im Süden, F im Westen. */
export const STEIGE: readonly Ring[] = [
  [[11.5, -16.9], [8, -18], [-4.2, -21.7], [-3.9, -23], [-37, -34.4], [-37.3, -33.5], [-38.4, -30.1], [6.9, -15.5], [22.3, -9.9], [29.6, -6.8], [51.5, 2.8], [68.5, 10.1], [69, 9.1], [69.4, 8], [64.1, 5], [48, -2], [29.4, -10.3]],
  [[-34.1, -18.6], [-4.3, -9.2], [23.8, 1.2], [45.6, 10.7], [47, 11.9], [47, 12.9], [46.5, 14], [45.3, 14], [31.6, 8], [27.3, 6.1], [14.7, 0.9], [-4.9, -6], [-37.2, -16.6], [-37.7, -17.3], [-37.6, -18.3], [-36.5, -18.9]],
  [[-50.4, -12.6], [-49.4, -13.8], [-46, -13.2], [-40, -10.6], [-36.7, -9.4], [-30, -7.5], [-26.7, -6.5], [-14.7, -2.4], [-5, 0.8], [4.3, 4.1], [10, 5.8], [13.7, 7.7], [20.3, 10.7], [25, 12.8], [30, 15.3], [32.3, 17.6], [32.6, 20.5], [30.8, 23.5], [26.7, 26.9], [23.5, 29.1], [20.5, 29.3], [18.3, 28.2], [15, 24.9], [11.7, 22.9], [3.3, 19.2], [0, 18.1], [-5, 17.2], [-10, 14.2], [-13.3, 12.2], [-16.7, 9.9], [-21, 7.2], [-25, 4.5], [-30, 2.2], [-35.7, -1.2], [-40, -4.3], [-45, -7.2], [-49.8, -10.2]],
  [[-47.9, 2.7], [-14.9, 22.9], [-6.7, 26.9], [-1, 28.9], [0, 28.7], [0.4, 27.6], [-0.3, 26.7], [-9, 23.1], [-13.2, 20.8], [-46.6, 0.6]],
  [[-72.5, -17.6], [-68.8, -19], [-61.7, -22.3], [-49.8, -28], [-50.8, -29.7], [-56.6, -27.4], [-69, -22.3], [-72, -22.2]],
];
/** Pflaster rund um den roten Pavillon im Westen und das Beet an seiner Nordseite. */
export const WESTPLATZ: Ring = [[-104, -43], [-101, -29.5], [-90, -24], [-79, -17.8], [-70, -19.2], [-61.7, -22.3], [-49.8, -28], [-45.6, -32], [-47.2, -37.4], [-56, -43], [-64, -47.4], [-70, -49.8], [-77, -49.8], [-83, -48], [-92, -45]];
export const WESTBEET: Ring = [[-81.4, -46.6], [-77, -49.4], [-70, -49.4], [-64, -47], [-56, -42.6], [-48, -37.6], [-47.6, -36.8], [-63.8, -44.4], [-69.8, -42.1], [-78.5, -46.1]];
/** Roter Pavillon im Westen: Dachrand zweier Bauten, Unterkante und Oberkante des roten Blechs. */
export const ROT: readonly { ring: Ring; unten: number; oben: number }[] = [
  { ring: [[-78.5, -46.2], [-80.8, -41.5], [-71.8, -37.2], [-65.9, -39.3], [-54.4, -33.9], [-57.6, -27.1], [-52.6, -24.9], [-47.3, -36.6], [-63.8, -44.5], [-69.8, -42.2]], unten: 2.65, oben: 3.9 },
  { ring: [[-74.5, -29.9], [-65.9, -25.9], [-62.7, -27.1], [-59.6, -28.2], [-57.4, -32.8], [-66, -37], [-68.4, -36.1], [-72.4, -34.6]], unten: 2.9, oben: 4.75 },
];
/** Grundriss der Pavillons (Wände, Umriss gegen den Uhrzeigersinn von oben) mit der Höhe des Dachrands; der erste hat ein Obergeschoss. */
export const PAVILLONS: readonly { ring: Ring; hoch: number }[] = [
  { ring: [[-33.7, -4], [-33.2, -1.7], [-29.1, 0.1], [-27, -1.5], [-27.7, -3.7], [-31.9, -5.5]], hoch: 3.85 },
  { ring: [[-23.7, -1.8], [-25.6, -0.2], [-23.4, 0.7], [-23, 3], [-21.5, 3.5], [-16.5, 5.4], [-16.3, 7.7], [-9.9, 10.1], [-7.9, 8.6], [-8.7, 4]], hoch: 3.85 },
  { ring: [[-4.2, 8.2], [-3.1, 15.1], [3.5, 17.4], [7.2, 14.5], [6, 7.6], [-0.5, 5.2]], hoch: 3.85 },
  { ring: [[9, 15.3], [9.4, 17.6], [16, 20], [19.6, 17.2], [19.2, 14.8], [14.9, 13.2], [14.6, 10.9], [12.5, 10.1], [10.6, 11.7], [10.8, 13.9]], hoch: 3.85 },
];
/** Wartehallen: Mitte, Richtung (Grad, 0 = nach Osten, im Uhrzeigersinn), Länge, offene Seite (1 = rechts der Richtung, −1 links), Kürzel am Mast, Dach. */
export const HALLEN: readonly [number, number, number, number, 1 | -1, string, 'gruen' | 'glas'][] = [
  [-27.4, -29.5, 17, 4.6, 1, 'A 1', 'gruen'], [-16.6, -26, 17, 4.6, 1, 'A 2', 'gruen'], [24.5, -10.7, 21, 6.1, 1, 'A 3', 'gruen'], [42.2, -3.3, 23, 5.9, 1, 'A 4', 'gruen'],
  [-18.4, -11.8, 17, 5.9, -1, 'B 1', 'gruen'], [9.5, -2.6, 19, 6.1, -1, 'B 2', 'gruen'], [35.3, 8, 24, 5.9, -1, 'B 3', 'gruen'],
  [-38.5, 6.2, 31, 4.5, -1, 'E 1', 'glas'], [-25.4, 14.4, 30, 4.6, -1, 'E 2', 'glas'],
];
/** Fahrplansäulen (gelber Kasten auf grauem Rohr). */
export const SAEULEN: readonly [number, number, string][] = [
  [-31.2, -29.1, 'A1'], [-13.6, -23.4, 'A2'], [33.8, -6.9, 'A3'], [50.5, 0.4, 'A4'], [-13.6, -10.7, 'B1'], [14.4, -0.3, 'B2'], [39.5, 9.7, 'B3'], [-22.6, -3.9, 'C1'], [-5.5, 1.9, 'C2'], [8.6, 6.5, 'C3'], [21.5, 12.3, 'C4'],
  [-28.2, 2, 'D1'], [1.2, 17.8, 'D2'], [-42.7, 4.2, 'E1'], [-31.2, 10.9, 'E2'], [-63, -22.8, 'F2'],
];
/** Haltestellenmasten mit dem grünen H auf gelbem Grund: Lage und Richtung der Fahne (Grad). */
export const MASTEN: readonly [number, number, number][] = [[-21.8, -28.4, 17], [-27, -14.9, 17], [5.2, -4.2, 18], [28.2, 4.3, 22], [-34.9, -6.6, 20], [-6.6, 14.6, 30], [-20.4, 18, 30]];
/** Bänke [x, z, Richtung] und Papierkörbe. */
export const BAENKE: readonly [number, number, number][] = [[-24.2, -13.7, 17], [2.6, -5.4, 18], [17.4, 0.7, 20], [36.2, -5.9, 23], [-38.6, -7.2, 24], [-34.3, 9.1, 31], [26, 15, 26]];
export const KOERBE: readonly P[] = [[-14.6, -11.2], [13.2, -0.8], [30, 5.6], [-11.6, -23], [20.4, -12.3], [-37, -5.2], [-32.9, 9.9], [-12, 12.2], [28.6, 24]];
/** Lichtmasten: Fuß; die Scheibe sitzt 12,4 m hoch. */
export const MASTHOEHE = 12.4;
export const LICHTMASTEN: readonly P[] = [[-35.1, -17.4], [-3.8, -7.2], [26.9, 4.2], [65.1, 7.1]];
/** Beleuchtete Plakatwand am Ostende von Steig A: Mitte, Richtung, Länge. */
export const PLAKAT = [62, 5, 30, 3.6] as const;

const dreh = (x: number, z: number, grad: number) => { const c = Math.cos((grad * Math.PI) / 180), s = Math.sin((grad * Math.PI) / 180); return (u: number, v: number): P => [x + c * u - s * v, z + s * u + c * v]; };
/** Gedrehter Kasten: u längs, v quer (rechts der Richtung). */
const kasten = (x: number, z: number, grad: number, u0: number, u1: number, v0: number, v1: number, top: number): Solid => { const p = dreh(x, z, grad); return { top: steig(x, z) + top, ring: [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)].flat() }; };
/** Umriss um `d` Meter nach innen versetzt (auf Gehrung); außen liegt rechts der Laufrichtung. */
export function schrumpf(ring: Ring, d: number): P[] {
  return ring.map(([x, z], i) => { const [a, b] = ring[(i + ring.length - 1) % ring.length], [c, e] = ring[(i + 1) % ring.length], l = Math.hypot(x - a, z - b), m = Math.hypot(c - x, e - z), n0 = [-(z - b) / l, (x - a) / l], n1 = [-(e - z) / m, (c - x) / m], k = Math.max(0.4, 1 + n0[0] * n1[0] + n0[1] * n1[1]); return [x - (d * (n0[0] + n1[0])) / k, z - (d * (n0[1] + n1[1])) / k]; });
}
const TIEF = 0.62;
export const BUSBAHNHOF: Landmark = {
  model: 'Busbahnhof', file: 'bushof', a: [PLATZ[0] - 1, PLATZ[1]], b: [PLATZ[0] + 1, PLATZ[1]], y: EBENE[0] + BORD, reach: 420, open: true,
  over: ([[-30.5, -2.7], [-15, 4], [1.5, 11], [14, 15.5], [-58, -39.5], [-66, -31.5]] as const).map(([x, z]) => [PLATZ[0] + x, PLATZ[1] + z] as const),
  solids: [
    ...PAVILLONS.map(({ ring, hoch }, i) => ({ top: steig(ring[0][0], ring[0][1]) + (i ? hoch + 0.3 : 6.9), ring: ring.flat() })),
    ...ROT.map(({ ring, oben }) => ({ top: steig(-65, -35) + oben, ring: schrumpf(ring, 1.1).flat() })),
    ...HALLEN.flatMap(([x, z, g, l, auf]) => { const a = l / 2 - 0.12, h = -auf * TIEF; return [kasten(x, z, g, -a, a, h - 0.05, h + 0.05, 2.5), kasten(x, z, g, -a - 0.05, -a + 0.05, -TIEF, TIEF, 2.5), kasten(x, z, g, a - 0.05, a + 0.05, -TIEF, TIEF, 2.5), kasten(x, z, g, -a * 0.6, a * 0.6, Math.min(h, h + auf * 0.45), Math.max(h, h + auf * 0.45), 0.48)]; }),
    ...BAENKE.map(([x, z, g]) => kasten(x, z, g, -0.95, 0.95, -0.25, 0.25, 0.5)), kasten(PLAKAT[0], PLAKAT[1], PLAKAT[2], -PLAKAT[3] / 2, PLAKAT[3] / 2, -0.14, 0.14, 2.3),
    ...[...rund(0.3, ...SAEULEN.map(([x, z]) => [x, z, steig(x, z) + 2.9] as const)), ...rund(0.06, ...MASTEN.map(([x, z]) => [x, z, steig(x, z) + 3] as const)), ...rund(0.22, ...KOERBE.map(([x, z]) => [x, z, steig(x, z) + 0.95] as const)), ...rund(0.16, ...LICHTMASTEN.map(([x, z]) => [x, z, steig(x, z) + MASTHOEHE] as const))],
  ],
};
