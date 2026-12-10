// Erfolge: Handy-Seite listet alle, ein erfüllter Erfolg wird einmal freigeschaltet und bezahlt
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('Erfolge: Anzeige, Freischaltung und Prämie einmalig', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await steps(page, 2);

  const rows = await page.evaluate(() => (window as any).__game.phoneEnv.achievements() as { label: string; hint: string }[]);
  expect(rows.length).toBeGreaterThanOrEqual(10);
  expect(rows.every((r) => !r.label.startsWith('✓'))).toBe(true);

  const before = await page.evaluate(() => (window as any).__game.stats.money as number);
  await page.evaluate(() => { (window as any).__game.progress.distance = 1500; });
  await steps(page, 2);
  const after = await page.evaluate(() => (window as any).__game.stats.money as number);
  expect(after - before).toBe(250);
  await expect(page.locator('#banner')).toContainText('ERFOLG');
  const done = await page.evaluate(() => (window as any).__game.phoneEnv.achievements() as { label: string }[]);
  expect(done.filter((r) => r.label.startsWith('✓')).map((r) => r.label)).toEqual(['✓ Erste Meile']);

  await steps(page, 3);
  expect(await page.evaluate(() => (window as any).__game.stats.money as number)).toBe(after); // nicht doppelt
});
