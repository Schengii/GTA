/**
 * Bauten und Denkmäler im Freizeitpark Rheinaue (`scripts/blender/bonn_aue.py` → `aue.bin`): genordete, freistehende Modelle, deren Maß in Metern
 * ab ihrer Mitte läuft (x nach Osten, z nach Süden). `landmarks.ts` hängt sie an die Liste der Wahrzeichen an.
 */
import type { Landmark } from './landmarks.ts';

export type Solid = NonNullable<Landmark['solids']>[number];
export const box = (x0: number, x1: number, z0: number, z1: number, top: number, base?: number): Solid => ({ top, base, ring: [x0, z0, x1, z0, x1, z1, x0, z1] });
/** Runde Hindernisse mit gleichem Halbmesser: [x, z, Oberkante]. */
export const rund = (r: number, ...at: readonly (readonly [number, number, number])[]): Solid[] => at.map(([x, z, top]) => ({ top, ring: Array.from({ length: 7 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 3.5), z + r * Math.sin((i * Math.PI) / 3.5)]).flat() }));
/** Zaun oder Mauer entlang eines Linienzugs [x, z], `d` = halbe Dicke. */
export const zug = (top: number, d: number, ...p: readonly (readonly [number, number])[]): Solid[] => p.slice(1).map(([bx, bz], i) => { const [ax, az] = p[i], l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * d, nz = ((bx - ax) / l) * d; return { top, ring: [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz] }; });
/** Kreise entlang eines Linienzugs, in denen nur Zäune und Mauern der Karte entfallen. */
export const frei = (r: number, ...p: readonly (readonly [number, number])[]) => p.slice(1).flatMap(([bx, bz], i) => { const [ax, az] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / r)); return Array.from({ length: n + 1 }, (_, k) => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, r, 1] as const); });
/** Genordetes Modell um den Punkt (x, z). */
export const at = (x: number, z: number, y: number, model: string, reach: number, more: Partial<Landmark> = {}): Landmark => ({ model, file: 'aue', a: [x - 1, z], b: [x + 1, z], y, over: [], reach, ...more });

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

