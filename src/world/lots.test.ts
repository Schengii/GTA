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

describe('Hotels und Wachen', () => {
  it('Hotels, Feuerwachen und Rettungswachen sind vorhanden', async () => {
    const { HOTEL_LOTS, FIRE_LOTS, EMS_LOTS } = await import('./city');
    let hotels = 0, fire = 0, ems = 0;
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      hotels += d.shops.filter((s) => s.kind === 'hotel').length;
      for (const s of d.stations ?? []) { if (s.kind === 'fire') fire++; if (s.kind === 'ems') ems++; }
    }
    expect(hotels).toBe(HOTEL_LOTS.length);
    expect(fire).toBe(FIRE_LOTS.length);
    expect(ems).toBe(EMS_LOTS.length);
  });
});

describe('Juweliere', () => {
  it('alle Juweliere sind vorhanden und liegen nicht auf anderen Läden', async () => {
    const { JEWELRY_LOTS } = await import('./city');
    const jew: { x: number; z: number }[] = [], others: { x: number; z: number }[] = [];
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      for (const s of d.shops) (s.kind === 'jewelry' ? jew : others).push(s);
    }
    expect(jew.length).toBe(JEWELRY_LOTS.length);
    for (const j of jew) expect(others.some((o) => Math.hypot(o.x - j.x, o.z - j.z) < 12)).toBe(false);
  });
});
