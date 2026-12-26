/**
 * Große Bauten der Innenstadt (`scripts/blender/bonn_gross.py` → `gross.bin`), aus Baukörpern zusammengesetzt: Grundrisse aus dem Kataster, Höhen aus dem
 * Oberflächenmodell. Das Skript liest dieselben Zahlen aus dieser Datei (deshalb reine Listen ohne Rechnung).
 * Maß: x und z wie bei jedem Wahrzeichen von der Mitte der Schauseite aus, y = 0 auf dem Vorplatz.
 */
import type { Landmark } from './landmarks.ts';

/** Baukörper: Art (Fassade im Skript), Unter- und Oberkante, Umriss: vier Zahlen sind ein Rechteck x0, z0, x1, z1, sonst Ecken x, z, … */
export type Koerper = readonly [art: string, unten: number, oben: number, ring: readonly number[]];

/** Stadthaus (1978): Bürotürme aus Blechplatten mit Fensterbändern, fensterlose Kerne und Treppentürme mit schrägem Kopf, dazwischen Terrassen. */
export const STADTHAUS = [
  ["turm", 0, 73.7, [2.7, -77.1, 29.4, -77.1, 29.4, -54.2, 19.5, -54.2, 19.5, -50.4, 2.7, -50.4]],
  ["kern", 0, 76.7, [19.5, -54.2, 29.4, -39.6]],
  ["treppe", 0, 78.4, [20.8, -81.2, 28, -77.1]],
  ["treppe", 0, 81.1, [29.4, -54.2, 32.5, -47]],
  ["turm", 0, 56.3, [23.3, -43.6, 46.3, -16.8]],
  ["kern", 0, 56.3, [19.5, -39.6, 23.3, -26.7]],
  ["kern", 0, 59.1, [9, -26.7, 23.3, -16.8]],
  ["treppe", 0, 63.1, [16.2, -16.8, 23.3, -13.8]],
  ["treppe", 0, 60.7, [46.3, -25.5, 52.9, -21.8]],
  ["turm", 0, 42.3, [-14, -26.7, 9, -26.7, 9, -16.8, 12.8, -16.8, 12.8, 0, -14, 0]],
  ["treppe", 0, 46.7, [-9, 0, -5.4, 6.7]],
  ["turm", 0, 38.8, [-47.8, -93.8, -20.9, -93.8, -20.9, -67.1, -37.7, -67.1, -37.7, -72, -47.8, -72]],
  ["kern", 0, 41.6, [-47.8, -72, -37.7, -58.9]],
  ["treppe", 0, 43.3, [-29.5, -100.4, -25.9, -93.8]],
  ["turm", 0, 20, [-64.5, -60.2, -47.8, -60.2, -47.8, -58.9, -37.7, -58.9, -37.7, -33.4, -64.5, -33.4]],
  ["treppe", 0, 24.3, [-59.4, -33.4, -55.8, -26.8]],
  ["sockel", 0, 16, [-37.7, -67.1, 20, -50]],
  ["sockel", 0, 16, [-37.7, -50, -28, -35]],
  ["sockel", 0, 16, [-15.5, -50, 20, -35]],
  ["sockel", 0, 16, [-37.7, -35, 20, -26.7]],
  ["sockel", 0, 16, [-37.7, -26.7, -14, -6]],
  ["sockel", 0, 7, [-28, -50, -15.5, -35]],
  ["sockel", 0, 9.4, [-73, -68.7, -47.8, -60.2]],
  ["sockel", 0, 9.4, [-56.2, -100.4, -47.8, -68.7]],
  ["sockel", 0, 9.4, [-47.8, -100.4, -20.9, -93.8]],
  ["sockel", 0, 9.4, [-16, -119.2, -4.3, -77.1]],
  ["sockel", 0, 9.4, [-4.3, -84, 20.8, -77.1]],
  ["sockel", 0, 9.4, [29.4, -93, 50, -54.2]],
  ["sockel", 0, 9.4, [12.8, -16.8, 45, -3.5]],
  ["sockel", 0, 9.4, [-49, -33.4, -37.7, 7.6]],
  ["sockel", 0, 9.4, [-25, -6, -14, 3.8]],
  ["sockel", 0, 6.4, [-37.7, -6, -25, 7.6]],
  ["sockel", 0, 5.2, [-20.9, -122.8, -16, -67.1]],
  ["platz", 0, 6, [46.3, -60.3, 83.6, -16.8]],
  ["platz", 0, 6, [29.4, -54.2, 46.3, -43.6]]
] as const satisfies readonly Koerper[];

