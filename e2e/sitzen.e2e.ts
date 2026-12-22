import { expect, test } from '@playwright/test';

/** Passanten setzen sich beim Halt auf eine nahe Bank und stehen später wieder auf.
 *  An einer einzelnen Bank setzt sich in rund 1 von 20 Seeds in der Messzeit niemand (hängt am Zufallsstrom, siehe HANDOFF „Fallen“;
 *  gemessen mit Seed 1 bis 20), deshalb kommen bis zu drei Bänke an die Reihe. */
for (const seed of [3, 6, 9]) test(`Passanten sitzen auf Bänken (Seed ${seed})`, async ({ page }) => {
  await page.goto(`/?seed=${seed}&manual&norender`);
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    // Bank mit Sitzen in der Stadt suchen
    const seats: any[] = [];
    for (const c of g.city.chunks.values()) { const s = c.seats[0]; if (s && Math.hypot(s.x, s.z) < 500 && seats.length < 3 && seats.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 60)) seats.push(s); }
    if (!seats.length) return { err: 'keine Bank' };
    let maxSitting = 0, maxSeated = 0, seatedAt = 0;
    for (const seat of seats) { if (maxSeated) break; g.tp(seat.x + 3, seat.z + 3, 0); g.step(0.05); for (let i = 0; i < 4000; i++) {
      g.step(0.05);
      const sitting = g.pedestrians.peds.filter((p: any) => p.seat);
      const seated = sitting.filter((p: any) => (p.sitK ?? 0) >= 1);
      if (sitting.length > maxSitting) maxSitting = sitting.length;
      if (seated.length > maxSeated) { maxSeated = seated.length; seatedAt = Math.hypot(seated[0].x + seated[0].ox - seated[0].seat.x, seated[0].z + seated[0].oz - seated[0].seat.z); }
      if (maxSeated >= 1 && sitting.length === 0) break;
    } }
    return { maxSitting, maxSeated, seatedAt: +seatedAt.toFixed(2), left: g.pedestrians.peds.filter((p: any) => p.seat).length };
  });
  console.log('SITZEN', JSON.stringify(out));
  expect((out as any).err).toBeUndefined();
  expect((out as any).maxSeated).toBeGreaterThan(0);
  expect((out as any).seatedAt).toBeLessThan(0.2);
});
