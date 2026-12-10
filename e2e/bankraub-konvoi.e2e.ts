// Bankraub-Variante Geldtransporter-Konvoi: Ziel wählen, Crew wählen, erstes Ziel ist der Transporter
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('Konvoi-Überfall: Ziel wählen, Crew wählen, erstes Ziel ist der Transporter', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await page.waitForFunction(() => (window as any).__game.story.ready);
  await page.evaluate(() => { const s = (window as any).__game.story; s.index = s.total; s.phase = 'done'; });
  await steps(page, 0.2);
  await page.waitForFunction(() => !!(window as any).__game.bankHeist());
  await steps(page, 0.2);
  const offer = await page.evaluate(() => (window as any).__game.bankHeist().offer as { x: number; z: number });
  await page.evaluate((o) => { (window as any).__game.player.position.set(o.x, 0, o.z); }, offer);
  await steps(page, 2);
  await page.keyboard.press('e');
  await steps(page, 0.05);
  const menu = page.locator('#menus');
  await expect(menu).toContainText('Raub planen: Ziel');
  await page.click('#menus button[data-act="choice"][data-i="2"]');
  for (const role of ['Hacker', 'Fahrer', 'Schütze']) {
    await expect(menu).toContainText(`Raub planen: ${role}`);
    await page.click('#menus button[data-act="choice"][data-i="0"]');
  }
  await steps(page, 0.2);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await steps(page, 0.1); }
  await steps(page, 0.3);
  await expect(page.locator('#story')).toContainText('Geldtransporter des Konvois');
  const run = await page.evaluate(() => { const r = (window as any).__game.bankHeist().runner; return { phase: r.phase, n: r.chapter.objectives.length }; });
  expect(run).toEqual({ phase: 'play', n: 3 });
});
