import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
}

test('B1: Meldungen sind Live-Regionen, Menüs und Fenster haben Rollen, der Fokus liegt im Menü auf einem Knopf', async ({ page }) => {
  await start(page);
  const attr = (sel: string, name: string) => page.locator(sel).first().getAttribute(name);

  for (const id of ['banner', 'hint', 'loot', 'place', 'mission', 'story']) expect(await attr(`#${id}`, 'aria-live'), `#${id}`).toBe('polite');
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
