/**
 * Berichtigungen von Hand, abgelesen aus dem amtlichen Luftbild (Geobasis NRW, dl-de/zero-2-0): Beläge, die Kataster und OpenStreetMap nicht oder falsch
 * kennen, und Pflasterlinien. Angaben im Maß eines Wahrzeichens (siehe `landmarks.ts`), damit sie zum Modell passen. Flächen liegen über allem außer Inseln.
 */
import { Ground } from '../../src/bonn/format.ts';
import { ABGAENGE, SCHAECHTE } from '../../src/bonn/ubahn.ts';
import { LICHTER, unterDach } from '../../src/bonn/bahnsteig.ts';
import { EBENE, LICHTMASTEN, MASTHOEHE, PLATZ, STEIGE, UMRISS, WESTBEET, WESTPLATZ } from '../../src/bonn/bushof.ts';
import { AUE, AUE_BODEN, AUE_GRUBE, AUE_STEIG, GLASHALTE, HALTE, aueSteig, bettring, schiene, steighoehe, steigring } from '../../src/bonn/halte.ts';
import { LANDMARKS, frame, toWorld } from '../../src/bonn/landmarks.ts';

const kreis = (x, z, r, n = 24) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / n), z + r * Math.sin((i * 2 * Math.PI) / n)]);
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Museumsplatz: heller Granit neben dem Kies, Platten unter dem Vordach und in den Höfen des Kunstmuseums, Kopfstein an der Rückseite; fünf weiße Wellen im Pflaster. */
/** Höfe um die Becken des Klärwerks an der Nordbrücke, mit senkrechten Mauern eingelassen (Luftbild; die gerippten Abdeckungen sind die Modelle `Klaerbecken-…`). */
const KLAERHOF = [
  { boden: 3.15, rand: 6.45, ring: [[-10371, -2642.5], [-10332, -2681.6], [-10325.3, -2676.2], [-10302.8, -2654.6], [-10325.9, -2631], [-10323.9, -2628.8], [-10339.2, -2613.6], [-10367.6, -2638.5]] },
  { boden: 0.65, rand: 6.1, ring: [[-10290, -2694.2], [-10254.3, -2730.8], [-10213.9, -2692.5], [-10229.3, -2676.9], [-10232.4, -2679.4], [-10242.6, -2669.4], [-10247.9, -2674.2], [-10254.9, -2667.2], [-10261.5, -2665.6]] },
];
const FLAECHEN = [
  // Plätze um die Zugänge der U-Bahn nach dem Luftbild (`um`: Umriss ab diesem Punkt in Spielmetern)
  { an: 'U-Elsaesser', belag: 'platten', ring: [[-9, -3.6], [0.3, -3.6], [0.3, 2.6], [-9, 2.6]] }, // Vorplatz unter dem Bahndamm
  { um: [-7497, 2866], belag: 'grauplatten', ring: kreis(0, 0, 11) }, // Robert-Schuman-Platz: dunkler Kreis um die Blutbuche, liegt über dem Platz
  { um: [-7500, 2850], belag: 'platten', ring: [[-17, 7], [-9.5, -10], [-5.5, -12], [0, -12], [19, 0], [24, 5], [18, 10], [16, 22], [14, 36], [0, 40], [-5, 32], [-9, 24], [-14, 14]] }, // Robert-Schuman-Platz
  { um: [-9900, -100], belag: 'kopfstein', ring: [[-32, 10], [-24, 1], [-14, -4], [-7.5, -5.5], [-9, 4], [-2, 8.5], [4, 16], [6, 27], [-2, 29], [-10, 20], [-16, 18], [-24, 16]] }, // Vorplatz am Hofgarten
  { um: [-8650, 1700], belag: 'kopfstein', ring: [[-12, 95], [3, 73], [10, 70.5], [16, 72], [20, 77], [12.5, 84], [10.5, 100], [-10, 100]] }, // Heussallee: vier Ecken der Kreuzung und Welckerstraße
  { um: [-8650, 1700], belag: 'kopfstein', ring: [[-28, 22], [-17, 20], [-6.5, 36], [-4.5, 46], [-6.5, 55], [-14, 60], [-20, 52], [-30, 40]] },
  { um: [-8650, 1700], belag: 'kopfstein', ring: [[13, 8], [24, 0], [36, 0], [44, 20], [30, 29.5], [19, 25], [11.5, 14]] },
  { um: [-8650, 1700], belag: 'kopfstein', ring: [[42.5, 41], [58, 34], [64, 38], [62, 48], [60, 60], [62, 70], [56.5, 75], [47, 60], [41.5, 49]] },
  { um: [-8650, 1700], belag: 'kopfstein', ring: [[-70, -108], [-62, -116], [-44, -126], [-34, -119], [-36, -112], [-56, -99.5], [-63, -98]] },
  { an: 'U-Heydt-Strasse', belag: 'platten', ring: [[-7, -1.6], [9, -1.6], [9, 3.4], [6, 5], [-7, 5]] },
  // Godesburg: Burghof zwischen Palas, Wohnflügel, Südmauer und Terrassenhalle
  { an: 'Godesburg', belag: 'kies', ring: [[-10.6, -13.6], [12.9, -7.4], [12.9, 2.8], [11.5, 8], [9.6, 20.4], [-1, 19.2], [-4.8, 19.2], [-11, 17.4], [-16, 15], [-21, 12], [-23.8, 9.6], [-20.4, 5.4], [-19, 2.6], [-14.7, -6.4], [-11.5, -9.9], [-14.2, -17]] },
  { an: 'Doppelkirche', belag: 'kopfstein', ring: [[-18.4, 7.9], [-16.3, 7.9], [-16.3, 12.1], [-12.8, 12.1], [-12.8, 5.4], [-10.8, 5.4], [-10.6, 15], [-11, 24.2], [-18.4, 24.2]] }, // Kirchhof bis an den Flügel
  { an: 'Kreuzbergkirche', belag: 'kopfstein', ring: [[33, -7.6], [42.6, -8.6], [42.6, 11.8], [22, 12.6], [3, 13.2], [3, 9.6], [31, 8.4], [33, 6.6]] }, // Vorplatz bis an die Poller und Weg an der Südseite
  // Redoute: Kiesplatz vor dem Portikus, Vorfahrt am Gartensaal, Hof an der Nordwestseite, Pflaster vor dem Redüttchen
  { an: 'Redoute', belag: 'kies', ring: [[-17.5, 0.4], [17.5, 0.4], [18.6, -1], [24, 1.5], [22, 5.2], [16.5, 6], [11.6, 10], [10.6, 16.5], [8.9, 17.8], [5.2, 14.7], [1.6, 13.5], [-1.3, 13.5], [-4.8, 14.4], [-8.4, 17.3], [-11, 16.8], [-12.6, 13.5], [-17.5, 6.5]] },
  { an: 'Redoute', belag: 'kopfstein', ring: [[-7.5, -28.8], [7.5, -28.8], [5.8, -31.5], [5, -34], [5.2, -38.5], [6.4, -42], [6.5, -45.5], [-6.5, -45.5], [-5.4, -42], [-4.6, -38], [-4.6, -34], [-5.8, -31.5]] },
  { an: 'Redoute', belag: 'kopfstein', ring: [[17.6, -20], [19, -24.5], [25, -24.8], [26, -15], [33, -15.5], [38, -13], [37, -7], [33, -3], [27, -4], [24.5, 0.5], [18.6, -1.2], [17.6, -1.2]] },
  { an: 'Reduettchen', belag: 'kopfstein', ring: [[-1.6, 0.6], [1.4, 0.6], [2.6, 3], [2.4, 6.5], [-1, 8.5], [-6, 7.5], [-9, 4], [-9, 0], [-6, 0.2], [-4.8, 1.3], [-1.9, 1.3]] },
  { an: 'Kunstmuseum', belag: 'platten', ring: [[-43.8, -3.3], [-44, 0.2], [49.6, 0.2], [49.6, -93.2], [44.4, -93.2], [31.7, -80], [31.7, -26], [8, -18], [-8, -18], [-8, -39.4], [-16.4, -39.4], [-31.5, -29]] },
  { an: 'Kunstmuseum', belag: 'granit', ring: rect(19.6, 0.2, 49.6, 46) },
  { an: 'Kunstmuseum', belag: 'kopfstein', ring: [[-47, -100], [22, -100], [24, -105], [58, -105], [58, -93], [49.6, -93], [-47, -93]] },
  { an: 'Kunstmuseum', belag: 'pflaster', ring: rect(49.6, -93, 58, 46) },
  // Japanischer Garten: gepflasterte Ufer vor der Pagode, am Osthang und unter der Laterne
  { an: 'Kaskade', belag: 'kopfstein', ring: [[-23.4, -9.7], [-19.6, -9.7], [-7.3, -4.6], [-6, -2.6], [-4.5, -1.4], [-1, 0.3], [1.2, 0.4], [3.5, -0.3], [5.3, -1.5], [6.7, -3.1], [11.4, -3.5], [16, -4.3], [20.3, -5.8], [23.9, -5.1], [26.1, -3.1], [27, -1.5], [21, 1.6], [12.6, 2.2], [9.5, 10], [8.4, 11.7], [5.4, 10], [2.7, 9.1], [-1.9, 8.3], [-6.7, 8.4], [-12, 9.9], [-12.6, 7.6], [-17, 5.8], [-21, 2.6], [-24, -3]] },
  { an: 'Loeffelwald', belag: 'wildpflaster', ring: Array.from({ length: 24 }, (_, i) => [4.2 * Math.cos((i * Math.PI) / 12), 4.4 * Math.sin((i * Math.PI) / 12)]) },
  { an: 'Freilichtbuehne', belag: 'kies', ring: [[-3.8, -12.9], [-7.8, -12.3], [-11.7, -10.1], [-15, -5.8], [-16, -0.8], [-14.4, 4], [-11.9, 7], [-8.8, 10], [-4, 12], [1.2, 12.7], [5.8, 11.6], [9.4, 10.5], [12.4, 8.1], [14.4, 5.3], [15.5, 0.7], [14.8, -4.2], [11.6, -8.8], [6.9, -12.1], [5.2, -9.7], [1.4, -9.1], [-1.9, -10.1]] },
  // Parkrestaurant: Terrasse aus Waschbeton, rundum Asphalt; der Biergarten liegt auf Splitt
  { an: 'Parkrestaurant', belag: 'platten', ring: [[-5.6, 13.4], [2, 24.6], [3, 25.6], [8, 26.2], [16.1, 27.1], [21.6, 22.3], [25.5, 17.4], [26.6, 13.6], [28, 9.6], [24, 5], [16, 2.6], [9, 13]] },
  { an: 'Parkrestaurant', belag: 'asphalt', ring: [[-21.6, 0], [-21, -9], [-17, -15.5], [-10, -21], [-4, -23.6], [2.1, -24.1], [10.4, -22.4], [16, -18.9], [20.8, -15.5], [26, -13], [28.1, -11.5], [26, -9.2], [25, -5.7], [25.2, -1.2], [27.5, 2.3], [31, 4.8], [40.4, 10.2], [40.4, 18.6], [37.5, 15.1], [34, 12.3], [28.1, 9.5], [24, 5], [16, 2.6], [9, 13], [-5.6, 13.4], [2, 24.6], [1.4, 29], [3.2, 33], [-0.7, 35.4], [-4, 31.5], [-6.2, 22], [-9, 18.2], [-13.4, 20.5], [-17.5, 13]] },
  { an: 'Parkrestaurant', belag: 'kies', ring: [[3.2, 32.4], [10.4, 31.4], [17.3, 32.2], [22.8, 35.4], [29.8, 46.6], [29.4, 51], [25.8, 56], [22.5, 60.2], [17.8, 62.9], [12.9, 64], [7.8, 63.6], [2.8, 61.6], [-1.2, 57.5], [-4.3, 52.3], [-4.8, 48], [-5.5, 42.3], [-5.7, 39], [-4.2, 35.8]] },
  { an: 'Bootsverleih', belag: 'kies', ring: [[-28, -15.2], [-23, -12.9], [-16.9, -8.5], [-11.8, -2.5], [-7.4, 4], [-4, 11.6], [-2, 19], [-1.4, 25], [-1.9, 29.4], [-6.5, 28.4], [-7, 20], [-9, 12.5], [-12, 5], [-14.5, 2.4], [-17.5, 0.4], [-21.5, -4.5], [-26, -9.5]] },
  { an: 'Rosenbrunnen', belag: 'pflaster', ring: kreis(3.6, -3.5, 10.4, 28) }, // graues Pflaster um das Becken
  { an: 'Japanischer-Garten', belag: 'wildpflaster', ring: [[0.8, 4.8], [3, 2.6], [6.5, 0.4], [8.3, -0.6], [9.6, 0], [10.4, 2], [11.2, 4.2], [11.8, 6], [9.6, 5.8], [6.5, 5.5], [5.8, 8.2], [3.4, 8.4], [3.2, 11.3], [1.2, 10], [1.2, 7.2]] },
  { an: 'Japanischer-Garten', belag: 'wildpflaster', ring: [[14.6, -4], [17.4, -5], [18.1, -7], [19, -8.6], [21.4, -8.6], [21.6, -5.4], [19.2, -1], [18.2, 2], [17.2, 5], [15.4, 8.6], [14.7, 4.4], [15, 3.1], [14.7, -1.7]] },
  { an: 'Japanischer-Garten', belag: 'wildpflaster', ring: [[-2.3, -7.9], [-2, -5.8], [-1.1, -4.1], [0, -3.9], [1.5, -3.9], [4, -4.9], [5.3, -6.2], [6.9, -10], [5.9, -9.6], [4.6, -8], [1.9, -7.4], [-0.9, -7.9]] },
  // Drachenfels: nackter Trachyt um die Ruine, Pflaster auf der Aussichtsterrasse
  { um: [-7050, 1050], belag: 'grauplatten', ring: [[-21, -25], [-10, -19], [22.5, 9], [17, 23.4], [-34.7, 1.8]] }, // Telekom-Campus: dunkles Feld auf dem Vorplatz
  { um: [-2500, 7600], belag: 'steinwurf', ring: [[-16, -48], [-2, -44], [4, -42], [18, -25], [34, 3], [28, 6], [4, -10], [-10, -10], [-23, -15], [-24, -28], [-14, -34]] },
  { um: [-2500, 7600], belag: 'kleinpflaster', ring: [[-27, 64], [-20, 58], [-5, 56], [8, 50], [9, 18], [20, 17], [21, 55], [38, 55], [38, 40], [52, 32], [60, 55], [48, 82], [24, 87], [-13, 73], [-20, 75], [-26, 70]] },
  // Busbahnhof: Bussteige, darunter die ganze Fläche der Fahrgassen
  ...STEIGE.map((ring) => ({ an: 'Busbahnhof', belag: 'platten', ring })), { an: 'Busbahnhof', belag: 'gebuesch', ring: WESTBEET }, { an: 'Busbahnhof', belag: 'platten', ring: WESTPLATZ }, { an: 'Busbahnhof', belag: 'asphalt', ring: UMRISS }, // schiefe Ebene, damit Fahrgassen und Bussteige gerade sind; am Rand läuft sie auf 2,5 m aus
];
const WELLEN = [
  [[48.5, 10.5], [45, 10.7], [42, 11.4], [39.5, 12.8], [37.6, 14.7], [36.2, 17], [35.2, 20], [34.3, 23.5], [33, 27.5], [31, 31], [28.5, 33.5], [26.3, 35.5], [25.9, 37], [25.8, 45.5]],
  [[48.5, 13.2], [45.5, 13.5], [42.5, 14.6], [40, 16.4], [38.2, 18.7], [37.1, 21.5], [36.3, 24.8], [35, 28.3], [33, 31.6], [30.4, 34.4], [28, 36.8], [26.9, 39], [26.6, 41.5], [26.6, 45.5]],
  [[48.5, 15.9], [46, 16.2], [43, 17.4], [40.9, 19.3], [39.5, 21.8], [38.5, 25], [37.2, 28.5], [35.2, 32], [32.7, 35], [29.8, 37.6], [28, 39.6], [27.4, 42], [27.3, 45.5]],
  [[48.5, 18.6], [46.2, 18.9], [43.9, 20.2], [42.2, 22.2], [40.9, 25], [39.7, 28.3], [37.7, 32], [35.2, 35.2], [32, 38], [29.5, 40.2], [28.3, 42.5], [28.1, 45.5]],
  [[48.5, 21.1], [46.5, 21.3], [44.6, 22.4], [43, 24.5], [41.8, 27.3], [40.2, 30.5], [37.9, 34], [35, 37], [32, 39.4], [30, 41.5], [29, 43.5], [28.8, 45.5]],
];
/** Stützmauer der Kaskade am Auensee (Verlauf aus OpenStreetMap), Maß des Modells: x nach Osten, z nach Süden, Höhen in Spielmetern. */
const KASKADE = [[36.2, -8.7], [35.3, -8.2], [26.8, -3.8], [26.1, -3.5], [23.9, -5.5], [23.1, -5.2], [21.9, -5.2], [20.8, -5.5], [20.3, -6.2], [16, -4.7], [11.4, -3.9], [6.7, -3.5], [6.2, -2.9], [5.3, -1.9], [4.4, -1.2], [3.5, -0.7], [2.3, -0.2], [1.2, 0], [-0.3, 0], [-1, -0.1], [-2.8, -0.8], [-4.5, -1.8], [-6, -3], [-7.3, -5], [-19.6, -10.1], [-20.2, -9.8], [-21.1, -9.6], [-22, -9.6], [-23.5, -10.1], [-25.2, -8.8], [-33.9, -15.3]];
/** Alter Zoll (Weltkoordinaten): Das Geländemodell lässt die Bastion und den Hang dahinter weg, die Höhen stammen aus dem Oberflächenmodell. */
const zoll = (p) => [p[0] + 9530, ...p.slice(1, -1), p.at(-1) + 338], ZOLL_TURM = Array.from({ length: 13 }, (_, i) => [-9525.8 + 7.05 * Math.cos((i * Math.PI) / 12), -351.5 - 7.05 * Math.sin((i * Math.PI) / 12)]);
const ZOLL_TERRASSE = [[-9541.5, -323.3], [-9500.1, -322.6], [-9505.8, -353.8], [-9518.75, -349.9], ...ZOLL_TURM, [-9532.6, -350.6], [-9533.4, -347.3], [-9541.5, -346.7], [-9541.5, -332.4], [-9539.6, -332.4], [-9539.6, -328.3], [-9541.5, -328.3]].map(zoll);
const ZOLL_HANG = [[-9541.5, -323.3], [-9552, -323.2], [-9561.8, -323.2], [-9567.8, -322.9], [-9573, -321.8], [-9573.5, -322.8], [-9577.3, -324.4], [-9581.9, -338], [-9580, -340.4], [-9578.5, -346.9], [-9562.3, -351.5], [-9563.4, -356], [-9562.4, -357.4], [-9564, -358.5], [-9565.2, -362.2], [-9557, -363.7], [-9545, -364.1], [-9533.7, -364.4], [-9533.5, -358.6], ...ZOLL_TURM.slice(9).map(([x, z]) => [x - 0.05, z]), [-9532.6, -350.6], [-9533.4, -347.3], [-9541.5, -346.7], [-9541.5, -332.4], [-9539.6, -332.4], [-9539.6, -328.3], [-9541.5, -328.3]].map(zoll);
/** Höhenlinien des Hangs: Südrand, Weg mit Treppe, Wiese, Weg ohne Stufen, Garten, Nordmauer. */
const ZOLL_LINIEN = [
  [[-9577, 13.35, -323.8], [-9573, 13.5, -323.2], [-9564, 14.1, -323.3], [-9555, 14.6, -323.4], [-9549, 15.1, -323.4], [-9541.6, 15.8, -323.4]],
  [[-9577.3, 13.35, -324.4], [-9571.2, 13.55, -326.2], [-9564.5, 14.2, -328], [-9558.5, 14.85, -329.3], [-9552, 15.5, -330.1], [-9548.9, 15.95, -330.4], [-9545.5, 16.35, -330.4], [-9542.3, 16.6, -330.4], [-9539.6, 16.6, -330.4]],
  [[-9578.6, 13.35, -336.6], [-9570, 13.7, -337.5], [-9564, 14.2, -338], [-9558, 14.8, -338], [-9552, 15.6, -338], [-9546, 16.8, -338], [-9542, 17.2, -338]],
  [[-9581.9, 13.35, -338], [-9576, 13.5, -339.5], [-9570.1, 13.8, -341.6], [-9559.8, 14.7, -346.2], [-9551.4, 15.8, -348.6], [-9543.6, 16.6, -349.8], [-9537.7, 17.1, -349.9], [-9533, 17.45, -348.9]],
  [[-9577, 13.35, -346.5], [-9562.5, 14.4, -351.2], [-9555, 14.9, -355.5], [-9545, 15.1, -356.5], [-9534, 15.6, -355]],
  [[-9564.4, 13, -358.5], [-9563.5, 12.95, -362.2], [-9557, 13, -363.4], [-9545, 13.2, -363.8], [-9534, 13.3, -364.1], [-9533.8, 14, -361], [-9532.5, 14.8, -358.4]],
];
/** Geländeeinschnitte mit senkrechten Seiten, die das Höhenraster (3,9 m) nicht abbilden kann: Umriss, Profil des Bodens [x, y, z] und eigene Beläge. */
const EINSCHNITTE = [
  { an: 'Kaskade', ring: [...KASKADE, [-35, -19.5], [-26, -17.8], [-19, -17], [-14, -15.8], [-10, -13.2], [-6, -10.9], [-2, -9.3], [2, -9], [5.2, -9.3], [8, -10.4], [12, -12], [20, -14], [28, -13], [37.5, -12.5]],
    line: [[-34, 6.05, -16], [-24, 5.7, -14], [-16, 5.3, -12], [-9, 4.95, -9], [-6, 4.62, -7], [6, 4.62, -7], [9, 5, -7], [14, 5.15, -9], [20, 5.45, -10], [28, 5.9, -9], [36, 6.1, -10]],
    belag: [{ belag: 'kopfstein', ring: [[5.9, -5], [14.5, -6.3], [20.2, -8], [32.6, -13.4], [36, -12.2], [36, -14.6], [31.6, -16], [20.2, -10.4], [14.5, -8.7], [5.9, -8.2]] }, { belag: 'teichgrund', ring: [[-6, -11], [-6, 1], [5.9, 1], [5.9, -11]] }, { belag: 'gebuesch', ring: [[5.9, -9.5], [5.9, 1], [40, -2], [40, -9], [20, -6]] }, { belag: 'gebuesch', ring: [[-6, -3], [-6, -9.2], [-9, -9.6], [-18, -13.6], [-25, -17], [-36, -18], [-36, -8], [-20, -5]] }] },
  { an: 'Alter-Zoll', ring: ZOLL_TERRASSE, line: [[-9541, 17.5, -338], [-9500, 17.5, -338]].map(zoll), belag: [{ belag: 'kopfstein', ring: [[-9518.9, -349.8], ...ZOLL_TURM, [-9532.4, -350.9]].map(zoll) }, { belag: 'kies', ring: ZOLL_TERRASSE }] },
  { an: 'Alter-Zoll', ring: ZOLL_HANG, linien: ZOLL_LINIEN.map((l) => l.map(zoll)), belag: [] },
  { an: 'Alter-Zoll', ring: [[-9504,-358],[-9511.9,-367.4],[-9514.3,-370.4],[-9518.1,-386.7],[-9525.8,-411.8],[-9520.2,-413.5],[-9512.5,-388.3],[-9508.7,-372.2],[-9507.4,-371.1],[-9499.5,-361.7]].map(zoll), line: [[-9501.4,3.75,-360.2],[-9509.3,3.75,-369.6],[-9511,3.8,-371.5],[-9514.8,3.95,-387.6],[-9522.5,4.75,-412.8]].map(zoll), belag: [] }, // Beet und Gehweg am Fuß der Ziegelmauer (Konviktstraße)
  { an: 'Rosenbrunnen', ring: kreis(0.3, -1, 8.3, 32), line: [[-8, 15.7, -1], [8.6, 15.7, -1]], belag: [{ belag: 'teichgrund', ring: kreis(0.3, -1, 9, 32) }] },
  ...KLAERHOF.map((k) => ({ um: [0, 0], ring: k.ring, line: [[k.ring[0][0], k.boden, k.ring[0][1]], [k.ring[2][0], k.boden, k.ring[2][1]]], belag: [{ belag: 'beton', ring: k.ring }] })),
];
/** Geländepunkte auf fester Höhe (`fest`: auch neben Gleisen und Straßen, deren geebneter Rand sie sonst wieder anhebt): Terrasse über der Kaskade bis über die Mauer hinaus, damit das Gelände dahinter nicht schon abfällt. */
const HOEHEN = [{ an: 'Kaskade', y: 10.1, ring: [[25.5, 3], [25.5, -7.3], [20.3, -10], [11.4, -7.8], [6.7, -7.4], [0, -3.9], [-5, -6], [-7.3, -9], [-19.6, -14], [-24, -14], [-24, -3], [-14, 1.5], [-8, 5], [8, 5]] },
  { an: 'Alter-Zoll', y: 13.35, ring: [[-9593, -350], [-9593, -314.8], [-9585, -318], [-9578, -320.6], [-9567, -322.9], [-9567, -346], [-9582, -347.5]].map(zoll) }, // Stadtgarten vor dem Hang
  { an: 'Redoute', y: 22.62, ring: [[-9.5, -26], [-7, -33.5], [7, -33.5], [9.5, -26]] }, // Vorfahrt unter der Terrasse des Gartensaals
  { an: 'Redoute', y: 20.9, ring: [[-6, 27.7], [-3.6, 23.6], [1.6, 21.9], [6.8, 23.6], [9.2, 27.7], [6.8, 31.8], [1.6, 33.5], [-3.6, 31.8]] }, // ebenes Beet um das Becken
  { an: 'Busbahnhof', ebene: EBENE, rand: 2.5, ring: UMRISS },
  { um: [-5152.95, 4721.95], y: 9.1, fest: true, ring: [[-1.9, 9.8], [-7, -6.9], [1.6, -9.6], [7, 7]] }, // Terrasse des Biergartens Bastei am Rhein, sonst schräg zwischen Uferstraße und Uferweg
  { an: 'U-Elsaesser', y: 12.3, fest: true, ring: [[-10, -5], [-6, -6], [6, -6], [6, 1], [16, 1], [16, 4.5], [-10, 4.5]] }, // Vorplatz am Fuß des Bahndamms
  { an: 'U-Loebestrasse', y: 17.62, ring: [[0, -6], [18, -6], [18, 4], [0, 4]] }, { an: 'U-Deutsche-Bahn', y: 17.78, ring: [[0, -4], [17, -4], [17, 6], [0, 6]] }, // Das Geländemodell zeigt hier halbe Schächte
  ...KLAERHOF.map((k) => { const m = [0, 1].map((i) => k.ring.reduce((t, p) => t + p[i] / k.ring.length, 0)); return { um: m, y: k.rand, ring: k.ring.map((p) => [(p[0] - m[0]) * 1.14, (p[1] - m[1]) * 1.14]) }; }), // Kronen der Mauern um die Höfe (bis zum nächsten Rasterpunkt dahinter), der Boden darin ist ein Einschnitt
  { um: [-7756, -2157], y: 14.95, ring: [[-13, -9], [9, -13], [9, 10], [-13, 9]] }]; // Vilich: Baugrube am Widerlager der Stadtbahnbrücke
