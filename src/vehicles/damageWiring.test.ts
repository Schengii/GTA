import { describe, expect, it, vi } from 'vitest';
import { createVehicleDamage, type DamageEnv } from './damageWiring';
import type { Smashed } from '../world/chunkManager';
import type { Vehicle } from './vehicle';

const mkVehicle = (o: Record<string, unknown> = {}) => {
  const v = { x: 0, z: 0, heading: 0, speed: 10, vx: 0, vz: 0, hp: 100, burn: 0, wrecked: false, lastImpact: 0, softHits: new Set<{ x: number; z: number }>(), paint: 0xff0000, site: false,
    spec: { kind: 'car', length: 4.5, style: 'sedan' } as Record<string, unknown>,
    damage: vi.fn((d: number) => { v.hp -= d; if (v.hp <= 0) v.wrecked = true; return v.wrecked; }), ...o };
  return v as typeof v & Vehicle;
};

function setup(vehicles: ReturnType<typeof mkVehicle>[], over: Partial<Record<string, unknown>> = {}) {
  const smash: Smashed[] = [];
  const log = { hurt: [] as number[][], eject: [] as number[][], crime: [] as number[], shake: [] as number[], report: [] as number[][], fling: 0, topple: 0, burst: 0, repair: [] as number[][], sfx: [] as number[], police: [] as boolean[], smashAt: [] as number[][] };
  const env = {
    vehicles,
    city: { smashProps: (x: number, z: number, r: number, p: number) => { log.smashAt.push([x, z, r, p]); return smash.splice(0); } },
    particles: { sparks: vi.fn(), fireball: vi.fn(), debris: vi.fn(), flames: vi.fn(), smoke: vi.fn() },
    sfx: { crash: (n: number) => log.sfx.push(n), shot: vi.fn() },
    debris: { fling: () => { log.fling++; }, topple: () => { log.topple++; return {}; }, burst: () => { log.burst++; } },
    repairCrew: { report: (x: number, z: number) => log.repair.push([x, z]) },
    police: { report: (x: number, z: number, w: boolean) => { log.report.push([x, z]); log.police.push(w); } },
    pedestrians: { alarm: vi.fn(), blast: vi.fn(() => 0) },
    driving: () => null,
    player: () => ({ x: 0, z: 0 }),
    hurt: (a: number, t?: number) => log.hurt.push([a, t ?? NaN]),
    eject: (x: number, z: number) => log.eject.push([x, z]),
    shake: (a: number) => log.shake.push(a),
    crime: (p: number) => log.crime.push(p),
    ...over,
  } as unknown as DamageEnv;
  return { dmg: createVehicleDamage(env), env, log, smash };
}

describe('Aufprallschaden', () => {
  it('kleine Aufpralle (bis 6) richten nichts an, harte verbrauchen lastImpact', () => {
    const v = mkVehicle({ lastImpact: 5 });
    const { dmg } = setup([v]);
    dmg.update(0.05);
    expect(v.damage).toHaveBeenCalledWith(0);
    expect(v.lastImpact).toBe(0);
    v.lastImpact = 16; v.damage.mockClear();
    dmg.update(10);
    expect(v.damage).toHaveBeenCalledWith(17); // (16 - 6) * 1.7
    expect(v.lastImpact).toBe(0);
  });
  it('Schleifen an der Wand zählt nicht Bild für Bild (Pause 0,5 s)', () => {
    const v = mkVehicle({ lastImpact: 16 });
    const { dmg } = setup([v]);
    dmg.update(0.05);
    v.lastImpact = 16; v.damage.mockClear();
    dmg.update(0.05);
    expect(v.damage).toHaveBeenCalledWith(0);
    v.lastImpact = 16; v.damage.mockClear();
    dmg.update(0.6);
    expect(v.damage).toHaveBeenCalledWith(17);
  });
  it('zerbrechliche Fahrzeuge nehmen mehr Schaden', () => {
    const v = mkVehicle({ lastImpact: 16, spec: { kind: 'car', length: 4, fragile: 2 } });
    setup([v]).dmg.update(1);
    expect(v.damage).toHaveBeenCalledWith(34);
  });
  it('Motorradfahrer spüren harte Stürze, bei sanften Stößen nichts', () => {
    const bike = mkVehicle({ lastImpact: 20, spec: { kind: 'bike', length: 2 } });
    const a = setup([bike], { driving: () => bike });
    a.dmg.update(1);
    expect(a.log.hurt).toEqual([[12, 1]]);
    const soft = mkVehicle({ lastImpact: 9, spec: { kind: 'bike', length: 2 } });
    const b = setup([soft], { driving: () => soft });
    b.dmg.update(1);
    expect(b.log.hurt).toEqual([]);
  });
  it('schwerer Unfall nahe am Spieler ruft eine Streife, Polizeiwagen und weit Entfernte nicht', () => {
    const car = mkVehicle({ lastImpact: 20 });
    const a = setup([car]); a.dmg.update(1);
    expect(a.log.police).toEqual([true]);
    const cop = mkVehicle({ lastImpact: 20, spec: { kind: 'car', length: 4, style: 'police' } });
    const b = setup([cop]); b.dmg.update(1); expect(b.log.report).toEqual([]);
    const far = mkVehicle({ lastImpact: 20, x: 500 });
    const c = setup([far]); c.dmg.update(1); expect(c.log.report).toEqual([]);
  });
});

