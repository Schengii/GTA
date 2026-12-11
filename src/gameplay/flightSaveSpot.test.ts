import { describe, expect, it } from 'vitest';
import { BASE } from '../world/terrain';
import { flightSaveSpot } from './flightWiring';

describe('Spielstand im Flugzeug', () => {
  it('legt den Spieler außerhalb des Sperrgebiets ab', () => {
    const s = flightSaveSpot((BASE.x0 + BASE.x1) / 2, (BASE.z0 + BASE.z1) / 2);
    expect(s.x).toBeLessThan(BASE.x0 - 6);
  });

  it('lässt die Position anderswo unverändert', () => {
    expect(flightSaveSpot(100, 200)).toEqual({ x: 100, z: 200 });
  });
});