/** Bänke, Leuchten und Wartehäuschen der Karte, wo ein Modell sie mitbringt: Umrisse im Maß des Wahrzeichens. */
const MOEBLIERT = [...STEIGE.map((ring) => ({ an: 'Busbahnhof', ring })), ...[[41, -15.9], [32.1, 5.8], [46.9, 10.6]].map(([x, z]) => ({ an: 'Tulpenfeld', ring: [[x - 6, z - 6], [x + 6, z - 6], [x + 6, z + 6], [x - 6, z + 6]] }))];
/** Bäume nach dem Luftbild: `weg` [x, z, r] streicht falsche oder verschobene, `dazu` [x, z, Höhe] setzt fehlende. */
const BAEUME = [{ an: 'U-Universitaet', weg: [[-5, 1, 3.4]], dazu: [] }, { an: 'Busbahnhof', weg: [[-36.5, -17.8, 4], [-2.8, -7.8, 1], [-6.1, 10.2, 1]], dazu: [[-9.6, 12.6, 11.5], [6.4, 18.6, 11], [17.6, 11.5, 9], [25.4, 15.4, 10]] }];
/** Junge Bäume, für die das Oberflächenmodell keine Krone kennt: Umkreis [x, z, r] und Höhe (Linden auf dem Alten Zoll). */
/** Plätze, deren Möbel nach einem amtlichen Lageplan stehen statt nach der Karte (`um`: [x, z, r]): Laternen, Papierkörbe und Bänke [x, z, Blickrichtung]. Theaterplatz Bad Godesberg: Lageplan der Veranstaltungskoordination der Stadt Bonn, Stand Mai 2024. */
export const PLATZMOEBEL = [{ um: [-6397.8, 5415.9, 42],
  laternen: [[-6389.3, 5386.1], [-6377.2, 5375.9], [-6396.7, 5397.6], [-6405.4, 5405.2], [-6414.8, 5413.1], [-6427.1, 5431.5], [-6427.6, 5445.5], [-6384.4, 5396.9], [-6376.7, 5406.1], [-6376.7, 5420], [-6385.9, 5427.7], [-6394.9, 5435.9], [-6410.9, 5437.6], [-6365.3, 5365.5]],
  koerbe: [[-6413.6, 5417], [-6396.8, 5398.4], [-6381.3, 5395.4], [-6375.4, 5422.1], [-6382.5, 5429.9], [-6410.1, 5405.9]],
  baenke: [[-6400.5, 5413.1, -0.69, -0.72], [-6394.9, 5413.5, 0.77, -0.64], [-6400.8, 5418.4, -0.77, 0.64], [-6395.3, 5418.9, 0.64, 0.77], [-6412.3, 5406.7, 0.84, 0.54], [-6416.1, 5417.1, 1, -0.07], [-6383.4, 5393, -0.53, 0.85], [-6379.7, 5396.6, -0.68, 0.73], [-6374, 5422.8, -0.96, -0.28], [-6383.4, 5430.7, -0.7, -0.72], [-6437.7, 5441.7, 0.84, -0.54], [-6428.4, 5432.5, 0.88, -0.48]] }];
