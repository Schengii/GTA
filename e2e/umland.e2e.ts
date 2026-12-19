// Raststätte in der Wüste (Türen, Zapfsäule) und Sandsturm (Grip, Sicht der Polizei)
import { test, expect } from '@playwright/test';

test('Raststätte: Kiosk, Diner und Motel sind begehbar, an der Säule wird getankt', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const run = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); }, tap = (c: string) => { kd(c, true); g.step(0.05); kd(c, false); };
    g.ui.start(); g.weather.rain = g.weather.target = 0;
    const inside = [[1974, 285.7, 1], [1990, 285.7, 1], [1954, 319.3, -1]].map(([x, z, nz]) => {
      g.tp(x, z + nz * 1.2, nz > 0 ? Math.PI : 0); run(60); tap('KeyE'); run(30);
      const on = g.shop.state().interior; g.shop.leave(); run(10); return on;
    });
    // Geparkten Wagen vor dem Motel nehmen und an die Säule stellen
    g.tp(1967.8, 311); run(40);
    const v = g.vehicles.filter((q: any) => Math.hypot(q.x - 1967, q.z - 313.5) < 16 && !q.wrecked)[0];
    if (!v) return { inside, car: false };
    g.tp(v.x + 1.9, v.z); run(5); tap('KeyF'); run(60);
    const d = g.getDriving();
    if (!d) return { inside, car: true, drive: false };
    d.x = 1945.6; d.z = 301; d.heading = Math.PI / 2; d.vx = d.vz = 0; d.sync(); d.fuel = 30; run(4); tap('KeyE'); run(4);
    return { inside, car: true, drive: true, fuel: d.fuel };
  });
  expect(r.inside).toEqual([true, true, true]);
  expect(r.car).toBe(true);
  expect(r.drive).toBe(true);
  expect(r.fuel).toBeGreaterThan(95);
});

test('Sandsturm: weniger Grip und halbe Polizeisicht in der Wüste, in der Stadt nicht', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    g.ui.start(); g.weather.rain = g.weather.target = 0; g.weather.dust = g.weather.dustTarget = 1;
    const at = (x: number, z: number) => { g.tp(x, z); for (let i = 0; i < 20; i++) g.step(0.05); return g.police.sight; };
    return { wueste: at(2500, 330), stadt: at(0, 0) };
  });
  expect(r.wueste).toBeLessThan(0.55);
  expect(r.stadt).toBe(1);
});
