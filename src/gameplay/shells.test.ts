import { describe, expect, it } from 'vitest';
import { createBusinessShell } from './businessShell';
import { createRepairCrewShell } from '../traffic/repairCrewShell';
import { createFootWorld, type FootWorldEnv } from './footWorld';
import type { BusinessRun } from './businessWiring';
import type { Business } from './business';

describe('businessShell', () => {
  it('ist leer, hält einen früh geladenen Stand und spielt ihn beim Einsetzen ein', () => {
    const { run, attach } = createBusinessShell();
    expect(run.owns('kiosk')).toBe(false);
    expect(run.foes()).toEqual([]);
    run.load({ owned: ['kiosk'], earned: 5, defended: 1 });
    expect(run.save()).toEqual({ owned: ['kiosk'], earned: 5, defended: 1 });
    const biz = { owned: [] as string[], earned: 0, defended: 0, toJSON() { return { owned: this.owned, earned: this.earned, defended: this.defended }; } };
    attach({ biz } as unknown as BusinessRun, (x) => x as Business);
    expect(biz.earned).toBe(5);
    expect(run.save().owned).toEqual(['kiosk']);
  });
});

describe('repairCrewShell', () => {
  it('Meldungen vor dem Nachladen warten in der Warteschlange', () => {
    const { crew } = createRepairCrewShell({ scene: {} as never, vehicles: [], hooks: {} as never });
    // report stößt das Nachladen an (Import schlägt in Node nicht fehl, wird hier aber nicht abgewartet)
    crew.report(1, 2, () => {});
    expect(crew.jobs.length).toBe(1);
    expect(crew.active).toBeNull();
  });
});

describe('footWorld', () => {
  it('Boden hält den Spieler, Leertaste springt, Wasser schaltet Schwimmen', () => {
    let vy = -3, swimming = false, ground = 0;
    const pos = { x: 0, y: -1, z: 0 };
    const env = {
      city: { resolveCollisions() {} }, player: () => ({ position: pos }), vehicles: [], cordons: () => [], keys: new Set(['Space']), seaLevel: -5,
      isCityChunk: () => true, chunkSize: 64, groundHeight: () => ground, isCrouched: () => false,
      vy: { get: () => vy, set: (v: number) => { vy = v; } }, swimming: { get: () => swimming, set: (v: boolean) => { swimming = v; } },
      rescueFromWater() {}, banner() {},
    } as unknown as FootWorldEnv;
    const { update } = createFootWorld(env);
    update(0.05);
    expect(pos.y).toBe(0);
    expect(vy).toBe(8);
    expect(swimming).toBe(false);
    ground = -9; pos.y = -9;
    update(0.05);
    expect(swimming).toBe(true);
    expect(pos.y).toBeCloseTo(-5.7);
  });
  it('im Teich trägt der eigene Wasserspiegel, der Fluss treibt einen ab', () => {
    let vy = 0, swimming = false, ground = 8, pool: number | null = 10, gerettet = 0; const pos = { x: 0, y: 14, z: 0 };
    const env = {
      city: { resolveCollisions() {} }, player: () => ({ position: pos }), vehicles: [], cordons: () => [], keys: new Set(['Space']), seaLevel: -1.5, pool: () => pool, current: () => ({ x: 1, z: 0 }),
      isCityChunk: () => true, chunkSize: 64, groundHeight: () => ground, isCrouched: () => false, vy: { get: () => vy, set: (v: number) => { vy = v; } }, swimming: { get: () => swimming, set: (v: boolean) => { swimming = v; } }, rescueFromWater() { gerettet++; }, banner() {},
    } as unknown as FootWorldEnv, { update } = createFootWorld(env);
    update(0.05); expect(swimming).toBe(false); expect(pos.y).toBe(14); // Sprung vom Turm
    pos.y = 9.4; update(0.05); expect(swimming).toBe(true); expect(pos.y).toBeCloseTo(9.4); pos.y = 8.2; update(0.05); expect(pos.y).toBeCloseTo(9.3);
    for (let k = 0; k < 4000; k++) update(0.05); expect(gerettet).toBe(0); expect(pos.x).toBe(0);
    ground = 9.6; pos.y = 9.3; update(0.05); expect(swimming).toBe(false); expect(pos.y).toBe(9.6); // Nichtschwimmerbecken
    pool = null; ground = -6; pos.y = -2.4; for (let k = 0; k < 200; k++) update(0.05); expect(swimming).toBe(true); expect(pos.y).toBeCloseTo(-2.2); expect(pos.x).toBeCloseTo(10, 0); expect(gerettet).toBe(0);
    for (let k = 0; k < 2900; k++) update(0.05); expect(gerettet).toBe(1);
  });
});
