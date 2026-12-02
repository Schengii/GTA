import { test, expect } from '@playwright/test';

/** Päckchen: in der Stadt, am Steg und im Tunnel zu Fuß aufheben; der zehnte Fund bringt den Stufenbonus. */
test('Päckchen aufheben: Geld, Zählung, Stufenbonus, nicht doppelt', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const list = g.collectibles(), out: any = { gains: [] as number[] };
    const visit = (c: any) => {
      g.tp(c.x + 6, c.z, 0, c.y); for (let i = 0; i < 30; i++) g.step(0.05); // Chunks laden; Höhe mitgeben (Tunnel liegt unter dem Berg)
      const m0 = g.stats.money;
      g.tp(c.x + 0.8, c.z, 0, c.y); for (let i = 0; i < 6; i++) g.step(0.05);
      out.gains.push(g.stats.money - m0);
    };
    const pier = list.find((c: any) => c.y > 0.3 && c.y < 0.5 && c.id >= 30), tunnel = list[list.findIndex((c: any) => c === pier) + 1];
    visit(list[0]); visit(pier); visit(tunnel);
    out.after3 = [g.progress.pkgA, g.progress.pkgB];
    visit(list[0]); // schon gefunden: nichts mehr
    g.progress.pkgA = 2 ** 9 - 1; g.progress.pkgB = 0; out.before10 = g.progress.pkgA; // Päckchen 0 bis 8 gefunden (9 Stück)
    visit(list[9]);
    return out;
  });
  console.log('Päckchen:', JSON.stringify(r));
  expect(r.gains[0]).toBeGreaterThanOrEqual(100); // Stadt
  expect(r.gains[1]).toBeGreaterThanOrEqual(100); // Steg
  expect(r.gains[2]).toBeGreaterThanOrEqual(100); // Tunnel
  expect(r.gains[3]).toBe(0); // nicht doppelt
  expect(r.gains[4]).toBeGreaterThanOrEqual(1100); // zehnter Fund: Stufenbonus
  expect(errors).toEqual([]);
});
