import { describe, expect, it } from 'vitest';
import { GUARD_INTERVAL, ALARM_AT, SHOP_THREAT_TIME, SHOP_TILL_TIME, VAN_BREACH_TIME, VAN_SURRENDER_TIME, createShopHoldup, createVanHeist } from './holdup';

const shopEnv = (rnd = 0) => {
  const log: string[] = [], clerk = { handsUp: () => {}, crouch: () => {}, animate: () => {} };
  return { log, env: { clerk: () => clerk, rnd: () => rnd, banner: (t: string) => log.push(t), crime: (p: number) => log.push(`crime${p}`), alarm: (b: boolean) => log.push(b ? 'alarmBank' : 'alarm'), pay: () => { log.push('pay'); return 200; } } };
};
const run = (u: (dt: number) => void, s: number) => { for (let i = 0; i < Math.round(s / 0.05); i++) u(0.05); };

describe('Laden-Überfall', () => {
  it('Bedrohung, Kasse, Auszahlung genau einmal', () => {
    const { env, log } = shopEnv(0.9);
    const h = createShopHoldup(env);
    h.start(false);
    expect(h.phase).toBe('threat');
    run((dt) => h.update(dt, true), SHOP_THREAT_TIME + 0.1);
    expect(h.phase).toBe('till');
    run((dt) => h.update(dt, true), SHOP_TILL_TIME + 0.1);
    expect(h.phase).toBe('paid');
    expect(log.filter((l) => l === 'pay').length).toBe(1);
    run((dt) => h.update(dt, true), 2);
    expect(h.phase).toBe('idle');
  });
  it('stiller Alarm nur mit Zufall; bei der Bank immer; spätestens zum Schluss Polizei', () => {
    const a = shopEnv(0.1), b = shopEnv(0.9), c = shopEnv(0.9);
    for (const [e, bank] of [[a, false], [b, false], [c, true]] as const) {
      const h = createShopHoldup(e.env); h.start(bank);
      run((dt) => h.update(dt, true), SHOP_THREAT_TIME + SHOP_TILL_TIME * ALARM_AT + 0.2);
    }
    expect(a.log).toContain('alarm'); expect(b.log).not.toContain('alarm'); expect(c.log).toContain('alarmBank');
    const d = shopEnv(0.9), h2 = createShopHoldup(d.env); h2.start(false);
    run((dt) => h2.update(dt, true), SHOP_THREAT_TIME + SHOP_TILL_TIME + 0.2);
    expect(d.log).toContain('alarm');
  });
  it('Weggehen bricht ab, ohne Beute', () => {
    const { env, log } = shopEnv();
    const h = createShopHoldup(env); h.start(false);
    run((dt) => h.update(dt, true), SHOP_THREAT_TIME + 0.5);
    h.update(0.05, false);
    expect(h.phase).toBe('idle');
    expect(log).not.toContain('pay');
  });
});

describe('Transporter-Überfall', () => {
  it('Besatzung raus, Heck aufbrechen nur in Reichweite, dann Beute', () => {
    const log: string[] = []; let door = 0;
    const h = createVanHeist({ evacuate: () => log.push('out'), openDoor: (k) => { door = k; }, dropLoot: () => log.push('loot'), banner: () => {}, crime: () => log.push('crime'), pay: () => { log.push('pay'); return 3000; } });
    h.start(); h.start();
    expect(log.filter((l) => l === 'out').length).toBe(1);
    run((dt) => h.update(dt, false), VAN_SURRENDER_TIME + 0.1);
    expect(h.phase).toBe('breach');
    run((dt) => h.update(dt, false), 5);
    expect(h.phase).toBe('breach'); expect(door).toBe(0);
    run((dt) => h.update(dt, true), VAN_BREACH_TIME / 2);
    expect(door).toBeGreaterThan(0.4); expect(door).toBeLessThan(0.7);
    run((dt) => h.update(dt, true), VAN_BREACH_TIME);
    expect(h.phase).toBe('done');
    expect(log.filter((l) => l === 'pay').length).toBe(1);
  });
});

describe('Wachmann im Geldtransporter', () => {
  it('schießt im Takt, bis das Heck offen ist, und flieht dann', () => {
    let shots = 0, fled = 0;
    const mk = (guard: boolean) => createVanHeist({ evacuate: () => {}, openDoor: () => {}, dropLoot: () => {}, banner: () => {}, crime: () => {}, pay: () => 1, guardFire: () => { shots++; }, guardFlee: () => { fled++; } }, guard);
    const h = mk(true); h.start();
    run((dt) => h.update(dt, true), VAN_SURRENDER_TIME + 0.1);
    run((dt) => h.update(dt, true), VAN_BREACH_TIME + 0.2);
    expect(h.phase).toBe('done');
    expect(shots).toBeGreaterThanOrEqual(Math.floor(VAN_BREACH_TIME / GUARD_INTERVAL) - 1);
    expect(shots).toBeLessThanOrEqual(Math.ceil(VAN_BREACH_TIME / GUARD_INTERVAL));
    expect(fled).toBe(1);
    shots = 0; fled = 0;
    const h2 = mk(false); h2.start();
    run((dt) => h2.update(dt, true), 10);
    expect(shots).toBe(0); expect(fled).toBe(0);
  });
});
