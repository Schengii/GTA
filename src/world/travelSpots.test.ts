import { describe, it, expect } from 'vitest';
import { travelSpots } from './travelSpots';
import { PROPERTIES, propertyPos } from '../gameplay/home';
import { terrainHeight } from './terrain';

describe('Schnellreise-Ziele', () => {
  it('Stadtmitte zuerst, dann die Gruppen am Stück: Stadt, Zuhause, Flug und Militär, Ausflug, Umland', () => {
    const spots = travelSpots(['home', 'loft'], 12, 62);
    expect(spots[0]).toEqual({ name: 'Stadtmitte', group: 'Stadt', x: 12, z: 62, heading: 0 });
    expect(spots.filter((s) => s.group === 'Stadt').map((s) => s.name)).toEqual(['Stadtmitte', 'Hauptbahnhof', 'Hauptbahnhof Gleis 2 (Ringbahn)', 'Ringbahn Ost (Abzweig)', 'Krankenhaus', 'Polizeiwache', 'Waffenladen', 'Autohaus', 'Werkstatt', 'Bank']);
    expect(spots.filter((s) => s.group === 'Zuhause').map((s) => s.name)).toEqual([PROPERTIES.home.name, PROPERTIES.loft.name]);
    expect(spots.find((s) => s.name === PROPERTIES.loft.name)!.x).toBeCloseTo(propertyPos('loft').door.x + 1.2);
    expect(spots.filter((s) => s.group === 'Flug und Militär').map((s) => s.name)).toEqual(['Flughafen', 'Stadtflughafen', 'Militärbasis (Tor)']);
    expect([...new Set(spots.map((s) => s.group))]).toEqual(['Stadt', 'Zuhause', 'Flug und Militär', 'Ausflug', 'Umland']);
    expect(spots.filter((s) => s.group === 'Umland').map((s) => s.name)).toEqual(['Hafen Süd', 'Raststätte', 'Oberbach', 'Lindenhof', 'Campingplatz Flussblick', 'Sägewerk Tann', 'Kieswerk Ost']);
  });
  it('alle Ziele haben gültige Koordinaten, der Strand ist trocken und liegt am Wasser', () => {
    const spots = travelSpots([], 0, 0);
    for (const s of spots) { expect(Number.isFinite(s.x)).toBe(true); expect(Number.isFinite(s.z)).toBe(true); }
    const beach = spots.find((s) => s.name === 'Strand')!;
    expect(terrainHeight(beach.x, beach.z)).toBeGreaterThanOrEqual(-0.2); // trocken
    expect(Array.from({ length: 20 }, (_, i) => terrainHeight(beach.x, beach.z + i * 8)).some((h) => h < -0.5)).toBe(true); // Wasser in Sichtweite
  });
});
