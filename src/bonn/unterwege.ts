/**
 * Unterführungen für Fußgänger: Gang unter Gleisen und Straßen (`WEGE`) mit seinen Treppen, Rolltreppen und Rampen (`TREPPEN`). Lage und Stufenzahl aus der Karte, Öffnungen
 * nach dem amtlichen Luftbild. Daraus entstehen der überdeckte Einschnitt (`scripts/bonn/unterwege.mjs`), die Schächte (`SCHAECHTE` in `ubahn.ts`) und die Modelle
 * (`scripts/blender/bonn_unterwege.py`, liest `scripts/blender/bonn/unterwege.json`). Der Kopf jeder Treppe ergibt sich aus Tiefe und Steigung.
 */
import type { Abgang } from './ubahn.ts';

type P2 = readonly [number, number];
export interface Weg { name: string; /** Breite und lichte Höhe */ w: number; h: number; /** Wandfarbe aus `GANGFARBEN` */ farbe: number; /** Achsen: Punkte [x, z, Höhe des Bodens], je Achse auf Wunsch eine eigene Breite */ achsen: readonly { p: readonly (readonly [number, number, number])[]; w?: number }[]; /** Offenes Ende, an das eine U-Bahn-Station anschließt (`stationsplan.ts`): Mitte, Richtung hinein, Höhe und Breite */ tor?: { station: string; p: P2; u: P2; y: number; w: number } }
/** Wände der Gänge: Beton, Ziegel, gelbe Fliesen, heller Putz, helle Fliesen. */
export const GANGFARBEN: readonly (readonly [number, number, number])[] = [[176, 173, 166], [142, 98, 76], [186, 166, 116], [208, 205, 196], [196, 198, 194]];
export const WEGE: readonly Weg[] = [
  { name: 'Hauptbahnhof Nord', w: 5, h: 2.45, farbe: 1, achsen: [
    { p: [[-10354.9, -22.8, 5.5], [-10343.1, -43.5, 6.2], [-10322.5, -81.7, 6.2], [-10297, -111.2, 4.7]] }, { p: [[-10349.6, -20.4, 5.5], [-10363.6, -27.2, 5.5]], w: 4 },
    { p: [[-10297, -111.2, 4.7], [-10285.7, -134.9, 4.7]], w: 8 }, { p: [[-10285.7, -134.9, 4.7], [-10277.7, -131.3, 4.7], [-10242.2, -103.6, 4.7], [-10221.9, -94.2, 5]], w: 4 },
    { p: [[-10263.4, 10.6, 6.5], [-10238, -38, 6.5], [-10235.2, -44.2, 6.4], [-10230.8, -74.8, 5.6], [-10221.9, -94.2, 5]], w: 4.4 },
    { p: [[-10290.06, -125.76, 4.7], [-10295.3, -128.24, 4.7]], w: 4 }], tor: { station: 'Hauptbahnhof', p: [-10295.3, -128.24], u: [-0.904, -0.4275], y: 4.7, w: 4 } }, // letzte Achse: Stummel zur Stadtbahn
  { name: 'Viktoriabrücke', w: 3.4, h: 2.4, farbe: 0, achsen: [{ p: [[-10874.2, -341.4, 7], [-10855.6, -374.5, 7]] }] },
  { name: 'Königstraße', w: 3.2, h: 2.4, farbe: 0, achsen: [{ p: [[-9716.5, 522.5, 6.1], [-9690.8, 511.3, 6.1]] }] },
  { name: 'Niederdollendorf', w: 3, h: 2.3, farbe: 2, achsen: [{ p: [[-4445.2, 4220, 6.5], [-4459, 4227, 6.5], [-4472, 4233.3, 6.5]] }] },
  { name: 'Oberkassel Süd', w: 3, h: 2.3, farbe: 0, achsen: [{ p: [[-4581.6, 3322.5, 9.6], [-4571.3, 3318.4, 9.6]] }] },
  { name: 'Oberkassel Bahnhof', w: 3, h: 2.4, farbe: 0, achsen: [{ p: [[-5964.6, 1986.3, 6.2], [-5940.1, 1970.9, 6.2], [-5923.2, 1960.2, 6.2]] }] },
  { name: 'Königswinter Bahnhof', w: 3.2, h: 2.3, farbe: 3, achsen: [{ p: [[-3634.9, 6065.3, 9.3], [-3603, 6047.7, 9.3]] }] },
  { name: 'Königswinter Nord', w: 3, h: 2.3, farbe: 0, achsen: [{ p: [[-3857.5, 5622, 8.9], [-3875.8, 5630.3, 8.9]] }] },
  { name: 'Mehlem', w: 3, h: 2.3, farbe: 0, achsen: [{ p: [[-4478.9, 7123.5, 14.5], [-4491.5, 7132.6, 14.5], [-4497.9, 7137.2, 14.5]] }] },
  { name: 'Bad Godesberg Bahnhof', w: 3.5, h: 2.4, farbe: 4, achsen: [{ p: [[-5995, 5408.1, 14.4], [-6014.3, 5425.7, 14.4]] }] },
  { name: 'Beuel Bahnhof', w: 3.2, h: 2.4, farbe: 4, achsen: [{ p: [[-8138.7, -762, 6.1], [-8123.6, -768, 6.1], [-8107.5, -767.2, 6.1]] }] },
  { name: 'Beuel Süd', w: 3, h: 2.4, farbe: 0, achsen: [{ p: [[-8192.4, -895.8, 7.3], [-8164.2, -900.9, 7.3]] }] },
];
interface Treppe {
  model: string; /** Nummer in `WEGE` */ weg: number; art: Abgang['art']; name?: string; /** Punkt auf der Achse, auf den die Treppe zuläuft, und die Richtung hinauf */ zu: P2; nach: P2; /** Höhe oben */ y: number;
  /** Läufe wie bei `Abgang`, Vorgabe eine Treppe von 2 m */ laufe?: Abgang['laufe']; /** Vom Fuß des Schachts bis `zu` (Vorgabe halbe Gangbreite) */ ab?: number; /** Länge der Schräge */ l?: number; podest?: boolean; zeichen?: P2; /** Punkt im Häuschen der amtlichen Daten, das das Modell ersetzt (Maß der Treppe) */ haus?: P2;
}
const RT: Abgang['laufe'] = [[0, 1, 1]], BREIT: Abgang['laufe'] = [[0, 2.6, 0]], WEIT: Abgang['laufe'] = [[0, 3, 0]];
const LISTE: readonly Treppe[] = [
  // Bonn Hauptbahnhof: Bahnsteige an der Nordunterführung (feste Treppe nach Nordwesten, Rolltreppe nach Südosten)
  { model: 'W-Hbf-1-Nord', weg: 0, art: 'steig', zu: [-10322.5, -81.7], nach: [-10330.9, -86], y: 10.85 }, { model: 'W-Hbf-1-Nord-R', weg: 0, art: 'steig', zu: [-10322.5, -81.7], nach: [-10308.8, -74.5], y: 10.85, laufe: RT },
  { model: 'W-Hbf-2-Nord', weg: 0, art: 'steig', zu: [-10331.1, -66.9], nach: [-10341.1, -72.2], y: 10.74 }, { model: 'W-Hbf-2-Nord-R', weg: 0, art: 'steig', zu: [-10331.1, -66.9], nach: [-10317.2, -59.6], y: 10.98, laufe: RT, ab: 3.2 },
  { model: 'W-Hbf-4-Nord', weg: 0, art: 'steig', zu: [-10335.4, -58.4], nach: [-10344.7, -63.4], y: 10.47 }, { model: 'W-Hbf-4-Nord-R', weg: 0, art: 'steig', zu: [-10335.4, -58.4], nach: [-10321.8, -51.1], y: 10.62, laufe: RT },
  { model: 'W-Hbf-5-Nord', weg: 0, art: 'steig', zu: [-10343.5, -42.8], nach: [-10353.2, -47.8], y: 10.39 },
  // Südunterführung
  { model: 'W-Hbf-1-Sued', weg: 0, art: 'steig', zu: [-10238.3, -37.4], nach: [-10229.3, -32.8], y: 10.8 }, { model: 'W-Hbf-1-Sued-R', weg: 0, art: 'steig', zu: [-10238.3, -37.4], nach: [-10251, -44.4], y: 10.8, laufe: RT },
  { model: 'W-Hbf-2-Sued', weg: 0, art: 'steig', zu: [-10246.1, -22], nach: [-10237.1, -17.3], y: 10.57 }, { model: 'W-Hbf-2-Sued-R', weg: 0, art: 'steig', zu: [-10246.1, -22], nach: [-10255.6, -27.1], y: 10.57, laufe: RT },
  { model: 'W-Hbf-4-Sued', weg: 0, art: 'steig', zu: [-10251, -13], nach: [-10259.1, -17.3], y: 10.37 }, { model: 'W-Hbf-5-Sued', weg: 0, art: 'steig', zu: [-10258.8, 1.4], nach: [-10267.5, -3.2], y: 10.37 },
  { model: 'W-Hbf-Kaiserplatz', weg: 0, art: 'ziegel', zu: [-10221.9, -94.2], nach: [-10212.6, -101.4], y: 9.32, laufe: BREIT },
  // Quantiusstraße und Vorplatz
  { model: 'W-Hbf-Quantius-Sued', weg: 0, art: 'ziegel', zu: [-10349.6, -20.4], nach: [-10341.7, -16.1], y: 8.58, laufe: BREIT, ab: 0.4 }, { model: 'W-Hbf-Quantius-Nord', weg: 0, art: 'ziegel', zu: [-10363.6, -27.2], nach: [-10370.9, -30.6], y: 8.87, laufe: BREIT, ab: 0.4 },
  { model: 'W-Hbf-Poststrasse', weg: 0, art: 'rot', name: 'Hauptbahnhof', zu: [-10277.7, -131.3], nach: [-10285.9, -113.4], y: 9.37, laufe: [[-1.05, 1, 1], [1.05, 1, 1]], ab: 7, zeichen: [-1.2, 3.4] },
  { model: 'W-Hbf-Maximilian', weg: 0, art: 'rot', name: 'Hauptbahnhof', zu: [-10277.7, -131.3], nach: [-10272.1, -143.2], y: 9.34, laufe: [[0, 3.6, 0]], ab: 2.5 },
  { model: 'W-Hbf-Vorplatz', weg: 0, art: 'rot', name: 'Hauptbahnhof', zu: [-10295.4, -114.6], nach: [-10311.6, -121.5], y: 9.3, laufe: WEIT, ab: 4.8 },
  { model: 'W-Viktoria-Nord', weg: 1, art: 'schlicht', zu: [-10874.2, -341.4], nach: [-10860.5, -334.9], y: 11.38, laufe: BREIT, l: 10, podest: true }, { model: 'W-Viktoria-Sued', weg: 1, art: 'schlicht', zu: [-10855.6, -374.5], nach: [-10843.5, -367.9], y: 11.55, laufe: BREIT, l: 9.6, podest: true },
  { model: 'W-Koenigstrasse-West', weg: 2, art: 'schlicht', zu: [-9716.5, 522.5], nach: [-9723.3, 525.5], y: 9.16, ab: 0.4 }, { model: 'W-Koenigstrasse-Nord', weg: 2, art: 'schlicht', zu: [-9690.8, 511.3], nach: [-9697.3, 499.4], y: 9.55, ab: 4.4 }, { model: 'W-Koenigstrasse-Ost', weg: 2, art: 'schlicht', zu: [-9690.8, 511.3], nach: [-9679.6, 509], y: 9.62, ab: 3.6 },
  { model: 'W-Dollendorf-Stadt', weg: 3, art: 'schlicht', zu: [-4445.2, 4220], nach: [-4449.6, 4212.3], y: 10.02 }, { model: 'W-Dollendorf-Ost', weg: 3, art: 'huette', haus: [2, 0], zu: [-4445.2, 4220], nach: [-4441, 4227.3], y: 10.16 }, { model: 'W-Dollendorf-West', weg: 3, art: 'huette', haus: [2, 0], zu: [-4472, 4233.3], nach: [-4467.8, 4241.7], y: 9.78 },
  { model: 'W-Oberkassel-Ost', weg: 4, art: 'steig', zu: [-4571.3, 3318.4], nach: [-4565.7, 3330.8], y: 13.51 }, { model: 'W-Oberkassel-West', weg: 4, art: 'steig', zu: [-4581.6, 3322.5], nach: [-4576.1, 3334.3], y: 13.51 },
  { model: 'W-Oberkassel-Steig', weg: 5, art: 'huette', haus: [2, 0], zu: [-5940.1, 1970.9], nach: [-5946.5, 1961], y: 9.68 }, { model: 'W-Oberkassel-Park', weg: 5, art: 'schlicht', zu: [-5964.6, 1986.3], nach: [-5970.9, 1978.7], y: 10.41 },
  { model: 'W-Oberkassel-Kalkuhl', weg: 5, art: 'schlicht', zu: [-5923.2, 1960.2], nach: [-5916.5, 1968.7], y: 8.12, ab: 5.4 }, { model: 'W-Oberkassel-Rampe', weg: 5, art: 'rampe', zu: [-5964.6, 1986.3], nach: [-5941, 2018], y: 9.7, laufe: BREIT, l: 34 },
  { model: 'W-Koenigswinter-Ost', weg: 6, art: 'huette', haus: [2, 0], zu: [-3603, 6047.7], nach: [-3608.4, 6038.3], y: 12.9 }, { model: 'W-Koenigswinter-Stadt', weg: 6, art: 'huette', haus: [2, 0], zu: [-3634.9, 6065.3], nach: [-3639.2, 6067.6], y: 12.68, laufe: BREIT, ab: 0.4 }, { model: 'W-Koenigswinter-Steig', weg: 6, art: 'halle', haus: [6, 0], zu: [-3619, 6056.5], nach: [-3623.9, 6048.1], y: 12.83, laufe: BREIT },
  { model: 'W-Longenburg-Ost', weg: 7, art: 'schlicht', zu: [-3857.5, 5622], nach: [-3864.1, 5611.8], y: 12.41 }, { model: 'W-Longenburg-West', weg: 7, art: 'schlicht', zu: [-3875.8, 5630.3], nach: [-3884.3, 5635.1], y: 12.12, ab: 0.4 },
  { model: 'W-Mehlem-Nord', weg: 8, art: 'schlicht', zu: [-4478.9, 7123.5], nach: [-4485.2, 7114.9], y: 18.18 }, { model: 'W-Mehlem-Mitte', weg: 8, art: 'schlicht', zu: [-4491.5, 7132.6], nach: [-4498.1, 7124.2], y: 18.19 },
  { model: 'W-Mehlem-Rampe-Nord', weg: 8, art: 'rampe', zu: [-4478.9, 7123.5], nach: [-4452.7, 7129.7], y: 17.83, l: 25, laufe: BREIT }, { model: 'W-Mehlem-Rampe-Sued', weg: 8, art: 'rampe', zu: [-4497.9, 7137.2], nach: [-4485, 7166], y: 18.2, l: 28, laufe: BREIT },
  { model: 'W-Godesberg-1', weg: 9, art: 'steig', zu: [-6012.5, 5424], nach: [-6002.9, 5434.1], y: 18.27 }, { model: 'W-Godesberg-1-R', weg: 9, art: 'steig', zu: [-6012.5, 5424], nach: [-6018.8, 5417.4], y: 18.33, laufe: RT },
  { model: 'W-Godesberg-3', weg: 9, art: 'steig', zu: [-6002.2, 5414.7], nach: [-5993, 5424.2], y: 18.26 }, { model: 'W-Godesberg-3-R', weg: 9, art: 'steig', zu: [-6002.2, 5414.7], nach: [-6009, 5407.6], y: 18.31, laufe: RT },
  { model: 'W-Godesberg-Park', weg: 9, art: 'rampe', zu: [-5995, 5408.1], nach: [-5988.8, 5402.4], y: 14.9, laufe: WEIT, ab: 0.4, l: 6 },
  { model: 'W-Beuel-2', weg: 10, art: 'steig', zu: [-8123.6, -768], nach: [-8118.3, -755], y: 10.27, laufe: BREIT, ab: 2.7 }, { model: 'W-Beuel-1', weg: 10, art: 'steig', zu: [-8138.7, -762], nach: [-8133.5, -749.7], y: 9.6, laufe: BREIT }, { model: 'W-Beuel-Ost', weg: 10, art: 'steig', zu: [-8107.5, -767.2], nach: [-8102.2, -754], y: 10.5, laufe: BREIT },
  { model: 'W-Beuel-Sued', weg: 11, art: 'schlicht', zu: [-8192.4, -895.8], nach: [-8194.2, -902], y: 10.8 }, { model: 'W-Beuel-Rampe-West', weg: 11, art: 'rampe', zu: [-8192.4, -895.8], nach: [-8184.5, -868.9], y: 10.2, l: 24 }, { model: 'W-Beuel-Rampe-Ost', weg: 11, art: 'rampe', zu: [-8164.2, -900.9], nach: [-8145, -904], y: 10.62, l: 16, ab: 0.4, laufe: BREIT },
];
/** Zugänge am Vorplatz des Hauptbahnhofs, die auch zur U-Bahn führen, siehe `EINSTIEGE` in `ubahn.ts`. */
export const ZUR_UBAHN: readonly string[] = ['W-Hbf-Poststrasse', 'W-Hbf-Maximilian', 'W-Hbf-Vorplatz'];
/** Boden des Gangs an der Stelle: nächster Punkt der Achsen. */
export function gangboden(w: Weg, x: number, z: number): number {
  let d = Infinity, y = 0; for (const { p } of w.achsen) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), e = Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z); if (e < d - 1e-6) { d = e; y = a[2] + (b[2] - a[2]) * k; } } return y;
}
const breite = (w: Weg, x: number, z: number) => { let d = Infinity, b = w.w; for (const a of w.achsen) for (let i = 1; i < a.p.length; i++) { const p = a.p[i - 1], q = a.p[i], dx = q[0] - p[0], dz = q[1] - p[1], k = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))), e = Math.hypot(p[0] + dx * k - x, p[1] + dz * k - z); if (e < d - 1e-6) { d = e; b = a.w ?? w.w; } } return b; };
/** Treppen im Maß der Zugänge zur U-Bahn. */
export const TREPPEN: readonly (Abgang & { weg: number; zu: P2 })[] = LISTE.map((q) => {
  const w = WEGE[q.weg], L = Math.hypot(q.zu[0] - q.nach[0], q.zu[1] - q.nach[1]), u: P2 = [(q.zu[0] - q.nach[0]) / L, (q.zu[1] - q.nach[1]) / L], t = q.y - gangboden(w, ...q.zu), laufe = q.laufe ?? [[0, 2, 0]], l = q.l ?? t * (laufe.every((r) => r[2]) ? 2.1 : 1.85), ende = l + 0.4, ab = q.ab ?? breite(w, ...q.zu) / 2 + 0.3;
  const rand = (s: 1 | -1) => Math.max(...laufe.map(([z, b, roll]) => s * z + b / 2 + (roll ? 0.26 : 0.04)));
  return { model: q.model, name: q.name ?? w.name, art: q.art, weg: q.weg, zu: q.zu, durch: true, o: [q.zu[0] - u[0] * (ab + ende), q.zu[1] - u[1] * (ab + ende)], u, y: q.y, innen: [-rand(-1), rand(1)], l, ende, t, laufe, ...(q.podest && { podest: true }), ...(q.zeichen && { zeichen: q.zeichen }), ...(q.haus && { haus: [q.haus] }) };
});
