/**
 * Haltestellen der Stadtbahn an der B9 (`scripts/blender/bonn_halte.py` → `halte.bin`): Ollenhauerstraße, Olof-Palme-Allee, Max-Löbner-Straße, Hochkreuz.
 * Maße aus dem amtlichen Luftbild und dem Oberflächenmodell. x läuft entlang der Gleise nach Südosten, z quer dazu nach Südwesten, y = 0 ist die Schienenoberkante bei x = 0.
 * Bei dreien liegen zwei Seitenbahnsteige zwischen Mauern, darüber steht eine Tonne aus Stahl und Glas; der Kachelbau legt die Steige mit ihren Rampen an (`STEIGE` in
 * `scripts/bonn/korrektur.mjs`). An der Olof-Palme-Allee liegt ein Mittelbahnsteig auf der Brücke über die A 562, den ganz das Modell mitbringt.
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, box, frei, rund } from './aue.ts';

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
export const HALTESTELLEN: readonly Landmark[] = [...HALTE.map(halt), palme()];
