import { describe, expect, it } from 'vitest';
import { OFFER_HUD_NEAR, showOfferLine } from './hudGoals';

describe('Zielzeilen', () => {
  it('Angebot nur in der Nähe, wenn ein Story-Ziel angezeigt wird', () => {
    expect(showOfferLine(false, 5000)).toBe(true);
    expect(showOfferLine(true, OFFER_HUD_NEAR + 1)).toBe(false);
    expect(showOfferLine(true, 80)).toBe(true);
  });
});
