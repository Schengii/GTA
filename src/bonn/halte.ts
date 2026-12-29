/**
 * Haltestellen der Stadtbahn an der B9 (`scripts/blender/bonn_halte.py` → `halte.bin`): Ollenhauerstraße, Olof-Palme-Allee, Max-Löbner-Straße, Hochkreuz.
 * Maße aus dem amtlichen Luftbild und dem Oberflächenmodell. x läuft entlang der Gleise nach Südosten, z quer dazu nach Südwesten, y = 0 ist die Schienenoberkante bei x = 0.
 * Bei dreien liegen zwei Seitenbahnsteige zwischen Mauern, darüber steht eine Tonne aus Stahl und Glas; der Kachelbau legt die Steige mit ihren Rampen an (`STEIGE` in
 * `scripts/bonn/korrektur.mjs`). An der Olof-Palme-Allee liegt ein Mittelbahnsteig auf der Brücke über die A 562, den ganz das Modell mitbringt.
 * Rheinaue (`AUE`): Mittelbahnsteig zwischen den Fahrbahnen der A 562. Vom Platz unter der Brücke führen Stufen, ein Vorplatz mit Oberlicht und ein Gang mit Rampe und
 * Rollsteig hinauf in einen Glaskasten; Platz und Gang sind ein Einschnitt im Gelände (`AUE_GRUBE`).
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, box, frei, rund, zug } from './aue.ts';

/** Steighöhe über der Schiene. */
export const STEIG = 0.88;
export interface Halt {
  model: string; /** Mitte und Richtung der Achse, Höhe der Schiene und ihre Neigung */ at: readonly [number, number]; u: readonly [number, number]; y: number; k: number; /** ab hier liegt das Gleis waagerecht */ eben?: number;
  /** Bahnsteig von … bis, dahinter die Rampe bis zum Übergang, Ende der Mauer mit dem blauen Rohr. */
  steig: readonly [number, number]; rampe: number; rohr: number;
  /** Halle von … bis, Mitte des Kreisbogens über der Schiene, Dach in der Mitte offen. */
  halle: readonly [number, number]; hoch: number; offen: boolean; lampen: readonly number[];
}
export const HALTE: readonly Halt[] = [
  { model: 'Halt-Ollenhauerstrasse', at: [-8242, 2332.1], u: [0.50788, 0.86143], y: 13, k: 0.0155, eben: 52, steig: [-43.3, 42.7], rampe: 66, rohr: 58.5, halle: [1.9, 23.8], hoch: 1.65, offen: false, lampen: [-33.4, -21.4, -9.1, 27.5, 39.5, 51.5] },
  { model: 'Halt-Max-Loebner', at: [-7593, 3382.1], u: [0.51947, 0.85449], y: 14.75, k: 0.002, steig: [-29.7, 30.2], rampe: 53, rohr: 45.2, halle: [-10.8, 11], hoch: 0.85, offen: false, lampen: [-21.5, 14.5, 26.5, 38] },
  { model: 'Halt-Hochkreuz', at: [-7233.1, 3985.3], u: [0.52048, 0.85388], y: 15.3, k: 0.0012, steig: [-30, 29.7], rampe: -52.4, rohr: -45.6, halle: [-11.2, 10.4], hoch: 0.75, offen: true, lampen: [-33.7, -21.8, 13.8, 24.8] },
];
/** Innenkante der Rampe und der Steige, Außenkante an der Mauer (quer zur Achse). */
export const QUER = { kante: 3, rampe: 3.9, mauer: 6 } as const;
/** Umriss eines Bahnsteigs samt Rampe im Maß der Haltestelle; `s` = −1 nordöstlich, 1 südwestlich der Gleise. */
export function steigring(h: Halt, s: number): [number, number][] {
  const [a, b] = h.steig, { kante: i, rampe: r, mauer: m } = QUER; return (h.rampe > 0 ? [[a, m], [h.rampe, m], [h.rampe, r], [b, r], [b, i], [a, i]] : [[b, m], [h.rampe, m], [h.rampe, r], [a, r], [a, i], [b, i]]).map(([x, z]) => [x, z * s]);
}
/** Umriss des Gleisbetts zwischen den Bahnsteigen, an der Rampe breiter, bis hinter den Übergang. */
export function bettring(h: Halt): [number, number][] {
  const z = Math.sign(h.rampe), [tot, e] = z > 0 ? h.steig : [h.steig[1], h.steig[0]], r = h.rampe + z * 4.6, { kante: i, rampe: q } = QUER; return [[tot, -i], [e, -i], [e, -q], [r, -q], [r, q], [e, q], [e, i], [tot, i]];
}
/** Höhe der Schiene über y = 0 und des Steigs; auf der Rampe fällt er bis zum Übergang auf Schienenhöhe. */
export const schiene = (h: Halt, x: number) => h.k * Math.min(x, h.eben ?? Infinity);
export function steighoehe(h: Halt, x: number): number { const e = h.rampe > 0 ? h.steig[1] : h.steig[0], t = (x - e) / (h.rampe - e); return schiene(h, x) + STEIG * (t > 0 ? Math.max(0, 1 - t) : 1); }

