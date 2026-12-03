import { describe, expect, it } from 'vitest';
import { CITY_NAME, districtAt, streetAt, streetName } from './names';
import { isMainLine } from './network';
import { CELL } from './city';
import { ROAD_CENTER } from '../traffic/trafficAI';

describe('Namen', () => {
  it('Straßennamen sind deterministisch und je Achse nahe beieinander eindeutig', () => {
    for (const axis of ['x', 'z'] as const) {
      const main = new Set<string>(), side = new Set<string>();
      for (let l = -30; l < 30; l++) { expect(streetName(axis, l)).toBe(streetName(axis, l)); (isMainLine(l) ? main : side).add(streetName(axis, l)); }
      expect(main.size).toBe(20);
      expect(side.size).toBe(40);
    }
  });
  it('kein Straßenname kommt waagerecht und senkrecht vor', () => {
    const xs = new Set<string>(), zs = new Set<string>();
    for (let l = -200; l < 200; l++) { xs.add(streetName('x', l)); zs.add(streetName('z', l)); }
    expect([...xs].filter((n) => zs.has(n))).toEqual([]);
  });
  it('streetAt liefert den Namen der Straße, auf der man steht', () => {
    expect(streetAt(ROAD_CENTER + 2 * CELL, 5 * CELL + 10)).toBe(streetName('z', 2));
    expect(streetAt(3 * CELL + 10, ROAD_CENTER - CELL)).toBe(streetName('x', -1));
  });
  it('Bezirke: Zentrum um den Ursprung, außen andere', () => {
    expect(districtAt(10, 10)).toBe('Zentrum');
    const set = new Set<string>();
    for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) set.add(districtAt(i * CELL * 5, j * CELL * 5));
    expect(set.size).toBeGreaterThanOrEqual(5);
    expect(CITY_NAME.length).toBeGreaterThan(0);
  });
});
