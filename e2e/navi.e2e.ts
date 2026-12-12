import { expect, test } from '@playwright/test';

test('Navi: Markierung zeigt einen Weg auf der großen Karte', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); q.tp(55, 70); q.phoneEnv.setWaypoint(240, -230, 'Test'); for (let i = 0; i < 20; i++) q.step(0.05); });
  await page.keyboard.press('KeyM');
  await expect.poll(() => page.evaluate(() => (window as any).__game.ui.state())).toBe('map');
  await page.screenshot({ path: 'test-results/navi-karte.png' });
  expect(errors).toEqual([]);
});

test('Schwierigkeit: im Menü umschalten wirkt sofort und bleibt', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); q.ui.setState('pause'); });
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.screenshot({ path: 'test-results/einstellungen.png' });
  await page.locator('button[data-key="difficulty"][data-dir="-1"]').click();
  const state = () => page.evaluate(() => { const q = (window as any).__game; return [q.stats.damageScale, q.wanted.coolScale]; });
  expect(await state()).toEqual([0.6, 1.6]);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  expect(await state()).toEqual([0.6, 1.6]);
});
