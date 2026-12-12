import { describe, expect, it } from 'vitest';
import { Lightning, STORM_RAIN } from './weather';

describe('Gewitter', () => {
  it('blitzt nur bei Starkregen, mit Donner und abklingendem Licht', () => {
    const l = new Lightning(() => 0.5);
    for (let i = 0; i < 2000; i++) expect(l.update(0.05, STORM_RAIN - 0.1)).toBeNull();
    expect(l.flash).toBe(0);
    let thunder: number | null = null, maxFlash = 0;
    for (let i = 0; i < 600 && thunder === null; i++) thunder = l.update(0.05, 1);
    expect(thunder).toBeGreaterThan(0.5);
    for (let i = 0; i < 10; i++) { l.update(0.02, 1); maxFlash = Math.max(maxFlash, l.flash); }
    expect(maxFlash).toBeGreaterThan(0.5);
    for (let i = 0; i < 40; i++) l.update(0.05, 1);
    expect(l.flash).toBe(0); // nach den Zuckungen wieder dunkel
  });
});