/** Wandfarben nach Fotos für Häuser, die in keiner Denkmalliste stehen (`um`: Punkt im Haus). */
export const WANDFARBEN = [{ um: [-6158.1, 5797.2], farbe: 0xf1f0ea }]; // weißer Flachbau neben der Stadthalle Bad Godesberg
export const JUNGE_BAEUME = [{ um: [-9521, -337, 22], h: 6.4 }];
/**
 * Neues Gleis der S 13 über der Königswinterer Straße in Beuel: Die amtlichen Höhen stammen von vor dem Bau, es läge sechs Meter zu tief quer auf der Fahrbahn.
 * Es liegt als Brücke neben dem Bahndamm auf dessen Höhe (`BRUECKENHOEHE`); vom letzten Weg nur das Stück bis zum genannten Punkt, es bekommt die Nummer dahinter.
 */
const GLEIS_AUF_BRUECKE = new Map([[1570137474], [1570137476], [1415955694, 2, 6]].map(([id, ...teil]) => [id, teil]));
/**
 * Straßen, die gerade abgerissen oder im Umbau sind, auf den Stand davor setzen: 2026 steht die Vorlandbrücke der A 565 am Rheinufer nicht mehr (Neubau bis 2028),
 * und die Anschlussstelle Endenich wird umgebaut. Ohne sie endete die Autobahn vor der Nordbrücke in der Luft.
 */
