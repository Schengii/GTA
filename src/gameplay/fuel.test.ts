import { describe, expect, it } from 'vitest';
import { BREAKDOWN_FEE, CANISTER_MAX, FRAUD_DIST, createFuel, type FuelEnv } from './fuel';

function setup(over: Partial<FuelEnv> = {}) {
  const log: string[] = [], frauds: { x: number; z: number }[] = [];
  let money = 500, hint = '';
  const fuel = createFuel({
    money: () => money, pay: (n) => { money -= n; }, stars: () => 0, banner: (t) => log.push(t), hint: (t) => { hint = t; },
    pumpNear: (x, z, r) => (Math.hypot(x, z) < r ? { x: 0, z: 0 } : null), fraud: (x, z) => frauds.push({ x, z }), pumpSound: () => {},
    ...over,
  });
  return { fuel, log, frauds, money: () => money, hint: () => hint };
}

describe('Sprit und Tankstelle', () => {
  it('Karte an der Säule: gleich bezahlt, nie mehr als das Geld hergibt, kein Tankbetrug', () => {
    const karte = () => ({ x: 0, z: 0, karte: true as const }), t = setup({ pumpNear: karte }), car = { x: 0, z: 0, fuel: 50, speed: 0 };
    t.fuel.update(car, car, false, false); expect(t.hint()).toContain('Karte'); expect(car.fuel).toBe(50);
    t.fuel.update(car, car, false, true); expect([car.fuel, t.money(), t.fuel.debt]).toEqual([100, 470, 0]);
    t.fuel.update({ x: FRAUD_DIST + 5, z: 0 }, null, false, false); expect(t.frauds).toHaveLength(0);
    let geld = 6; const arm = setup({ pumpNear: karte, money: () => geld, pay: (n) => { geld -= n; } }), c = { x: 0, z: 0, fuel: 0, speed: 0 };
    arm.fuel.update(c, c, false, true); expect(c.fuel).toBeCloseTo(10); expect(geld).toBe(0);
    arm.fuel.update(c, c, false, true); expect(c.fuel).toBeCloseTo(10); expect(arm.hint()).toContain('ABGELEHNT');
    const chef = setup({ pumpNear: karte, gratis: () => true }), d = { x: 0, z: 0, fuel: 0, speed: 0 }; chef.fuel.update(d, d, false, true); expect([d.fuel, chef.money()]).toEqual([100, 500]);
  });
  it('leerer Tank nimmt das Gas weg, die Warnung kommt je Stufe nur einmal', () => {
    const { fuel, log } = setup();
    const car = { x: 50, z: 0, fuel: 15.01, speed: 20 };
    for (let i = 0; i < 3; i++) fuel.consume(0.1, car, 1);
    expect(log.filter((t) => t.includes('FAST LEER'))).toHaveLength(1);
    car.fuel = 0.0001;
    expect(fuel.consume(1, car, 1)).toBe(0);
    expect(fuel.consume(1, car, 1)).toBe(0);
    expect(log.filter((t) => t === 'TANK LEER')).toHaveLength(1);
  });
  it('tanken auf Rechnung, bezahlen im Kiosk', () => {
    const t = setup();
    const car = { x: 1, z: 1, fuel: 50, speed: 0 };
    t.fuel.update(car, car, false, false);
    expect(t.hint()).toContain('E: tanken');
    t.fuel.update(car, car, false, true);
    expect(car.fuel).toBe(100);
    expect(t.fuel.debt).toBeCloseTo(30);
    expect(t.fuel.payDebt().ok).toBe(true);
    expect(t.money()).toBe(470);
    expect(t.fuel.payDebt().ok).toBe(false);
  });
  it('wegfahren ohne zu zahlen ist Tankbetrug', () => {
    const t = setup();
    const car = { x: 1, z: 1, fuel: 20, speed: 0 };
    t.fuel.update(car, car, false, true);
    t.fuel.update({ x: FRAUD_DIST + 5, z: 0 }, null, false, false);
    expect(t.frauds).toEqual([{ x: 0, z: 0 }]);
    expect(t.fuel.debt).toBe(0);
  });
  it('Kanister zuerst, Pannenhilfe nur bei leerem Tank und ohne Fahndung', () => {
    const t = setup();
    for (let i = 0; i < CANISTER_MAX + 2; i++) t.fuel.addCanister();
    expect(t.fuel.canisters).toBe(CANISTER_MAX);
    const car = { x: 0, z: 0, fuel: 10, speed: 0 };
    t.fuel.help(car, true);
    expect(car.fuel).toBe(40);
    t.fuel.canisters = 0;
    car.fuel = 0; t.fuel.help(car, true);
    expect(car.fuel).toBe(20); expect(t.money()).toBe(500 - BREAKDOWN_FEE);
    const w = setup({ stars: () => 2 });
    const c2 = { x: 0, z: 0, fuel: 0, speed: 0 };
    w.fuel.help(c2, true);
    expect(c2.fuel).toBe(0);
  });
});