type Punkt = readonly [number, number];
/** Linienzug um `o` zur Seite versetzt, Ecken auf Gehrung (wie `versetzt` in `bonn_park.py`). */
const versetzt = (p: readonly Punkt[], o: number): Punkt[] => p.map(([x, z], i) => {
  const n = [i - 1, i].filter((k) => k >= 0 && k + 1 < p.length).map((k) => { const dx = p[k + 1][0] - p[k][0], dz = p[k + 1][1] - p[k][1], l = Math.hypot(dx, dz); return [-dz / l, dx / l]; }), sx = n.reduce((s, v) => s + v[0], 0), sz = n.reduce((s, v) => s + v[1], 0), l = Math.hypot(sx, sz), k = o / Math.max(0.6, Math.abs((sx * n[0][0] + sz * n[0][1]) / l)); return [x + (sx / l) * k, z + (sz / l) * k];
});
const dicht = (p: readonly Punkt[], s: number): Punkt[] => p.flatMap((b, i): Punkt[] => { if (!i) return [b]; const a = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / s)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n] as const); });
/** Kaskade: Balustrade auf der Mauerkrone, Mauer davor, Trittplatten im Becken, Achteckbeete und Sitzmauer auf der Terrasse. */
const kaskade = (): Partial<Landmark> => {
  const mauer: Punkt[] = [[36.2, -8.7], [26.8, -3.8], [26.1, -3.5], [23.9, -5.5], [20.3, -6.2], [16, -4.7], [11.4, -3.9], [6.7, -3.5], [5.3, -1.9], [3.5, -0.7], [1.2, 0], [-1, -0.1], [-2.8, -0.8], [-4.5, -1.8], [-6, -3], [-7.3, -5], [-19.6, -10.1], [-23.5, -10.1], [-25.2, -8.8], [-33.9, -15.3]], sitz: Punkt[] = [[-15.9, 9.4], [-12.6, 7.9], [-12, 10.2], [-9.6, 9.3], [-6.7, 8.7], [-1.9, 8.6], [2.7, 9.4], [5.4, 10.3], [8.4, 12], [9.3, 10.2], [11.9, 12.1]];
  return { solids: [...zug(1.1, 0.28, ...mauer.slice(2, 18)), ...zug(-2.4, 0.25, ...mauer.slice(0, 3)), ...zug(-2.4, 0.25, ...mauer.slice(17)), ...zug(0.75, 0.22, ...sitz), ...rund(2.15, [-5.5, 3.9, 0.4], [4.5, 4.9, 0.4])], decks: [{ w: 6.2, pts: [-5.9, -5.36, -7.2, 5.8, -5.36, -7.2] }],
    clear: [[0, -0.5, 4], ...frei(1.6, ...mauer), ...frei(1.2, ...sitz)], paved: [[-3, 3, 7], [7, 3, 6]] };
};
/** Freilichtbühne: jede Sitzreihe ist eine begehbare Stufe, dazu die Hecke auf der Krone. */
const buehne = (): Partial<Landmark> => {
  const innen: Punkt[] = [[-25.7, -8.5], [-24.9, -2.7], [-22.9, 2.8], [-19.9, 7.9], [-17.5, 10.6], [-14.7, 12.8], [-11.9, 14.4], [-9, 15.9], [-5.4, 17.1], [-1.8, 17.8], [1.8, 17.8], [5.4, 17.5], [8.8, 16.8], [11.9, 15.8], [15.2, 14], [21.4, 8.8], [24.5, 4.4], [26.7, -0.9], [28, -4.7]];
  const aussen: Punkt[] = [[28.9, -2.3], [28.8, 1.1], [27.8, 5.3], [26, 9.6], [24.3, 12.9], [21.9, 16.4], [19.7, 19.1], [17.7, 20.8], [15.1, 21.9], [10.7, 23.7], [6, 24.8], [1.3, 25], [-4.7, 24.6], [-8.9, 23.7], [-12.6, 22.1], [-16.4, 20.1], [-19.5, 18], [-21.4, 16.4], [-23, 14.9], [-23.9, 13.1], [-25, 10.5], [-26.1, 7.6], [-26.8, 4.3], [-27.2, 1.8], [-27.6, -1.7], [-27.7, -6.5]], ring = [...innen, ...aussen];
  const drin = ([x, z]: Punkt) => ring.reduce((o, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !o : o; }, false), decks: { w: number; pts: number[] }[] = [];
  for (let k = 0; k < 9; k++) { let pts: number[] = []; const flush = () => { if (pts.length > 3) decks.push({ w: 0.86, pts }); pts = []; }; for (const q of versetzt(dicht(innen, 2.3), k * 0.82 + 0.41)) if (drin(q)) pts.push(q[0], 0.1 + (k + 1) * 0.44, q[1]); else flush(); flush(); }
  return { decks, clear: [[15, 18.2, 4], [-20, 13.3, 4]], solids: zug(6, 0.4, ...versetzt(dicht(innen, 2.3), 8.88).filter(([x]) => x > -17 && x < 14.5)) };
};