function halt(h: Halt): Landmark {
  const solids: Solid[] = [], [a, b] = h.steig, x0 = Math.min(a, h.rohr), x1 = Math.max(b, h.rohr), ende = h.rampe > 0 ? a : b, [q0, q1] = h.rampe > 0 ? [h.rampe - 1.5, h.rampe + 4.5] : [h.rampe - 4.5, h.rampe + 1.5]; // Übergang über die Gleise am Fuß der Rampe
  for (const s of [-1, 1]) {
    for (let x = x0; x < x1 - 0.1; x += 6) { const e = Math.min(x1, x + 6), y = Math.max(steighoehe(h, x), steighoehe(h, e)); solids.push(box(x, e, s > 0 ? 6 : -6.35, s > 0 ? 6.35 : -6, y + 1.12)); }
    solids.push(box(ende - 0.08, ende + 0.08, s > 0 ? 3.05 : -6, s > 0 ? 6 : -3.05, steighoehe(h, ende) + 1.1)); // Geländer am toten Ende
    const r0 = h.rampe > 0 ? b : a; for (let k = 0; k < 4; k++) { const p = r0 + ((h.rampe - r0) * k) / 4, q = r0 + ((h.rampe - r0) * (k + 1)) / 4; solids.push(box(Math.min(p, q), Math.max(p, q), s * 3.9 - 0.06, s * 3.9 + 0.06, Math.max(steighoehe(h, p), steighoehe(h, q)) + 1.05)); }
    const m = (h.halle[0] + h.halle[1]) / 2, y = steighoehe(h, m); // unter dem Dach: Automat, Schaukasten, Sitzreihen
    solids.push(box(m - 6.1, m - 5.2, s > 0 ? 5.2 : -5.95, s > 0 ? 5.95 : -5.2, y + 1.85), box(m - 4.4, m - 2.6, s > 0 ? 5.4 : -5.95, s > 0 ? 5.95 : -5.4, y + 1.95), box(m - 0.6, m + 6.2, s > 0 ? 5.35 : -5.95, s > 0 ? 5.95 : -5.35, y + 0.5));
    solids.push(...rund(0.14, ...h.lampen.map((x) => [x, s * 5.72, steighoehe(h, x) + 5.4] as const)));
  }
  const mitte = (h.halle[0] + h.halle[1]) / 2, haus = h.model === 'Halt-Ollenhauerstrasse'; // nur dieses Dach führen die amtlichen Daten als Haus
  return { model: h.model, file: 'halte', a: [h.at[0] - h.u[0], h.at[1] - h.u[1]], b: [h.at[0] + h.u[0], h.at[1] + h.u[1]], y: h.y, over: haus ? [[h.at[0] + h.u[0] * mitte, h.at[1] + h.u[1] * mitte]] : [], reach: 420, solids, decks: [{ w: 12, pts: [q0, schiene(h, q0) - 0.01, 0, q1, schiene(h, q1) - 0.01, 0] }],
    clear: [...[-5.4, 5.4].flatMap((z) => frei(1.15, [x0 - 5, z], [x1, z])), ...[-3.8, 3.8].flatMap((z) => frei(0.95, [Math.min(a, h.rampe) + 0.9, z], [Math.max(b, h.rampe) - 0.9, z]))].map(([x, z, r]) => [x, z, r, 2] as const) };
}

