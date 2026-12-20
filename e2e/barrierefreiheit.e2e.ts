import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
}

test('B1: Meldungen sind Live-Regionen, Menüs und Fenster haben Rollen, der Fokus liegt im Menü auf einem Knopf', async ({ page }) => {
  await start(page);
  const attr = (sel: string, name: string) => page.locator(sel).first().getAttribute(name);

  for (const id of ['banner', 'hintlive', 'loot', 'place', 'mission', 'story']) expect(await attr(`#${id}`, 'aria-live'), `#${id}`).toBe('polite');
  expect(await attr('#hint', 'aria-live'), 'Zähler im Hinweis nicht vorlesen').toBe('off');
  expect(await attr('#banner', 'role')).toBe('status');
  expect(await attr('#dialogText', 'aria-live')).toBe('polite');
  for (const id of ['dialog', 'shop', 'phone', 'menus', 'bigmap']) expect(await attr(`#${id}`, 'role'), `#${id}`).toBe('dialog');
  expect(await attr('#menus', 'aria-modal')).toBe('true');
  expect(await attr('#bigmap', 'aria-modal')).toBe('true');

  // Pausenmenü öffnen: Fokus auf einem Knopf innerhalb des Dialogs
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('pause'); g.step(0.05); });
  const focus = await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return { tag: a?.tagName, inMenu: !!a?.closest('#menus[role="dialog"]') }; });
  expect(focus).toEqual({ tag: 'BUTTON', inMenu: true });
});

test('B2: unter „Bewegung reduzieren“ blinkt „POLIZEI SUCHT“ nicht, sonst schon', async ({ page }) => {
  await start(page);
  const animationOf = () => page.evaluate(() => {
    const s = document.createElement('span'); s.className = 'srch'; document.getElementById('stars')!.appendChild(s);
    const name = getComputedStyle(s).animationName; s.remove(); return name;
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await animationOf()).toBe('srchb');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await animationOf()).toBe('none');
});

test('B3/B4: Einstellungsknöpfe haben Namen und Fokus, Hinweiszähler werden nicht ständig angesagt', async ({ page }) => {
  await start(page);
  // B4: ein Countdown ändert nur Ziffern -> eine Ansage; ein neuer Text -> neue Ansage
  const live = await page.evaluate(() => {
    const hint = document.getElementById('hint')!, l = document.getElementById('hintlive')!, seen: string[] = [];
    new MutationObserver((recs) => { for (const r of recs) if (r.addedNodes.length) seen.push(r.addedNodes[0].textContent ?? ''); }).observe(l, { childList: true });
    return new Promise<string[]>((res) => {
      for (const t of ['Schießstand · 12 s', 'Schießstand · 11 s', 'Schießstand · 10 s', 'E: Läden']) hint.textContent = t;
      setTimeout(() => res(seen), 50);
    });
  });
  expect(live).toEqual(['Schießstand · 12 s', 'E: Läden']);
  // B3 und B2: Knöpfe benannt, Fokus bleibt nach Enter auf demselben Knopf
  await page.evaluate(() => { const g = (window as any).__game; g.ui.setState('pause'); g.step(0.05); (document.querySelector('#menus button[data-act="settings"]') as HTMLElement).click(); });
  const names = await page.$$eval('#menus button[data-act="set"]', (bs) => bs.map((b) => b.getAttribute('aria-label')));
  expect(names.length).toBeGreaterThan(10);
  expect(names.every((n) => !!n && /(verringern|erhöhen)$/.test(n))).toBe(true);
  expect(new Set(names).size).toBe(names.length);
  const target = page.locator('#menus button[data-act="set"][data-key="radio"][data-dir="-1"]');
  await target.focus();
  await page.keyboard.press('Enter');
  const after = await page.evaluate(() => { const a = document.activeElement as HTMLElement; return { act: a.dataset.act, key: a.dataset.key, dir: a.dataset.dir }; });
  expect(after).toEqual({ act: 'set', key: 'radio', dir: '-1' });
});

test('B5: Waffenmenü ist eine Liste mit Namen und gewählter Waffe', async ({ page }) => {
  await start(page);
  await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' })); (window as any).__game.step(0.05); });
  expect(await page.locator('#wmenu').getAttribute('role')).toBe('listbox');
  const rows = await page.$$eval('#wmenu [role="option"]', (r) => r.map((e) => ({ name: e.querySelector('.wm-name')?.textContent?.trim(), sel: e.getAttribute('aria-selected') })));
  expect(rows.length).toBe(11);
  expect(rows.every((r) => !!r.name)).toBe(true);
  expect(rows.filter((r) => r.sel === 'true').length).toBe(1);
});
