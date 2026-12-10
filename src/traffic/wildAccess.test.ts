import { TUNNEL_HALF, TUNNEL_X, TUNNEL_Z } from '../world/terrain';
import { describe, expect, it } from 'vitest';
import { isWild, nearestWildRoad, wildRoute, wildSpawnSpot } from './wildAccess';
import { BASE, ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';

const free = () => true;
let n = 0;
const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);

describe('Einsatzfahrten im Umland', () => {
  it('startet auf der Landstraße, wenn eine in Reichweite liegt', () => {
    const x = ROAD_OFFSET + 7 * WILD_ROAD_SPACING + 30, z = 700;
    expect(isWild(x, z)).toBe(true);
    const s = wildSpawnSpot(x, z, [70, 100], free, rnd)!;
    expect(nearestWildRoad(s.x, s.z).d).toBeLessThan(1);
    const d = Math.hypot(s.x - x, s.z - z);
    expect(d).toBeGreaterThan(60);
    expect(d).toBeLessThanOrEqual(101);
  });
  it('bleibt auf der Basis innerhalb der Mauer', () => {
    for (let i = 0; i < 20; i++) {
      const s = wildSpawnSpot(3190, 120, [70, 100], free, rnd)!;
      expect(s.x).toBeGreaterThan(BASE.x0); expect(s.x).toBeLessThan(BASE.x1);
      expect(s.z).toBeGreaterThan(BASE.z0); expect(s.z).toBeLessThan(BASE.z1);
    }
  });
  it('fährt auf der Straße bis auf Höhe des Ziels und biegt dann ins Gelände ab', () => {
    const x = ROAD_OFFSET + 7 * WILD_ROAD_SPACING;
    expect(wildRoute({ x, z: 800 }, x + 40, 700)).toEqual([{ x, z: 700 }, { x: x + 40, z: 700 }]);
    expect(wildRoute({ x: x + 60, z: 800 }, x + 40, 700)).toEqual([{ x: x + 40, z: 700 }]);
  });

  it('am Tunnel startet kein Wagen oben auf dem Berg', () => {
    const outside = (z: number) => Math.abs(z - TUNNEL_Z) > TUNNEL_HALF;
    for (let i = 0; i < 40; i++) {
      const south = wildSpawnSpot(TUNNEL_X, TUNNEL_Z + 135, [70, 100], () => true)!;
      expect(Math.abs(south.x - TUNNEL_X) > 15 || outside(south.z)).toBe(true);
      const inside = wildSpawnSpot(TUNNEL_X, TUNNEL_Z + 20, [70, 100], () => true)!;
      expect(inside.x).toBe(TUNNEL_X);
      expect(outside(inside.z) && inside.z > TUNNEL_Z).toBe(true);
    }
  });
});
