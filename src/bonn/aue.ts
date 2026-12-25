/**
 * Bauten und Denkmäler im Freizeitpark Rheinaue (`scripts/blender/bonn_aue.py` → `aue.bin`): genordete, freistehende Modelle, deren Maß in Metern
 * ab ihrer Mitte läuft (x nach Osten, z nach Süden). `landmarks.ts` hängt sie an die Liste der Wahrzeichen an.
 */
import type { Landmark } from './landmarks.ts';

type Solid = NonNullable<Landmark['solids']>[number];
const box = (x0: number, x1: number, z0: number, z1: number, top: number, base?: number): Solid => ({ top, base, ring: [x0, z0, x1, z0, x1, z1, x0, z1] });
/** Runde Hindernisse mit gleichem Halbmesser: [x, z, Oberkante]. */
const rund = (r: number, ...at: readonly (readonly [number, number, number])[]): Solid[] => at.map(([x, z, top]) => ({ top, ring: Array.from({ length: 7 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 3.5), z + r * Math.sin((i * Math.PI) / 3.5)]).flat() }));
/** Zaun oder Mauer entlang eines Linienzugs [x, z], `d` = halbe Dicke. */
const zug = (top: number, d: number, ...p: readonly (readonly [number, number])[]): Solid[] => p.slice(1).map(([bx, bz], i) => { const [ax, az] = p[i], l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * d, nz = ((bx - ax) / l) * d; return { top, ring: [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz] }; });
/** Kreise entlang eines Linienzugs, in denen nur Zäune und Mauern der Karte entfallen. */
const frei = (r: number, ...p: readonly (readonly [number, number])[]) => p.slice(1).flatMap(([bx, bz], i) => { const [ax, az] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / r)); return Array.from({ length: n + 1 }, (_, k) => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, r, 1] as const); });
/** Genordetes Modell um den Punkt (x, z). */
const at = (x: number, z: number, y: number, model: string, reach: number, more: Partial<Landmark> = {}): Landmark => ({ model, file: 'aue', a: [x - 1, z], b: [x + 1, z], y, over: [], reach, ...more });

/** Japanischer Garten: Bambuszaun mit Tor, Hütte, Teepavillon, Pagode, Laternen und Felsen; zwei Stege über den Teich. */
const garten = (): Partial<Landmark> => {
  const links = [[-37, -26.3], [-28.3, -25.7], [-22.8, -25.5], [-13.6, -24.8], [-11.3, -22.3], [-6.2, -22.1]] as const, rechts = [[-4, -22.1], [-1.4, -22.6], [1.2, -24.3], [20.3, -23], [31.6, -14.5]] as const;
  return {
    solids: [...zug(2.2, 0.08, ...links), ...zug(2.2, 0.08, ...rechts), box(-6.3, -6, -22.1, -21, 2.6), box(-4.2, -3.9, -22.1, -21, 2.6), ...rund(0.4, [-0.6, -25.3, 1.8], [-0.4, -16, 1.9], [25.2, 9.4, 2.6], [10.9, 11.2, 2.6], [38.4, 1.7, 2.8]),
      box(-28.2, -22.6, -25.05, -24.9, 2.8), box(-28.2, -28.1, -25, -23.4, 2.6), box(-22.7, -22.6, -25, -23.4, 2.6), box(-27.9, -26.1, -24.8, -24.3, 0.9), box(-24.9, -22.9, -24.8, -24.3, 0.9), ...rund(0.75, [4.6, 7.1, 5.4]), ...rund(0.6, [1.2, -5.6, 1.4]),
      ...rund(0.12, ...[0, 1, 2, 3, 4, 5].map((k) => [-15.2 + 2.55 * Math.cos(k * 1.0472 + 0.26), 16.6 + 2.55 * Math.sin(k * 1.0472 + 0.26), 3.4] as const)), ...rund(0.85, [-15.2, 16.6, 1.3]), ...rund(0.75, [12, 5.6, 0.7], [15.6, 5, 0.9], [16.4, 7.4, 1.2], [11.9, 8.2, 1.1], [15.7, 9.6, 1.7], [13.4, 9.2, 1.4]),
      ...rund(0.3, [7.7, 6.9, 2.5], [-8.4, 15.6, 3], [-1.8, 8.9, 2], [1, 8.6, 2], [1.3, 11.9, 2.4], [-3.4, 12.9, 2.4], [-0.6, 15.8, 3], [9.2, 17.2, 4])],
    decks: [{ w: 1.45, pts: [-30.9, 0.2, -13.8, -31.9, 0.2, -6.6] }, { w: 1.45, pts: [-29.6, 0.12, -1.7, -32.5, 0.12, 5.8] }],
    clear: [...frei(1.2, ...links), ...frei(1.2, [-6.9, -22.2], [-3.3, -22]), ...frei(1.2, ...rechts), [-31.4, -10.3, 4.4, 1], [-31.1, 2.1, 4.8, 1], [4.6, 7.1, 1], [-0.6, -25.2, 1], [38.4, 1.7, 1], [8.5, 6.5, 1.5], [9.5, 20.5, 1], [16.5, 13.5, 1.5], [17.5, 16.5, 1.5], [-14.5, 16.5, 3], [-22.5, 11.5, 1], [-0.5, -22.5, 1]],
  };
};

