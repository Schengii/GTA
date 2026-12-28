/**
 * Umfang der Hauptstadt: alle Kacheln (248 m, Nummern wie die Chunks), die das Bonner Stadtgebiet berühren, dazu Königswinter mit Petersberg und Drachenfels, zeilenweise von Norden (cz = `CZ0`) nach
 * Süden als Paare [erste, letzte]. Ohne Abhängigkeiten, weil auch die Werkzeuge in `scripts/bonn/` diese Liste lesen; kleine Lücken sind aufgefüllt.
 */
export const CZ0 = -19;
export const ZEILEN: readonly (readonly number[])[] = [
  [-35, -32], [-51, -49, -38, -30], [-52, -29], [-55, -28], [-56, -28], [-57, -27], [-59, -26], [-59, -25], [-59, -22], [-59, -21], [-59, -17],
  [-59, -17], [-59, -13], [-60, -12], [-60, -11], [-60, -11], [-60, -10], [-60, -10], [-61, -11], [-61, -13], [-61, -14], [-61, -15], [-60, -15],
  [-59, -15], [-59, -14], [-61, -14], [-61, -14], [-62, -14], [-63, -14], [-63, -15], [-63, -19], [-63, -19], [-62, -17], [-62, -15], [-61, -14],
  [-61, -13], [-61, -12], [-60, -11], [-60, -11], [-60, -10], [-61, -10], [-61, -10], [-61, -10], [-59, -10], [-58, -10], [-58, -10], [-59, -10],
  [-59, -10], [-64, -10], [-64, -10], [-64, -10], [-64, -10], [-63, -10], [-61, -10], [-61, -11], [-60, -44, -35, -11],
  [-59, -46, -35, -31, -18, -11], [-58, -47, -17, -14], [-57, -48, -16, -14], [-57, -49, -16, -15], [-55, -49], [-54, -49], [-54, -51],
];
export const istKachel = (cx: number, cz: number): boolean => { const r = ZEILEN[cz - CZ0]; if (r) for (let i = 0; i < r.length; i += 2) if (cx >= r[i] && cx <= r[i + 1]) return true; return false; };
/** Kleinstes Rechteck um alle Kacheln. */
export const GEBIET = { cx0: Math.min(...ZEILEN.map((r) => r[0])), cz0: CZ0, cx1: Math.max(...ZEILEN.map((r) => r[r.length - 1])), cz1: CZ0 + ZEILEN.length - 1 };
/** Grüne Fläche ohne Halme (Grabbeet) in der Karte der Aufhöhung (`raise`). */
export const KAHL = 136;
