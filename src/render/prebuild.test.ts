import { describe, expect, it } from 'vitest';
import { inIdle, prebuild } from './prebuild';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

describe('Vorbauen im Leerlauf', () => {
  it('arbeitet nur, solange Zeit übrig ist, und hört am Ende auf', () => {
    const queue: ((d: { timeRemaining(): number }) => void)[] = [], done: number[] = [];
    inIdle((function* () { for (let k = 0; k < 5; k++) { done.push(k); yield; } })(), () => 4, (fn) => { queue.push(fn); });
    const idle = (ms: number) => { let left = ms; queue.shift()!({ timeRemaining: () => (left -= 3) + 3 }); };
    idle(3); expect(done).toEqual([]); // zu knapp
    idle(9); expect(done).toEqual([0, 1]);
    idle(99); expect(done).toHaveLength(5);
    expect(queue).toHaveLength(0);
  });

  it('danach teilt ein neuer Wagen die Geometrien des vorgebauten und der Zufall des Spiels bleibt unberührt', () => {
    const random = Math.random; let rolls = 0; Math.random = () => { rolls++; return random(); };
    try { for (const _ of prebuild()) void _; } finally { Math.random = random; }
    expect(rolls).toBe(0);
    const geos = (v: Vehicle) => { const s = new Set<string>(); v.group.traverse((o) => { const g = (o as { geometry?: { uuid: string } }).geometry; if (g) s.add(g.uuid); }); return s; };
    const a = geos(new Vehicle({ ...VEHICLE_SPECS.muscle, color: 0x123456 }, 0, 0, 0)), b = geos(new Vehicle({ ...VEHICLE_SPECS.muscle }, 9, 9, 1));
    expect([...a].filter((g) => !b.has(g))).toEqual([]);
  });
});
