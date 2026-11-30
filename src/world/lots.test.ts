import { describe, it, expect } from 'vitest';
import { generateChunk, FUEL_LOTS, BANK_LOTS } from './city';

describe('Feste Grundstücke werden erzeugt', () => {
  it('alle Banken und Tankstellen sind in der Stadt vorhanden', () => {
    let banks = 0, kiosks = 0;
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      banks += d.shops.filter((s) => s.kind === 'bank').length;
      kiosks += d.shops.filter((s) => s.kind === 'kiosk').length;
    }
    expect(banks).toBe(BANK_LOTS.length);
    expect(kiosks).toBe(FUEL_LOTS.length);
  });
});