/** Umriss [x, z] im eigenen Maß eines gedrehten Teils → Maß des Modells (`steller` in `bonn_denkmal.py`). */
const gedreht = (w: number, k: number, top: number, x0: number, x1: number, z0: number, z1: number): Solid => ({ top, ring: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].flatMap(([a, d]) => [(a * Math.cos(w) + d * Math.sin(w)) * k, (-a * Math.sin(w) + d * Math.cos(w)) * k]) });
const kreis = (n: number, r: number, f = 0): readonly (readonly [number, number])[] => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * Math.PI * 2 + f), r * Math.sin((i / n) * Math.PI * 2 + f)] as const);
/** Hochbeet aus Bildpunkten des Luftbilds (12 je Meter, Mitte 309, 258), wie in `bonn_denkmal.py`. */
const beet = (...p: readonly number[]): Solid => ({ top: 0.95, ring: p.map((v, i) => (v - (i % 2 ? 258 : 309)) / 12) });
/** Bodensonnenuhr: rundes Podest aus Streifen, zum See hin die niedrige Steinbank. */
const uhr = (): Partial<Landmark> => ({ paved: [[0, 0, 5.5]], clear: [[0, 0, 5]], decks: Array.from({ length: 8 }, (_, i) => { const z = -4.55 + i * 1.3, h = Math.sqrt(Math.max(1, 27 - (Math.abs(z) + 0.4) ** 2)); return { w: 1.36, pts: [-h, 0.12, z, h, 0.12, z] }; }),
  solids: zug(0.5, 0.2, ...Array.from({ length: 17 }, (_, i) => { const w = -0.08 + (i / 16) * (Math.PI + 0.16); return [5.22 * Math.cos(w), 5.22 * Math.sin(w)] as const; })) });

