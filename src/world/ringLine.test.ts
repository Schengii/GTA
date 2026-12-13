import { describe, expect, it } from 'vitest';
import { RING_CLEAR, RING_GRADE, ringAt, ringDistance, ringLine } from './ringLine';
import { CHUNK_SIZE } from './dims';
import { generateChunk } from './city';
import { FIELD, distToCity, terrainHeight } from './terrain';

describe('Ringbahn', () => {
  const { pts, length, stations } = ringLine();

  it('läuft rund um die ganze Stadt und bleibt außerhalb', () => {
    let turned = 0, min = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      turned += Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
      min = Math.min(min, distToCity(a.x, a.z));
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(8);
    }
    expect(turned).toBeCloseTo(Math.PI * 2, 2);
    expect(min).toBeGreaterThan(8);
    expect(length).toBeGreaterThan(5000);
  });

  it('liegt überall hoch über dem Gelände und steigt sanft', () => {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      expect(a.y - terrainHeight(a.x, a.z)).toBeGreaterThan(RING_CLEAR - 2);
      expect(Math.abs(b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(RING_GRADE * 1.3);
    }
  });

  it('führt nicht über den Flugplatz im Westen', () => {
    for (const p of pts) expect(p.x > FIELD.x0 && p.x < FIELD.x1 && p.z > FIELD.z0 && p.z < FIELD.z1).toBe(false);
  });

  it('hat vier Haltestellen mit Aufgang neben der Trasse', () => {
    expect(stations.map((s) => s.name)).toHaveLength(4);
    for (const s of stations) { const p = ringAt(s.s); expect(Math.hypot(p.x - s.ex, p.z - s.ez)).toBeLessThan(9); }
  });

  it('räumt in den Chunks die Trasse', () => {
    for (let k = 0; k < pts.length; k += 40) {
      const data = generateChunk(Math.floor(pts[k].x / CHUNK_SIZE), Math.floor(pts[k].z / CHUNK_SIZE));
      for (const t of data.trees) expect(ringDistance(t.x, t.z)).toBeGreaterThan(6);
    }
  });
});
