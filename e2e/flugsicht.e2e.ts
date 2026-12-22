import { expect, test } from '@playwright/test';

/** Aus der Luft reicht die Sicht über die Stadt (world/farCity.ts), am Boden bleibt alles beim Alten. */
test('Flugsicht: Fernstadt erscheint in der Höhe und verschwindet am Boden und bei Regen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const at = (y: number, rain = 0) => page.evaluate(([y, rain]) => {
    const g = (window as any).__game;
    g.setTime(0.5); g.weather.rain = rain; g.look(-330, y, -420, 0, 20, 0);
    return g.airView(1);
  }, [y, rain]);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  const ground = await at(5);
  expect(ground.on).toBe(false);
  expect(ground.far).toBeLessThanOrEqual(450);
  // Stadt-Chunks kommen aus dem Web Worker
  await expect.poll(async () => (await at(110)).tiles, { timeout: 60_000 }).toBeGreaterThan(30);
  const air = await at(110);
  expect(air.on).toBe(true);
  expect(air.far).toBeGreaterThan(ground.far * 2.5);
  expect(air.fog).toBeLessThan(air.far);
  expect((await at(110, 1)).on).toBe(false);
  expect((await at(5)).far).toBeCloseTo(ground.far, 0);
  expect(errors).toEqual([]);
});
