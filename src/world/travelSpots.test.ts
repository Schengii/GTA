import { describe, it, expect } from 'vitest';
import { travelSpots } from './travelSpots';
import { PROPERTIES, propertyPos } from '../gameplay/home';
import { terrainHeight } from './terrain';

describe('Schnellreise-Ziele', () => {
  it('Stadtmitte zuerst, eigene Immobilien danach, feste Orte am Ende', () => {
    const spots = travelSpots(['home', 'loft'], 12, 62);
    expect(spots[0]).toEqual({ name: 'Stadtmitte', x: 12, z: 62, heading: 0 });
    expect(spots[1].name).toBe(PROPERTIES.home.name);
    expect(spots[2].name).toBe(PROPERTIES.loft.name);
    expect(spots[2].x).toBeCloseTo(propertyPos('loft').door.x + 1.8);
    expect(spots.slice(3).map((s) => s.name)).toEqual(['Strand', 'Pier', 'Wüste', 'Hügelland', 'Brücke über den Fluss', 'Tunnel']);
  });
  it('alle Ziele haben gültige Koordinaten, 40 m hinter dem Strand beginnt das Wasser', () => {
    const spots = travelSpots([], 0, 0);
    for (const s of spots) { expect(Number.isFinite(s.x)).toBe(true); expect(Number.isFinite(s.z)).toBe(true); }
    const beach = spots.find((s) => s.name === 'Strand')!;
    expect(terrainHeight(beach.x - 12, beach.z + 40)).toBeLessThan(0.2);
  });
});
