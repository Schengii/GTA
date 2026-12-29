import { describe, expect, it } from 'vitest';
import { CARS_MAX, CARS_MIN, PEDS_MAX, PEDS_MIN, activityAt, crowdTargets, ZENTREN_BONN, zentrumBonn } from './crowd';

describe('Stadtleben', () => {
  it('nachts leer, Berufsverkehr am vollsten', () => {
    expect(activityAt(0.1)).toBeLessThan(0.4);
    expect(activityAt(8 / 24)).toBeGreaterThan(activityAt(0.5));
    expect(activityAt(17.5 / 24)).toBeGreaterThan(activityAt(14 / 24));
  });
  it('Regen vertreibt Fußgänger, Autos bleiben; Zentrum voller', () => {
    const dry = crowdTargets(0.5, 0, 0), wet = crowdTargets(0.5, 1, 0), edge = crowdTargets(0.5, 0, 1500);
    expect(wet.peds).toBeLessThan(dry.peds);
    expect(wet.cars).toBe(dry.cars);
    expect(crowdTargets(0.1, 0, 0).cars).toBeLessThan(dry.cars); // nachts weniger Verkehr
    expect(edge.peds).toBeLessThan(dry.peds);
    expect(dry.peds).toBe(40); // tagsüber im Zentrum so voll wie bisher
  });
  it('Bonner Stadtteilzentren sind so voll wie die Innenstadt, der Kottenforst nicht', () => {
    for (const [x, z] of ZENTREN_BONN) expect(crowdTargets(0.5, 0, zentrumBonn(x + 100, z - 100)).peds).toBe(40);
    expect(crowdTargets(0.5, 0, zentrumBonn(-12000, 5500)).peds).toBeLessThan(35);
  });
  it('bleibt in den Grenzen', () => {
    for (let t = 0; t < 1; t += 0.01) for (const r of [0, 1]) for (const d of [0, 3000]) {
      const c = crowdTargets(t, r, d);
      expect(c.peds).toBeGreaterThanOrEqual(PEDS_MIN); expect(c.peds).toBeLessThanOrEqual(PEDS_MAX);
      expect(c.cars).toBeGreaterThanOrEqual(CARS_MIN); expect(c.cars).toBeLessThanOrEqual(CARS_MAX);
    }
  });
});
