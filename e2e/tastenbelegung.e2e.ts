import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/?seed=1&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
}
const phoneOpen = (page: Page) => page.evaluate(() => (window as any).__game.phone.open as boolean);
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('gta-keys-v1'));

test('B3: Handy von P auf R legen, Konflikt wird abgelehnt, Belegung überlebt Neuladen', async ({ page }) => {
  await start(page);

  // Pausenmenü → Einstellungen → Tastenbelegung
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('pause'); g.step(0.05); });
  await page.click('#menus button[data-act="settings"]');
  await page.click('#menus button[data-act="keys"]');
  await expect(page.locator('#menus .m-title')).toHaveText('Tastenbelegung');

  // Handy auf R
  await page.click('#menus button[data-act="rebind"][data-code="KeyP"]');
  await expect(page.locator('#menus .m-msg')).toContainText('Neue Taste');
  await page.keyboard.press('KeyR');
  await expect(page.locator('#menus .m-msg')).toContainText('Gespeichert');
  expect(await stored(page)).toBe('{"KeyP":"KeyR"}');
  await expect(page.locator('#menus button[data-act="rebind"][data-code="KeyP"]')).toHaveText('R *');

  // Konflikt: Karte (M) auf R ist abgelehnt, nichts ändert sich
  await page.click('#menus button[data-act="rebind"][data-code="KeyM"]');
  await page.keyboard.press('KeyR');
  await expect(page.locator('#menus .m-msg')).toContainText('schon belegt');
  expect(await stored(page)).toBe('{"KeyP":"KeyR"}');

  // Esc beim Warten bricht ab, ohne das Spiel fortzusetzen
  await page.click('#menus button[data-act="rebind"][data-code="KeyM"]');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('paused');

  // Zurück ins Spiel: R öffnet das Handy, P nicht mehr
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('resume'); g.step(0.05); });
  await page.keyboard.press('KeyP');
  expect(await phoneOpen(page)).toBe(false);
  await page.keyboard.press('KeyR');
  expect(await phoneOpen(page)).toBe(true);
  await page.keyboard.press('KeyR');
  expect(await phoneOpen(page)).toBe(false);

  // Neuladen: Belegung bleibt
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  expect(await stored(page)).toBe('{"KeyP":"KeyR"}');
  await page.keyboard.press('KeyR');
  expect(await phoneOpen(page)).toBe(true);
});

test('B3: Standard wiederherstellen stellt P als Handy-Taste zurück', async ({ page }) => {
  await start(page);
  await page.evaluate(() => { localStorage.setItem('gta-keys-v1', '{"KeyP":"KeyR"}'); });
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

test('N3: Hinweise im Spiel nennen die belegte Taste statt der Standardtaste', async ({ page }) => {
  await page.goto('/?seed=1&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { localStorage.setItem('gta-keys-v1', '{"KeyE":"KeyT"}'); });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); });
  // Marktstand suchen und davor stellen
  const hint = await page.evaluate(() => {
    const g = (window as any).__game;
    let st: any = null;
    for (let x = -700; x <= 700 && !st; x += 140) for (let z = -700; z <= 700 && !st; z += 140) { g.tp(x, z, 0); for (let i = 0; i < 2; i++) g.step(0.05); const a = g.city.stallsNear(x, z, 160); if (a.length) st = a[0]; }
    g.tp(st.x, st.z - st.back * 2.0, 0);
    for (let i = 0; i < 12; i++) g.step(0.05);
    return document.getElementById('hint')!.textContent;
  });
  expect(hint).toContain('T: Marktstand');
  expect(hint).not.toContain('E: Marktstand');
  // und die Hilfe verweist auf die Belegung
  await page.keyboard.press('KeyH');
  expect(await page.locator('#help').textContent()).toContain('Tastenbelegung');
});
