import { test, expect } from '@playwright/test';

/** Messung mit Budget: Drawcalls und Dreiecke je Ort nach echten Frames. Die Budgets liegen rund 25 % über dem Stand vom 2026-12-02 nach dem Grafik-Umbau (Stadt 391 / 407k, Stadtrand 263 / 437k, Wüste 65 / 86k; vorher 238k und 325k Dreiecke, mehr Details an Autos, Möbeln, Bäumen). Nach der Baum-Fernstufe: Stadt 405k, Stadtrand 425k. Headless nutzt Software-GL, die FPS werden nur ausgegeben, nicht geprüft. */
const BUDGET: Record<string, { calls: number; tris: number }> = {
  stadt: { calls: 520, tris: 510_000 },
  'stadt-rand': { calls: 340, tris: 550_000 },
  wueste: { calls: 100, tris: 110_000 },
  // Flughafen und Basis mit nachgeladener Ausstattung (world/siteDecor.ts), gemessen 2026-12-03: 59 / 74k und 92 / 116k
  flughafen: { calls: 100, tris: 95_000 }, // Draw-Calls schwanken hier stark (gemessen 48 bis 81, je nach nachgeladener Deko und Flugverkehr)
  basis: { calls: 120, tris: 145_000 },
};

test('Messung: update-Zeit und Renderlast', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  const res: any = {};
  for (const [name, x, z] of [['stadt', 12, 62], ['stadt-rand', 700, 300], ['wueste', 2500, 0], ['flughafen', 2110, -540], ['basis', 3100, 120]] as const) {
    await page.evaluate(([x, z]) => { (window as any).__game.tp(x, z); }, [x, z]);
    await page.waitForTimeout(1500);
    res[name] = await page.evaluate(async () => {
      const g = (window as any).__game;
      const frames = await new Promise<number>((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(n); }; requestAnimationFrame(f); });
      return { fps: frames / 2, ...g.info() };
    });
  }
  console.log('PERF', JSON.stringify(res));
  for (const [name, b] of Object.entries(BUDGET)) {
    expect(res[name].calls, `Drawcalls ${name}`).toBeLessThanOrEqual(b.calls);
    expect(res[name].tris, `Dreiecke ${name}`).toBeLessThanOrEqual(b.tris);
  }
});
