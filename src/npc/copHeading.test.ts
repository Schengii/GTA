import { describe, expect, it } from 'vitest';
import { ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';
import { copHeading } from './police';

describe('Streifenwagen in der Wildnis', () => {
  const road = ROAD_OFFSET + 8 * WILD_ROAD_SPACING; // Nord-Süd-Landstraße weit im Osten
  const z = 2000;
  it('fährt auf der Straße in Richtung Spieler', () => {
    const h = copHeading(road + 1, z, road + 120, z + 500);
    expect(Math.abs(Math.sin(h))).toBeLessThan(0.2);
    expect(Math.cos(h)).toBeGreaterThan(0.9);
    expect(Math.cos(copHeading(road, z, road, z - 500))).toBeLessThan(-0.9);
  });
  it('lenkt abseits zur Straße ein statt quer durchs Gelände', () => {
    const h = copHeading(road + 40, z, road + 200, z + 500); // Straße liegt links (-x)
    expect(Math.sin(h)).toBeLessThan(0);
    expect(Math.cos(h)).toBeGreaterThan(0);
  });
  it('nah am Spieler direkt zu ihm', () => {
    expect(copHeading(road + 30, z, road + 60, z + 20)).toBeCloseTo(Math.atan2(30, 20), 5);
  });
});
