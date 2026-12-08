// Speicherplätze (gameplay/saveSlots.ts): Speichern unter, Wechsel mit Neuladen, Export und Import über das Pausemenü
import { test, expect, type Page } from '@playwright/test';

const money = (page: Page) => page.evaluate(() => (window as any).__game.stats.money as number);
const stored = (page: Page, key: string) => page.evaluate((k) => { const r = localStorage.getItem(k); return r ? JSON.parse(r).money as number : null; }, key);
const ready = (page: Page) => page.waitForFunction(() => !!(window as any).__game);

test('Spielstände: speichern unter, wechseln, exportieren, importieren', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await ready(page);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); q.stats.money = 1111; q.saveGame(); });

  // Pause › Spielstände: Platz 1 aktiv, 2 und 3 leer
  await page.keyboard.press('Escape');
  await page.click('#menus button[data-act="slots"]');
  const slots = page.locator('#menus .m-slot');
  await expect(slots).toHaveCount(3);
  await expect(slots.nth(0)).toContainText('aktiv');
  await expect(slots.nth(1)).toContainText('leer');

  // Hierhin speichern auf Platz 2: aktiver Platz wechselt, kein Neuladen
  await page.click('#menus button[data-act="slotsave"][data-i="1"]');
  await expect(page.locator('#menus')).toContainText('Gespeichert auf Platz 2');
  await expect(slots.nth(1)).toContainText('aktiv');
  expect(await stored(page, 'gta-save-v1-platz2')).toBe(1111);

  // Auf Platz 2 weiterspielen, dann Platz 1 laden: Platz 2 wird vorher gesichert
  await page.evaluate(() => { (window as any).__game.stats.money = 2222; });
  await page.click('#menus button[data-act="slotload"][data-i="0"]');
  await expect(page.locator('#menus')).toContainText('Platz 1 laden?');
  await page.click('#menus button[data-act="slotyes"]');
  await page.waitForURL(/seed=1/);
  await ready(page);
  await page.waitForFunction(() => (window as any).__game.ui.state() === 'playing');
  expect(await money(page)).toBe(1111);
  expect(await stored(page, 'gta-save-v1-platz2')).toBe(2222);
  expect(await page.evaluate(() => localStorage.getItem('gta-save-platz'))).toBe('0');

  // Export von Platz 2
  await page.keyboard.press('Escape');
  await page.click('#menus button[data-act="slots"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#menus button[data-act="slotexport"][data-i="1"]')]);
  expect(dl.suggestedFilename()).toMatch(/^gta-spielstand-platz2-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await dl.path();

  // Import der Exportdatei auf den leeren Platz 3 (Inhalt also derselbe Stand wie Platz 2)
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#menus button[data-act="slotimport"][data-i="2"]')]);
  await fc.setFiles(file);
  await expect(page.locator('#menus')).toContainText('Spielstand auf Platz 3 übernommen');
  expect(await stored(page, 'gta-save-v1-platz3')).toBe(2222);

  // Ungültige Datei wird abgelehnt, Platz 3 bleibt
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#menus button[data-act="slotimport"][data-i="2"]')]);
  await (await fc2.element()).evaluate((input: HTMLInputElement) => { // ohne Node-Puffer: Datei im Browser bauen
    const dt = new DataTransfer(); dt.items.add(new File(['{"v":1,"money":-5}'], 'kaputt.json', { type: 'application/json' }));
    input.files = dt.files; input.dispatchEvent(new Event('change'));
  });
  await expect(page.locator('#menus')).toContainText('kein gültiger Spielstand');
  expect(await stored(page, 'gta-save-v1-platz3')).toBe(2222);
});
