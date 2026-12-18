import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { isCityChunk } from './terrain';

describe('Wildnis-Zusatzleben', () => {
  it('erzeugt in einem Gebiet Rastplätze, Dünen und Dörfer, und jeder Chunk ist reproduzierbar', () => {
    let wild = 0, withVillage = 0, withRest = 0;
    for (let cx = -22; cx <= 22; cx++) for (let cz = -22; cz <= 22; cz++) {
      if (isCityChunk(cx, cz)) continue;
      const a = generateChunk(cx, cz), b = generateChunk(cx, cz);
      expect(a.props.length).toBe(b.props.length);
      expect(a.buildings.length).toBe(b.buildings.length);
      wild++;
      if (a.buildings.length >= 4) withVillage++;
      if (a.labels.some((l) => l.text === 'Rast')) withRest++;
    }
    expect(wild).toBeGreaterThan(300);
    expect(withVillage).toBeGreaterThan(0);
    expect(withRest).toBeGreaterThan(0);
  }, 90_000); // rund 2000 Chunks; unter Coverage über 30 s
});
