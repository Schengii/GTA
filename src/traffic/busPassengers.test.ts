import { describe, expect, it } from 'vitest';
import { sideOf, waitSpot, waitersAt } from './busPassengers';

describe('Busfahrgäste', () => {
  const stop = { x: 100, z: 200, dx: 0, dz: 1 };
  it('Wartepunkt liegt rechts der Fahrtrichtung auf dem Gehweg', () => {
    expect(sideOf(stop)).toEqual({ x: -1, z: 0 }); // Fahrt nach +z: rechts ist -x
    const w = waitSpot(stop, 0.5);
    expect(w.x).toBeCloseTo(100 - 5.1, 5);
    expect(w.z).toBeCloseTo(200, 5);
  });
  it('Zahl der Wartenden ist deterministisch zwischen 0 und 2', () => {
    for (let i = 0; i < 50; i++) { const n = waitersAt({ x: i * 37, z: i * 11, dx: 1, dz: 0 }); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(2); expect(waitersAt({ x: i * 37, z: i * 11, dx: 1, dz: 0 })).toBe(n); }
  });
});
