/**
 * Bahnsteighalle und Bahnsteigdächer des Hauptbahnhofs (`scripts/blender/bonn_bahnsteig.py` → `bahnsteig.bin`), liest die Zahlen hier. Umrisse und Höhen aus dem amtlichen
 * Oberflächenmodell, Formen nach Fotos von 2024 bis 2026. Maß: x entlang der Gleise nach Nordwesten, z zum Empfangsgebäude hin, y = 0 Oberkante des ersten Bahnsteigs.
 */
import type { Landmark } from './landmarks.ts';

/** Nullpunkt (Gleis 1) und Richtung der Gleise; Höhe des ersten Bahnsteigs. */
export const NULLPUNKT = [-10243.2, -30.7, 10.95], RICHTUNG = [-0.8884, -0.4591];
/** Tonnenhalle über Gleis 1 und 2: Anfang, Feldweite, Zahl der Felder; Säulenreihen; Kämpfer und Scheitel; Oberlicht (Anfang, Ende, z von, z bis). */
export const HALLE = { von: -27, feld: 9.4, n: 15, z: [-11.2, 3.6], kaempfer: 6.5, scheitel: 9.1, licht: [-19, 105, -6, -2] };
/** Schleppdach neben der Halle über Gleis 3 (z, Höhe außen und innen) und Glasdach vor dem Empfangsgebäude (Anfang, Ende, z, Höhen). */
export const SCHLEPPDACH = [-15, 2.6, 4.3], GLASDACH = [-26, 141, 4, 10.6, 4.6, 5.4];
/** Säulen am äußeren Rand des Glasdachs, wo kein Haus steht (x). */
export const RANDSAEULEN = [-22.3, -12.9, 18, 27.4, 113, 122.4, 131.8, 139.5];
/** Betondächer auf einer Säulenreihe: x von, x bis, z von, z bis, Oberkante, z der Säulen, Höhe des Bahnsteigs, Feldweite. */
export const DAECHER = [
  [-72, -27.6, 3.4, 11, 4.85, 6.8, -0.45, 7.4], [-2, 115.5, -22.4, -16.6, 3.3, -21.2, -0.2, 9.8], [0, 115.5, -37, -31, 3.4, -32.4, -0.55, 9.6],
  [118, 196, -13.6, -4.6, 3.35, -9.2, -0.15, 8.6], [196, 246, -12, -4.6, 3.4, -8.3, -0.2, 8.4], [246, 272, -8.2, -4, 3.45, -6.1, -0.2, 8.6],
];
const saeulenreihe = (a: number, b: number, feld: number) => { const n = Math.max(1, Math.round((b - a - 3) / feld)); return Array.from({ length: n + 1 }, (_, i) => a + 1.5 + ((b - a - 3) * i) / n); };
/** Alle Stützen [x, z, Halbmesser, Unterkante des Dachs]. */
export const STUETZEN: readonly (readonly [number, number, number, number])[] = [
  ...Array.from({ length: HALLE.n + 1 }, (_, i) => HALLE.z.map((z) => [HALLE.von + 0.3 + (i * (HALLE.n * HALLE.feld - 0.6)) / HALLE.n, z, 0.24, HALLE.kaempfer] as [number, number, number, number])).flat(),
  ...RANDSAEULEN.map((x) => [x, GLASDACH[3] - 0.2, 0.14, 5] as [number, number, number, number]), ...DAECHER.flatMap(([a, b, , , y, z, , f]) => saeulenreihe(a, b, f).map((x) => [x, z, 0.2, y - 0.5] as [number, number, number, number])),
];
/** Lichter unter den Dächern [x, z, Höhe über dem Boden]. */
export const LICHTER: readonly (readonly [number, number, number])[] = [
  ...Array.from({ length: HALLE.n }, (_, i) => [[HALLE.von + HALLE.feld * (i + 0.5), 5.2, 4.1], [HALLE.von + HALLE.feld * (i + 0.5), -9.4, 3.6]] as [number, number, number][]).flat(),
  ...DAECHER.flatMap(([a, b, , , y, z, boden, f]) => saeulenreihe(a, b, f).slice(1).map((x) => [x - f / 2, z + (z > 0 || z < -30 ? -1.2 : 1.2), y - boden - 0.5] as [number, number, number])),
];
/** Lage im Hallenmaß. */
export const inHalle = (x: number, z: number): [number, number] => { const a = x - NULLPUNKT[0], b = z - NULLPUNKT[1]; return [a * RICHTUNG[0] + b * RICHTUNG[1], b * RICHTUNG[0] - a * RICHTUNG[1]]; };
/** Liegt der Punkt unter einem der Dächer? Dort steht kein Mast der Fahrleitung und kein Baum. */
export function unterDach(x: number, z: number, rand = 0): boolean {
  const [s, v] = inHalle(x, z), in4 = (a: number, b: number, c: number, d: number) => s > a - rand && s < b + rand && v > c - rand && v < d + rand;
  return in4(HALLE.von, HALLE.von + HALLE.n * HALLE.feld, SCHLEPPDACH[0], HALLE.z[1]) || in4(GLASDACH[0], GLASDACH[1], GLASDACH[2], GLASDACH[3]) || DAECHER.some((d) => in4(d[0], d[1], d[2], d[3]));
}
const kasten = (x: number, z: number, r: number, base: number, top: number) => ({ top, base, ring: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r] });
export const BAHNSTEIGHALLE: Landmark = {
  model: 'Bonn-Bahnsteighalle', file: 'bahnsteig', a: [NULLPUNKT[0] - RICHTUNG[0], NULLPUNKT[1] - RICHTUNG[1]], b: [NULLPUNKT[0] + RICHTUNG[0], NULLPUNKT[1] + RICHTUNG[1]], y: NULLPUNKT[2], over: [], reach: 900, open: true,
  solids: STUETZEN.map(([x, z, r, y]) => kasten(x, z, r, -1, y)),
};