export function vorDemUmbau(wege) {
  wege.push({ id: 5, t: { highway: 'footway', tunnel: 'building_passage', width: '1.6', surface: 'paving_stones' }, p: [[-9792.3, -284.6], [-9801.1, -294.9]], kn: [], zu: false }); // westlicher Seitengang des Stockentors
  for (const w of [...wege]) {
    const teil = GLEIS_AUF_BRUECKE.get(w.id), hoch = { ...w.t, bridge: 'yes', layer: '1' }; if (teil && !teil.length) w.t = hoch;
    else if (teil) { const [n, id] = teil; wege.push({ ...w, id, t: hoch, p: w.p.slice(0, n + 1), kn: w.kn?.slice(0, n + 1) }); w.p = w.p.slice(n); w.kn = w.kn?.slice(n); w.vorn = id; }
    const [x, z] = w.p[0], k = (x > -10950 && x < -10150 && z > -2750 && z < -2250 ? w.t['removed:highway'] : null) ?? (w.t.highway === 'construction' ? w.t.construction : null); if (!k || !/^(motorway|trunk|primary|residential)(_link)?$|^path$/.test(k)) continue;
    w.t = { ...w.t, highway: k, ...(/^motorway/.test(k) && { oneway: 'yes', lanes: w.t.lanes ?? (k === 'motorway' ? '2' : '1') }) };
  }
}
/**
 * Fahrbahnen (Nummer des Wegs in OpenStreetMap), deren geschätzte Breite nicht zwischen die gemessenen Wände passt: `breit` in Metern, `quer` rückt die Achse
 * nach rechts (an den Enden läuft sie auf die Lage der Karte zurück), `offen`: liegt nur unter einer Brücke, kein Tunnel, `bruecke`: führt über eine Brücke, die in der Karte
 * fehlt, `lage`: Punkte zwischen Anfang und Ende nach dem Luftbild (Wendeschleife um den Tunnelkopf der Koblenzer Straße) (Grüner Weg über der Stadtbahn in Oberkassel). Tunnel Oberkassel: drei Streifen zu 3 m je Röhre;
 * Rampe am Endenicher Ei neben der Stützmauer; Auffahrt zur Südbrücke; B 42 vor dem Tunnel Oberkassel zwischen zwei Mauern.
 */
