import { describe, expect, it } from 'vitest';
import { TANK_RANGE, TURRET_RATE, shellImpact, turnTurret } from './tankGun';

describe('Panzerturm', () => {
  it('dreht mit begrenzter Geschwindigkeit zur Kamera und bleibt dann stehen', () => {
    let yaw = 0;
    const r = turnTurret(yaw, 0, Math.PI / 2, 0.1);
    expect(r.yaw).toBeCloseTo(TURRET_RATE * 0.1);
    for (let i = 0; i < 40; i++) yaw = turnTurret(yaw, 0, Math.PI / 2, 0.1).yaw;
    expect(yaw).toBeCloseTo(Math.PI / 2);
  });
  it('rechnet relativ zur Wanne und nimmt den kurzen Weg', () => {
    const r = turnTurret(0, Math.PI, Math.PI - 0.1, 1);
    expect(r.yaw).toBeCloseTo(-0.1);
    expect(turnTurret(3.0, 0, -3.0, 0.01).yaw).toBeGreaterThan(3.0); // über ±π hinweg
  });
});

describe('Einschlag der Panzergranate', () => {
  const flat = () => 0;
  it('fliegt ohne Hindernis bis zur Reichweite', () => {
    expect(shellImpact(0, 2, 0, 0, 1, TANK_RANGE, () => null, [], flat)).toBe(TANK_RANGE);
  });
  it('trifft die erste Wand oder das erste Fahrzeug auf der Linie', () => {
    expect(shellImpact(0, 2, 0, 0, 1, TANK_RANGE, () => 40, [], flat)).toBe(40);
    const t = shellImpact(0, 2, 0, 0, 1, TANK_RANGE, () => 40, [{ x: 0.5, z: 20, r: 1.2 }, { x: 8, z: 10, r: 1.2 }], flat);
    expect(t).toBeGreaterThan(18.5); expect(t).toBeLessThan(20);
  });
  it('schlägt in ansteigendes Gelände ein', () => {
    const t = shellImpact(0, 2, 0, 0, 1, TANK_RANGE, () => null, [], (_x, z) => (z > 60 ? 5 : 0));
    expect(t).toBeGreaterThan(59); expect(t).toBeLessThan(64);
  });
});
