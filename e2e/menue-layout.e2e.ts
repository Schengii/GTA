import { test, expect, type Page } from '@playwright/test';

/** Menütitel und Knöpfe passen in den Kasten, auch in kleinen Fenstern (Fund aus der Spieltest-Tour 2026-12-08: „FESTGENOMMEN“ abgeschnitten). */
const fits = (page: Page) => page.evaluate(() => {
  const box = document.querySelector('#menus .m-box') as HTMLElement | null, title = document.querySelector('#menus .m-title') as HTMLElement | null;
  if (!box || !title) return 'kein Menü';
  const tr = title.getBoundingClientRect(), br = box.getBoundingClientRect();
  if (title.scrollWidth > title.clientWidth + 1) return `Titel zu breit: ${title.scrollWidth} > ${title.clientWidth}`;
  if (tr.left < br.left - 1 || tr.right > br.right + 1) return `Titel außerhalb: ${tr.left}-${tr.right} / ${br.left}-${br.right}`;
  if (Math.abs((tr.left + tr.right) / 2 - innerWidth / 2) > 4) return `Titel nicht mittig: ${(tr.left + tr.right) / 2}`;
  const btns = [...box.querySelectorAll('button')].map((el) => el.getBoundingClientRect());
  const wide = btns.find((r) => r.left < br.left - 1 || r.right > br.right + 1);
  if (wide) return `Knopf ragt aus dem Kasten: ${Math.round(wide.left)}-${Math.round(wide.right)} bei ${Math.round(br.left)}-${Math.round(br.right)}`;
  const low = btns.find((r) => r.bottom > innerHeight + 1 || r.top < -1);
  if (low) return `Knopf außerhalb des Fensters: ${Math.round(low.top)}-${Math.round(low.bottom)} bei Höhe ${innerHeight}`;
  return 'ok';
});

for (const [w, h] of [[1280, 720], [800, 450]] as const) test(`Menütitel passen bei ${w}×${h}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  for (const show of [
    '(m) => m.showBusted(500, true, 120, true)',
    '(m) => m.showDeath("GESTORBEN", 120)',
    '(m) => m.showPause()',
    '(m) => m.showTravel(["Stadt","Stadt","Stadt","Stadt","Stadt","Stadt","Stadt","Stadt","Zuhause","Zuhause","Zuhause","Zuhause","Zuhause","Flug","Flug","Flug","Ausflug","Ausflug","Ausflug","Ausflug","Ausflug","Brücke über den Fluss"].map((g, i) => ({ name: "Brücke über den Fluss " + i, group: g })), () => {})',
  ]) {
    await page.evaluate(`(${show})(window.__game.ui.menus)`);
    expect(await fits(page), show).toBe('ok');
  }
});

for (const [w, h] of [[1280, 720], [800, 450]] as const) test(`Einstellungen passen bei ${w}×${h}: Titel und Zurück sichtbar, nur die Liste rollt`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const q = (window as any).__game; q.ui.start(); q.step(0.05);
    q.ui.menus.showSettings(Array.from({ length: 13 }, (_, i) => ({ key: `k${i}`, label: `Einstellung ${i}`, value: 'an' })), () => {});
    const box = document.querySelector('#menus .m-box') as HTMLElement, t = box.querySelector('.m-title')!.getBoundingClientRect(), b = box.querySelector('[data-act="statsback"]')!.getBoundingClientRect();
    return { top: t.top, bottom: b.bottom, scrolls: box.scrollHeight > box.clientHeight + 1 };
  });
  expect(r.top).toBeGreaterThanOrEqual(4);
  expect(r.bottom).toBeLessThanOrEqual(h - 4);
  expect(r.scrolls).toBe(false);
});