const FAHRBAHN = { 27737008: { lage: [[-5768, 5807.6], [-5772.6, 5807.6], [-5776.4, 5809.8], [-5778, 5813.2], [-5777, 5817.6]] }, 77954696: { breit: 6.8 }, 31876294: { breit: 6.8 }, 4471055: { breit: 9.4 }, 4471053: { breit: 9.4 }, 135303197: { breit: 9.4 }, 177272824: { breit: 9.4 }, 464930736: { breit: 10.2, quer: -2.4 }, 1118067630: { breit: 11.8 }, 314104791: { breit: 7, quer: 1.3 }, 1197082504: { offen: true }, 552113575: { offen: true }, 43028019: { offen: true }, 1161415429: { offen: true },
  1112909570: { offen: true }, 1112909572: { offen: true }, 19719846: { bruecke: true }, 177272843: { bruecke: true }, 177272851: { bruecke: true }, 177272858: { bruecke: true } };
export function fahrbahnmass(wege) {
  for (const w of wege) {
    if (w.t.service && w.t.highway !== 'service') { w.t = { ...w.t }; delete w.t.service; } // Kölnstraße: Rest einer früheren Einstufung als Einfahrt
    const m = FAHRBAHN[w.id]; if (!m) continue; w.t = { ...w.t, ...(m.breit && { width: String(m.breit) }) }; if (m.offen) { delete w.t.layer; delete w.t.tunnel; } if (m.lage) w.p = [w.p[0], ...m.lage, w.p.at(-1)]; if (m.bruecke) w.t.bridge = 'yes'; if (!m.quer) continue;
    const s = [0]; for (let i = 1; i < w.p.length; i++) s.push(s[i - 1] + Math.hypot(w.p[i][0] - w.p[i - 1][0], w.p[i][1] - w.p[i - 1][1])); const L = s.at(-1), R = Math.min(12, L / 3), an = [...new Set([...s, R, L - R])].sort((a, b) => a - b);
    w.p = an.map((t) => { const i = Math.max(1, s.findIndex((v) => v >= t - 1e-6)), a = w.p[i - 1], b = w.p[i], l = s[i] - s[i - 1] || 1, k = (t - s[i - 1]) / l, v = m.quer * Math.min(1, t / R, (L - t) / R); return [a[0] + (b[0] - a[0]) * k - ((b[1] - a[1]) / l) * v, a[1] + (b[1] - a[1]) * k + ((b[0] - a[0]) / l) * v]; });
  }
}
/** Bauten, die das amtliche Modell zu schmal führt: Mitte [x, z] und Faktor für den Grundriss (Bergfried der Godesburg: 5 m statt 10 m, Maß aus dem Oberflächenmodell). */
const BREITER = [{ um: [-6634, 5256], k: 1.9 }];
/** Häuser, die auf einer Brücke stehen und im amtlichen Modell bis zum Boden reichen: Mitte [x, z] und Höhe ihres Bodens (Ladenzeile auf der Stadthausbrücke über dem Berliner Platz). */
export const AUFGESTAENDERT = [{ um: [-10458.6, -546.9], y: 16.15 }, { um: [-10453.9, -531.8], y: 16.15 }];
/** Dachspitzen, die das amtliche Modell viel zu hoch setzt (DENW46AL2rn000IW steht unter der Siebengebirgsbrücke, gemessen wurde deren Fahrbahn; die Höhe ist angenommen) (gemessen am Oberflächenmodell): Kennung des Hauses und wahre Höhe des Firsts. Kirchturmhelme und Masten sind keine Fehler, dort trifft das Oberflächenmodell die Spitze nicht. */
const FIRST = { DENW46AL2rn000IW: 20, DENW36AL10009nOK: 30.6, DENW36AL1000A77Y: 25, DENW36AL1000Eu5K: 132.8, DENW36AL10009ncN: 17.3, DENWAT01D0006DEB: 101.3, DENW36AL1DT0008u: 44.3, DENW46AL1000NU7Q: 39.8, DENW36AL1000GQMS: 117.2, DENW36AL10000DFu: 29, DENW36AL10006HYQ: 25.8, DENW36AL10006s0u: 26.8, DENW36AL100059H8: 24.6, DENW36AL1000J5Xh: 26.5 };
/** Staucht ein zu hohes Dach (oder den ganzen Baukörper, wenn schon die Traufe zu hoch liegt) auf den wahren First. */
function first(q) {
  const oben = FIRST[q.id]; if (!oben || q.y1 < oben + 3) return; const fuss = q.traufe < oben ? q.traufe : q.y0, Y = (y) => (y > fuss ? fuss + ((y - fuss) * (oben - fuss)) / (hoch - fuss) : y), hoch = q.y1;
  for (const f of q.f) f.r = f.r.map((r) => r.map((v, i) => (i % 3 === 1 ? Y(v) : v))); q.y1 = oben; q.traufe = Math.min(q.traufe, oben);
}
/** Klärwerk an der Nordbrücke: Was das Kataster „Überdachung“ nennt, sind begrünte Decken über geschlossenen Bauten, keine Dächer auf Stützen. */
export const SICHTBETON = '51002_9998', KLAERDACH = [[-10400, -2740, -10205, -2580]];
/** Berichtigt ein Haus aus `bau_*.v8` an Ort und Stelle. */
export function hausmass(h) {
  for (const q of h.l) { first(q); if (/1610|Überdachung/.test(q.fn + (q.art ?? '')) && KLAERDACH.some(([x0, z0, x1, z1]) => (q.x0 + q.x1) / 2 > x0 && (q.x0 + q.x1) / 2 < x1 && (q.z0 + q.z1) / 2 > z0 && (q.z0 + q.z1) / 2 < z1)) { q.fn = SICHTBETON; q.art = null; } }
  const b = BREITER.find(({ um: [x, z] }) => Math.hypot(h.x - x, h.z - z) < 2); if (!b) return h; const X = (x) => h.x + (x - h.x) * b.k, Z = (z) => h.z + (z - h.z) * b.k;
  for (const q of h.l) { for (const f of q.f) f.r = f.r.map((r) => r.map((v, i) => (i % 3 === 0 ? X(v) : i % 3 === 2 ? Z(v) : v))); q.umriss = q.umriss.map((r) => r.map(([x, z]) => [X(x), Z(z)])); q.foot *= b.k ** 2; [q.x0, q.x1, q.z0, q.z1] = [X(q.x0), X(q.x1), Z(q.z0), Z(q.z1)]; } return h;
}
/** Brücken, deren Tragwerk und Geländer ein Modell zeichnet (`Viadukt-Drachenfelsbahn`): Die Kachel legt nur das Gleis darauf. */
export const MODELLVIADUKT = new Set([26378209]);
/** Stege, die ganz aus einem Modell bestehen (`src/bonn/steg.ts`): Die Kachel zeichnet kein Deck. */
export const MODELLSTEGE = new Set([56958062]);
/** Mauern, die schon zum Modell gehören (Treppenschächte an der Quantiusstraße). */
export const MODELLMAUERN = new Set([893415534, 893415535, 1000279153, 102212553]);
/** Fußgängerbrücken mit rotem Geländer (Nummer des Wegs in OpenStreetMap): Brücke über die Ludwig-Erhard-Allee am Rosengarten. */
export const ROTE_GELAENDER = [98113887];
/** Brücken, deren Höhe die Messung nicht hergibt (Stadtbahn unter der Autobahn, Bahnbaustelle in Beuel): erster und letzter Punkt in Spielmetern. */
export const BRUECKENHOEHE = { 22980408: [8.7, 8.9], /* Holzsteg über den Rheindorfer Bach, gemessen wurden die Bäume */ 207405802: [18.1, 18.1], /* dritter verglaster Gang zwischen den Bürohäusern an der Friedrich-Ebert-Allee, so hoch wie die beiden anderen */ 26378209: [[0, 160.4], [57.7, 168.8], [82.6, 172.45]], /* Viadukt der Drachenfelsbahn, oben auf dem Damm */ 19713165: [15, 15], 176608436: [15, 15], 26378188: [11.3, 11.3], /* Bahn über der Straße An der Helte, das zweite Gleis liegt auf gleicher Höhe */ /* Stadtbahn über der Bahn in Vilich: bei der Befliegung ausgebaut */ 27736578: [14.1, 14.1], 43269207: [14.1, 14.1], /* Stadtbahn über der A 562 */ 44798626: [14.9, 17.3], 177220132: [17.3, 15], 51326155: [10.8, 15.9], 177220134: [15.9, 10.8], 1570137477: [11.3, 11.3], 1570137480: [11.3, 11.3], 1570137481: [11.3, 11.3], 1570137476: [9.6, 11.3], 1570137475: [11.3, 11.3], 1570137474: [11.3, 11.3], 1570137473: [11.3, 11.4], 6: [11.4, 12] };
/**
 * Rheinbrücken: Die Karte kennt nur Achsen, die echte Aufteilung der Fahrbahn stammt aus dem Luftbild. `um` ist die Brückenmitte, `achse` die Richtung, s = Meter
 * längs, v = Meter quer. `quer` verschiebt die Lage der Wege (v der Karte → v im Luftbild), `breit` ist ihre Breite. Zwischen `trag` bringt das Modell aus
 * `scripts/blender/bonn_bruecken.py` das Tragwerk mit (Deck ohne Platte und Pfeiler). `licht` sind die Leuchten des Modells [s, v, Höhe]: Die Kacheln
 * enthalten nur ihren Schein, keine Laterne.
 */
