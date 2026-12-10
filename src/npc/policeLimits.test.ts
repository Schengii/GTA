import { describe, expect, it } from 'vitest';
import { officersForStars, pursuersForStars, shootersForStars } from './police';

describe('Polizei: Obergrenzen je Stern', () => {
  it('begrenzt Verfolger und gleichzeitige Schützen', () => {
    for (let s = 1; s <= 5; s++) {
      expect(pursuersForStars(s)).toBeGreaterThanOrEqual(officersForStars(s));
      expect(shootersForStars(s)).toBeLessThanOrEqual(pursuersForStars(s));
      expect(pursuersForStars(s)).toBeGreaterThanOrEqual(pursuersForStars(s - 1));
    }
    expect(pursuersForStars(5)).toBe(6);
    expect(shootersForStars(5)).toBe(4);
  });
});