/** Tische der Terrasse und Schirme mit Tisch, wie in `bonn_gast.py`. */
const TISCHE: readonly Punkt[] = [[14.2, 10.9], [12.8, 13.6], [17, 12.7], [20.1, 14.1], [21.9, 19.6], [2.1, 18.9], [2.4, 21.6], [7.6, 17.2], [17.7, 23.2], [9, 23.4], [16, 8.5], [21.5, 11.6], [14.4, 21.1], [15.7, 15.9], [18.9, 16.8], [17.3, 19], [20, 22.2], [24, 17], [10.4, 20.6], [5.5, 18.6], [12.1, 23.4], [15, 25.2], [4.6, 24.2]];
/** Ecke k eines Achtecks mit Eckradius r (Parkrestaurant, um 10,4° gedreht). */
const eck = (r: number, k: number): Punkt => { const w = 0.1815 + (k * Math.PI) / 4; return [r * Math.cos(w), r * Math.sin(w)]; };
/** Parkrestaurant: Glaswand im Achteck, davor die Stützen; unter dem weiten Dach kann man rundum gehen. */
const gasthaus = (): Partial<Landmark> => ({
  over: [[-7265.4, 2385.6]], open: true, clear: [[0, 0, 16], [27.8, 15, 3]],
  solids: [{ top: 6.5, ring: Array.from({ length: 8 }, (_, k) => eck(12.65, k)).flat() }, { top: 10, ring: Array.from({ length: 8 }, (_, k) => eck(7, k)).flat() },
    ...rund(0.16, ...Array.from({ length: 32 }, (_, i) => { const k = i >> 2, u = [-3.45, -1.15, 1.15, 3.45][i & 3], w = 0.1815 + ((k + 0.5) * Math.PI) / 4, a = 12.07; return [a * Math.cos(w) - u * Math.sin(w), a * Math.sin(w) + u * Math.cos(w), 4] as const; })),
    ...rund(1.6, [12.6, 18.1, 1.1]), ...rund(0.5, ...TISCHE.map(([x, z]) => [x, z, 0.75] as const)), ...rund(0.3, [13.9, 6.6, 1.9], [6.6, 13.6, 1.9], [-1.2, 14.6, 1.9], [14.4, -5.6, 1.9], [15, -1.4, 1.9], [10.2, -10.4, 1.9]), ...rund(0.09, [22.8, 13.2, 2.9], [10.4, 25.6, 2.9], [6.6, 20.9, 2.9], [19, 20.4, 2.9]),
    ...zug(0.9, 0.05, [25.4, 17.4], [21.6, 22.2], [16.2, 27]), ...zug(0.75, 0.05, [28, -11.2], [25.9, -9], [25, -5.6], [25.3, -1.2], [27.6, 2.3], [31, 4.7]), ...rund(1.4, [27.6, 15.6, 1.4], [29.4, 14.4, 1.2], [3.6, 27.6, 1.8], [5.4, 29.4, 1.6], [6.6, 27.6, 1.4])],
});
/** Schirme des Biergartens (Maß des Restaurants) mit je zwei Garnituren. */
const SCHIRME = [[5.2, 43.9], [10.9, 42.9], [16.8, 43.8], [8, 47.9], [18.6, 48.6], [9, 52.6], [14, 51], [13, 59], [18, 57.6]] as const;
/** Garnituren im Biergarten [x, z, Drehung] in Weltmaßen, für die Gäste (`alltag.ts`). */
export const AUE_TISCHE: readonly (readonly [number, number, number])[] = [...SCHIRME.flatMap(([x, z]) => [1, -1].map((e) => [-7254 + x - 11.4 + 0.273 * e, 2432 + z - 46.4 + 1.22 * e, 0.22] as const)), [-7254 + 10.5, 2432 - 6.4, 0.75], [-7254 - 1.6, 2432 - 11.7, 0.1]];
/** Biergarten: Hütten, Schirmfüße mit je zwei Garnituren, Zelte. Standorte wie in `bonn_gast.py` (Maß des Restaurants, um den Abstand der beiden Modelle versetzt). */
const biergarten = (): Partial<Landmark> => {
  const hier = ([x, z]: Punkt): Punkt => [x - 11.4, z - 46.4], garnitur = (x: number, z: number, w: number, l = 1.1): Solid => ({ top: 0.76, ring: [[-l, -0.7], [l, -0.7], [l, 0.7], [-l, 0.7]].flatMap(([u, v]) => [x + u * Math.cos(w) + v * Math.sin(w), z - u * Math.sin(w) + v * Math.cos(w)]) });
  return { clear: [[10.4, -6.4, 2.6], [-1.6, -11.7, 2]], solids: [
    ...SCHIRME.map(hier).flatMap(([x, z]) => [garnitur(x + 0.273, z + 1.22, 0.22), garnitur(x - 0.273, z - 1.22, 0.22), ...rund(0.3, [x, z, 2.5])]),
    box(-14, -10, -10, -6, 2.9), box(-15, -9.8, -3.3, 4.5, 3), garnitur(10.5, -6.4, 0.75), garnitur(-1.6, -11.7, 0.1), ...rund(0.36, [-8.1, -12, 1], [13.1, -3.9, 1], [14.1, 5.1, 1])] };
};

