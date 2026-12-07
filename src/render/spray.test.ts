import { describe, expect, it } from 'vitest';
import { SPRAY_MIN_SPEED, sprayEmitters, type SprayCar } from './spray';

const car = (o: Partial<SprayCar> = {}): SprayCar => ({ x: 0, z: 0, heading: 0, speed: 15, wrecked: false, airborne: false, spec: { length: 4.4, width: 1.85 }, ...o });

describe('Gischt', () => {
  it('nur auf nasser Straße und ab Tempo', () => {
    expect(sprayEmitters([car()], 0.1, 0, 0)).toHaveLength(0);
    expect(sprayEmitters([car({ speed: SPRAY_MIN_SPEED - 1 })], 1, 0, 0)).toHaveLength(0);
    expect(sprayEmitters([car()], 1, 0, 0)).toHaveLength(2); // zwei Hinterräder
    expect(sprayEmitters([car({ spec: { length: 2, width: 0.8, kind: 'bike' } })], 1, 0, 0)).toHaveLength(1);
  });

  it('sitzt hinter dem Wagen, mehr bei höherem Tempo, nicht bei Booten, Wracks und fernen Wagen', () => {
    const [a] = sprayEmitters([car({ heading: 0 })], 1, 0, 0);
    expect(a.z).toBeLessThan(-1.5); // Fahrtrichtung +z, Gischt hinten
    const slow = sprayEmitters([car({ speed: 8 })], 1, 0, 0)[0].rate, fast = sprayEmitters([car({ speed: 25 })], 1, 0, 0)[0].rate;
    expect(fast).toBeGreaterThan(slow);
    expect(sprayEmitters([car({ spec: { length: 6, width: 2.4, kind: 'boat' } }), car({ wrecked: true }), car({ x: 500 })], 1, 0, 0)).toHaveLength(0);
  });
});
