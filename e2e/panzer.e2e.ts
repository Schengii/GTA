import { test, expect } from '@playwright/test';

/**
 * Kampfpanzer: im Kommando der Militärbasis kaufen (Artikel 5), einsteigen ohne Fahndung (eigener Panzer),
 * Kanone auf einen Wagen vor dem Rohr abfeuern: Granate schlägt ein, der Wagen ist danach zerstört.
 */
test('Panzer kaufen, einsteigen und mit der Kanone ein Auto zerstören', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, out: any = {};
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const tap = (c: string) => { kd(c, true); g.step(0.05); kd(c, false); g.step(0.05); };
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    // Kommando: Eingang an der Westseite des Stabsgebäudes
    const door = { x: 3145.2, z: 112 };
    g.tp(door.x - 3, door.z, Math.PI / 2); for (let i = 0; i < 40; i++) g.step(0.05);
    g.stats.money = 90000;
    g.shop.enter('military', door.x, door.z); g.step(0.05);
    for (let i = 0; i < 60; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    tap('KeyE'); out.menu = g.shop.state().menu;
    const before = g.owned.length;
    tap('Digit5');
    out.bought = g.owned.length - before; out.money = g.stats.money;
    tap('KeyE'); g.shop.leave(); for (let i = 0; i < 20; i++) g.step(0.05);
    const tank = g.owned.find((o: any) => o.key === 'tank')?.v;
    out.tank = !!tank;
    if (!tank) return out;
    // Einsteigen: eigener Panzer gilt nicht als geklaut
    g.police.clear(); g.wanted.clear();
    g.tp(tank.x, tank.z + 2.8, 0); g.step(0.05);
    tap('KeyF'); for (let i = 0; i < 60; i++) g.step(0.05);
    out.driving = g.getDriving()?.spec?.name ?? null;
    out.stars = g.wanted.stars;
    // Ziel: Limousine 35 m vor dem Rohr (Panzer schaut nach Westen)
    const h = tank.heading, tx = tank.x + Math.sin(h) * 35, tz = tank.z + Math.cos(h) * 35;
    const car = new g.VehicleCls(g.SPECS.sedan, tx, tz, h + Math.PI / 2);
    g.scene.add(car.group); g.vehicles.push(car);
    for (let i = 0; i < 40; i++) g.step(0.05); // Turm richtet sich nach der Kamera hinter dem Panzer aus
    out.turret = Math.round(tank.turret.rotation.y * 100) / 100;
    const shots0 = g.progress.shots;
    kd('KeyG', true); g.step(0.05); kd('KeyG', false);
    out.fired = g.progress.shots - shots0;
    for (let i = 0; i < 40; i++) g.step(0.05);
    out.carWrecked = car.wrecked; out.carHp = Math.round(car.hp);
    return out;
  });
  console.log('Panzer:', JSON.stringify(r));
  expect(r.menu).toBe('military');
  expect(r.bought).toBe(1);
  expect(r.money).toBe(90000 - 75000);
  expect(r.tank).toBe(true);
  expect(r.driving).toBe('Kampfpanzer');
  expect(r.stars).toBeLessThan(3); // Betreten der Basis kann einen Stern geben; ein geklauter Panzer gäbe 4
  expect(r.fired).toBe(1);
  expect(r.carWrecked || r.carHp < 30, JSON.stringify(r)).toBe(true);
  expect(errors).toEqual([]);
});