/** Rosenbrunnen: Beckenrand, zehn Heckenringe, Kugelbäume (stehen an der Stelle der Bäume aus dem Kataster). */
const rosenbrunnen = (): Partial<Landmark> => {
  const baum: readonly Punkt[] = [[-12.5, 19.9], [-21.9, 19.7], [-21.5, 10.6], [-21.1, 2.3], [-17.5, -5.3], [-11.9, -12.4], [-4.1, -17.2], [4.8, -20.1], [17, 4.2], [11.8, 11.2], [-3.5, 20.3], [20.1, -4.2], [4.8, 16.8]];
  return { clear: baum.map(([x, z]) => [x, z, 0.8] as const), solids: [...zug(0.5, 0.25, ...Array.from({ length: 21 }, (_, i): Punkt => [0.3 + 8.36 * Math.cos((i * Math.PI) / 10), -1 + 8.36 * Math.sin((i * Math.PI) / 10)])),
    ...rund(1.55, ...([[-20.1, 6.8], [-17.9, -1.5], [-13.3, -8.5], [-6.9, -14.1], [0.9, -17.7], [17.4, -0.7], [13.5, 7.3], [7.6, 13], [0.2, 17.5], [-8.3, 19]] as const).map(([x, z]) => [x, z, 0.6] as const)), ...rund(0.17, ...baum.map(([x, z]) => [x, z, 5] as const)), ...rund(1.5, [-21.9, 19.7, 0.5])] };
};
/** Rosenbeete: Durch die Reihen kommt man, die Hecken halten auf. `d`: Maß des Brunnens → Maß des Modells. */
const rosenbeete = (d: Punkt, ...hecken: readonly (readonly Punkt[])[]): Partial<Landmark> => ({ solids: hecken.flatMap((h) => zug(0.8, 0.45, ...h.map(([x, z]): Punkt => [x + d[0], z + d[1]]))) });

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
  at(-7493, 2011, 10.2, 'Kaskade', 220, kaskade()),
  at(-7496.2, 2039, 10.69, 'Loeffelwald', 190, { solids: rund(0.12, ...([[-4.8, 25], [-2.9, 26], [-0.8, 25.3], [-4.9, 27.1], [-3.2, 28.1], [-5.1, 28.8], [-1.4, 29.1], [-3.4, 30], [-5.4, 30.9], [-1.5, 31.1]] as const).map(([x, z]) => [x + 3.2, z - 28, 3.2] as const)), paved: [[0, 0, 4.2]], clear: [[0, 0, 4]] }),
  at(-7528, 2062, 10.9, 'Graeberstrasse', 130, { solids: rund(0.42, [-0.6, 11.9, 2.2], [6.1, 11.8, 2], [-0.6, 6, 2.6], [-0.9, -0.7, 2.5], [3, -4.3, 2.6], [-1.3, -6, 1.5], [1.9, -8.2, 2.5], [-1.8, -10.2, 2.5], [1.7, -11.7, 1.5], [-2.4, -14.3, 2.6], [2.7, 18.2, 2.7]), clear: [[-0.6, 11.9, 1.2], [6.1, 11.8, 1.2], [-0.6, 6, 1.2], [-0.9, -0.7, 1.2], [3, -4.3, 1.2], [-1.3, -6, 1.2], [1.9, -8.2, 1.2], [-1.8, -10.2, 1.2], [1.7, -11.7, 1.4], [-2.4, -14.3, 1.2], [2.7, 18.2, 1.4], [-0.4, -11.8, 1]] }),
  at(-7581.3, 2073.7, 6.9, 'Freilichtbuehne', 200, buehne()),
  at(-7265.4, 2385.6, 18.9, 'Parkrestaurant', 420, gasthaus()),
  at(-7254, 2432, 18.2, 'Biergarten', 170, biergarten()),
  at(-7082, 2617, 16.4, 'Rosenbrunnen', 200, rosenbrunnen()),
  // Bootsverleih: Stege, Hütte und Haltepfähle; y 0 = Wasserspiegel
  at(-7650, 1905, 4.54, 'Bootsverleih', 220, { over: [[-7667.4, 1913.2]], open: true, decks: [{ w: 1.2, pts: [-22.8, 0.45, -12.5, -17.9, 0.42, -20] }, { w: 1, pts: [-20.5, 0.42, -22.1, -14.9, 0.42, -18.3] }, { w: 0.7, pts: [-22.9, 0.42, -17.7, -17.7, 0.42, -14.4] }, { w: 1.2, pts: [-1.6, 0.45, 24.55, 8.6, 0.42, 23.8] }, { w: 0.8, pts: [3.7, 0.42, 21, 4.2, 0.42, 26.9] }, { w: 0.8, pts: [8.3, 0.42, 20.8, 8.8, 0.42, 26.7] }],
    solids: [{ top: 3.8, ring: [-18.1, 3.9, -14.9, 4.8, -13.4, 7.6, -14.3, 10.5, -16.6, 12.2, -19.5, 11.7, -21.4, 9, -20.8, 5.7] }, ...zug(0.95, 0.2, [-11.4, 14.2], [-9.9, 13.8]), ...zug(0.95, 0.2, [-10.9, 16.9], [-9.1, 16.4])] }),
  at(-7122, 2587, 16.9, 'Rosenbeete-West', 170, rosenbeete([40, 30], [[-43.2, -59.3], [-41.4, -52], [-42.6, -43.5], [-44.7, -34], [-45.2, -25.5], [-44.5, -17.3], [-42.7, -9.8], [-41.5, -4]], [[-38.8, -57.8], [-35.5, -50.5], [-33.3, -42.5], [-33.1, -32.5], [-35, -24.7], [-36.4, -15.3], [-35.7, -7.5], [-35, -2.5]])),
  at(-7056, 2661, 16.8, 'Rosenbeete-Sued', 170, rosenbeete([-26, -44], [[1, 42.5], [9, 45.3], [16.5, 47], [26.5, 48.1], [36.3, 47.1], [45, 45.5], [53, 48]], [[-1.5, 34.8], [5.3, 37.2], [14.9, 38.5], [21, 38.2], [28, 36.7], [37, 36.6], [45.5, 38.7], [50, 41.6]])),
  // Bad Godesberg: Magnetschwebebahn vor dem Technikmuseum, Hochkreuz auf dem Mittelstreifen der Bundesstraße
  { model: 'Transrapid-06', file: 'godesberg', a: [-6588.94, 3730.11], b: [-6586.06, 3728.29], y: 14.7, over: [], reach: 300, solids: [box(-13.6, 13.5, -1.8, 1.8, 6, 1.4), box(-11.6, -9.4, -1, 1, 1.4), box(6.1, 8.3, -1, 1, 1.4)], clear: [[-10.5, 0, 2.5], [-3, 0, 2.5], [4, 0, 2.5], [10, 0, 2.5]] },
  at(-7272.3, 3929.2, 15.2, 'Hochkreuz', 300, { file: 'godesberg', solids: rund(1.6, [0, 0, 11]), clear: [[0, 0, 3]] }),
];
