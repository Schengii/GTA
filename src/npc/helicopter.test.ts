import { describe, expect, it } from 'vitest';
import { searchlightGlow } from './helicopter';

describe('Suchscheinwerfer des Hubschraubers', () => {
  it('ist am Tag aus, in der Dämmerung schwach, nachts voll', () => {
    expect(searchlightGlow(0)).toBe(0);
    expect(searchlightGlow(0.1)).toBe(0);
    const dusk = searchlightGlow(0.25);
    expect(dusk).toBeGreaterThan(0);
    expect(dusk).toBeLessThan(1);
    expect(searchlightGlow(0.4)).toBe(1);
    expect(searchlightGlow(1)).toBe(1);
  });
});
