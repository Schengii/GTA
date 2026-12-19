import { describe, expect, it } from 'vitest';
import { hazardAt, oncomingFree, pickShift, roadHazards, shiftAt, shiftLimits } from './obstacleAvoid';

describe('Ausweichen (KI-Verkehr)', () => {
  it('Grenzen: nie auf den Gehweg, nie über den Mittelstreifen, Gegenspur nur als solche erkannt', () => {
    const main = shiftLimits(7, 3.5, 1.85, false), median = shiftLimits(7, 3.5, 1.85, true), side = shiftLimits(4.5, 2.25, 1.85, false);
    expect(3.5 + main.max + 1.85 / 2).toBeLessThan(7);
    expect(2.25 + side.max + 1.85 / 2).toBeLessThan(4.5);
    expect(3.5 + median.min - 1.85 / 2).toBeGreaterThan(0.85); // Mittelstreifen ist 1,7 m breit
    expect(3.5 + main.min).toBeLessThan(-3); // ohne Mittelstreifen reicht es bis weit in die Gegenspur
    expect(3.5 + main.soft).toBeCloseTo(0.825); // ab hier ragt der Wagen über die Mittellinie
  });

  it('wählt den kleinsten freien Versatz innerhalb der Grenzen', () => {
    expect(pickShift((s) => s <= -2.5, { min: -6, max: 2 })).toBe(-2.7);
    expect(pickShift((s) => Math.abs(s) >= 0.8, { min: -6, max: 2 })).toBe(0.9);
    expect(pickShift((s) => s <= -2.5, { min: -2, max: 2 })).toBeNull();
  });

  it('wechselt die Spur allmählich', () => {
    expect(shiftAt(0, -3.4, 0)).toBe(0);
    expect(shiftAt(0, -3.4, 4)).toBeCloseTo(-1.52);
    expect(shiftAt(0, -3.4, 40)).toBeCloseTo(-3.4);
  });

  it('Gegenspur: naher Gegenverkehr sperrt, Wagen hinter mir und in meiner Richtung nicht', () => {
    const car = (x: number, z: number, vz: number) => ({ x, z, vx: 0, vz, spec: { length: 4.4 } });
    const me = car(-3.5, 0, 5), d = { dx: 0, dz: 1 };
    const free = (o: ReturnType<typeof car>) => oncomingFree(me, d, 3.5, 7, 20, 4, [me, o]);
    expect(free(car(3.5, 50, -12))).toBe(false);
    expect(free(car(3.5, 100, -12))).toBe(true); // weit genug weg
    expect(free(car(3.5, -20, -12))).toBe(true); // schon vorbei
    expect(free(car(-3.5, 30, 10))).toBe(true); // fährt auf meiner Spur voraus
  });

  it('Absperrungen gelten, solange sie angemeldet sind', () => {
    const key = {};
    roadHazards.set(key, [{ x: 10, z: 10, r: 0.5 }]);
    expect(hazardAt(11, 10, 0.9)).toBe(true);
    expect(hazardAt(13, 10, 0.9)).toBe(false);
    roadHazards.delete(key);
    expect(hazardAt(11, 10, 0.9)).toBe(false);
  });
});
