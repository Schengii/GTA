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

export const AUE: readonly Landmark[] = [
  at(-7575, 2140, 11, 'Japanischer-Garten', 190, garten()),
];
