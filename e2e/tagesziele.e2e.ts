// Tagesziele: drei Ziele im Handy, Zuwachs der Statistik zahlt einmal aus, neuer Spieltag erneuert sie
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('Tagesziele: Anzeige, Auszahlung, neuer Tag', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await steps(page, 2);
  const goals = await page.evaluate(() => (window as any).__game.phoneEnv.goals() as { label: string; hint: string }[]);
  expect(goals).toHaveLength(3);
  expect(goals[0].hint).toContain('0 /');

  // alle Messwerte kräftig erhöhen: alle drei Ziele sind erfüllt
  const before = await page.evaluate(() => (window as any).__game.stats.money as number);
  await page.evaluate(() => {
    const p = (window as any).__game.progress as Record<string, number>;
    p.distance += 20000; p.kills += 50; p.racesWon += 5; p.dutyJobs += 5; p.pickups += 20; p.holdups += 5; p.photoMask |= 1; p.stuntMask |= 1;
  });
  await steps(page, 2);
  const after = await page.evaluate(() => (window as any).__game.stats.money as number);
  expect(after).toBeGreaterThan(before);
  const done = await page.evaluate(() => (window as any).__game.phoneEnv.goals() as { hint: string }[]);
  expect(done.every((g) => g.hint.startsWith('erledigt'))).toBe(true);

  // nicht doppelt
  await steps(page, 3);
  expect(await page.evaluate(() => (window as any).__game.stats.money as number)).toBe(after);

  // nächster Spieltag
  await page.evaluate(() => { (window as any).__game.progress.playSeconds += 600; });
  await steps(page, 2);
  const next = await page.evaluate(() => (window as any).__game.phoneEnv.goals() as { hint: string }[]);
  expect(next.some((g) => !g.hint.startsWith('erledigt'))).toBe(true);
});
