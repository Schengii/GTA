import { describe, expect, it } from 'vitest';
import { FREIGHT } from '../world/freight';
import { BAGS, BAG_TIME, BREAK_TIME, HEIST_PAUSE, LEAVE, TrainHeist, type TrainHeistEnv } from './trainHeist';

function setup(o: Partial<{ x: number; z: number; speed: number; now: number }> = {}) {
  const s = { x: o.x ?? 800, z: o.z ?? FREIGHT.z + 2.45, use: false, foot: true, hint: '', banners: [] as string[], money: 0, heat: 0, xp: 0, guards: [] as (number | null)[] };
  const train = { run: { speed: o.speed ?? 0, held: 0, atStop: false }, doorK: 0, doorSpot: { x: 800, z: FREIGHT.z + 2.45 } };
  const clock = { now: o.now ?? 0, fullAt: 0 };
  const env: TrainHeistEnv = {
    train, player: () => s, onFoot: () => s.foot, use: () => s.use, hint: (t) => { s.hint = t; }, banner: (t) => s.banners.push(t), earn: (n) => { s.money += n; }, xp: (n) => { s.xp += n; },
    wanted: (h) => { s.heat = Math.max(s.heat, h); }, guards: (l) => s.guards.push(l?.length ?? null), clock, rnd: () => 0.5,
  };
  const heist = new TrainHeist(env);
  const run = (sec: number) => { for (let t = 0; t < sec; t += 0.05) { s.hint = ''; clock.now += 0.05; heist.update(0.05); } };
  return { s, train, clock, heist, run };
}

describe('Zugüberfall', () => {
  it('bietet das Aufbrechen nur am stehenden Zug und zu Fuß an', () => {
    const a = setup(); a.run(0.1);
    expect(a.s.hint).toContain('E halten');
    const moving = setup({ speed: 8 }); moving.s.use = true; moving.run(1);
    expect(moving.heist.phase).toBe('ruhe'); expect(moving.s.hint).toBe('');
    const car = setup(); car.s.foot = false; car.s.use = true; car.run(1);
    expect(car.heist.phase).toBe('ruhe');
  });
  it('Aufbrechen löst den Alarm aus, zieht die Notbremse und öffnet nach der vollen Zeit', () => {
    const a = setup(); a.s.use = true; a.run(1);
    expect(a.heist.phase).toBe('aufbruch');
    expect(a.s.guards).toEqual([5]); expect(a.s.heat).toBe(0); expect(a.train.run.held).toBeGreaterThan(0);
    a.run(BREAK_TIME - 0.8);
    expect(a.heist.phase).toBe('offen');
    expect(a.s.heat).toBe(9); // erst die offene Tür ruft die Polizei
    a.s.use = false; a.run(1);
    expect(a.train.doorK).toBe(1);
  });
  it('Loslassen kostet Fortschritt, aber nicht alles', () => {
    const a = setup(); a.s.use = true; a.run(4); const p = a.heist.progress; a.s.use = false; a.run(2);
    expect(a.heist.progress).toBeLessThan(p); expect(a.heist.progress).toBeGreaterThan(p * 0.5);
  });
  it('alle Taschen bringen 4000 bis 7500 $, danach ist der Waggon eine Weile leer', () => {
    const a = setup(); a.s.use = true; a.run(BREAK_TIME + 0.2 + BAGS * BAG_TIME + 1);
    expect(a.heist.phase).toBe('leer');
    expect(a.s.money).toBeGreaterThanOrEqual(4000); expect(a.s.money).toBeLessThanOrEqual(7500);
    expect(a.s.heat).toBe(15); expect(a.s.xp).toBeGreaterThan(0);
    a.s.use = false; a.s.x += LEAVE + 10; a.run(0.1);
    expect(a.heist.phase).toBe('ruhe'); expect(a.s.guards.at(-1)).toBeNull(); expect(a.train.doorK).toBe(0); expect(a.train.run.held).toBe(0);
    a.s.x = 800; a.s.use = true; a.run(1);
    expect(a.s.hint).toContain('leer'); expect(a.heist.phase).toBe('ruhe');
    a.clock.now += HEIST_PAUSE; a.run(1);
    expect(a.heist.phase).toBe('aufbruch');
  });
  it('eine Sprengung an der Tür öffnet sofort, am fahrenden Zug und weiter weg nicht', () => {
    const a = setup(); a.heist.blast(802, FREIGHT.z + 3); expect(a.heist.phase).toBe('offen'); expect(a.s.guards).toEqual([5]);
    const far = setup(); far.heist.blast(815, FREIGHT.z); expect(far.heist.phase).toBe('ruhe');
    const moving = setup({ speed: 6 }); moving.heist.blast(800, FREIGHT.z); expect(moving.heist.phase).toBe('ruhe');
  });
  it('wer abbricht und flieht, findet den Waggon wieder verschlossen, aber voll', () => {
    const a = setup(); a.s.use = true; a.run(3); a.s.x += LEAVE + 5; a.run(0.1);
    expect(a.heist.phase).toBe('ruhe'); expect(a.heist.ready).toBe(true);
  });
  it('gibt den Tipp einmal, wenn der Zug nah vorbeifährt', () => {
    const a = setup({ x: 830, speed: 12 }); a.run(5);
    expect(a.s.banners.filter((b) => b.includes('WERTWAGGON'))).toHaveLength(1);
  });
});
