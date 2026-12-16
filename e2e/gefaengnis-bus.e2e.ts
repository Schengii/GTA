import { expect, test } from '@playwright/test';
import { ZOB_CENTER } from '../src/world/busStation';

/** Spielfluss, der bisher nie geprüft war: Ausbruch aus der Zelle und der Busbahnhof am Hauptbahnhof. */
test('Gefängnis: Gitter durchsägen bricht aus, Fahndung steigt, nur ohne Wache beim Sägen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    g.ui.start(); g.ui.setTestMode(false); g.setTime(0.4); g.step(0.05);
    g.jailTest.start(2); for (let i = 0; i < 5; i++) g.step(0.05);
    const out: any = { inside: g.shop.state().interior, caught: 0 };
    let sawing = false;
    for (let i = 0; i < 6000 && g.jailTest.state(); i++) { // höchstens 300 s
      const phase = g.jailTest.state().guard.phase, want = phase === 'away';
      if (want !== sawing) { kd('KeyF', want); sawing = want; }
      g.step(0.05);
    }
    kd('KeyF', false); g.step(0.05);
    out.jailLeft = !!g.jailTest.state(); out.outside = !g.shop.state().interior; out.stars = g.wanted.stars;
    return out;
  });
  expect(r.inside).toBe(true);
  expect(r.jailLeft).toBe(false);
  expect(r.outside).toBe(true);
  expect(r.stars).toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Busbahnhof: Busse fahren die Plätze an, ohne Fehler oder NaN', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(([zx, zz]) => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.setTime(0.4); g.step(0.05);
    g.tp(zx, zz); for (let i = 0; i < 20; i++) g.step(0.05);
    let busMax = 0, bad = 0, near = 0;
    for (let i = 0; i < 2400; i++) { // 120 s
      g.step(0.05);
      const buses = g.traffic.buses ?? [];
      busMax = Math.max(busMax, buses.length);
      for (const b of buses) { const v = b.vehicle; if (!Number.isFinite(v.x + v.z + v.heading)) bad++; if (Math.hypot(v.x - zx, v.z - zz) < 80) near++; }
    }
    return { busMax, bad, near };
  }, [ZOB_CENTER.x, ZOB_CENTER.z]);
  expect(r.bad).toBe(0);
  expect(r.busMax).toBeGreaterThan(0);
  expect(r.near).toBeGreaterThan(0); // mindestens ein Bus kommt in die Nähe des Busbahnhofs
  expect(errors).toEqual([]);
});

test('Mission: abgelaufene Zeit kostet 5 % der Prämie', async ({ page }) => {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.setTime(0.4); g.step(0.05); g.tp(12, 62); for (let i = 0; i < 10; i++) g.step(0.05);
    g.stats.earn(5000);
    for (let t = 0; t < 40 && !g.missions.def; t++) { g.missions.forceOffer(12, 62); g.tp(g.missions.offer.x, g.missions.offer.z); for (let i = 0; i < 5 && !g.missions.def; i++) g.step(0.05); }
    const def = g.missions.def;
    if (!def) return { started: false };
    const before = g.stats.money;
    g.missions.timeLeft = 0.01; g.step(0.05);
    return { started: true, reward: def.reward, lost: before - g.stats.money, phase: g.missions.phase };
  });
  expect(r.started).toBe(true);
  expect(r.lost).toBe(Math.round(r.reward! * 0.05));
});
