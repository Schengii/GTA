import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CountryTraffic } from './countryTraffic';
import { ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';
import type { Vehicle } from '../vehicles/vehicle';

describe('CountryTraffic', () => {
  it('spawnt nur in der Wildnis und bleibt auf der Landstraße', () => {
    const vehicles: Vehicle[] = [];
    const ct = new CountryTraffic(new THREE.Scene(), vehicles, 4);
    // Stadt: kein Spawn
    for (let i = 0; i < 20; i++) ct.update(0.5, 0, 0, null, []);
    expect(ct.count).toBe(0);
    // Wüste im Osten, mitten auf einer Landstraße
    const px = 2400, pz = ROAD_OFFSET + 2 * WILD_ROAD_SPACING; // weit genug von der Autobahn
    for (let i = 0; i < 60; i++) ct.update(0.5, px, pz, null, []);
    expect(ct.count).toBeGreaterThan(0);
    const start = vehicles.map((v) => ({ v, x: v.x, z: v.z }));
    for (let i = 0; i < 100; i++) ct.update(0.05, px, pz, null, []);
    for (const s of start) {
      if (!vehicles.includes(s.v)) continue;
      const moved = Math.hypot(s.v.x - s.x, s.v.z - s.z);
      expect(moved).toBeGreaterThan(10);
      const dx = ((s.v.x - ROAD_OFFSET) % WILD_ROAD_SPACING + WILD_ROAD_SPACING) % WILD_ROAD_SPACING;
      const dz = ((s.v.z - ROAD_OFFSET) % WILD_ROAD_SPACING + WILD_ROAD_SPACING) % WILD_ROAD_SPACING;
      const off = Math.min(dx, WILD_ROAD_SPACING - dx, dz, WILD_ROAD_SPACING - dz);
      expect(off).toBeLessThan(6);
    }
  });
});
