/**
 * Stadion im Sportpark Nord (`scripts/blender/bonn_stadion.py` → `stadion.bin`): Haupttribüne im Westen auf einem Kreisbogen mit weit auskragendem Rippendach, Stehstufen im Osten
 * und vier zum Feld geneigte Lichtmasten. Grundrisse aus dem Kataster, Dachprofil und Mastspitzen aus dem Oberflächenmodell. Maß: x nach Osten, z nach Süden, y = 0 auf dem Rasen.
 * Spielfeld, Laufbahn und Tore stellen die Kachel und `orte.mjs` auf.
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, rund } from './aue.ts';

export const ORT = [-11130, -1868.6, 3.02] as const;
/** Haupttribüne: Mitte des Bogens, Halbmesser der Vorderkante, halber Winkel (Grad), Felder zwischen den Dachträgern; Reihen: Beginn, Höhe, Zahl, Auftritt, Stufe; Umgang: Höhe, Beginn und Ende ab der Vorderkante. */
export const WEST = { x: 159.8, r: 221.4, winkel: 13.3, felder: 20, ab: 1, y: 1.4, reihen: 20, tief: 0.85, hoch: 0.42, umgang: [9.95, 18, 32.2] } as const;
/** Dach ab der Vorderkante: Abstand und Oberkante; Trägerhöhen dort; Stützen. */
export const DACH = { profil: [[0, 16.1], [1.6, 16.6], [10, 16.5], [20, 15.9], [32, 14.4]], traeger: [0.35, 0.5, 1.1, 1.6, 0.9], stuetzen: [19.6, 30.6] } as const;
/** Kabinen auf dem Umgang: Winkel (Grad) der Mitten; Beginn, Tiefe und Breite. */
export const KABINEN = { winkel: [-11, -7.2, 0, 7.2, 10.8], ab: 21, tief: 4.9, breit: 9.4 } as const;
/** Stehstufen im Osten: Bogen wie im Westen, Beginn, Höhe, Zahl, Auftritt, Stufe. */
export const OST = { x: -171.3, r: 233, winkel: 11.9, felder: 18, y: 1.75, reihen: 11, tief: 1.05, hoch: 0.5 } as const;
/** Lichtmasten: Fuß [x, y, z] und Spitze. */
export const MASTEN = [[[74.5, 6.4, -64.2], [49.5, 42, -58.6]], [[-77.1, 9.9, -63.6], [-55, 41, -59.4]], [[-75.8, 9.9, 64.7], [-53.9, 41, 59.4]], [[75.6, 6.7, 61.8], [51.6, 42, 56.8]]] as const;

const RAD = Math.PI / 180;
/** Punkt der Haupttribüne: `o` Meter hinter der Vorderkante, Winkel in Grad (positiv nach Süden). */
export const westen = (o: number, g: number): [number, number] => [WEST.x - (WEST.r + o) * Math.cos(g * RAD), (WEST.r + o) * Math.sin(g * RAD)];
export const osten = (o: number, g: number): [number, number] => [OST.x + (OST.r + o) * Math.cos(g * RAD), (OST.r + o) * Math.sin(g * RAD)];
type Punkt = typeof westen;
const feld = (p: Punkt, o0: number, o1: number, g0: number, g1: number, top: number, unten?: number): Solid => ({ top, unten, ring: [...p(o0, g0), ...p(o0, g1), ...p(o1, g1), ...p(o1, g0)] });

function stadion(): Landmark {
  const solids: Solid[] = [], decks: { w: number; pts: number[] }[] = [], bahn = (p: Punkt, g: number, w: number, l: readonly (readonly [number, number])[]) => decks.push({ w, pts: l.flatMap(([o, y]) => { const [x, z] = p(o, g); return [x, y, z]; }) });
  const W = WEST, dw = (2 * W.winkel) / W.felder, hinten = W.ab + (W.reihen - 1) * W.tief;
  for (let i = 0; i < W.felder; i++) {
    const g = -W.winkel + i * dw; bahn(westen, g + dw / 2, 5.9, [[W.ab, W.y], [hinten, W.umgang[0]], [W.umgang[2], W.umgang[0]]]); solids.push(feld(westen, 0.2, 0.5, g, g + dw, W.y + 0.95));
  }
  for (let i = 0; i <= W.felder; i++) for (const [k, o] of DACH.stuetzen.entries()) { const g = -W.winkel + i * dw, h = 0.25 / (W.r * RAD); solids.push(feld(westen, o - 0.4, o + 0.4, g - h, g + h, k ? 13.6 : 14.3)); }
  { const h = KABINEN.breit / 2 / ((W.r + KABINEN.ab) * RAD); for (const g of KABINEN.winkel) solids.push(feld(westen, KABINEN.ab, KABINEN.ab + KABINEN.tief, g - h, g + h, 14)); }
  const O = OST, d = (2 * O.winkel) / O.felder; for (let i = 0; i < O.felder; i++) { const g = -O.winkel + i * d; bahn(osten, g + d / 2, 5.8, [[0.6, O.y], [(O.reihen - 1) * O.tief, O.y + (O.reihen - 1) * O.hoch], [O.reihen * O.tief + 0.6, O.y + (O.reihen - 1) * O.hoch]]); solids.push(feld(osten, -0.15, 0.1, g, g + d, O.y + 0.95)); }
  solids.push(...rund(0.6, ...MASTEN.map(([f]) => [f[0], f[2], f[1] + 3] as [number, number, number])));
  const over = [[-11220, -1868], [-11214.7, -1868], [-11210.7, -1825.6], [-11211.4, -1910.6], [-11213.2, -1896.7], [-11212.8, -1839.8], [-11062, -1868], [-11062.5, -1885], [-11067, -1915]] as const;
  return { model: 'Sportpark-Nord', file: 'stadion', a: [ORT[0] - 1, ORT[1]], b: [ORT[0] + 1, ORT[1]], y: ORT[2], over, reach: 900, open: true, solids, decks,
    clear: [...[-11, -6, -1, 4, 9].flatMap((g) => [6, 18, 29].map((o) => [...westen(o, g), 8, 2] as [number, number, number, 2])), ...[-10, -5, 0, 5, 10].map((g) => [...osten(6, g), 8.5, 2] as [number, number, number, 2])] };
}
export const STADION = stadion();
