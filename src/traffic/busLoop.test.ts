import { describe, expect, it } from 'vitest';
import { TrafficAI, busLoopDir, busLoopDistance, chooseBusTurn, intersectionCenter, type BusLoop } from './trafficAI';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

const L: BusLoop = { i0: 3, j0: 3, n: 3 };
describe('Buslinie', () => {
  it('Rundkurs im Uhrzeigersinn schließt sich', () => {
    let i = 3, j = 3, steps = 0;
    do { const d = busLoopDir(i, j, L)!; i += d.dx; j += d.dz; steps++; } while ((i !== 3 || j !== 3) && steps < 20);
    expect(steps).toBe(12);
  });
  it('Abstand zum Kurs: außen und innen', () => {
    expect(busLoopDistance(3, 4, L)).toBe(0);
    expect(busLoopDistance(0, 4, L)).toBe(3);
    expect(busLoopDistance(4, 4, L)).toBe(1);
  });
  it('Bus findet von außen zum Kurs und fährt ihn dann ab', () => {
    for (const [si, sj, dx, dz] of [[0, 0, 1, 0], [9, 2, -1, 0], [4, 8, 0, -1], [1, 5, 1, 0]]) {
      let i = si, j = sj, d = { dx, dz }, onLoop = 0;
      for (let k = 0; k < 40; k++) {
        d = chooseBusTurn(i, j, d, L, 0.3); i += d.dx; j += d.dz;
        if (busLoopDistance(i, j, L) === 0) onLoop++;
      }
      expect(onLoop).toBeGreaterThan(15);
    }
  });
  it('dicht vor der Kreuzung eingesetzt (Ausfahrt aus dem Busbahnhof): biegt ab, statt im Kreis zu fahren', () => {
    const loop: BusLoop = { i0: -2, j0: 4, n: 1 }, c = intersectionCenter(-1, 4); // Ringkurs des Shuttlebusses, rechts abbiegen
    for (const rest of [9, 12, 14, 20]) {
      const v = new Vehicle(VEHICLE_SPECS.shuttle, c.x - rest, c.z + 3.5, Math.PI / 2), ai = new TrafficAI(v, c, { dx: 1, dz: 0 }, 9, loop);
      let turned = 0, h = v.heading;
      for (let t = 0; t < 12; t += 0.05) { ai.step(0.05, null, [v], []); turned += Math.abs(Math.atan2(Math.sin(v.heading - h), Math.cos(v.heading - h))); h = v.heading; }
      expect(turned, `${rest} m vor der Kreuzung`).toBeLessThan(3.2); // eine Kurve, kein Kreis
      expect(ai.dir).not.toEqual({ dx: 1, dz: 0 });
    }
  });
});
