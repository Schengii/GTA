import { describe, it, expect } from 'vitest';
import { hideSpot, type HideEnv } from './hiding';

const base: HideEnv = { x: 0, z: 0, y: 0, inInterior: false, tunnelFloor: () => null, deck: () => false, overpass: () => -1 };
const at = (o: Partial<HideEnv>) => hideSpot({ ...base, ...o });

describe('Verstecke vor der Polizei', () => {
  it('offene Straße ist kein Versteck', () => { expect(at({})).toBeNull(); });
  it('Gebäude, Tunnel, Parkhaus', () => {
    expect(at({ inInterior: true })).toBe('Gebäude');
    expect(at({ tunnelFloor: () => -4, y: -3 })).toBe('Tunnel');
    expect(at({ tunnelFloor: () => -4, y: 20 })).toBeNull(); // über dem Tunnel
    expect(at({ deck: () => true })).toBe('Parkhaus');
  });
  it('unter einer Überführung ja, auf ihr nein', () => {
    expect(at({ overpass: () => 7, y: 0 })).toBe('Brücke');
    expect(at({ overpass: () => 7, y: 7 })).toBeNull(); // oben auf der Fahrbahn
    expect(at({ overpass: () => 7, y: 5 })).toBeNull(); // Rampe
    expect(at({ overpass: () => 1, y: 0 })).toBeNull(); // Auffahrt, zu niedrig
  });
});
