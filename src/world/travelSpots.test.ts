import { describe, it, expect } from 'vitest';
import { DOOR_DIST, travelSpots } from './travelSpots';
import { PROPERTIES, PROPERTY_IDS, propertyPos } from '../gameplay/home';
import { generateChunk, groundHeight } from './city';
import { CHUNK_SIZE } from './dims';
import { SEA_LEVEL, terrainHeight } from './terrain';

const GROUPS = ['Stadt', 'Verkehr', 'Ämter und Wachen', 'Läden und Freizeit', 'Zuhause', 'Ausflug'];

describe('Schnellreise-Ziele', () => {
  const spots = travelSpots(['home', 'loft'], 63.6, 72), names = (group: string) => spots.filter((s) => s.group === group).map((s) => s.name);
  it('Stadtmitte zuerst, dann die Gruppen am Stück', () => {
    expect(spots[0].name).toBe('Stadtmitte');
    expect(spots.map((s) => s.group).filter((g, i, a) => g !== a[i - 1])).toEqual(GROUPS);
    expect(names('Stadt')).toEqual(['Stadtmitte', 'Fernsehturm', 'Marktplatz', 'Stadtfluss']);
    expect(names('Verkehr')).toEqual(['Hauptbahnhof', 'Hauptbahnhof Gleis 2', 'Busbahnhof', 'Ringbahn Ost', 'Flughafen', 'Stadtflughafen']);
    expect(names('Ämter und Wachen')).toEqual(['Krankenhaus', 'Polizeiwache', 'Feuerwache', 'Rettungswache', 'FBI-Hauptquartier', 'Gefängnis', 'Militärbasis (Tor)', 'Kraftwerk (Tor)']);
    expect(names('Läden und Freizeit')).toEqual(['Waffenladen', 'Autohaus', 'Werkstatt', 'Bank', 'Juwelier', 'Makler', 'Hotel', 'Café', 'Fitnessstudio', 'Bibliothek', 'Kirche']);
    expect(names('Zuhause')).toEqual([PROPERTIES.home.name, PROPERTIES.loft.name]);
    expect(names('Ausflug')).toEqual(['Strand', 'Pier', 'Riesenrad', 'Leuchtturm', 'Raststätte', 'Wüste', 'Felsbogen', 'Hügelland', 'Brücke über den Fluss', 'Tunnel']);
    expect(new Set(spots.map((s) => s.name)).size).toBe(spots.length);
  });
  it('die festen Ziele der Innenstadt stehen noch vor ihrer Tür (nach einem Umbau `CITY` nachziehen)', () => {
    const KIND = { Hauptbahnhof: 'station', Krankenhaus: 'hospital', Polizeiwache: 'police', Feuerwache: 'fire', Rettungswache: 'rescue', 'FBI-Hauptquartier': 'fbi', Gefängnis: 'prison', Waffenladen: 'gun', Autohaus: 'dealer', Werkstatt: 'garage', Bank: 'bank', Juwelier: 'jewelry', Makler: 'realtor', Hotel: 'hotel', Café: 'cafe', Fitnessstudio: 'gym', Bibliothek: 'library', Kirche: 'church' };
    const chunks = [0, 1, 2, 3, 4, 5, 6].flatMap((i) => [0, 1, 2, 3, 4, 5, 6].map((j) => generateChunk(i - 3, j - 3)));
    const nearest = <T extends { x: number; z: number }>(l: T[]) => l.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const same = (name: string, x: number, z: number, heading: number) => { const s = spots.find((o) => o.name === name)!; expect([Math.abs(s.x - x) < 0.05, Math.abs(s.z - z) < 0.05, Math.cos(s.heading - heading) > 0.99], `${name}: jetzt ${x.toFixed(2)}, ${z.toFixed(2)}, Blick ${heading.toFixed(2)}`).toEqual([true, true, true]); };
    for (const [name, kind] of Object.entries(KIND)) { const s = nearest(chunks.flatMap((d) => d.shops.filter((o) => o.kind === kind))), d = kind === 'station' ? 0.5 : DOOR_DIST; same(name, s.x + s.nx * d, s.z + s.nz * d, Math.atan2(-s.nx, -s.nz)); }
    const gate = nearest(chunks.flatMap((d) => (d.furniture ?? []).filter((f) => f.model === 'Marktportal')));
    same('Marktplatz', gate.x + Math.sin(gate.ry) * 0.4, gate.z + Math.cos(gate.ry) * 0.4, gate.ry + Math.PI);
  });
  it('niemand landet in einem Hindernis oder im Wasser', () => {
    for (const s of travelSpots(PROPERTY_IDS, 63.6, 72)) {
      expect(Number.isFinite(s.x + s.z + s.heading), s.name).toBe(true);
      expect(groundHeight(s.x, s.z), s.name).toBeGreaterThan(SEA_LEVEL);
      const d = generateChunk(Math.floor(s.x / CHUNK_SIZE), Math.floor(s.z / CHUNK_SIZE));
      const hit = d.colliders.find((c) => c.r > 0 && !c.y && Math.hypot(c.x - s.x, c.z - s.z) < c.r + 0.3);
      expect(hit, `${s.name}: ${JSON.stringify(hit)}`).toBeUndefined();
    }
  });
  it('vor den eigenen Häusern blickt man auf die Tür', () => {
    for (const id of PROPERTY_IDS) {
      const s = travelSpots([id], 0, 0).find((t) => t.group === 'Zuhause')!, d = propertyPos(id).door;
      expect(s.x).toBeCloseTo(d.x + d.nx * 1.2);
      expect(Math.sin(s.heading) * (d.x - s.x) + Math.cos(s.heading) * (d.z - s.z), id).toBeGreaterThan(1);
    }
  });
  it('der Strand ist trocken und liegt am Wasser', () => {
    const b = spots.find((s) => s.name === 'Strand')!;
    expect(terrainHeight(b.x, b.z)).toBeGreaterThan(SEA_LEVEL);
    expect(terrainHeight(b.x, b.z + 30)).toBeLessThan(SEA_LEVEL);
  });
});
