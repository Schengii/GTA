import { afterEach, describe, expect, it } from 'vitest';
import { kalender, berufsverkehr, ortszeit, stelleUhr, verkehrsmenge, werktags } from './wochentag';

afterEach(() => { kalender.tag = 0; });
describe('Wochentage', () => {
  it('um Mitternacht und nach dem Schlafen beginnt der nächste Tag, sonntags folgt Montag', () => {
    expect(stelleUhr(0.4, 0.5)).toBe(0.5); expect(kalender.tag).toBe(0); expect(stelleUhr(0.999, 1.001)).toBeCloseTo(0.001); expect(kalender.tag).toBe(1);
    stelleUhr(0.9, 0.3); expect(kalender.tag).toBe(2); stelleUhr(0.1, 0.3); expect(kalender.tag).toBe(2); kalender.tag = 6; stelleUhr(0.9, 0.3); expect(kalender.tag).toBe(0);
  });
  it('Berufsverkehr nur montags bis freitags, sonntags ist es am leersten', () => {
    expect(berufsverkehr(8, 0)).toBeGreaterThan(0.95); expect(berufsverkehr(17.25, 4)).toBeGreaterThan(0.95); expect(berufsverkehr(12, 2)).toBeLessThan(0.05); expect(berufsverkehr(8, 5)).toBe(0); expect(werktags(5)).toBe(false);
    expect(verkehrsmenge(8, 1)).toBeGreaterThan(verkehrsmenge(12, 1)); expect(verkehrsmenge(8, 6)).toBeLessThan(verkehrsmenge(8, 5)); expect(verkehrsmenge(8, 5)).toBeLessThan(verkehrsmenge(12, 1));
  });
  it('Ortszeit: früher Schluss verschiebt nur den Nachmittag, an Ruhetagen bleibt es Nacht', () => { const w = [0, 0, 0, 0, 0, 1, null]; expect(ortszeit(17.5, w, 0)).toBe(17.5); expect(ortszeit(17.5, w, 5)).toBe(18.5); expect(ortszeit(9, w, 5)).toBe(9); expect(ortszeit(11, w, 6)).toBe(3); expect(ortszeit(11, undefined, 6)).toBe(11); });
});
