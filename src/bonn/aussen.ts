/**
 * Wahrzeichen der äußeren Stadtteile (`scripts/blender/bonn_aussen.py` → `aussen.bin`), alle genordet: x nach Osten, z nach Süden.
 * Doppelkirche: Ursprung unter der Turmmitte, x läuft entlang der Kirchenachse (3,6° gegen die Karte gedreht).
 * Kreuzbergkirche: x läuft entlang der Kirchenachse nach Osten zur Heiligen Stiege (4,9° gedreht), y = 0 am Fuß der Freitreppe.
 * Redoute: Schauseite mit dem Portikus zum Park (Nordosten), y = 0 ist der Kiesplatz davor; der Garten hat dasselbe Maß und folgt dem Gelände.
 * Godesburg: Ursprung in der Achse des Bergfrieds, y = 0 ist der Burghof; Hof, Terrassenhalle und Aufzugsteg sind begehbar.
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, at, box, rund, zug } from './aue.ts';

const ring = (top: number, ...p: readonly number[]): Solid => ({ top, ring: p }), kreis = (x: number, z: number, r: number, top: number, n = 14): Solid => ({ top, ring: Array.from({ length: n }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / n), z + r * Math.sin((i * 2 * Math.PI) / n)]).flat() });
/** Schauseite um `grad` gegen den Uhrzeigersinn gedreht. */
const schraeg = (x: number, z: number, grad: number) => { const c = Math.cos((grad * Math.PI) / 180), s = Math.sin((grad * Math.PI) / 180); return { a: [x - c, z + s], b: [x + c, z - s] } as const; };
/** Terrassenhalle: Streifen von der Hofkante bis zur Mauer im Osten. */
const halle = Array.from({ length: 9 }, (_, i) => { const z = 4.4 + 2 * i, x1 = z < 6.2 ? 29.6 : 29.1 - ((z - 6.2) * 11.5) / 15.1, x0 = z < 8 ? 12.9 - ((z - 2.8) * 1.4) / 5.2 : 11.5 - ((z - 8) * 1.9) / 12.8; return { w: 2.04, pts: [x0 - 0.1, 0.32, z, x1 - 0.4, 0.32, z] }; });

/** Redoute: gemeinsame Lage von Haus und Garten. */
const REDOUTE = { file: 'aussen', a: [-6462.7, 5670.3], b: [-6480.5, 5641.6], y: 22.4 } as const;
/** Terrasse um den halbrunden Gartensaal. */
const saal = (r: number, y: number) => Array.from({ length: 13 }, (_, i) => { const f = ((i - 6) * 72 * Math.PI) / 1080; return [r * Math.sin(f), y, -18 - r * Math.cos(f)]; }).flat();
/** Pfeiler und Gitter des Gartenzauns (zwei Lücken für die Parkwege), Beckenrand, Figuren und Kugelbäume; das Gelände fällt zum Zaun um gut einen Meter. */
function zaunteile(): Solid[] {
  const p = [-24.6, 35.8, -21.9, 37.1, -19, 37.8, -14.7, 35.8, -10.8, 35.9, -6.95, 37.7, -3.95, 35.9, 0.05, 37.3, 4.25, 37.3, 8.25, 35.9, 11.25, 37.7, 15.1, 35.9, 19, 35.8, 23.3, 37.8, 26.2, 37.1, 28.9, 35.8], out: Solid[] = [];
  for (let i = 0; i < 16; i++) { out.push(...rund(0.36, [p[2 * i], p[2 * i + 1], 0.9])); if (i < 15 && i !== 1 && i !== 13) out.push(...zug(0.4, 0.13, [p[2 * i], p[2 * i + 1]], [p[2 * i + 2], p[2 * i + 3]])); }
  return [...out, ...rund(0.55, [4.35, 31.2, 0.2], [-9.6, 24.8, 0.6]), ...rund(0.25, ...[[0.35, 24.75], [4.15, 24.8], [7, 27.4], [-3.55, 27.6], [-0.2, 30.75], [3, 30.85]].map(([x, z]) => [x, z, 0] as const)), { ...ring(-0.6, ...Array.from({ length: 16 }, (_, i) => [1.55 + 3.6 * Math.cos((i * Math.PI) / 8), 27.7 + 2.2 * Math.sin((i * Math.PI) / 8)]).flat()), base: -2 }];
}

