import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
}
const phoneOpen = (page: Page) => page.evaluate(() => (window as any).__game.phone.open as boolean);
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('gta-keys-v1'));

test('B3: Handy von P auf O legen, Konflikt wird abgelehnt, Belegung überlebt Neuladen', async ({ page }) => {
  await start(page);

  // Pausenmenü → Einstellungen → Tastenbelegung
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('pause'); g.step(0.05); });
  await page.click('#menus button[data-act="settings"]');
  await page.click('#menus button[data-act="keys"]');
  await expect(page.locator('#menus .m-title')).toHaveText('Tastenbelegung');

  // Handy auf O
  await page.click('#menus button[data-act="rebind"][data-code="KeyP"]');
  await expect(page.locator('#menus .m-msg')).toContainText('Neue Taste');
  await page.keyboard.press('KeyO');
  await expect(page.locator('#menus .m-msg')).toContainText('Gespeichert');
  expect(await stored(page)).toBe('{"KeyP":"KeyO"}');
  await expect(page.locator('#menus button[data-act="rebind"][data-code="KeyP"]')).toHaveText('O *');

  // Konflikt: Karte (M) auf O ist abgelehnt, nichts ändert sich
  await page.click('#menus button[data-act="rebind"][data-code="KeyM"]');
  await page.keyboard.press('KeyO');
  await expect(page.locator('#menus .m-msg')).toContainText('schon belegt');
  expect(await stored(page)).toBe('{"KeyP":"KeyO"}');

  // Esc beim Warten bricht ab, ohne das Spiel fortzusetzen
  await page.click('#menus button[data-act="rebind"][data-code="KeyM"]');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('paused');

  // Zurück ins Spiel: O öffnet das Handy, P nicht mehr
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('resume'); g.step(0.05); });
  await page.keyboard.press('KeyP');
  expect(await phoneOpen(page)).toBe(false);
  await page.keyboard.press('KeyO');
  expect(await phoneOpen(page)).toBe(true);
  await page.keyboard.press('KeyO');
  expect(await phoneOpen(page)).toBe(false);

  // Neuladen: Belegung bleibt
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  expect(await stored(page)).toBe('{"KeyP":"KeyO"}');
  await page.keyboard.press('KeyO');
  expect(await phoneOpen(page)).toBe(true);
});

test('B3: Standard wiederherstellen stellt P als Handy-Taste zurück', async ({ page }) => {
  await start(page);
  await page.evaluate(() => { localStorage.setItem('gta-keys-v1', '{"KeyP":"KeyO"}'); });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.ui.setState('pause'); g.step(0.05); });
  await page.click('#menus button[data-act="settings"]');
  await page.click('#menus button[data-act="keys"]');
  await page.click('#menus button[data-act="keysreset"]');
  expect(await stored(page)).toBe('{}');
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('resume'); g.step(0.05); });
  await page.keyboard.press('KeyP');
  expect(await phoneOpen(page)).toBe(true);
});
