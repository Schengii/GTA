import { describe, expect, it } from 'vitest';
import { Vehicle, VEHICLE_SPECS } from './vehicle';

/** Einzelner Pfosten (r 0,25) bei (0, 40); Auto fährt mit Vollgas aus verschiedenen Winkeln darauf zu. */
const pole = { x: 0, z: 40, r: 0.25 };
const world = {
  pushOutCircle: (x: number, z: number, r: number) => {
    const dx = x - pole.x, dz = z - pole.z, min = r + pole.r, d = Math.hypot(dx, dz);
    if (d >= min) return null;
    if (d < 1e-6) return { x: min, z: 0 };
    return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
  },
} as never;

describe('Pfosten', () => {
  it('Auto rutscht an einem Pfosten vorbei, auch fast mittig und aus dem Stand', () => {
    for (const off of [0.02, 0.05, 0.1, 0.2]) {
      const car = new Vehicle(VEHICLE_SPECS.sedan, off, 36, 0);
      for (let i = 0; i < 300; i++) car.update(1 / 30, { throttle: 1, steer: 0, handbrake: false }, world);
      expect(car.z, `Versatz ${off}`).toBeGreaterThan(pole.z + 5);
    }
  });
});