const reihe = (von, bis, erste, abstand, vs, hoch) => { const out = []; for (let s = erste - Math.floor((erste - von) / abstand) * abstand; s <= bis; s += abstand) for (const v of vs) out.push([s, v, hoch]); return out; };
export const QUERSCHNITT = [
  { name: 'Kennedybrücke', um: [-9344.2, -718], achse: [0.981896, -0.189419], von: -257, bis: 322, halb: 13.6, trag: [-271, 323], quer: [[0, 0], [1.45, 1.63], [1.9, 1.67], [4.2, 5.92], [5.7, 5.98], [8.9, 10.97], [10.95, 11.03], [13.6, 13.6]], breit: { bahn: 3.3, strasse: 5.3, weg: 4.8 }, licht: reihe(-268, 316, 3.2, 29.8, [-8.75, 8.75], 9) },
  { name: 'Südbrücke', um: [-7063.2, 1633.6], achse: [0.427702, -0.90392], mitte: (s) => (s < -126 ? (2 * (-126 - s)) / 214 : 0), von: -350, bis: 240, halb: 22, trag: [-344, 263], quer: [[0, 0], [2.6, 1.95], [9.7, 9.8], [17.8, 17.8], [22, 22]], breit: { bahn: 3.9, strasse: 11.8, weg: 4.2 }, licht: reihe(-344, 262, 6, 35, [-13.9, 13.9], 11) },
  { name: 'Nordbrücke', um: [-10036.83, -2779.56], achse: [0.782028, -0.623243], mitte: (s) => (s < -214 ? -0.00035 * (214 + s) ** 2 : 0), von: -276, bis: 345, halb: 19, trag: [-261.5, 261.5], quer: [[0, 0], [4, 8.2], [11, 8.2], [15.5, 16.65], [17.8, 16.65], [19, 18.4]], breit: { bahn: 3.9, strasse: 12.7, weg: 3.1 }, licht: reihe(-262, 262, 0, 23.6, [-1.2], 11) },
];
/** Leuchten anderer Modelle [x, z, Höhe] im Maß des Wahrzeichens: nur ihr Schein auf dem Boden. */
const LEUCHTEN = [{ an: 'Godesburg', at: [[-13.5, 9.4, 4], [-6.2, 13.6, 4], [-4.9, -11, 4], [-0.3, -9.8, 4], [4.6, -8.5, 4], [9, -7.4, 4], [15.5, 7, 5], [22, 8, 5], [15, 16, 5]] },
  { an: 'Redoute', at: [[-12.9, 3.4, 3.2], [12.9, 3.4, 3.2], [-4.9, 3, 2.6], [4.9, 3, 2.6], [-6.5, -26, 2.5], [0, -28.6, 2.5], [6.5, -26, 2.5]] }, { an: 'Busbahnhof', at: LICHTMASTEN.map(([x, z]) => [x, z, MASTHOEHE]) },
  { an: 'Bonn-Bahnsteighalle', at: LICHTER }, ...HALTE.map((h) => ({ an: h.model, at: h.lampen.flatMap((s) => [-4.75, 4.75].map((v) => [s, v, 5.4])) })), ...ABGAENGE.filter((a) => a.dach).map((a) => ({ an: a.model, at: [[-0.4, (a.innen[0] + a.innen[1]) / 2, 2.6]] }))];
