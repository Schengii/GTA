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

/** Kongresszentrum (2015) am Platz der Vereinten Nationen: ansteigende Gründächer, gefaltetes Glasdach und Hotelhochhaus aus zwei Scheiben; nur Hindernisse, die Dachhöhen stehen im Skript. */
export const KONGRESSZENTRUM = [
  ["fluegel", -2, 5, [145.1, -5.3, 136.6, -24.4, 115.9, -12.8, 125.3, -0.1]],
  ["fluegel", -2, 7, [136.6, -24.4, 126.9, -40.3, 103.6, -22.3, 115.9, -12.8]],
  ["fluegel", -2, 9, [126.9, -40.3, 106.3, -66.5, 85.6, -28.4, 103.6, -22.3]],
  ["fluegel", -2, 11, [106.3, -66.5, 85.7, -85.6, 66.3, -30.9, 85.6, -28.4]],
  ["fluegel", -2, 12.8, [85.7, -85.6, 54.1, -101.5, 36.2, -36.6, 66.3, -30.9]],
  ["foyer", -2, 13.4, [54.1, -101.5, -9, -128.2, -20, -132.9, -33.9, -104.4, -48.4, -71.1, -23.3, -61.1, 36.2, -36.6]],
  ["foyer", -2, 11.8, [-23.3, -61.1, -48.4, -71.1, -70.1, -12.9, -28.9, 0]],
  ["foyer", -2, 10, [-23.3, -61.1, -28.9, 0, -4.4, 0, 11.5, -37.9]],
  ["foyer", -2, 8, [11.5, -37.9, -4.4, 0, 34.5, 0, 36.7, -13.8, 36.2, -36.6]],
  ["saal", 10, 17.2, [69, -76.3, 54, -42.3, -6.7, -57.4, 5.7, -100.9]],
  ["podium", -2, 7.4, [151.6, 15.3, 150.3, 23.4, 128.5, 21.1, 94.6, 21, 79.4, 18.5, 79.4, 6.7, 88.3, 4.7, 90.3, 0.6, 104.4, 3.8, 147.3, 3]],
  ["hotel", 7.4, 62, [153, 15.3, 151.7, 24.8, 129.2, 22.3, 93.2, 22.2, 93.1, 14.3, 129.2, 14.4]],
  ["hotel", 7.4, 67.6, [147.8, 3.2, 147.7, 12.8, 95.7, 12.7, 87.1, 10.2, 89.3, -0.1, 104.1, 3.2]]
] as const satisfies readonly Koerper[];

/** Plenarbau (1992): Eingangshalle unter weit auskragendem Stahldach, dahinter der Saal mit Glasdach, zum Rhein der Präsidialbau; das Gelände fällt um 6 m. */
export const PLENARSAAL = [
  ["halle", -7, 9, [-18, -24, 18, 0]],
  ["bruecke", -7, 6.8, [-30, -41.4, 13.2, -24]],
  ["saal", -7, 7, [-37.4, -108, 13.2, -41.4]],
  ["glasdach", 7, 11, [-27, -93, 3, -55]],
  ["steg", -7, -0.5, [10.7, -100, 28, -94]],
  ["praesidium", -7.6, 3.2, [26, -120, 59.7, -86.5]]
] as const satisfies readonly Koerper[];

/** Altes Bundeshaus (Pädagogische Akademie, 1933): weiße Putzbauten mit Fensterreihen, oben kleine quadratische Fenster, flacher begrünter Gang mit Lichtkuppeln. */
export const BUNDESHAUS = [
  ["lang", -6, 15.3, [27.5, 0, -34.4, 0, -34.4, -10.5, 34.4, -10.6, 34.4, 0]],
  ["turm", 0, 18.3, [15.7, 6, 7.9, 6.1, 7.8, 0.1, 15.7, 0]],
  ["bau", 0, 12.1, [27.5, 0, 27.5, 15.5, 15.7, 15.5, 15.7, 0]],
  ["bau", 0, 7, [34.5, 7.5, 27.4, 7.4, 27.5, 0, 34.4, 0]],
  ["nord", -6, 12.5, [-56.5, 0, -56.6, -57, -34.5, -57, -34.4, 0]],
  ["nord", -6, 12.6, [-104.2, -31.5, -60.9, -31, -61, -16.5, -104.2, -16.6]],
  ["bau", -6, 4.7, [-68.4, 5.3, -68.5, -13.8, -56.5, -13.9, -56.5, 5.3]],
  ["bau", -1, 4.6, [-37.9, 0, -38, 5.4, -56.5, 5.3, -56.5, 0]],
  ["gang", -6, 0.4, [-34.4, -10.5, -34.5, -31.3, 20.2, -31.5, 20.3, -10.5]],
  ["bau", -6, 3.4, [-60.2, -44.7, -60.1, -57, -56.6, -57, -56.5, -44.8]],
  ["bau", -6, 2.5, [-34.5, -57, -25.1, -57, -25.1, -49.2, -34.4, -49.2]]
] as const satisfies readonly Koerper[];

