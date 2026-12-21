import { describe, expect, it } from 'vitest';
import { throwLanding, throwNow, trunkWalk, axes, SPIKE_THROW_REACH } from './spikeCrew';

describe('Nagelband-Einsatz', () => {
  it('Landepunkt liegt auf der Fahrlinie des Spielers, höchstens eine Wurfweite entfernt', () => {
    const near = throwLanding({ x: 5, z: 80 }, { x: 0, z: 0 }, { x: 0, z: 1 })!;
    expect(near.x).toBeCloseTo(0, 5); expect(near.z).toBeCloseTo(80, 5); expect(near.along).toBeCloseTo(80, 5);
    const far = throwLanding({ x: 30, z: 80 }, { x: 0, z: 0 }, { x: 0, z: 1 })!;
    expect(30 - far.x).toBeCloseTo(SPIKE_THROW_REACH, 5); // nur bis zur Wurfweite zur Fahrlinie hin
    const left = throwLanding({ x: -8, z: 50 }, { x: 0, z: 0 }, { x: 0, z: 1 })!;
    expect(left.x).toBeCloseTo(0, 5);
  });
  it('kein Wurf, wenn der Beamte schon hinter dem Spieler steht', () => {
    expect(throwLanding({ x: 3, z: -10 }, { x: 0, z: 0 }, { x: 0, z: 1 })).toBeNull();
  });
  it('wirft erst, wenn der Spieler nah genug ist, aber nicht zu spät', () => {
    expect(throwNow(120, 25, 0.7)).toBe(false);
    expect(throwNow(30, 25, 0.7)).toBe(true);
    expect(throwNow(2, 25, 0.7)).toBe(false);
  });
  it('Weg zum Kofferraum führt links am Wagen entlang zum Heck', () => {
    const v = { x: 0, z: 0, heading: 0, spec: { length: 4.4, width: 1.85 } };
    const w = trunkWalk(v);
    expect(w.door.x).toBeLessThan(-1); expect(w.corner.z).toBeLessThan(-2.2); expect(Math.abs(w.trunk.x)).toBeLessThan(0.01); expect(w.trunk.z).toBeLessThan(w.corner.z);
    const turned = trunkWalk({ ...v, heading: Math.PI / 2 }); // Wagen fährt nach +x: Heck bei −x
    expect(turned.trunk.x).toBeLessThan(-3); expect(axes(Math.PI / 2).fx).toBeCloseTo(1, 5);
  });
});
