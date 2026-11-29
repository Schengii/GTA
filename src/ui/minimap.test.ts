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

import { BIGMAP_RANGE, toMap, zoomRange } from './minimap';
describe('Große Karte', () => {
  it('Zoom bleibt im erlaubten Bereich und ist umkehrbar nahe der Mitte', () => {
    let r = BIGMAP_RANGE.start;
    for (let i = 0; i < 20; i++) r = zoomRange(r, 1);
    expect(r).toBe(BIGMAP_RANGE.max);
    for (let i = 0; i < 20; i++) r = zoomRange(r, -1);
    expect(r).toBe(BIGMAP_RANGE.min);
    expect(zoomRange(700, 1)).toBeGreaterThan(700);
    expect(zoomRange(700, -1)).toBeLessThan(700);
  });
  it('toMap: Spieler liegt in der Mitte, Norden (kleineres z) liegt oben, Osten rechts', () => {
    const m = toMap(100, 200, 100, 200, 600, 500);
    expect(m).toEqual({ x: 300, y: 300 });
    const north = toMap(100, 100, 100, 200, 600, 500);
    expect(north.y).toBeLessThan(300);
    const east = toMap(200, 200, 100, 200, 600, 500);
    expect(east.x).toBeGreaterThan(300);
    expect(toMap(100, 200 - 500, 100, 200, 600, 500).y).toBeCloseTo(0);
  });
});