/** Mittelbahnsteig der Olof-Palme-Allee: Steig, zwei Rampen, Mittelstützen der Doppeltonne, Sitzbänke. */
const PALME = { a: [-7888.23683, 2923.65631], b: [-7887.16317, 2925.34369] } as const;
function palme(): Landmark {
  const y = STEIG, w = (x0: number, x1: number, z: number, top: number) => box(x0, x1, z - 0.07, z + 0.07, top);
  return { model: 'Halt-Olof-Palme', file: 'halte', ...PALME, y: 14.3, over: [], reach: 460,
    decks: [{ w: 6.8, pts: [-43.4, y, 0.3, 43.1, y, 0.3] }, { w: 4.1, pts: [-59.3, -0.1, 0.4, -43.4, y, 0.4] }, { w: 4.1, pts: [43.1, y, 0.4, 59.6, -0.1, 0.4] }],
    solids: [
      ...[-43.4, 43.1].flatMap((x) => { const r = x < 0 ? -1 : 1; return [w(Math.min(x, x + r * 15), Math.max(x, x + r * 15), -1.65, 1.5), w(Math.min(x, x + r * 15), Math.max(x, x + r * 15), 2.45, 1.5), box(x - 0.07, x + 0.07, -3.05, -1.65, y + 1.05), box(x - 0.07, x + 0.07, 2.45, 3.7, y + 1.05)]; }),
      ...rund(0.16, ...Array.from({ length: 14 }, (_, i) => [-2.6 + 2.42 * i + 0.05, 0.25, 6] as const).filter((_, i) => i % 2 === 0), ...[-40.1, -32.8, -25.5, -18.6, -11.4].map((x) => [x, 0.6, 6] as const)),
      box(-24.2, -20.4, 0, 0.95, y + 0.5), box(-17.6, -13, 0, 0.95, y + 0.5), box(4, 5, 0.6, 1.3, y + 1.85), box(6.5, 8.4, 0.75, 1.15, y + 1.95), box(11.2, 16.4, -0.1, 1, y + 0.5), box(19.4, 24.6, -0.1, 1, y + 0.5),
      ...rund(0.75, [12.5, -9.2, 7], [16.6, 10, 7]), ...rund(0.3, [-45.6, -9.1, 13], [-41.5, 10.5, 13], [57.5, -9.2, 13], [61.5, 10.6, 13]),
    ],
    clear: [...frei(2.2, [-62, -1.6], [62, -1.6]), ...frei(2.2, [-62, 2.4], [62, 2.4])].map(([x, z, r]) => [x, z, r, 2] as const) };
}