/** Abgeordnetenhochhaus (1953) mit dem geschwungenen Südflügel des Bundeshauses; das Gelände fällt zum Rhein um 6 m. */
export const ABGEORDNETENHAUS = [
  ["hoch", -6.5, 27.2, [-27.8, 0, -27.6, -14.9, 27.9, -15.1, 27.8, 0]],
  ["sued", -6.5, 5.9, [-90.8, -22.6, -94.7, -37.6, -79.7, -41.1, -64.7, -43.8, -51.9, -45.5, -36.1, -46.9, -27.9, -47.8, 12.6, -45.9, 12.6, -52.2, 33.7, -51.9, 33.6, -46.9, 39.1, -46.9, 38.9, -29.4, 33.5, -29.5, 30, -20.9, 36, -20.9, 35.9, -7.9, 27.9, -7.9, 27.8, 0, -18.2, -0.1, -28.7, -0.3, -28.8, 6.9, -41.4, 6.7, -40.9, -30.9, -51.8, -29.9, -65.9, -27.8, -78.9, -25.4]]
] as const satisfies readonly Koerper[];

/** UN-Hochhaus am Rhein (2021), 17 Geschosse. */
export const UNHOCHHAUS = [
  ["turm", -0.5, 65, [-10.4, 0, -10.4, -31.4, 10.5, -31.3, 10.4, 0]]
] as const satisfies readonly Koerper[];

/** Stadthalle Bad Godesberg (1955): hoher Saal mit Glasseite, flache Foyers um einen Innenhof, Restaurant und Wandelgänge zum Kurpark. */
export const STADTHALLE = [
  ["saal", -1, 10.6, [-11.9, -33, 12.5, -31.6, 12.3, 0, -12.3, 0]],
  ["mitte", 0, 6.6, [-7.8, -74.5, 7, -53.8, -4, -45.3, -17.5, -68.8]],
  ["mitte", 0, 7.9, [-37.8, -84.7, -18.5, -73, -23, -65.6, -42.3, -76.5]],
  ["stufe", 0, 5.6, [-11.1, -92.7, -0.2, -90.6, 1.1, -80, -18.3, -81.6]],
  ["mitte", 0, 5.6, [14.4, -72.2, 21.7, -71.9, 21.4, -64.7, 15.3, -58.6]],
  ["glas", -1, 4.5, [-19, -51.2, -29.1, -66, -30.1, -68.7, -24.6, -78, -18.6, -79.7, 10.5, -76.8, 11.4, -72.3, -1.9, -74.2, -4.7, -70.4, 2.1, -60.7, 7.1, -53.5, 19.5, -35.6, 16.3, -31.4, -11.9, -33, -11.8, -37.8, -19.2, -37.7, -19.2, -42.5, -16.6, -44.2]],
  ["glas", -1, 4.6, [-18.6, -79.7, -12.1, -92.3, 8.3, -89.3, 10.5, -76.8]],
  ["glas", -1, 4.5, [7.1, -53.5, 15.5, -59.4, 14.8, -71.8, 11.4, -72.3, 10.5, -76.8, 21.6, -79.8, 31.6, -78.4, 31.9, -75.2, 37.3, -74.4, 46.7, -80.7, 51.2, -78, 19.5, -35.6]],
  ["glas", -1, 4.4, [-41, -87.1, -43.2, -112.8, -34.7, -117.1, -32.2, -112.2, -20.8, -82.8, -37.1, -84.8]],
  ["marmor", -1, 2.7, [-32.4, -33.4, -32.3, -46.5, -25.9, -46.4, -26.1, -33.4]]
] as const satisfies readonly Koerper[];

/** Funkhaus im Schürmann-Bau (2002): weiße Riegel mit Fensterbändern, dazwischen verglaste Gänge; Schüsseln auf dem mittleren Riegel. Zum Rhein liegt das Gelände 3 m tiefer. */
export const FUNKHAUS = [
  ["riegel", 0, 17.4, [-39.3, -16.2, 39.3, 0]],
  ["riegel", 0, 17.4, [54.3, 0, 86.1, 0, 87.1, -6.3, 77.5, -16.1, 54.3, -16.1]],
  ["riegel", 0, 17.4, [94, 0, 164.1, 0, 164.1, -16.1, 78, -16.1]],
  ["riegel", 0, 17.3, [194.7, -16.1, 210.9, 0]],
  ["riegel", -1, 18, [-117.2, -39.6, -62, -23.5]],
  ["riegel", -1, 17.4, [-62, -39.6, 109.5, -28]],
  ["glas", -1, 14, [-31, -28, 93.4, -16.2]],
  ["riegel", -1, 14.5, [147.9, -39.5, 210.9, -27.4]],
  ["glas", -1, 13.6, [155, -27.4, 203.7, -16.1]],
  ["glas", -1, 10.2, [-61.1, -28, -47, -14.5]],
  ["vordach", 3.9, 4.6, [-58, -14.5, -50, 16.6]],
  ["riegel", -3.4, 14.3, [-113.2, -73.8, -75, -59.8]],
  ["glas", -3.4, 10.2, [-75, -73.8, -47, -59.8]],
  ["glas", -3.4, 10.2, [-60, -59.8, -49, -39.6]],
  ["riegel", -3.4, 14.3, [-47, -73.7, 121.3, -59.7]],
  ["scheibe", -1, 12, [36.1, -59.7, 38.1, -39.6]],
  ["scheibe", -1, 12, [55.6, -59.7, 57.6, -39.6]]
] as const satisfies readonly Koerper[];

