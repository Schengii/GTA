import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { CELL, CHUNK_SIZE } from './dims';
import { isCityChunk } from './terrain';

describe('Stadtrand', () => {
  it('führt am Ost- und Südrand keinen Zebrastreifen ins Umland', () => {
    let edges = 0;
    for (let cx = -5; cx <= 5; cx++) for (let cz = -5; cz <= 5; cz++) {
      if (!isCityChunk(cx, cz)) continue;
      const south = !isCityChunk(cx, cz + 1), east = !isCityChunk(cx + 1, cz);
      if (!south && !east) continue;
      edges++;
      for (const c of generateChunk(cx, cz).crosswalks) {
        // Balken auf der Randstraße, die ins Umland führen würden
        if (south && !c.alongX) expect(c.z).toBeLessThan((cz + 1) * CHUNK_SIZE - (CELL - 48));
        if (east && c.alongX) expect(c.x).toBeLessThan((cx + 1) * CHUNK_SIZE - (CELL - 48));
      }
    }
    expect(edges).toBeGreaterThan(0);
  });
});
