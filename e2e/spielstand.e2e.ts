import { test, expect, type Page } from '@playwright/test';

/** Neuladen darf Tod, Fahndung und Haft nicht umgehen (Spielstand wird per beforeunload geschrieben). */
const g = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`(${fn})(window.__game)`) as Promise<T>;
const reload = async (page: Page) => { await page.reload(); await page.waitForFunction(() => !!(window as any).__game); };

test('Neuladen umgeht weder Tod noch Fahndung noch Haft', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await g(page, '(q) => { q.ui.start(); q.step(0.05); q.ui.setTestMode(false); q.police.clear(); q.wanted.clear(); }');

  // 1. Tod: im Todesbildschirm neu laden
  const dead = await g<{ state: string }>(page, `(q) => {
    q.stats.money = 2150; q.stats.damage(99999, 1);
    for (let i = 0; i < 200 && q.ui.state() === 'playing'; i++) q.step(0.05);
    return { state: q.ui.state() };
  }`);
  expect(dead.state).toBe('dead');
  await reload(page);
  const afterDeath = await g<{ money: number; health: number; max: number; stars: number }>(page,
    '(q) => ({ money: q.stats.money, health: q.stats.health, max: q.stats.maxHealth, stars: q.wanted.stars })');
  expect(afterDeath.money).toBe(2150 - 200); // 10 % von 2000 € über dem Freibetrag (Level 1: höchstens 300 €)
  expect(afterDeath.health).toBe(afterDeath.max);
  expect(afterDeath.stars).toBe(0);

  // 2. Fahndung: 4 Sterne bleiben nach dem Neuladen
  await g(page, '(q) => { q.ui.start(); q.step(0.05); q.wanted.atLeast(30); q.step(0.05); }');
  const stars0 = await g<number>(page, '(q) => q.wanted.stars');
  expect(stars0).toBe(4);
  await reload(page);
  expect(await g<number>(page, '(q) => q.wanted.stars')).toBe(4);

  // 3. Haft: läuft nach dem Neuladen im Gefängnis weiter
  await g(page, '(q) => { q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear(); q.jailTest.start(2); for (let i = 0; i < 20; i++) q.step(0.05); }');
  const t0 = await g<number>(page, '(q) => q.jailTest.state().t');
  expect(t0).toBeGreaterThan(40);
  await reload(page);
  const jail = await g<{ t: number | null; interior: boolean }>(page, `(q) => { q.ui.start(); q.step(0.05); return { t: q.jailTest.state()?.t ?? null, interior: q.shop.state().interior }; }`);
  expect(jail.interior).toBe(true);
  expect(jail.t).not.toBeNull();
  expect(jail.t!).toBeGreaterThan(t0 - 3);
  expect(jail.t!).toBeLessThanOrEqual(t0);

  // 4. Festnahme mit Waffen: Neuladen im Festnahme-Menü zieht die Waffen trotzdem ein
  const menu = await g<string>(page, `(q) => {
    q.ui.start(); q.step(0.05); q.ui.setTestMode(false);
    q.tp(55, 25, 0); for (let i = 0; i < 10; i++) q.step(0.05);
    q.loadout.give('smg'); q.loadout.give('grenade', 3);
    q.wanted.atLeast(8); q.police.onBusted.forEach((f) => f());
    for (let i = 0; i < 300 && q.ui.state() !== 'dead'; i++) q.step(0.05);
    return q.ui.state() + ' ' + (document.querySelector('#menus')?.textContent ?? '');
  }`);
  expect(menu).toContain('dead');
  expect(menu).toMatch(/Verlust: [\d.]+ €, Waffen eingezogen/);
  await reload(page);
  expect(await g<string[]>(page, '(q) => [...q.loadout.owned]')).toEqual(['pistol']);
});

test('Neues Spiel fragt nach und hebt eine Kopie des alten Stands auf', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await g(page, '(q) => { q.ui.start(); q.step(0.05); q.stats.money = 4321; q.saveGame(); }');
  await page.keyboard.press('Escape');
  await page.click('#menus button[data-act="newask"]');
  await expect(page.locator('#menus')).toContainText('Neues Spiel?');
  await expect(page.locator('#menus button.primary')).toHaveText('Abbrechen'); // Vorauswahl ist das Ungefährliche
  await page.click('#menus button[data-act="newcancel"]');
  await expect(page.locator('#menus button[data-act="resume"]')).toBeVisible(); // zurück im Pausenmenü
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gta-save-v1')!).money)).toBe(4321);
  await page.click('#menus button[data-act="newask"]');
  await page.click('#menus button[data-act="new"]');
  await page.waitForFunction(() => !!(window as any).__game);
  const after = await page.evaluate(() => ({ save: localStorage.getItem('gta-save-v1'), copy: localStorage.getItem('gta-save-v1-geloescht') }));
  expect(after.copy && JSON.parse(after.copy).money).toBe(4321);
  expect(after.save === null || JSON.parse(after.save).money !== 4321).toBe(true);
});
