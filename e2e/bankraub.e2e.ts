// Bankraub (gameplay/bankHeist.ts): nach der Story nachgeladen, Planung am Kontakt mit Crew-Wahl, Start des Kapitels
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('Bankraub: Angebot nach der Story, Crew wählen, Kapitel beginnt', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await page.waitForFunction(() => (window as any).__game.story.ready);
  // vorher kein Bankraub
  await steps(page, 1);
  expect(await page.evaluate(() => (window as any).__game.bankHeist())).toBeNull();
  // Hauptstory fertig: Bankraub wird nachgeladen und angeboten
  await page.evaluate(() => { const s = (window as any).__game.story; s.index = s.total; s.phase = 'done'; });
  await steps(page, 0.2);
  await page.waitForFunction(() => !!(window as any).__game.bankHeist());
  await steps(page, 0.2);
  const offer = await page.evaluate(() => (window as any).__game.bankHeist().offer as { x: number; z: number } | null);
  expect(offer).not.toBeNull();

  // zum Kontakt, E: Planung
  await page.evaluate((o) => { const q = (window as any).__game; q.player.position.set(o.x, 0, o.z); }, offer!);
  await steps(page, 2);
  await expect(page.locator('#hint')).toContainText('Bankraub planen');
  await page.keyboard.press('e');
  await steps(page, 0.05);
  const menu = page.locator('#menus');
  await expect(menu).toContainText('Raub planen: Ziel');
  await page.click('#menus button[data-act="choice"][data-i="0"]');
  await expect(menu).toContainText('Raub planen: Hacker');
  await page.click('#menus button[data-act="choice"][data-i="0"]');
  await expect(menu).toContainText('Raub planen: Fahrer');
  await page.click('#menus button[data-act="choice"][data-i="1"]');
  await expect(menu).toContainText('Raub planen: Schütze');
  await page.click('#menus button[data-act="choice"][data-i="0"]');
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('playing');

  // Intro mit Vera, dann erstes Ziel
  await steps(page, 0.2);
  await expect(page.locator('#dialogWho')).toHaveText('Vera');
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await steps(page, 0.1); }
  await steps(page, 0.3);
  await expect(page.locator('#story')).toContainText('Fluchtwagen holen');
  const run = await page.evaluate(() => { const r = (window as any).__game.bankHeist().runner; return { phase: r.phase, reward: r.chapter.reward }; });
  expect(run).toEqual({ phase: 'play', reward: Math.round(40000 * (1 - 0.15 - 0.04 - 0.15)) });

  // Tod: Raub zurück zum Kontakt (Crew bleibt), das Ziel „Fluchtwagen holen“ ist weg
  await page.evaluate(() => { (window as any).__game.ui.setTestMode(true); (window as any).__game.stats.health = 0; });
  await steps(page, 1);
  await expect(page.locator('#story')).not.toContainText('Fluchtwagen holen');
  expect(['offer', 'intro']).toContain(await page.evaluate(() => (window as any).__game.bankHeist().runner?.phase)); // am Kontakt startet das Intro gleich wieder
});
