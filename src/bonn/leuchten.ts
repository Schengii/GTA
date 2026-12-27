/**
 * Straßenleuchten in Bonn: welche Bauform wo leuchtet. Rein, wird im Hintergrund (Lichtkarte, Kollision), beim Kachelbau (`scripts/bonn/dinge.mjs`) und beim
 * Aufstellen gebraucht. Modelle in `strasse.bin` (`scripts/blender/bonn_strasse.py`): `<Name>` nah, `<Name>-fern`, `<Name>-licht` = leuchtendes Glas.
 * Die Stelle in dieser Liste ist die Zahl `n` am Ding `ThingKind.laterne`; nur hinten anfügen, sonst müssen alle Kacheln neu gebaut werden.
 */
export interface Leuchte {
  name: string;
  /** Lichtpunkte: Abstand vom Mast zum Ausleger hin (+x des Modells) und Höhe (m). */
  licht: readonly (readonly [number, number])[];
  /** Streuung und Stärke des Scheins auf dem Boden (1 = 6 m hohe Mastleuchte). */
  weit: number; hell: number;
  /** Lichtkegel nach unten (Kofferleuchten); Glaskugeln und Laternen leuchten ringsum. */
  kegel: boolean;
  /** Mast: Halbmesser und Höhe des Hindernisses; 0 = hängt am Seil. */
  r: number; h: number;
}
const L = (name: string, licht: Leuchte['licht'], weit: number, hell: number, kegel: boolean, r: number, h: number): Leuchte => ({ name, licht, weit, hell, kegel, r, h });
export const LEUCHTEN: readonly Leuchte[] = [
  L('Ansatzleuchte', [[0.42, 6.99]], 1.1, 1, true, 0.13, 7),
  L('Bogenleuchte', [[2.13, 8.19]], 1.3, 1.1, true, 0.15, 8.3),
  L('Doppelleuchte', [[2.13, 8.19], [-2.13, 8.19]], 1.3, 1, true, 0.15, 8.3),
  L('Suedstadtlaterne', [[0, 3.55]], 0.8, 0.9, false, 0.14, 4),
  L('Stadtlaterne', [[0, 4.3]], 0.85, 1, false, 0.14, 4.8),
  L('Marktkandelaber', [[0, 4.6]], 1.1, 1.5, false, 0.25, 5.4),
  L('Kugelkandelaber', [[0, 3.95]], 1, 1.4, false, 0.16, 4.3),
  L('Rheinleuchte', [[1.05, 7.3], [0, 3.76]], 1.1, 0.8, false, 0.15, 7.4),
  L('Seilleuchte', [[0, 6.3]], 1, 1, true, 0, 0),
  L('Pilzleuchte', [[0, 3.9]], 0.85, 0.9, false, 0.1, 4),
  L('Segelleuchte', [[1.7, 7.7], [-1.7, 7.7]], 1.3, 1.1, true, 0.17, 8.5),
];
/** Nummer einer Bauform (Kachelbau). */
export const leuchte = (name: string) => LEUCHTEN.findIndex((l) => l.name === name);
