import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from './dims';
import { inRampZone, LAND_LEN, RAMP_COUNT, RAMP_H, RAMP_LEN, rampAt, rampLift, ramps } from './ramps';
import { isCityChunk, SEA_LEVEL, terrainHeight } from './terrain';

const along = (r: { x: number; z: number; heading: number }, a: number, side = 0) =>
  [r.x + Math.sin(r.heading) * a - Math.cos(r.heading) * side, r.z + Math.cos(r.heading) * a + Math.sin(r.heading) * side] as const;

describe('Stunt-Rampen', () => {
  const list = ramps();

  it(`liegen ${RAMP_COUNT} mal im Umland, mit Abstand zueinander und über dem Meer`, () => {
    expect(list.length).toBe(RAMP_COUNT + 8); // dazu acht in Bonn (`bonn/treiben.test.ts`)
    list.forEach((r, i) => {
      expect(r.id).toBe(i);
      expect(isCityChunk(Math.floor(r.x / CHUNK_SIZE), Math.floor(r.z / CHUNK_SIZE))).toBe(false);
      expect(r.base).toBeGreaterThan(SEA_LEVEL + 1);
      for (const o of list) if (o !== r) expect(Math.hypot(o.x - r.x, o.z - r.z)).toBeGreaterThanOrEqual(160);
    });
  });

  it('steigen vom Anfang zum Absprung auf RAMP_H an', () => {
    for (const r of list) {
      expect(rampLift(...along(r, -RAMP_LEN / 2 + 0.01))).toBeLessThan(0.05);
      expect(rampLift(...along(r, 0))).toBeCloseTo(RAMP_H / 2, 1);
      expect(rampLift(...along(r, RAMP_LEN / 2 - 0.01))).toBeGreaterThan(RAMP_H - 0.05);
      expect(rampLift(...along(r, RAMP_LEN / 2 + 0.5))).toBe(0); // hinter der Kante: Abbruch
      expect(rampAt(...along(r, 0, 5))).toBeNull(); // daneben
    }
  });

  it('Landezone ist frei gehalten und liegt nicht im Wasser', () => {
    for (const r of list) for (let a = RAMP_LEN / 2; a < RAMP_LEN / 2 + LAND_LEN; a += 10) {
      const [x, z] = along(r, a);
      expect(inRampZone(x, z)).toBe(true);
      expect(terrainHeight(x, z)).toBeGreaterThan(SEA_LEVEL + 0.5);
    }
    expect(inRampZone(0, 0)).toBe(false);
  });
});
