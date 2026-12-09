import { expect, test } from '@playwright/test';

/** Stadtflugplatz im Westen: Gelände eben, Maschinen stehen, Propellermaschine startet von der Piste. */
test('Stadtflugplatz: Maschinen stehen auf ebenem Grund und die Piste trägt', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(-1250, -100, 0); for (let i = 0; i < 60; i++) g.step(0.05);
    const near = g.aircraft.filter((a: any) => Math.hypot(a.x - -1250, a.z - -100) < 200);
    return { near: near.map((a: any) => ({ n: a.name, y: +a.y.toFixed(1) })), py: +g.player.position.y.toFixed(1) };
  });
  console.log('FLUGPLATZ', JSON.stringify(out));
  expect(out.near.length).toBe(2);
  for (const a of out.near) expect(Math.abs(a.y - out.py)).toBeLessThan(4);
});