/** Kreuzkirche am Kaiserplatz (1871): Hallenkirche aus Ziegeln mit Querhäusern, vieleckigem Chor und achteckigem Turm; die Dächer stehen im Skript. */
export const KREUZKIRCHE = [
  ["schiff", 0, 20.8, [-20, -22.2, 13, 0]],
  ["first", 20.8, 24.5, [-20, -15.5, 13, -6.7]],
  ["chor", 0, 23.2, [-19.9, -17.6, -26.5, -16.9, -29.6, -13, -29.6, -9.2, -26.5, -5.3, -19.9, -4.6]],
  ["quer", 0, 19, [-19.9, 0, -7, 4.7]],
  ["quer", 0, 19, [-18.6, -27.1, -7, -22.2]],
  ["anbau", 0, 9, [-27, -4.6, -20, 4.4]],
  ["anbau", 0, 9, [-26.2, -30.2, -18.6, -19]],
  ["anbau", 0, 5.6, [-18.6, -30.2, -7.2, -27.1]],
  ["turm", 0, 28, [9.8, -18.3, 22.3, -3.9]],
  ["achteck", 28, 56, [11.4, -15.3, 19.8, -6.9]]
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
  { model: 'Kongresszentrum', file: 'gross', a: [-8420, 1486.5], b: [-8470.1, 1457.5], y: 12.1, open: true, reach: 1400, solids: hindernis(KONGRESSZENTRUM),
    over: [[-8574, 1425.2]] },
  { model: 'Plenarsaal', file: 'gross', a: [-8440.4, 1429.2], b: [-8409.3, 1447.2], y: 12, open: true, reach: 700, solids: hindernis(PLENARSAAL),
    over: [[-8437.2, 1400.9], [-8363.6, 1360.4]] },
  { model: 'Bundeshaus', file: 'gross', a: [-8489, 1365.3], b: [-8429.5, 1399.9], y: 11.7, open: true, reach: 700, solids: hindernis(BUNDESHAUS),
    over: [[-8454, 1390.5], [-8477.7, 1353.9], [-8536.4, 1313.2]] },
  { model: 'Abgeordnetenhaus', file: 'gross', a: [-8365, 1481], b: [-8327.1, 1521.7], y: 13, open: true, reach: 900, solids: hindernis(ABGEORDNETENHAUS),
    over: [[-8379.3, 1423.3]] },
  { model: 'UNHochhaus', file: 'gross', a: [-8306, 1413.6], b: [-8287.4, 1423], y: 6.7, open: true, reach: 1400, solids: hindernis(UNHOCHHAUS),
    over: [[-8290.3, 1388.4]] },
  { model: 'Stadthalle', file: 'gross', a: [-6154, 5791.1], b: [-6129.4, 5792.6], y: 17, open: true, reach: 420, solids: hindernis(STADTHALLE),
    over: [[-6171.1, 5745], [-6163.5, 5719.5], [-6175.3, 5681]] },
  { model: 'Funkhaus', file: 'gross', a: [-8245.9, 1616.3], b: [-8193, 1674.4], y: 10.1, open: true, reach: 800, solids: hindernis(FUNKHAUS),
    over: [[-8238.8, 1619.3], [-8262.5, 1607.8], [-8234, 1593.9], [-8275.5, 1546], [-8211.3, 1556.7], [-8222.3, 1551.9], [-8246.8, 1597.3], [-8174.8, 1681.6], [-8163.3, 1670.2], [-8132.5, 1649.4], [-8094, 1738.4], [-8140.4, 1710], [-8086.1, 1790.4], [-8094.4, 1745.4], [-8092, 1748], [-8068.1, 1774.3], [-8065.7, 1777.4]] },
  { model: 'Kreuzkirche', file: 'gross', a: [-9891.5, -29], b: [-9914.4, -48.3], y: 13, open: true, reach: 1200, solids: hindernis(KREUZKIRCHE),
    over: [[-9925.3, -39.2]] },
];
