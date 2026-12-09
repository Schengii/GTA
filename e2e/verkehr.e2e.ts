import { expect, test } from '@playwright/test';

/** KI-Verkehr bleibt nirgends stehen (ohne Ampel/Haltegrund 30 s): drei Stadtpunkte, drei Seeds, je 90 s Spielzeit. */
for (const seed of [1, 5, 9]) test(`verkehr seed ${seed}`, async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(`/?seed=${seed}&manual&norender`);
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    const still = new Map<any, number>(); const bad: string[] = []; let seen = 0;
    for (const [px, pz] of [[0, 0], [-250, 200], [200, -250]]) {
      g.tp(px, pz, 0);
      for (let i = 0; i < 1800; i++) {
        g.step(0.05);
        if (i % 20) continue;
        seen = Math.max(seen, g.traffic.ais.length);
        for (const a of g.traffic.ais) {
          const v = a.vehicle;
          still.set(v, Math.abs(v.speed) < 0.3 && !a.holdNow ? (still.get(v) ?? 0) + 1 : 0);
          if (still.get(v) === 30) bad.push(`${v.spec.name}@${Math.round(v.x)},${Math.round(v.z)}`);
        }
      }
    }
    return { seen, bad };
  });
  console.log('VERKEHR', seed, JSON.stringify(r));
  expect(r.seen).toBeGreaterThan(5);
  expect(r.bad).toEqual([]);
});