/** Haltestelle Rheinaue: x läuft zum Bahnhof Ramersdorf hin negativ, y = 0 ist die Schiene bei x = 0 (`y` über dem Meer), sie steigt zum Rhein hin leicht. */
export const AUE = { at: [-7362.3, 2252.7], u: [-0.48088, 0.87679], y: 16.76, k: -0.0095 } as const;
/** Umriss des Bahnsteigs und der Grube: Platz unter der Brücke, daran der Gang; Höhen des Bodens darin [x, y] über dem Meer. */
export const AUE_STEIG: readonly (readonly [number, number])[] = [[-42.3, -2.9], [-5.5, -3.3], [22.2, -3], [48.1, -2.3], [48.1, 3.1], [-42.3, 3.3]];
export const AUE_GRUBE: readonly (readonly [number, number])[] = [[-93.5, -28], [-71, -28], [-71, -2.5], [-42.3, -2.5], [-42.3, 3], [-71, 3], [-71, 28], [-93.5, 28]];
export const AUE_BODEN: readonly (readonly [number, number])[] = [[-93.5, 11.5], [-88, 11.95], [-71, 11.95], [-70.95, 13], [-68.8, 13], [-42.3, 18.04]];
export const aueSteig = (x: number) => AUE.y + STEIG + AUE.k * x;
/** Leitwände zwischen Gleisen und Autobahn. */
const LEITWAND = [[[-66, 6.28], [49, 6.1]], [[-66, -5.75], [-27, -6.55], [16, -6.75], [49, -6.1]]] as const;
function rheinaue(): Landmark {
  const H = (y: number) => y - AUE.y, gang = (x: number) => H(13 + Math.max(0, ((x + 68.8) * 5.04) / 26.5)), S = (x: number) => H(aueSteig(x)), solids: Solid[] = [];
  for (let x = -71; x < -41; x += 2.8) for (const [a, b, h] of [[-2.7, -2.22, 0], [2.72, 3.2, 0], [0.55, 0.82, 1], [2.44, 2.72, 1]] as const) if (!h || (x > -69 && x < -45)) solids.push(box(x, x + 2.8, a, b, h ? gang(x + 2.8) + 0.95 : x < -69 ? 0.2 : 4.1));
  for (const [x, z, y] of [[-32.5, 0.25, 2], [-20.9, 1.3, 2.4], [0.9, 1.3, 2.4], [-7.2, 0.25, 2.1]] as const) solids.push(box(x - (y === 2.4 ? 1.05 : 0.45), x + (y === 2.4 ? 1.05 : 0.45), z - (y === 2.4 ? 0.75 : 0.35), z + (y === 2.4 ? 0.75 : 0.35), S(x) + y));
  for (const x of [-28.4, -17.6, -14.6, -4.4, 4.6, 7.6, 12.2, 24, 31.5]) solids.push(box(x - 0.95, x + 0.95, -0.2, 0.7, S(x) + 0.85));
  return { model: 'Halt-Rheinaue', file: 'halte', a: [AUE.at[0] - AUE.u[0], AUE.at[1] - AUE.u[1]], b: [AUE.at[0] + AUE.u[0], AUE.at[1] + AUE.u[1]], y: AUE.y, over: [], reach: 460,
    decks: [{ w: 14, pts: [-89.6, H(11.9), 0, -87.4, H(13), 0] }, { w: 14, pts: [-87.4, H(13), 0, -70.9, H(13), 0] }, { w: 4.9, pts: [-88.7, H(17.15), 0.4, -70, H(17.05), 0.35, -66.4, H(17.05), 0.35] }],
    solids: [...solids, { ...box(-66.7, -66.4, -2.6, 3.1, 4.1), unten: H(16.6) }, ...[-1, 1].flatMap((s) => zug(H(14), 0.08, [-87.3, s * 6.95], [-71, s * 6.95])), box(48, 48.2, -2.3, 3.1, S(48) + 1.1), ...rund(0.12, ...[...Array(9)].flatMap((_, i) => [-35.2 + i * 2.88, -8.3 + i * 2.88].map((x) => [x, 0.25, S(x) + 2.9] as const))), ...LEITWAND.flatMap((l) => zug(0.85, 0.13, ...l)), ...rund(0.3, [-93, 0.9, 9])],
    clear: [...frei(3, [-72, 0.3], [48.5, 0.3]).map(([x, z]) => [x, z, 4.7, 2] as const), [-82, 0.7, 2, 2], [-85.7, 0.8, 3.3, 3]] };
}
/**
 * Die beiden Tannenbuscher Halte liegen offen im Einschnitt. Die Steige baut die Kachel, das Modell bringt Glasdächer, Leuchten, Schilder und Sitze mit; y = 0 ist hier der Steig.
 * `steige`: [von, bis, Kante, Rücken] (Mittelbahnsteig: zwei Kanten); `daecher`: [von, bis, linker Rand, rechter Rand, Mittelträger]; `leuchten` und `schilder`: [Lage, quer].
 * Lage aus dem amtlichen Luftbild, Höhe aus dem Oberflächenmodell. Dieselben Zahlen liest `scripts/blender/bonn_halte.py`.
 */
