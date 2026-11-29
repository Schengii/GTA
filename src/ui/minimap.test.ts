import { describe, expect, it } from 'vitest';
import { roadLines } from './minimap';
import { CELL } from '../world/city';
import { ROAD_CENTER } from '../traffic/trafficAI';

describe('Minikarte', () => {
  it('roadLines liefert Straßenmitten im Rastermaß, auch bei negativen Koordinaten', () => {
    const l = roadLines(-200, 200);
    expect(l.length).toBeGreaterThan(4);
    for (const x of l) {
      expect(x).toBeGreaterThanOrEqual(-200);
      expect(x).toBeLessThanOrEqual(200);
      expect((x - ROAD_CENTER) % CELL).toBeCloseTo(0, 6);
    }
    expect(l[1] - l[0]).toBe(CELL);
    expect(roadLines(ROAD_CENTER, ROAD_CENTER)).toEqual([ROAD_CENTER]);
  });
});