describe('Straßenmöbel zerschlagen', () => {
  const s = (o: Partial<Smashed>): Smashed => ({ x: 1, z: 1, h: 1, color: 0x888888, ...o });
  it('Laterne kippt, meldet den Bautrupp und funkt; Kegel fliegt; Schild kippt; Rest zerbirst', () => {
    const v = mkVehicle({ lastImpact: 8 });
    const a = setup([v]);
    a.smash.push(s({ pole: 'lamp', restore: () => {} }), s({ soft: 'cone' }), s({ soft: 'sign' }), s({}));
    a.dmg.update(1);
    expect(a.log.repair.length).toBe(1);
    expect(a.log.topple).toBe(2); expect(a.log.fling).toBe(1); expect(a.log.burst).toBe(1);
    expect(a.log.smashAt[0][3]).toBe(8);
  });
  it('durchfahrene weiche Hindernisse werden umgeworfen und die Liste geleert', () => {
    const v = mkVehicle();
    v.softHits.add({ x: 3, z: 4 });
    const a = setup([v]);
    a.smash.push(s({ soft: 'cone' }));
    a.dmg.update(0.05);
    expect(a.log.fling).toBe(1);
    expect(v.softHits.size).toBe(0);
    expect(a.log.smashAt[0].slice(0, 3)).toEqual([3, 4, 0.05]);
  });
  it('weit vom Spieler wird nichts zerschlagen, aber die Liste trotzdem geleert', () => {
    const v = mkVehicle({ x: 400 });
    v.softHits.add({ x: 3, z: 4 }); v.lastImpact = 9;
    const a = setup([v]);
    a.dmg.update(1);
    expect(a.log.smashAt).toEqual([]);
    expect(v.softHits.size).toBe(0);
  });
});

describe('Explosion', () => {
  it('Wrack explodiert; Nachbarn werden weggedrückt und beschädigt, Ferne nicht', () => {
    const v = mkVehicle({ lastImpact: 60, hp: 10 });
    const nearCar = mkVehicle({ x: 3 }), farCar = mkVehicle({ x: 30 });
    const a = setup([v, nearCar, farCar]);
    a.dmg.update(1);
    expect(v.wrecked).toBe(true);
    expect(a.env.sfx.shot).toHaveBeenCalledWith('boom');
    expect(a.env.particles.fireball).toHaveBeenCalled();
    expect(nearCar.damage).toHaveBeenCalledWith(25);
    expect(nearCar.vx).toBeGreaterThan(0);
    expect(farCar.damage).not.toHaveBeenCalled();
    expect(a.log.hurt).toEqual([[45, NaN]]); // Spieler steht auf 0 m daneben
  });
  it('im eigenen Wagen wird der Spieler herausgeschleudert und verletzt', () => {
    const v = mkVehicle({ heading: 0 });
    const a = setup([v], { driving: () => v });
    a.dmg.explode(v);
    expect(a.log.eject[0][0]).toBeCloseTo(3);
    expect(a.log.eject[0][1]).toBeCloseTo(0);
    expect(a.log.hurt).toEqual([[35, NaN]]);
  });
  it('getötete Passanten zählen als Straftat, Große Fahrzeuge brennen stärker', () => {
    const big = mkVehicle({ spec: { kind: 'truck', length: 9 }, x: 100 });
    const a = setup([big], { pedestrians: { alarm: vi.fn(), blast: () => 3 } });
    a.dmg.explode(big);
    expect(a.log.crime).toEqual([4.5]);
    expect(a.env.particles.fireball).toHaveBeenCalledWith(100, 0.4, 0, 1.6);
    expect(a.log.hurt).toEqual([]); // 100 m entfernt
  });
});

describe('Brand und Rauch', () => {
  it('Wrack brennt herunter, Flammen schwinden, Passanten werden gewarnt', () => {
    const v = mkVehicle({ wrecked: true, burn: 20, hp: 0 });
    const a = setup([v]);
    a.dmg.update(0.1);
    expect(v.burn).toBeCloseTo(19.9);
    expect(a.env.particles.flames).toHaveBeenCalled();
    a.dmg.update(1.39); a.dmg.update(0.02); // Uhr überschreitet 1,5 s: Warnung an Passanten
    expect(a.env.pedestrians.alarm).toHaveBeenCalled();
  });
  it('angeschlagenes Auto (unter 40 Leben) raucht, dunkel unter 20', () => {
    const v = mkVehicle({ hp: 30 });
    const a = setup([v]);
    a.dmg.update(0.1);
    expect(a.env.particles.smoke).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 1.0, 0xbbbbbb);
    const w = mkVehicle({ hp: 10 });
    const b = setup([w]);
    b.dmg.update(0.1);
    expect(b.env.particles.smoke).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 1.0, 0x222222);
  });
  it('gesunde Autos und Brände weit weg erzeugen keine Partikel', () => {
    const ok = mkVehicle(), far = mkVehicle({ hp: 10, x: 500 });
    const a = setup([ok, far]);
    a.dmg.update(1);
    expect(a.env.particles.smoke).not.toHaveBeenCalled();
  });
});
