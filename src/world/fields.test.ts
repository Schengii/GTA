import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { FIELD_ROAD_GAP, fieldAt } from './fields';
import { GRASS_CELL, tuftsAt } from './grassField';
import { SEA_LEVEL, biomeWeights, highwayDist, roadDistance, terrainHeight } from './terrain';

describe('Äcker und Gras', () => {
  it('Äcker halten Abstand zu Landstraßen und kommen in allen Arten vor', () => {
    const crops = new Map<string, number>();
    let n = 0;
    for (let x = -4000; x < -1400; x += 23) for (let z = -2500; z < 2500; z += 29) {
      n++;
      const f = fieldAt(x, z);
      if (!f) continue;
      crops.set(f.crop, (crops.get(f.crop) ?? 0) + 1);
      expect(roadDistance(x, z)).toBeGreaterThanOrEqual(FIELD_ROAD_GAP);
      expect(highwayDist(x, z)).toBeGreaterThan(20);
    }
    const share = [...crops.values()].reduce((a, b) => a + b, 0) / n;
    expect(crops.size).toBe(5);
    expect(share).toBeGreaterThan(0.15); expect(share).toBeLessThan(0.5);
  });

  it('auf Äckern stehen keine Bäume und keine Felsen der Streuung', () => {
    for (let cx = -10; cx < -6; cx++) for (let cz = -3; cz < 3; cz++) {
      const d = generateChunk(cx, cz);
      for (const t of d.trees) if (biomeWeights(t.x, t.z).hills > 0.6 && (fieldAt(t.x, t.z)?.edge ?? 0) > 3) expect(d.buildings.some((b) => Math.hypot(b.x - t.x, b.z - t.z) < 60)).toBe(true);
      for (const p of d.props) if (p.shape === 'rock' && biomeWeights(p.x, p.z).hills > 0.6) expect(fieldAt(p.x, p.z)).toBeNull();
      for (const p of d.props) expect(Math.min(p.w, p.h, p.d)).toBeGreaterThan(0);
    }
  });

  it('Gras wächst nicht auf der Fahrbahn, nicht im Wasser und nicht in der Stadt', () => {
    let count = 0;
    for (let i = -400; i < -300; i += 3) for (let j = -60; j < 60; j += 2) {
      const t = tuftsAt(i, j);
      for (let k = 0; k < t.length; k += 8) {
        count++;
        expect(roadDistance(t[k], t[k + 2])).toBeGreaterThan(5.5);
        expect(terrainHeight(t[k], t[k + 2])).toBeGreaterThan(SEA_LEVEL + 1);
      }
      expect(tuftsAt(i, j)).toEqual(t);
    }
    expect(count).toBeGreaterThan(500);
    expect(tuftsAt(Math.floor(CHUNK_SIZE / 2 / GRASS_CELL), 3)).toEqual([]);
  });
});
