import { describe, expect, it } from 'vitest';
import { SEA_LEVEL, WILD_ROAD_SPACING, ROAD_OFFSET, biomeAt, distToCity, isCityChunk, roadDistance, terrainHeight, terrainSlope } from './terrain';
import { CHUNK_SIZE } from './dims';

describe('Gelände', () => {
  it('Stadt in der Mitte ist flach und Stadt-Chunk', () => {
    for (let cx = -2; cx <= 1; cx++) for (let cz = -2; cz <= 1; cz++) expect(isCityChunk(cx, cz)).toBe(true);
    expect(terrainHeight(10, 10)).toBe(0);
    expect(biomeAt(10, 10)).toBe('city');
  });
  it('ist deterministisch', () => {
    expect(terrainHeight(5000, -3000)).toBe(terrainHeight(5000, -3000));
  });
  it('Stadtrand: Höhe wächst stetig von 0 (keine Sprünge an Chunkkanten zur Stadt)', () => {
    // Wildnis-Chunk, der an die Stadt grenzt: Höhen an der Stadtkante sind ~0
    let checked = 0;
    for (let cx = -9; cx <= 9; cx++) for (let cz = -9; cz <= 9; cz++) {
      if (isCityChunk(cx, cz)) continue;
      for (const [nx, nz, ex, ez] of [[1, 0, 1, 0.5], [-1, 0, 0, 0.5], [0, 1, 0.5, 1], [0, -1, 0.5, 0]] as const) {
        if (!isCityChunk(cx + nx, cz + nz)) continue;
        for (let k = 0; k <= 8; k++) {
          const px = (cx + (nx === 0 ? k / 8 : ex)) * CHUNK_SIZE - nx * 0.01, pz = (cz + (nz === 0 ? k / 8 : ez)) * CHUNK_SIZE - nz * 0.01;
          expect(Math.abs(terrainHeight(px, pz))).toBeLessThan(0.05);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
  it('Gebiete in festen Richtungen: Süden Meer, Osten Wüste, Westen/Norden Hügel', () => {
    expect(biomeAt(0, 4000)).toBe('sea');
    expect(terrainHeight(0, 4000)).toBeLessThan(SEA_LEVEL - 3);
    expect(biomeAt(4000, 0)).toBe('desert');
    expect(biomeAt(-4000, 0)).toBe('hills');
    expect(biomeAt(0, -4000)).toBe('hills');
    expect(terrainHeight(-4000, 0)).toBeGreaterThan(3);
  });
  it('Landstraßen bleiben befahrbar: Steigung entlang der Mittellinie gering', () => {
    let worst = 0;
    for (const base of [-4000, 4000]) for (let t = 0; t < 600; t += 10) {
      const x = ROAD_OFFSET + 6 * WILD_ROAD_SPACING * 0 + WILD_ROAD_SPACING * 10, z = base + t; // Linie in z-Richtung
      worst = Math.max(worst, Math.abs(terrainHeight(x, z + 10) - terrainHeight(x, z)) / 10);
      expect(roadDistance(x, z)).toBeLessThan(0.001);
    }
    expect(worst).toBeLessThan(0.25);
  });
  it('Hänge bleiben begrenzt', () => {
    let worst = 0;
    for (let i = 0; i < 300; i++) worst = Math.max(worst, terrainSlope(-2500 - i * 17, -1700 + i * 11));
    expect(worst).toBeLessThan(1.2);
  });
  it('distToCity: 0 in der Stadt, wächst nach außen', () => {
    expect(distToCity(0, 0)).toBe(0);
    expect(distToCity(0, 3000)).toBeGreaterThan(distToCity(0, 1700));
    expect(distToCity(0, 1700)).toBeGreaterThan(0);
  });
});
