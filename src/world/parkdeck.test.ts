import { describe, expect, it } from 'vitest';
import { DECK_RISE, SIDEWALK_H, generateChunk, groundHeight } from './city';

describe('Parkhaus-Dach', () => {
  it('Rampe führt hoch, Stellplätze darunter bleiben am Boden, Deck-Autos haben Höhe', () => {
    let found = false;
    for (let cx = -6; cx <= 6 && !found; cx++) for (let cz = -6; cz <= 6 && !found; cz++) {
      const deckCars = generateChunk(cx, cz).parking.filter((k) => k.y !== undefined);
      if (!deckCars.length) continue;
      found = true;
      const k = deckCars[0];
      expect(k.y).toBeCloseTo(SIDEWALK_H + DECK_RISE - 0.25 + 0.25, 5);
      expect(groundHeight(k.x, k.z, k.y)).toBeCloseTo(k.y!, 5); // oben: Deck
      expect(groundHeight(k.x, k.z, 0.25)).toBe(SIDEWALK_H); // unten: Boden
    }
    expect(found).toBe(true);
  });
});

import { shopKindFor } from './city';
describe('Läden je Bezirk', () => {
  it('Industrie hat mehr Werkstätten, Parkviertel mehr Imbisse', () => {
    const count = (d: 'Industriegebiet' | 'Parkviertel') => { const c = { food: 0, gun: 0, garage: 0 }; for (let k = 0; k < 1000; k++) c[shopKindFor(d, (k + 0.5) / 1000)]++; return c; };
    expect(count('Industriegebiet').garage).toBeGreaterThan(count('Parkviertel').garage * 2);
    expect(count('Parkviertel').food).toBeGreaterThan(count('Industriegebiet').food * 3);
  });
});
