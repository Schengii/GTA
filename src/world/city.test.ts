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
