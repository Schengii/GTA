import { test, expect } from '@playwright/test';

/** Chunk-Streaming: Beim langen Durchqueren der Welt darf der GPU-Speicher (Geometrien) nicht dauernd wachsen. */
test('Speicher: Geometrien wachsen beim Durchqueren der Welt nicht', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  const rows = await page.evaluate(async () => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05);
    const rows: number[] = [];
    for (let round = 0; round < 5; round++) {
      for (let k = 0; k < 40; k++) { g.tp(12 + k * 150, 62 + (k % 5) * 90); for (let i = 0; i < 6; i++) g.step(0.05); }
      g.tp(12, 62); for (let i = 0; i < 20; i++) g.step(0.05);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      rows.push(g.info().geos);
    }
    return rows;
  });
  console.log('GEOS', rows.join(','));
  expect(rows[4] - rows[1]).toBeLessThan(40); // vorher +130 je Runde
});
