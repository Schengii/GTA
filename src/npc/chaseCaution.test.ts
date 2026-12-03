import { describe, expect, it } from 'vitest';
import { CHASE_CITY, CHASE_TURN, CREEP, PED_STOP, chaseSpeedCap, clearAhead } from './police';

describe('Verfolgung mit Rücksicht', () => {
  it('clearAhead: nur Punkte im Korridor vor dem Wagen zählen', () => {
    // Wagen bei 0,0 mit Blick nach +z
    expect(clearAhead(0, 0, 0, 20, 1.5, [{ x: 0, z: 8 }])).toBeCloseTo(8);
    expect(clearAhead(0, 0, 0, 20, 1.5, [{ x: 3, z: 8 }])).toBe(Infinity); // seitlich daneben
    expect(clearAhead(0, 0, 0, 20, 1.5, [{ x: 0, z: -5 }])).toBe(Infinity); // hinter dem Wagen
    expect(clearAhead(0, 0, 0, 20, 1.5, [{ x: 0, z: 25 }])).toBe(Infinity); // zu weit
    expect(clearAhead(0, 0, Math.PI / 2, 20, 1.5, [{ x: 6, z: 0.5 }, { x: 12, z: 0 }])).toBeCloseTo(6); // Blick nach +x, nächster Punkt
  });
  it('freie gerade Straße: Stadttempo unter dem Höchsttempo', () => {
    expect(chaseSpeedCap(24, 0, 0, Infinity, 20, Infinity, Infinity, 4.6)).toBeCloseTo(24 * CHASE_CITY);
  });
  it('Kurven: beim Einlenken und vor einer Abbiegung langsamer', () => {
    expect(chaseSpeedCap(24, 0.8, 0, Infinity, 20, Infinity, Infinity, 4.6)).toBe(CHASE_TURN);
    expect(chaseSpeedCap(24, 0, 1.5, 12, 20, Infinity, Infinity, 4.6)).toBe(CHASE_TURN);
    expect(chaseSpeedCap(24, 0, 1.5, 80, 20, Infinity, Infinity, 4.6)).toBeCloseTo(24 * CHASE_CITY); // Abbiegung noch weit weg
  });
  it('Fußgänger im Fahrweg: Halt vor ihm, langsam bei mittlerem Abstand', () => {
    expect(chaseSpeedCap(24, 0, 0, Infinity, 20, PED_STOP - 0.5, Infinity, 4.6)).toBe(0);
    const mid = chaseSpeedCap(24, 0, 0, Infinity, 20, PED_STOP + 4, Infinity, 4.6);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(8);
  });
  it('Rangieren neben Passanten: Schritttempo unter der Unfallschwelle', () => {
    expect(chaseSpeedCap(24, 0, 0, Infinity, 4, Infinity, Infinity, 4.6, 2)).toBe(CREEP);
    expect(CREEP).toBeLessThan(3);
    expect(chaseSpeedCap(24, 0, 0, Infinity, 15, Infinity, Infinity, 4.6, 2)).toBeGreaterThan(10); // in Fahrt: der Korridor regelt
  });
  it('Auto davor: Abstand halten statt auffahren', () => {
    expect(chaseSpeedCap(24, 0, 0, Infinity, 20, Infinity, 4, 4.6)).toBe(0);
    expect(chaseSpeedCap(24, 0, 0, Infinity, 20, Infinity, 15, 4.6)).toBeGreaterThan(10);
  });
});
