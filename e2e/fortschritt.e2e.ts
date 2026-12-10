// Gesamtfortschritt (gameplay/completion.ts): Meldung beim Abschluss eines Bereichs, Prozent in der Statistik
import { test, expect } from '@playwright/test';

test('Fortschritt: fertiger Bereich wird gemeldet, Statistik zeigt Prozent', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await page.waitForFunction(() => (window as any).__game.story.ready); // Kapitel nachgeladen
  const steps = (s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));
  await page.evaluate(() => { (window as any).__game.progress.photoMask = 3; });
  await steps(1.2);
  await expect(page.locator('#banner')).not.toContainText('ALLES GESCHAFFT');
  await page.evaluate(() => { (window as any).__game.progress.photoMask = 7; });
  await steps(1.2);
  await expect(page.locator('#banner')).toContainText('TIERFOTOS: ALLES GESCHAFFT');

  await page.keyboard.press('Escape');
  await page.click('#menus button[data-act="stats"]');
  const table = page.locator('#menus .m-table');
  await expect(table).toContainText('Fortschritt gesamt');
  await expect(table.locator('tr').first()).toContainText('8 %'); // nur die Tierfotos (Gewicht 8)
  await expect(table).toContainText('Story-Kapitel');
  await expect(table).toContainText('Immobilien');
});
