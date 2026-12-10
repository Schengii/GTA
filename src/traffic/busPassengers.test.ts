import { describe, expect, it } from 'vitest';
import { sideOf, waitSpot, waitersAt } from './busPassengers';

describe('Bushaltestelle: Gehwegseite und Wartepunkte', () => {
  it('Gehweg liegt rechts der Fahrtrichtung', () => {
    expect(sideOf({ dx: 0, dz: 1 })).toEqual({ x: -1, z: 0 });
    expect(sideOf({ dx: 1, dz: 0 })).toEqual({ x: -0, z: 1 });
  });
  it('Wartepunkte liegen 5,1 m seitlich und höchstens 0,55 m längs vom Halt', () => {
    const stop = { x: 10, z: 20, dx: 0, dz: 1 };
    for (const k of [0, 1]) {
      const p = waitSpot(stop, k);
      expect(Math.abs(p.x - (10 - 5.1))).toBeLessThan(1e-9);
      expect(Math.abs(p.z - 20)).toBeLessThanOrEqual(0.55 + 1e-9);
    }
    expect(waitSpot(stop, 0).z).toBeLessThan(waitSpot(stop, 1).z);
  });
  it('Zahl der Wartenden ist 0 bis 2 und für einen Halt stabil', () => {
    for (let i = 0; i < 50; i++) {
      const s = { x: i * 37, z: i * 91, dx: 1, dz: 0 };
      const n = waitersAt(s);
      expect([0, 1, 2]).toContain(n);
      expect(waitersAt(s)).toBe(n);
    }
  });
});
