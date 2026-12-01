import { test } from '@playwright/test';

/** Messung (kein Test mit Prüfung): update-Zeit je Ort, Drawcalls und Dreiecke nach echten Frames. Headless nutzt Software-GL, die FPS gelten nur als Vergleich. */
test('Messung: update-Zeit und Renderlast', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  const res: any = {};
  for (const [name, x, z] of [['stadt', 12, 62], ['stadt-rand', 700, 300], ['wueste', 2500, 0]] as const) {
    await page.evaluate(([x, z]) => { (window as any).__game.tp(x, z); }, [x, z]);
    await page.waitForTimeout(1500);
    res[name] = await page.evaluate(async () => {
      const g = (window as any).__game;
      const frames = await new Promise<number>((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(n); }; requestAnimationFrame(f); });
      return { fps: frames / 2, ...g.info() };
    });
  }
  console.log('PERF', JSON.stringify(res));
});
