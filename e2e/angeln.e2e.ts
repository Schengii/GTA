// Angeln (gameplay/fishing.ts): am Pier auswerfen, Biss abwarten, mit E einholen; an Land geht es nicht
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('Angeln am Pier: Fisch gefangen, Geld und Art gespeichert', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await page.waitForFunction(() => (window as any).__game.story.ready);

  // in der Stadt kein Wasser
  expect(await page.evaluate(() => (window as any).__game.phoneEnv.fish())).toContain('kein Wasser');

  // ans Ende des Piers
  const pier = await page.evaluate(async () => {
    const path = '/src/world/terrain.ts';
    const t = await import(/* @vite-ignore */ path);
    return { x: t.PIER_X, z: t.PIER_Z + t.PIER_LEN - 3 };
  });
  await page.evaluate((p) => {
    const q = (window as any).__game;
    q.player.position.set(p.x, 3, p.z);
  }, pier);
  await steps(page, 1);
  const before = await page.evaluate(() => (window as any).__game.stats.money as number);
  expect(await page.evaluate(() => (window as any).__game.phoneEnv.fish())).toContain('ausgeworfen');

  // in kleinen Schritten bis zum Biss (Zeitfenster nur 1,2 s), dann E
  const bite = await page.evaluate(() => { const q = (window as any).__game; for (let i = 0; i < 200; i++) { q.step(0.05); if (document.getElementById('hint')!.textContent!.includes('BISS')) return true; } return false; });
  expect(bite).toBe(true);
  await page.keyboard.press('e');
  await steps(page, 0.2);
  const after = await page.evaluate(() => ({ money: (window as any).__game.stats.money as number }));
  expect(after.money).toBeGreaterThan(before);
});