export const AUSSEN: readonly Landmark[] = [
  at(-6634, 5256, 74.2, 'Godesburg', 900, {
    file: 'aussen', open: true, over: [[-6634, 5256], [-6620, 5245], [-6655, 5248], [-6656, 5238], [-6615, 5268], [-6602, 5255], [-6661.5, 5270.4], [-6658.5, 5260]],
    solids: [
      kreis(0.1, 0, 5.65, 31.5), ring(8, -10.4, -13.2, -7.3, -25.7, 5.9, -23.9, 10.4, -22.9, 19.2, -20, 18.5, -15.8, 17.9, -8.7, 12.9, -7.2), kreis(-7.5, -23.5, 2.5, 9), kreis(8.2, -24, 2.3, 9.5),
      ring(6.6, -18.3, -21.9, -15.3, -20.2, -14.2, -17, -11.5, -9.9, -14.7, -6.3, -19, 2.7, -20.4, 5.5, -23.2, 9, -24.4, 9.6, -26.9, 7.7, -28.8, 4.4, -29.9, 0.4, -29.8, -3.3, -28.2, -8.2, -25.7, -13.1, -22.9, -17.6, -20, -21.4),
      ring(4.3, 12.9, -7.4, 18, -8.9, 18.6, -15.6, 34.9, -15.4, 34.5, -7, 32.3, -2.9, 31.4, 0.3, 30.2, 3.3, 12.9, 3.4), box(18.3, 25.1, -16.4, -4.2, 13.2),
      /* Platte: `base` wirkt erst ab 4,5 m darunter, siehe `solidPush` */ { ...ring(5.2, 12.9, 3, 30, 3, 29.1, 6.2, 17.6, 21.3, 9.6, 20.8, 11.5, 8), base: 4.95 }, ...zug(1.15, 0.32, [30.1, 3.2], [29, 6.1], [17.5, 21], [9.6, 20.6]),
      ...[[13.6, 3.6], [12.6, 8.6], [11.2, 14.2], [10.6, 19.6], [16.6, 20.1], [21.2, 14.6], [25.2, 9.3], [28, 5.4], [21, 5], [24.6, 4.6], [20.9, 9.4]].map(([x, z]) => box(x - 0.22, x + 0.22, z - 0.22, z + 0.22, 3.2)), ...rund(1.25, [16.9, 11.2, 0.78]), ...rund(0.35, [16.9, 11.2, 3.2]),
      ring(6.6, -1.2, 18.1, 8.9, 18.6, 9, 20.4, -1.1, 19.9), ring(9, -16.5, 14.6, -11, 16, -10.4, 17.4, -11.4, 18, -16.6, 15.4), ...zug(0.75, 0.3, [-22.65, 11.75], [-20.1, 12.8], [-16.1, 14.6]), ...zug(0.75, 0.3, [-10.9, 17.2], [-7.6, 18.2], [-4.8, 18.7]),
      kreis(-27.5, 14.5, 1.7, 4, 10), ...zug(1, 0.05, [-25.7, 14], [-22.2, 10.7]), ...zug(1, 0.05, [-26.9, 12.7], [-23.4, 9.4]), { ...box(-13.2, -8.6, -18.6, -16.7, 3.6), base: 2.2 }, box(-11.1, -9.7, 6.2, 7.2, 1.1),
    ],
    decks: [...halle, { w: 1.7, pts: [-26.4, -0.13, 13.44, -21.8, -0.13, 9] }],
    paved: [[0, 0, 13], [-14, 2, 9], [-2, 12, 7], [6, 8, 8], [-14, 8, 6]], clear: [[16.9, 11.2, 4]],
  }),
  at(-8972.7, -2095, 12.35, 'Doppelkirche', 900, {
    file: 'aussen', ...schraeg(-8972.7, -2095, 3.6), over: [[-8975, -2095], [-8990, -2100], [-8983, -2099.5], [-8986, -2103], [-8987.5, -2103.5], [-8990, -2088], [-8991, -2078]],
    solids: rund(1.25, [-7.83, 14.5, 1.45]), clear: [[-7.83, 14.5, 2.2]],
  }),
  at(-11532, 1884.6, 109.1, 'Kreuzbergkirche', 900, {
    file: 'aussen', ...schraeg(-11532, 1884.6, 4.9), over: [[-11530, 1885], [-11510, 1882], [-11552, 1885.5], [-11524, 1876]],
    solids: rund(0.3, [34.72, -1.78, 5], [34.72, 1.78, 5]).concat(rund(0.16, ...Array.from({ length: 7 }, (_, k) => [42.5, -7 + 2.6 * k, 0.9] as const))),
    decks: [{ w: 7.6, pts: [36.7, 0, 0, 35.35, 0.75, 0, 33.2, 0.75, 0] }], clear: [[35, 0, 5]],
  }),
  { model: 'Kuppelkapelle', file: 'aussen', a: [-11496.1, 1856.1], b: [-11496.2, 1852.2], y: 109, over: [[-11498, 1854], [-11501, 1854.5]], reach: 500 },
  { model: 'Marienkapelle', file: 'aussen', a: [-11524.7, 1927.4], b: [-11530.5, 1928], y: 109.85, over: [[-11527, 1932]], reach: 500 },
  { ...REDOUTE, model: 'Redoute', over: [[-6480, 5660], [-6487, 5664]], reach: 700, solids: [box(-9.2, 9.2, -0.2, 0.55, 13), box(-0.6, 0.6, -0.2, 0, 1)],
    decks: [{ w: 14.7, pts: [0, 0.7, 0.4, 0, 0.7, 3.55, 0, -0.05, 4.95] }, { w: 3.1, pts: [7.3, 0.7, 2, 9.4, -0.05, 2] }, { w: 3.1, pts: [-7.3, 0.7, 2, -9.4, -0.05, 2] }, { w: 3.3, pts: saal(10.2, 0.55) }, { w: 9.4, pts: [0, 0.55, -29.4, 0, 0, -31.6] }] },
  { ...REDOUTE, model: 'Redoutengarten', over: [], reach: 260, solids: zaunteile(), clear: [[1.6, 27.7, 5]], paved: [[1.6, 27.7, 3.4], [-1.2, 27.7, 2], [4.4, 27.7, 2]] },
  { model: 'Reduettchen', file: 'aussen', a: [-6511.3, 5648.6], b: [-6516.2, 5640.5], y: 22.35, over: [[-6518, 5647], [-6521, 5639]], reach: 360 },
];
