import { describe, expect, it } from 'vitest';
import { diagonale, meshHeight } from './region';

const N = 64, B = N + 1;
/** Böschung schräg durch das Raster: `f(i, j)` = Höhe je Punkt. */
const feld = (f: (i: number, j: number) => number) => Float32Array.from({ length: B * B }, (_, k) => f(k % B, Math.floor(k / B)));

describe('Bonn: Teilung der Bodenfelder', () => {
  it('eine Stützmauer schräg durch das Raster ergibt einen glatten Hang ohne Zacken, in beiden Richtungen', () => {
    for (const vz of [1, -1]) {
      const h = feld((i, j) => (i + vz * (j - 32) > 32 ? 4 : 0)); let a = Infinity, b = -Infinity;
      for (let t = 0; t < 8; t += 0.1) { const y = meshHeight(h, 32.5 - vz * t, 32 + t); a = Math.min(a, y); b = Math.max(b, y); } // am Hang entlang
      expect(b - a).toBeLessThan(0.01);
    }
  });
  it('ebene Fahrbahnen behalten die alte Teilung, und an den Feldrändern gibt es keinen Sprung', () => {
    expect(diagonale(feld((i, j) => i * 0.1 + j * 0.05), 0)).toBe(false);
    const h = feld((i, j) => Math.sin(i * 12.9898 + j * 78.233) * 3);
    for (let i = 1; i < 60; i++) for (const v of [0.2, 0.7]) { expect(Math.abs(meshHeight(h, i - 1e-5, i + v) - meshHeight(h, i + 1e-5, i + v))).toBeLessThan(1e-3); expect(Math.abs(meshHeight(h, i + v, i - 1e-5) - meshHeight(h, i + v, i + 1e-5))).toBeLessThan(1e-3); }
  });
});
