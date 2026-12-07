import { describe, expect, it } from 'vitest';
import { stopName, streetAt } from './names';
import { TRAM_STOPS, tramPoint } from './tramRoute';

describe('Haltestellennamen', () => {
  it('jeder Straßenbahnhalt heißt anders (Straße und Querstraße)', () => {
    const names = TRAM_STOPS.map((st) => { const p = tramPoint(st.s); return stopName(p.x, p.z); });
    expect(new Set(names).size).toBe(names.length);
  });
  it('beginnt mit der Straße, an der der Halt liegt', () => {
    for (const st of TRAM_STOPS) { const p = tramPoint(st.s); expect(stopName(p.x, p.z).startsWith(streetAt(p.x, p.z))).toBe(true); }
  });
});