/** Oper (1965): Zuschauerhaus mit schräg ansteigendem Dach, Bühnenturm, Bühnenhaus, Terrassenflügel zum Rhein und das Foyer auf Stützen; das Gelände fällt zum Rhein um 5 m. */
export const OPER = [
  ["saal", 0, 14, [-10.7, -8.3, -32.9, -28.6, -24.9, -38.4, -15.4, -49.3, 10.9, -39.5, 10.8, -8.5]],
  ["turm", 0, 30, [-11, -53.5, 11, -45, 19, -65, -4, -73.5]],
  ["haus", -5, 12.1, [15.2, -37.8, 24.3, -34.5, 38.6, -29.2, 45, -39.9, 55.5, -56, 59, -61.5, 58.7, -76.5, -6.9, -100.9, -11.5, -97, -16.2, -76.4, -19.8, -60.8, -21.9, -51.8, -15.4, -49.3, 10.9, -39.5]],
  ["fluegel", -5, 7.8, [-10.7, -8.3, -12.6, -8.1, -35, -27.2, -42.3, -33.4, -40.4, -38.6, -31.2, -63.4, -23.7, -61.7, -21.9, -51.8, -24.9, -38.4, -32.9, -28.6]],
  ["foyer", 0, 7.7, [-10.7, -8.3, -10.7, -5.8, 10.8, -5.8, 10.8, -8.5]],
  ["kasten", 3.2, 7.7, [-10.7, -5.8, -10.7, 0, 13.1, 0, 13.3, -13.6, 10.8, -13.5, 10.8, -5.8]]
] as const satisfies readonly Koerper[];

/** Beethovenhalle (1959, saniert 2025): Kuppelsaal, davor das hohe Foyer, Studioflügel im Westen, Foyer und Restaurant zum Rhein, Kammermusiksaal im Süden. */
export const BEETHOVENHALLE = [
  ["kuppel", 0, 13.5, [-20, -13.3, -10, -18.3, 6.7, -21.3, 21.7, -19.2, 29.7, -16.7, 33.3, -1.7, 32.5, 7.5, 20, 15.8, 6.7, 20, -14.2, 19.2, -19.2, 3.3]],
  ["glasblau", -1, 5, [-95.2, 1, -44.5, -8.3, -41.3, -6.5, -34.5, 5.6, -41.5, 8.4, -84.8, 25.8, -93.3, 29.2]],
  ["klinker", -4, 5, [-47, -17.8, -36.8, -19, -33.1, -11.3, -41.3, -6.5, -44.5, -8.3]],
  ["putz", -6, 3.9, [-56.1, -29.9, -51, -30.9, -45.5, -17.8, -53.4, -16.6]],
  ["putz", -5, 10.9, [-34.7, -14.9, -27.1, -17.9, -24.7, -8.6, -20, -9.6, -10.4, 20.1, -13.3, 19.7, -19, 20.7]],
  ["putz", -6, 10.8, [-28.9, -22.6, -36.9, -19.3, -34.7, -14.9, -27, -18]],
  ["glashoch", -1, 7.7, [-33.1, -11.3, -41.3, -6.5, -23.3, 25.5, -18.1, 22.5, -19, 20.7]],
  ["putz", -6, 6.5, [-27, -18, -23.1, -19.5, 34.3, -42.3, 36.3, -32.3, 37.3, -27.4, 17.7, -26.2, 18.3, -18, -0.9, -20.2, -20.8, -12.3, -20, -9.6, -24.7, -8.6]],
  ["glasblau", -3, 4, [36.3, -32.3, 48, -33, 50, 0.6, 54.8, 1.2, 51.3, 28.9, -3.9, 40.3, -10.4, 20.1, 20, 15.8, 33.7, 3.9, 29.3, -16.8, 17.7, -26.2, 37.3, -27.4]],
  ["mosaik", -3, 3.7, [53.1, 14.5, 62, 16.1, 64.8, 29.5, 50.4, 32.5, 51.3, 28.9]],
  ["stein", 0, 7, [9.7, 23.3, 31.7, 20, 37.2, 26.7, 35, 38.3, 16.7, 44.2, 13.3, 35]],
  ["klinker", -1, 4.4, [-23.3, 25.5, -10.4, 20.1, 1.5, 57.4, -14.2, 64]],
  ["klinker", -2, 4.4, [-3.9, 40.3, 43.6, 30.5, 44.3, 43, 1.5, 57.4]],
  ["klinker", -2, 6.3, [1.5, 57.4, 44.3, 43, 45.5, 55, 19.6, 62.9, 20.7, 65.3, -5.3, 72.6, -8.5, 62]]
] as const satisfies readonly Koerper[];

