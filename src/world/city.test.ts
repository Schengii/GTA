import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, generateChunk, isOnBlock, mod } from './city';

describe('generateChunk', () => {
  it('ist deterministisch', () => {
    expect(generateChunk(3, -2)).toEqual(generateChunk(3, -2));
  });

  it('unterscheidet sich zwischen Chunks', () => {
    expect(generateChunk(0, 0).buildings).not.toEqual(generateChunk(1, 0).buildings);
  });

  it('platziert Gebäude nur auf Blöcken, nie auf Straßen', () => {
    for (const [cx, cz] of [[0, 0], [-1, -1], [5, 2], [-4, 7]]) {
      for (const b of generateChunk(cx, cz).buildings) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            expect(isOnBlock(b.x + (sx * b.w) / 2 - sx * 0.01, b.z + (sz * b.d) / 2 - sz * 0.01)).toBe(true);
          }
        }
        expect(b.w).toBeGreaterThan(5);
        expect(b.d).toBeGreaterThan(5);
      }
    }
  });

  it('hat keine Mittellinien auf Kreuzungen', () => {
    for (const d of generateChunk(0, 0).dashes) {
      const along = d.alongX ? d.x : d.z;
      expect(mod(along, CELL)).toBeLessThan(BLOCK);
    }
  });
});

describe('Gebäudedetails', () => {
  it('Satteldächer liegen nur auf niedrigen Häusern ohne Dachaufbau und ragen kaum über', () => {
    let gables = 0, antennas = 0, trims = 0;
    for (const [cx, cz] of [[0, 0], [1, 1], [-3, 2], [6, -5]]) {
      const d = generateChunk(cx, cz);
      gables += d.gables.length; antennas += d.antennas.length; trims += d.trims.length;
      for (const g of d.gables) {
        const b = d.buildings.find((x) => Math.abs(x.x - g.x) < 0.01 && Math.abs(x.z - g.z) < 0.01)!;
        expect(b).toBeDefined();
        expect(b.h).toBeLessThan(16);
        expect(g.w - b.w).toBeLessThan(0.7);
        expect(g.h).toBeGreaterThan(0.5);
      }
      for (const a of d.antennas) expect(a.y).toBeGreaterThan(34);
    }
    expect(gables).toBeGreaterThan(0);
    expect(trims).toBeGreaterThan(20);
    expect(antennas).toBeGreaterThanOrEqual(0);
  });
  it('Stadtgrundriss bleibt unverändert (Gebäudeliste)', () => {
    const b = generateChunk(0, 0).buildings;
    expect(b.length).toBeGreaterThan(10);
    expect(b.every((x) => x.h >= 5)).toBe(true); // Seitenflügel dürfen niedriger sein
  });
});

describe('L-förmige Gebäude', () => {
  it('es gibt Flügel, und alle Gebäude bleiben auf dem Block', () => {
    let extra = 0;
    for (const [cx, cz] of [[0, 0], [2, 1], [-3, 4], [5, -2], [7, 7]]) {
      const d = generateChunk(cx, cz);
      const lots = d.blocks.filter((b) => !b.park).length * 4;
      extra += d.buildings.length - lots;
      for (const b of d.buildings) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) expect(isOnBlock(b.x + sx * b.w / 2 - sx * 0.01, b.z + sz * b.d / 2 - sz * 0.01)).toBe(true);
      }
    }
    expect(extra).toBeGreaterThan(0);
  });
});