/** Rundet einen Linienzug durch Eckenabschneiden (zwei Durchgänge). */
const rund = (p) => { for (let k = 0; k < 2; k++) p = [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)]; return p; };

const an = (model) => { const f = frame(LANDMARKS.find((l) => l.model === model)); return ([x, z]) => toWorld(f, x, z); };
/** Flächen wie aus der Karte: `t.belag` nennt den Belag aus `Ground`. */
export const korrektur = FLAECHEN.map((k, i) => ({ id: -1 - i, t: { belag: k.belag }, r: [k.um ? k.ring.map(([x, z]) => [k.um[0] + x, k.um[1] + z]) : k.ring.map(an(k.an))] }));
/** Rechnet ein eigenes Maß mit Ursprung `at` und Achse `u` in Weltpunkte um. */
const imMass = ({ at, u }) => ([s, v]) => [at[0] + u[0] * s - u[1] * v, at[1] + u[1] * s + u[0] * v];
export const einschnitte = EINSCHNITTE.map((e) => { const f = e.um ? ([x, z]) => [e.um[0] + x, e.um[1] + z] : an(e.an); return { ring: e.ring.map(f), line: (e.linien ?? [e.line]).flatMap((l, i) => [...(i ? [[...f([0, 0]), -999]].map(([a, b, y]) => [a, y, b]) : []), ...l.map(([x, y, z]) => { const [a, b] = f([x, z]); return [a, y, b]; })]), belag: e.belag.map((b) => ({ kind: Ground[b.belag], ring: b.ring.map(f) })) }; }).concat(HALTE.map((h) => { // Gleisbett der Haltestellen an der B9 (20 cm unter der Schiene): Zwischen Bahnsteigen und Straßen ist es zu schmal für das Raster, unter den Dächern ist das Geländemodell nur überbrückt
  const f = an(h.model), r = bettring(h), x = r.map((p) => p[0]), a = Math.min(...x), b = Math.max(...x), l = [a, ...(h.eben ? [h.eben] : []), b]; return { bett: true, ring: r.map(f), belag: [], line: l.map((s) => { const [e, n] = f([s, 0]); return [e, h.y + schiene(h, s) - 0.2, n]; }) };
})).concat([{ unterBruecke: true, // Straßen und Gleise darüber bleiben auf ihrer Höhe
  ring: AUE_GRUBE.map(imMass(AUE)), line: AUE_BODEN.map(([s, y]) => { const [x, z] = imMass(AUE)([s, 0]); return [x, y, z]; }), belag: [{ kind: Ground.beton, ring: [[-70.9, -2.5], [-42.3, -2.5], [-42.3, 3], [-70.9, 3]].map(imMass(AUE)) }, { kind: Ground.kopfstein, ring: AUE_GRUBE.map(imMass(AUE)) }] }]).concat(SCHAECHTE.map((s) => ({ bett: true, belag: [], ...s }))); // Treppenschächte der U-Bahn
