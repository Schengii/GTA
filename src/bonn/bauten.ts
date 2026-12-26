/**
 * Bonner Bauten aus dem Baukasten `scripts/blender/bonn_amt.py`: Wände und Dächer nach den amtlichen Daten, Schmuck nach Fotos. Das Haus selbst bleibt
 * Hindernis, deshalb reicht eine Zeile: Modell, linkes und rechtes Ende der Schauseite (x, z), Höhe des Vorplatzes, Sichtweite, Punkte in den ersetzten Häusern.
 * Vorschlag für eine Zeile: `node scripts/bonn/eintrag.mjs "Modell|x,z vor der Schauseite|x,z im Haus|Sichtweite"`.
 */
import type { Landmark } from './landmarks.ts';

type Zeile = readonly [string, number, number, number, number, number, number, ...number[]];
const DATEIEN: Partial<Record<NonNullable<Landmark['file']>, readonly Zeile[]>> = {
  innenstadt: [
    ['Roemerkran', -10063.5, -1745.5, -10056.5, -1748.5, 9.4, 260],
    ['Stiftskirche', -10055.87, -820.53, -10058.85, -824.9, 11.95, 900, -10085.4, -803.5],
    ['Marienkirche', -10806.77, -742.68, -10810.03, -738.14, 10.78, 900, -10783.7, -722.3],
    ['Namen-Jesu-Kirche', -9990.83, -523.51, -9990.64, -503, 9.86, 600, -9972.2, -520],
    ['Remigiuskirche', -9874.32, -483.58, -9870.78, -475.34, 11.38, 600, -9850.7, -487.4],
    ['Josephkirche', -10461.13, -1681.52, -10444.01, -1689.84, 10, 600, -10459.2, -1699.2],
    ['Lukaskirche', -10652.8, -1439.18, -10658.16, -1443.51, 11.33, 450, -10664.6, -1435.2],
    ['Haus-der-Bildung', -10264.58,-301.18, -10242.16,-332.29, 10.53, 500, -10257.5,-319.7],
    ['Stadtmuseum', -9780.23,-318.49, -9753.43,-326.99, 10.33, 450, -9769.4,-329.2],
    ['Viktoriabad', -9708.39,-370.27, -9716.9,-405.25, 11.91, 450, -9742.6,-380.1],
    ['Landgericht', -10222.92,-690.75, -10222.26,-700.63, 6.79, 600, -10249.6,-757.4,-10266.3,-719.4],
    ['Amtsgericht', -10299.98,-640.75, -10284.09,-647.21, 6.96, 500, -10301.6,-647.6],
    ['Collegium-Leoninum', -10586.04,-428.86, -10578.58,-416.29, 9.38, 700, -10539.8,-421.1],
    ['Frauenmuseum', -10627.31,-1027.45, -10599.06,-1009.78, 10.37, 350, -10603.4,-1034],
    ['Frankenbad', -10878.01,-838.35, -10870.39,-875.92, 11.01, 450, -10899,-862.1],
    ['Suttner-Kino', -9976.11,-675.63, -9943.65,-675.55, 10.48, 500, -9959.5,-684.3],
    ['Suttner-Ecke', -9857.04,-669.35, -9849.91,-668.84, 10.2, 500, -9855.5,-684.7],
    ['Sternhotel', -9898.64,-431.88, -9877.17,-407.92, 12.68, 450, -9882.1,-423.8],
    ['Collegium-Albertinum', -9519.7,-113.8, -9450.26,-139.98, 8.62, 700, -9491,-116.9],
    ['Malermuseum', -10497.1,-455.13, -10497.79,-458.46, 10.5, 350, -10504.1,-466.9],
    ['Kaufhaus-Poststrasse', -10261.54,-267.64, -10267.55,-261.72, 10.38, 500, -10232.2,-276.2],
    ['Kaufhaus-Muensterplatz', -10085.41,-293.31, -10093.13,-307.16, 12.15, 600, -10058.6,-292],
  ],
};

export const BAUTEN: readonly Landmark[] = Object.entries(DATEIEN).flatMap(([file, l]) => l.map(([model, ax, az, bx, bz, y, reach, ...p]) =>
  ({ model, file: file as Landmark['file'], a: [ax, az], b: [bx, bz], y, reach, over: p.flatMap((x, i) => (i % 2 ? [] : [[x, p[i + 1]] as const])) }) satisfies Landmark));
