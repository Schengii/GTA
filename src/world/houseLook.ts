/*
 * Bauart gewöhnlicher Häuser aus ihrer Lage (rein): dieselben Werte wie `lattice`, `houseSeed` und `houseStyle` im Wand-Shader
 * (`render/materials.ts`). Getrennt von `facade.ts`, weil schon der Startcode sie für Giebel und Mansarddächer braucht.
 */
const f = Math.fround;
/** Ganzzahliger Gitterwert 0..1, bitgleich mit dem Shader. */
export function lattice(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) & 65535) / 65535;
}
export const houseSeed = (x: number, z: number, k = 0) => lattice(Math.floor(f(f(f(x) + k) * 0.5 + 0.01)), Math.floor(f(f(f(z) + k) * 0.5 + 0.01)));
/** 0 Büro, 1 Wohnhaus, 2 Altbau, 3 Klinker. */
export function houseStyle(top: number, seed: number): 0 | 1 | 2 | 3 {
  if (top > 38) return seed < 0.55 ? 0 : seed < 0.8 ? 1 : 3;
  if (top < 14) return seed < 0.45 ? 1 : seed < 0.85 ? 2 : 3;
  return seed < 0.15 ? 0 : seed < 0.45 ? 1 : seed < 0.75 ? 2 : 3;
}
/** Mansarddach: Höhe (m) und Rücksprung der oberen Kante als Anteil der Breite. */
export const MANSARD_H = 3.3, MANSARD_IN = 0.11;
