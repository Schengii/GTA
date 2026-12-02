import { test, expect } from '@playwright/test';

/** Controller: ein nachgebildetes Gamepad (`window.__pad`) steuert Menü, Figur, Kamera und Auto. */
test('Controller: Menü, Laufen, Kamera, Auto, Pause', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
    (window as any).__pad = pad;
    navigator.getGamepads = () => [pad as any];
    localStorage.setItem('gta-tutorial-v1', '1');
  });
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);

  /** Setzt Knöpfe und Sticks, wartet auf eine Abfrage und lässt dann die Spielzeit laufen. */
  const pad = async (buttons: number[], axes = [0, 0, 0, 0], steps = 1) => {
    await page.evaluate(([b, a]) => { const p = (window as any).__pad; p.buttons.forEach((x: any, i: number) => { x.pressed = b.includes(i); x.value = x.pressed ? 1 : 0; }); p.axes = a; }, [buttons, axes] as const);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if (steps) await page.evaluate((n) => { for (let i = 0; i < n; i++) (window as any).__game.step(0.05); }, steps);
  };
  const A = 0, Y = 3, RT = 7, START = 9;
  const state = () => page.evaluate(() => (window as any).__game.ui.state());

  expect(await state()).toBe('menu');
  // „Spiel starten“ lädt die Seite neu (frischer Stand) und beginnt dann direkt
  const reload = page.waitForEvent('load');
  await pad([A], undefined, 0).catch(() => {});
  await reload;
  await page.waitForFunction(() => (window as any).__game?.ui.state() === 'playing');

  const where = () => page.evaluate(() => { const p = (window as any).__game.player.position; return { x: p.x, z: p.z }; });
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setTestMode(true); g.tp(55, 40, 0); g.step(0.05); });
  const p0 = await where();
  await pad([], [0, -1, 0, 0], 30); await pad([]);
  const p1 = await where();
  expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeGreaterThan(4);

  const camera = () => page.evaluate(() => { const g = (window as any).__game, c = g.camera.position, p = g.player.position; return Math.atan2(c.x - p.x, c.z - p.z); });
  const a0 = await camera();
  await pad([], [0, 0, 1, 0], 0);
  await page.waitForTimeout(400);
  await pad([], [0, 0, 0, 0], 3);
  expect(Math.abs(Math.atan2(Math.sin((await camera()) - a0), Math.cos((await camera()) - a0)))).toBeGreaterThan(0.2);

  await page.evaluate(() => { const g = (window as any).__game; g.tp(55, 40, 0); g.step(0.05); const car = new g.VehicleCls(g.SPECS.sedan, 56.5, 40, 0); g.scene.add(car.group); g.vehicles.push(car); (window as any).__car = car; });
  await pad([Y], undefined, 2); await pad([], undefined, 60);
  await pad([RT], undefined, 30);
  const speed = await page.evaluate(() => (window as any).__car.speed);
  expect(speed).toBeGreaterThan(5);
  await pad([]);

  await pad([START]); await pad([]);
  expect(await state()).toBe('paused');
  await expect(page.locator('#padinfo')).toContainText('Zu Fuß');
  await pad([START]); await pad([]);
  expect(await state()).toBe('playing');
  expect(errors).toEqual([]);
});