/** LVR-Landesmuseum (Umbau 2003): Glashülle vor einer Holzwand mit schrägen Erkern, erhöhte weiße Dächer, hinten der Altbau von 1893 mit Glasdach, rechts der Nebenbau. */
export const LANDESMUSEUM = [
  ["huelle", 0, 17.1, [-23.5, -48.2, 23.6, 0]],
  ["alt", 0, 17.2, [-17.3, -83.2, 17.2, -48.2]],
  ["alt", 0, 17.8, [-17.5, -90, 19.2, -83.2]],
  ["modern", 0, 15, [29.3, -69.8, 41.2, -36]],
  ["modern", 0, 10.4, [29.3, -36, 41.2, -8.4]],
  ["modern", 0, 10.5, [36.4, -8.4, 52.6, 5.8]],
  ["modern", 0, 4.2, [41.2, -56.4, 50.4, -8.4]]
] as const satisfies readonly Koerper[];

/** Hotel am Bonner Bogen (2009): Haut aus Blech und Glas über einer gewölbten Schnittlinie, vorn 13 m, hinten 24 m hoch; Glashalle zwischen zwei Riegeln, dahinter ein offener Hof. */
export const BOGENHOTEL = [
  ["halle", 0, 13.5, [-28.7, 0, 28.7, 0, 29.2, -10, -29.2, -10]],
  ["halle", 0, 16.5, [-29.2, -10, 29.2, -10, 29.9, -26, -29.9, -26]],
  ["halle", 0, 19.5, [-29.9, -26, 29.9, -26, 30.7, -44, -30.7, -44]],
  ["halle", 0, 21.3, [-30.7, -44, 30.7, -44, 31, -52, -31, -52]],
  ["riegel", 0, 23.3, [-31, -52, -11, -52, -10.2, -80, -32.3, -80]],
  ["riegel", 0, 23.3, [11, -52, 31, -52, 32.3, -80, 10.2, -80]],
  ["riegel", 0, 23.8, [-32.3, -80, 32.3, -80, 33.1, -99.8, -33.1, -99.8]]
] as const satisfies readonly Koerper[];

const hindernis = (l: readonly Koerper[]) => l.map(([, base, top, r]) => ({ top, base: base || undefined, ring: r.length === 4 ? [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]] : r }));
export const GROSSBAUTEN: readonly Landmark[] = [
  { model: 'Stadthaus', file: 'gross', a: [-10456.2, -568.3], b: [-10438.6, -572.3], y: 10.8, open: true, reach: 1400, solids: hindernis(STADTHAUS),
    over: [[-10517.1, -628.9], [-10492.4, -559.5], [-10439.3, -623.9], [-10465, -586], [-10434.5, -587.4], [-10444.2, -651.2], [-10497.6, -659.2], [-10426.6, -619.1], [-10520.4, -601.8], [-10443.6, -595.1], [-10512.8, -644.9], [-10429.9, -626.4], [-10511.8, -587.2], [-10508.9, -627.5], [-10454.9, -623.5], [-10455.3, -565.2], [-10407, -602.9], [-10419.4, -624.7]] },
  { model: 'Oper', file: 'gross', a: [-9604.4, -604.8], b: [-9623.2, -594.3], y: 9.9, open: true, reach: 700, solids: [...hindernis(OPER), ...[-7.4, -1.2, 5, 11.2].map((x) => ({ top: 3.2, ring: [x - 0.35, -2, x + 0.35, -2, x + 0.35, -0.6, x - 0.35, -0.6] }))],
    over: [[-9566.3, -563.5], [-9610.9, -571.5]] },
  { model: 'Beethovenhalle', file: 'gross', a: [-9730, -1035], b: [-9710, -1035], y: 12, open: true, reach: 600, solids: hindernis(BEETHOVENHALLE),
    over: [[-9736.7, -1044.3], [-9775.2, -1062], [-9763.4, -1036.9], [-9771.5, -1060.3], [-9726.6, -966.6]] },
  { model: 'Landesmuseum', file: 'gross', a: [-10615.1, -28.3], b: [-10571.5, -46.0], y: 9.9, open: true, reach: 380, solids: hindernis(LANDESMUSEUM),
    over: [[-10582.2, -99.1], [-10626.8, -68.6], [-10631, -85.4]] },
  { model: 'Bogenhotel', file: 'gross', a: [-6474.3, 1641], b: [-6424.1, 1669], y: 10.3, open: true, reach: 1100, solids: hindernis(BOGENHOTEL),
    over: [[-6419.7, 1559.6]] },
];
