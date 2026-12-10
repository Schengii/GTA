// Stromausfall: Ampeln dunkel, Verkehr hält nicht an Ampeln fest, Rückkehr nach Ablauf
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('Stromausfall: Meldung, kein Halt an Ampeln, danach wieder Strom', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await steps(page, 5);
  expect(await page.evaluate(() => (window as any).__game.blackout.out)).toBe(false);

  // höchste Zahl der Wagen, die wegen einer Ampel halten, über 40 s
  const maxHeld = (sec: number) => page.evaluate((n) => {
    const q = (window as any).__game; let max = 0;
    for (let i = 0; i < n; i++) { q.step(0.05); const c = (q.traffic.ais as any[]).filter((a) => a.why === 'signal').length; if (c > max) max = c; }
    return max;
  }, Math.ceil(sec / 0.05));
  const normal = await maxHeld(40);
  expect(normal).toBeGreaterThan(0); // sonst sagt der Test nichts

  await page.evaluate(() => (window as any).__game.blackout.force(true));
  await steps(page, 3);
  expect(await page.evaluate(() => (window as any).__game.blackout.out)).toBe(true);
  expect(await maxHeld(40)).toBe(0);

  // Ablauf: nach OUTAGE_MAX ist der Strom zurück
  await steps(page, 60);
  expect(await page.evaluate(() => (window as any).__game.blackout.out)).toBe(false);
});
