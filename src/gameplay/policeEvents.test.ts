import { describe, expect, it } from 'vitest';
import type { PoliceManager } from '../npc/police';
import type { Vehicle } from '../vehicles/vehicle';
import { SHELL_SPEED, bustFacing, createPoliceEvents, type PoliceCine, type PoliceEventsEnv } from './policeEvents';

function setup(over: Partial<PoliceEventsEnv> = {}) {
  const police = { onTankFire: [], onOfficerHurt: [], onRunOver: [], onOfficerMelee: [], onBusted: [], officers: [{ x: 0, z: 10 }], cops: [] } as unknown as PoliceManager;
  const log: string[] = [], cines: PoliceCine[] = [], shells: { t: number; x: number; z: number }[] = [];
  let driving: Vehicle | null = null;
  const env: PoliceEventsEnv = {
    cineActive: () => false, testMode: () => false, outdoors: () => true, driving: () => driving, riding: () => false, inside: () => false, playing: () => true,
    player: { position: { x: 0, z: 0 }, rotation: { y: 0 } }, stars: () => 2, leaveVehicle: () => { driving = null; log.push('leave'); },
    startCine: (c) => cines.push(c), busted: () => log.push('busted'), banner: (t) => log.push(t),
    sfx: { unlock: () => {}, door: () => {}, crash: () => {}, shot: () => {} }, sparks: () => {}, fireShell: () => {}, shell: (s) => shells.push(s),
    wanted: { crime: (n) => log.push(`crime ${n}`), atLeast: () => {}, markLethal: () => log.push('lethal') },
    hurt: (d) => log.push(`hurt ${d}`), earn: () => {}, onKill: () => log.push('kill'), ...over,
  };
  createPoliceEvents(police, env);
  const p = police as unknown as { [k: string]: ((...a: unknown[]) => void)[] };
  return { p, log, cines, shells, setDriving: (v: Vehicle | null) => { driving = v; } };
}
const car = { x: 5, z: 5, vx: 10, vz: 0, heading: 0, spec: { width: 2 } } as unknown as Vehicle;

describe('policeEvents', () => {
  it('Festnahme zu Fuß: Szene mit Blick zum nächsten Beamten, danach Haft', () => {
    const s = setup();
    s.p.onBusted[0]();
    expect(s.cines).toHaveLength(1);
    expect(s.cines[0].kind).toBe('bust');
    expect(s.cines[0].face).toBeCloseTo(0);
    s.cines[0].done();
    expect(s.log).toContain('busted');
  });
  it('am Steuer: erst aus dem Wagen ziehen, dann die Festnahme zu Fuß', () => {
    const s = setup();
    s.setDriving(car);
    s.p.onBusted[0]();
    expect(s.log).toContain('leave');
    expect(s.cines[0].kind).toBe('exit');
    s.cines[0].done();
    expect(s.cines[1].kind).toBe('bust');
  });
  it('aus dem Kampfpanzer holt dich niemand heraus', () => {
    const s = setup();
    s.setDriving({ ...car, spec: { width: 3, kind: 'tank' } } as unknown as Vehicle);
    s.p.onBusted[0]();
    expect(s.cines).toHaveLength(0);
    expect(s.log).toHaveLength(0);
  });
  it('im Testmodus oder während einer Szene ohne Animation', () => {
    const t = setup({ testMode: () => true });
    t.p.onBusted[0]();
    expect(t.cines).toHaveLength(0);
    expect(t.log).toContain('busted');
    const c = setup({ cineActive: () => true });
    c.p.onBusted[0]();
    expect(c.log).toHaveLength(0);
  });
  it('Panzer hält auf den fahrenden Spieler vor', () => {
    const s = setup();
    s.setDriving(car);
    s.p.onTankFire[0](0, 2, 0, 48, 0);
    expect(s.shells[0].x).toBeCloseTo(54);
    expect(s.shells[0].t).toBeCloseTo(Math.hypot(54, 1.6) / SHELL_SPEED);
  });
  it('Überfahren zählt nur mit dem eigenen Wagen; Nahkampf trifft nicht im Gebäude', () => {
    const s = setup();
    s.p.onRunOver[0]({ x: 0, z: 0 }, car, true);
    expect(s.log).toHaveLength(0);
    s.setDriving(car);
    s.p.onRunOver[0]({ x: 0, z: 0 }, car, true);
    expect(s.log).toEqual(['crime 2', 'lethal', 'kill']);
    const i = setup({ inside: () => true });
    i.p.onOfficerMelee[0](10);
    expect(i.log).toHaveLength(0);
  });
  it('bustFacing nimmt den nächsten Punkt unter 40 m', () => {
    expect(bustFacing(0, 0, [{ x: 50, z: 0 }], 1)).toBe(1);
    expect(bustFacing(0, 0, [{ x: 10, z: 0 }, { x: 0, z: -5 }], 1)).toBeCloseTo(Math.PI);
  });
});
