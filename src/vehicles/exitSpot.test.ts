import { describe, expect, it } from 'vitest';
import { exitSpot } from './exitSpot';

const car = { x: 10, z: 20, heading: 0, width: 2 }; // fährt nach +z, Fahrerseite (links) liegt bei +x

describe('Aussteigen: freier Platz neben dem Wagen', () => {
  it('links neben der Fahrertür, wenn frei', () => {
    const e = exitSpot(car, () => false);
    expect(e).toMatchObject({ x: 12, z: 20, side: 1 });
    expect(e.from.x).toBeCloseTo(10.3, 5);
  });
  it('Hindernis an der Tür: ein Stück vor versetzt', () => {
    const e = exitSpot(car, (x, z) => x > 11 && Math.abs(z - 20) < 1);
    expect(e.side).toBe(1);
    expect(e.z).toBeCloseTo(21.6, 5);
  });
  it('links alles zu: rechts aussteigen', () => {
    const e = exitSpot(car, (x) => x > 11);
    expect(e).toMatchObject({ x: 8, z: 20, side: -1 });
  });
  it('rundum zu: bleibt bei der Fahrertür', () => {
    expect(exitSpot(car, () => true)).toMatchObject({ x: 12, z: 20, side: 1 });
  });
});