/** Baumreihe auf der Ufermauer der Rheinallee in Königswinter (Luftbild und Oberflächenmodell; auf Pflaster zählen gemessene Kronen sonst erst ab 7 m). */
const ALLEE = [[-3745.5, 6651.5, 5.5], [-3742.5, 6662.5, 6.2], [-3738.5, 6668.5, 5.3], [-3736.5, 6674.5, 5.4], [-3733.5, 6679.5, 4.9], [-3730.5, 6686.5, 5.2], [-3727.5, 6691.5, 5.2], [-3723.5, 6697.5, 6.1], [-3715.5, 6708.5, 4.2], [-3713.5, 6714.5, 4.7], [-3711.5, 6720.5, 5], [-3707.5, 6726.5, 5.7], [-3704.5, 6732.5, 4.8], [-3702.5, 6736.5, 5.6], [-3699.5, 6741.5, 4.5], [-3697.5, 6746.5, 4.3]];
const MOEBEL_IN = MOEBLIERT.map((q) => q.ring.map(an(q.an))), BAUM_WEG = BAEUME.flatMap((q) => q.weg.map(([x, z, r]) => [...an(q.an)([x, z]), r])), drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
export const moebliert = (x, z) => MOEBEL_IN.some((r) => drin(r, x, z)), baumFalsch = (x, z) => unterDach(x, z, 2) || BAUM_WEG.some(([a, b, r]) => Math.hypot(a - x, b - z) < r), baumDazu = [...BAEUME.flatMap((q) => q.dazu.map(([x, z, h]) => [...an(q.an)([x, z]), h])), ...ALLEE];
export const hoehen = HOEHEN.map((h) => { return { y: h.y, ring: h.ring.map(h.um ? ([x, z]) => [h.um[0] + x, h.um[1] + z] : an(h.an)), ebene: h.ebene && ((x, z) => h.ebene[0] + h.ebene[1] * (x - PLATZ[0]) + h.ebene[2] * (z - PLATZ[1])), rand: h.rand, fest: h.fest }; });
/** Von Hand festgelegte Geländehöhe an dieser Stelle, sonst null. */
export const handhoehe = (x, z) => { const q = hoehen.findLast((h) => drin(h.ring, x, z)); return q ? (q.ebene?.(x, z) ?? q.y) : null; };
/** Bahnsteige der Haltestellen mit eigenem Modell: Umriss samt Rampe, Länge der Rampe an beiden Enden (in Richtung der Achse `u`); Kante und Streifen bringt das Modell mit. */
export const steige = new Map([[44673619, 0, -1], [44673621, 0, 1], [44331756, 1, -1], [44331755, 1, 1], [34038295, 2, -1], [34038294, 2, 1]].map(([id, i, s]) => { const h = HALTE[i], l = Math.abs(h.rampe - h.steig[h.rampe > 0 ? 1 : 0]); return [id, { u: h.u, ring: steigring(h, s).map(an(h.model)), rampe: h.rampe > 0 ? [0, l] : [l, 0], hoehe: (x, z) => h.y + steighoehe(h, imHalt(h, x, z)[0]) + 0.01 }]; }));
steige.set(171056975, { u: AUE.u, ring: AUE_STEIG.map(imMass(AUE)), rampe: [0, 0], hoehe: (x, z) => aueSteig(imHalt(AUE, x, z)[0]) });
/** Niedrige Bahnsteige an Gleisen der Stadtbahn (m über der Schiene; die Karte nennt nur „Bahnsteig für Niederflur-Straßenbahn“ oder „Linie 62 mit Stufe“): Bertha-von-Suttner-Platz Steig B, Oberkassel Nord, Mitte und Süd/Römlinghoven, nach Fotos. */
export const NIEDRIG = new Map([[9902883, 0.22], ...[98301981, 177220155, 98301982, 98301996, 98301974, 98301997].map((id) => [id, 0.25])]);
/** Bahnsteige auf fester Höhe, weil ein Modell darauf steht (Tannenbusch Süd und Mitte, `GLASHALTE`): Unter der Straßenbrücke misst das Geländemodell sonst zu tief. */
export const EBENE_STEIGE = new Map([[48003002, 0], [48003003, 0], [47267108, 1]].map(([id, i]) => [id, GLASHALTE[i].y]));
const imHalt = (h, x, z) => { const a = x - h.at[0], b = z - h.at[1]; return [a * h.u[0] + b * h.u[1], b * h.u[0] - a * h.u[1]]; };
/** Rheinaue: Stelle aus der Verteilung, Platz nach dem Luftbild (x), Gleis (z). */
const AUE_MASTEN = [[-14.9, -10.2, -4.75], [5, -10.2, 4.7], [22.1, 46.8, -4.2], [35.3, 46.8, 4.62]];
/** Mast der Fahrleitung (mit Punkt am Gleis, wenn er versetzt ist) auf einem dieser Bahnsteige: rückt an die Mauer (neben die Leuchten), unter dem Dach entfällt er (null). */
export function mastplatz(x, z) {
  if (unterDach(x, z, 1)) return null; // Hauptbahnhof
  { const [s, v] = imHalt(AUE, x, z); if (Math.abs(v) < 6.5 && s > -67 && s < 52) { const q = AUE_MASTEN.find((m) => Math.abs(m[0] - s) < 5 && Math.sign(m[2]) === Math.sign(v)); return q ? [...imMass(AUE)([q[1], 0.25]), ...imMass(AUE)([q[1], q[2]])] : null; } } // Rheinaue: mitten auf dem Steig zwischen den Dächern und am Ende
  for (const h of HALTE) {
    let [s, v] = imHalt(h, x, z); if (Math.abs(v) > 6.4 || Math.abs(v) < 2.9 || s < Math.min(h.steig[0], h.rampe) || s > Math.max(h.steig[1], h.rampe)) continue;
    if (s > h.halle[0] - 1.5 && s < h.halle[1] + 1.5) return null; if (h.lampen.some((l) => Math.abs(l - s) < 1)) s += 1.6; const q = Math.sign(v) * 5.72; return [h.at[0] + h.u[0] * s - h.u[1] * q, h.at[1] + h.u[1] * s + h.u[0] * q];
  }
  return [x, z];
}
export const leuchten = LEUCHTEN.flatMap((l) => l.at.map(([x, z, h]) => [...an(l.an)([x, z]), h]));
/** Weiße Pflasterlinien (Mittellinie), 45 cm breit. */
export const pflasterlinien = WELLEN.map((p) => rund(p).map(an('Kunstmuseum')));
