import { describe, expect, it } from 'vitest';
import { busLoopDir, busLoopDistance, chooseBusTurn, type BusLoop } from './trafficAI';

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
});
