/**
 * Berichtigungen von Hand, abgelesen aus dem amtlichen Luftbild (Geobasis NRW, dl-de/zero-2-0): Beläge, die Kataster und OpenStreetMap nicht oder falsch
 * kennen, und Pflasterlinien. Angaben im Maß eines Wahrzeichens (siehe `landmarks.ts`), damit sie zum Modell passen. Flächen liegen über allem außer Inseln.
 */
import { LANDMARKS, frame, toWorld } from '../../src/bonn/landmarks.ts';

const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Museumsplatz: heller Granit neben dem Kies, Platten unter dem Vordach und in den Höfen des Kunstmuseums, Kopfstein an der Rückseite; fünf weiße Wellen im Pflaster. */
const FLAECHEN = [
  { an: 'Kunstmuseum', belag: 'platten', ring: [[-43.8, -3.3], [-44, 0.2], [49.6, 0.2], [49.6, -93.2], [44.4, -93.2], [31.7, -80], [31.7, -26], [8, -18], [-8, -18], [-8, -39.4], [-16.4, -39.4], [-31.5, -29]] },
  { an: 'Kunstmuseum', belag: 'granit', ring: rect(19.6, 0.2, 49.6, 46) },
  { an: 'Kunstmuseum', belag: 'kopfstein', ring: [[-47, -100], [22, -100], [24, -105], [58, -105], [58, -93], [49.6, -93], [-47, -93]] },
  { an: 'Kunstmuseum', belag: 'pflaster', ring: rect(49.6, -93, 58, 46) },
  // Japanischer Garten: gepflasterte Ufer vor der Pagode, am Osthang und unter der Laterne
  { an: 'Japanischer-Garten', belag: 'wildpflaster', ring: [[0.8, 4.8], [3, 2.6], [6.5, 0.4], [8.3, -0.6], [9.6, 0], [10.4, 2], [11.2, 4.2], [11.8, 6], [9.6, 5.8], [6.5, 5.5], [5.8, 8.2], [3.4, 8.4], [3.2, 11.3], [1.2, 10], [1.2, 7.2]] },
  { an: 'Japanischer-Garten', belag: 'wildpflaster', ring: [[14.6, -4], [17.4, -5], [18.1, -7], [19, -8.6], [21.4, -8.6], [21.6, -5.4], [19.2, -1], [18.2, 2], [17.2, 5], [15.4, 8.6], [14.7, 4.4], [15, 3.1], [14.7, -1.7]] },
  { an: 'Japanischer-Garten', belag: 'wildpflaster', ring: [[-2.3, -7.9], [-2, -5.8], [-1.1, -4.1], [0, -3.9], [1.5, -3.9], [4, -4.9], [5.3, -6.2], [6.9, -10], [5.9, -9.6], [4.6, -8], [1.9, -7.4], [-0.9, -7.9]] },
];
const WELLEN = [
  [[48.5, 10.5], [45, 10.7], [42, 11.4], [39.5, 12.8], [37.6, 14.7], [36.2, 17], [35.2, 20], [34.3, 23.5], [33, 27.5], [31, 31], [28.5, 33.5], [26.3, 35.5], [25.9, 37], [25.8, 45.5]],
  [[48.5, 13.2], [45.5, 13.5], [42.5, 14.6], [40, 16.4], [38.2, 18.7], [37.1, 21.5], [36.3, 24.8], [35, 28.3], [33, 31.6], [30.4, 34.4], [28, 36.8], [26.9, 39], [26.6, 41.5], [26.6, 45.5]],
  [[48.5, 15.9], [46, 16.2], [43, 17.4], [40.9, 19.3], [39.5, 21.8], [38.5, 25], [37.2, 28.5], [35.2, 32], [32.7, 35], [29.8, 37.6], [28, 39.6], [27.4, 42], [27.3, 45.5]],
  [[48.5, 18.6], [46.2, 18.9], [43.9, 20.2], [42.2, 22.2], [40.9, 25], [39.7, 28.3], [37.7, 32], [35.2, 35.2], [32, 38], [29.5, 40.2], [28.3, 42.5], [28.1, 45.5]],
  [[48.5, 21.1], [46.5, 21.3], [44.6, 22.4], [43, 24.5], [41.8, 27.3], [40.2, 30.5], [37.9, 34], [35, 37], [32, 39.4], [30, 41.5], [29, 43.5], [28.8, 45.5]],
];
/** Rundet einen Linienzug durch Eckenabschneiden (zwei Durchgänge). */
const rund = (p) => { for (let k = 0; k < 2; k++) p = [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)]; return p; };

const an = (model) => { const f = frame(LANDMARKS.find((l) => l.model === model)); return ([x, z]) => toWorld(f, x, z); };
/** Flächen wie aus der Karte: `t.belag` nennt den Belag aus `Ground`. */
export const korrektur = FLAECHEN.map((k, i) => ({ id: -1 - i, t: { belag: k.belag }, r: [k.ring.map(an(k.an))] }));
/** Weiße Pflasterlinien (Mittellinie), 45 cm breit. */
export const pflasterlinien = WELLEN.map((p) => rund(p).map(an('Kunstmuseum')));