export interface GlasHalt { model: string; name: string; at: readonly [number, number]; u: readonly [number, number]; y: number; dach: number; mittig: boolean; steige: readonly (readonly [number, number, number, number])[]; daecher: readonly (readonly [number, number, number, number, number])[]; leuchten: readonly (readonly [number, number])[]; schilder: readonly (readonly [number, number])[] }
export const GLASHALTE: readonly GlasHalt[] = [
  { model: 'Halt-Tannenbusch-Sued', name: 'Tannenbusch Süd', at: [-13172, -1268], u: [0.93369, 0.35809], y: 10.72, dach: 2.5, mittig: false, steige: [[-43, 45, -4.1, -8.1], [-48.7, 41.1, 2.9, 7]], daecher: [[-14, 2, -7.6, -4.9, -7], [-3, 21, 3.7, 6.7, 6.1]],
    leuchten: [[3.8, -6.7], [16.0, -6.9], [27.1, -6.7], [39.4, -6.5], [-5.2, 6.5], [25.4, 6.0], [31.7, 6.2], [36.5, 6.1], [-38.2, -7.1], [-39.8, 6.0]], schilder: [[-34.5, -7], [15, -7], [33, -7], [-41, 6], [30, 6]] },
  { model: 'Halt-Tannenbusch-Mitte', name: 'Tannenbusch Mitte', at: [-13798, -2250], u: [-0.0196, 0.99981], y: 5.85, dach: 2.55, mittig: true, steige: [[-52.2, 53.7, -3, 3.3]], daecher: [[-26.3, -1.3, -2.3, 1.5, -0.42], [3.3, 27, -0.6, 3, 1.15]],
    leuchten: [[-47.9, 0.4], [-39.6, 0.3], [-30.8, 0.4], [2.1, 0.4], [35.0, 0.3]], schilder: [[-40.5, 0.3], [41.5, 0.4]] },
];
function glashalt(h: GlasHalt): Landmark {
  const solids: Solid[] = [];
  for (const [a, b, , , m] of h.daecher) {
    solids.push(...rund(0.13, ...glasstuetzen(a, b).map((s) => [s, m, 2.5] as const)));
    const mitte = (a + b) / 2, s = h.mittig ? 0 : Math.sign(m); // Ausstattung unter dem Dach: Sitze, Schaukasten, Automat, Windschutz
    solids.push(box(mitte - 5.3, mitte - 1.9, m - (s ? 0.28 : 0.45), m + (s ? 0.28 : 0.45), 0.9), box(mitte + 1.4, mitte + 3.3, m - 0.12, m + 0.12, 1.9));
    solids.push(box(mitte + 4.3, mitte + 5.2, Math.min(m, m + (s || 1) * 0.65), Math.max(m, m + (s || 1) * 0.65), 1.85));
  }
  solids.push(...rund(0.13, ...h.leuchten.map(([s, v]) => [s, v, 4] as const)));
  return { model: h.model, file: 'halte', a: [h.at[0] - h.u[0], h.at[1] - h.u[1]], b: [h.at[0] + h.u[0], h.at[1] + h.u[1]], y: h.y, over: [], reach: 380, solids,
    clear: h.steige.flatMap(([a, b, k, r]) => frei(1.6, [a + 1.8, (k + r) / 2], [b - 1.8, (k + r) / 2])).map(([x, z, r]) => [x, z, r, 2] as const) };
}
/** Stützen unter dem Mittelträger eines Glasdachs, höchstens 6 m auseinander. */
export function glasstuetzen(a: number, b: number): number[] { const n = Math.ceil((b - a - 2) / 6); return Array.from({ length: n + 1 }, (_, i) => a + 1 + ((b - a - 2) * i) / n); }
export const HALTESTELLEN: readonly Landmark[] = [...HALTE.map(halt), palme(), rheinaue(), ...GLASHALTE.map(glashalt)];