export const AUE: readonly Landmark[] = [
  at(-7575, 2140, 11, 'Japanischer-Garten', 190, garten()),
  at(-7735, 1994, 11.42, 'Wappenpfahl', 200, { solids: rund(0.95, [0, 0, 9]), clear: [[0, 0, 3]] }),
  at(-7405.2, 1741.1, 4.84, 'Bismarckturm', 260, { over: [[-7405.2, 1741.1]], solids: [box(-2.2, 2.2, -2.2, 2.2, 12.5), ...rund(0.22, ...[0, 1, 2, 3].flatMap((s) => [0, 1, 2, 3, 4].map((k) => { const u = -5.6 + k * 2.24, c = Math.round(Math.cos((s * Math.PI) / 2)), d = Math.round(Math.sin((s * Math.PI) / 2)); return [u * c + 5.6 * d, -u * d + 5.6 * c, 0.6] as const; })))],
    decks: [{ w: 7.1, pts: [-3.55, 0.3, 0, 3.55, 0.3, 0] }, { w: 6.2, pts: [-3.1, 0.58, 0, 3.1, 0.58, 0] }, { w: 5.4, pts: [-2.7, 0.86, 0, 2.7, 0.86, 0] }], clear: [[0, 0, 7]] }),
  at(-7593, 1678, 4.34, 'Denkmal-Kriegsgefangene', 150, { solids: [box(-1.55, 1.55, -4.62, -3.38, 2.6), box(1.3, 4.7, 2.4, 3.8, 1.4), box(-2.15, -1.85, 5.85, 6.15, 4.1)], clear: [[0, -4, 3], [3, 3, 2], [-2, 6, 2]] }),
  at(-7993, 1512, 5.08, 'Integration-76', 220, { solids: [...rund(0.3, [0, 0, 3.8]), { top: 3.8, base: 0.9, ring: kreis(10, 1.5).flat() }], paved: [[0, 0, 2.5]], clear: [[0, 0, 3]] }),
  at(-7896.6, 1812.4, 8.36, 'FrauenDeFormation', 130, { solids: rund(0.34, ...kreis(27, 5.1, 0.05).map(([x, z]) => [x, z, 1.8] as const)), clear: [[0, 0, 6]] }),
  at(-7674.25, 2041.5, 11.8, 'Blindengarten', 120, { solids: [...rund(1.2, [0, 0.1, 2.2]), ...rund(0.65, [0.95, 0.45, 2], [1.35, -0.25, 1.6], [-0.8, -0.35, 2]), beet(248, 240, 205, 236, 160, 242, 120, 254, 92, 272, 78, 290, 84, 310, 108, 324, 150, 330, 200, 326, 238, 312, 247, 286), beet(368, 268, 402, 276, 442, 294, 480, 326, 506, 360, 510, 384, 490, 402, 455, 397, 420, 381, 382, 349, 344, 308, 360, 290)],
    paved: [[0, 0, 5]], clear: [[0, 0, 5]] }),
  at(-7265, 2352, 19.25, 'Beethoven-Rheinaue', 150, { solids: [gedreht(1.25, 1, 1.9, -1.7, 1.7, -2.7, 0.95), gedreht(1.25, 1, 3.4, -0.7, 0.7, -1.9, -0.4), gedreht(1.25, 1, 1.4, -1, 1, 0.9, 2.1)], clear: [[0, 0, 3.4]] }),
  at(-7048, 1988, 6.87, 'Donatus-Kreuz', 130, { solids: rund(0.4, [0, 0, 3.4]), clear: [[0, 0, 2]] }),
  at(-8117, 1451, 4.69, 'Rettet-den-Wald', 110, { solids: [box(-0.6, 0.6, -0.35, 0.35, 1.7)], clear: [[0, 0, 2]] }),
  at(-7125, 2658, 18.49, 'Findling-Uckermark', 130, { solids: [{ top: 2.3, ring: kreis(9, 1).flatMap(([x, z]) => [x * 1.6, z]) }], clear: [[0, 0, 3]] }),
  at(-7707, 1838, 7.8, 'Mammutbaumscheibe', 130, { solids: [box(-1.4, 1.4, -0.5, 0.5, 3), ...rund(0.22, [-2.4, 2.3, 0.9])], paved: [[0, 0.9, 2.2]], clear: [[0, 0.5, 2.6]] }),
  at(-7518.6, 1845.3, 5, 'Bodensonnenuhr', 130, uhr()),
  at(-7731, 1823, 7.86, 'Semikolonsaeule', 160, { solids: [box(-0.44, 0.44, -0.44, 0.44, 5.7)], clear: [[0, 0, 2]] }),
];
