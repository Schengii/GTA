import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from './dims';
import { distToCity, isCityChunk, terrainHeight } from './terrain';

/** Ursprüngliche (ungecachte) Fassung zum Vergleich. */
function distRef(x: number, z: number): number {
  const cx0 = Math.floor(x / CHUNK_SIZE), cz0 = Math.floor(z / CHUNK_SIZE);
  if (isCityChunk(cx0, cz0)) return 0;
  let best = Infinity;
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
    const cx = cx0 + dx, cz = cz0 + dz;
    if (!isCityChunk(cx, cz)) continue;
    const rx = Math.max(cx * CHUNK_SIZE - x, 0, x - (cx + 1) * CHUNK_SIZE);
    const rz = Math.max(cz * CHUNK_SIZE - z, 0, z - (cz + 1) * CHUNK_SIZE);
    best = Math.min(best, Math.hypot(rx, rz));
  }
  return best === Infinity ? 1e6 : best;
}

describe('Gelände-Cache', () => {
  it('distToCity gleicht der Vollsuche (innen, am Rand, weit draußen)', () => {
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 4000; i++) {
      const x = (rnd() - 0.5) * 12000, z = (rnd() - 0.5) * 12000;
      expect(distToCity(x, z)).toBe(distRef(x, z));
    }
  });
  it('isCityChunk ist stabil (zweiter Aufruf liefert dasselbe)', () => {
    for (let cx = -12; cx <= 12; cx++) for (let cz = -12; cz <= 12; cz++) expect(isCityChunk(cx, cz)).toBe(isCityChunk(cx, cz));
    expect(isCityChunk(0, 0)).toBe(true);
    expect(isCityChunk(40, 40)).toBe(false);
  });
  it('Geländehöhe ist in der Stadt 0 und sonst endlich', () => {
    expect(terrainHeight(10, 10)).toBe(0);
    for (let i = 0; i < 200; i++) expect(Number.isFinite(terrainHeight(2000 + i * 13, -400 + i * 7))).toBe(true);
  });
});
