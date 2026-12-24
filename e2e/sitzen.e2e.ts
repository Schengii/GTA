import { expect, test } from '@playwright/test';

/** Passanten setzen sich beim Halt auf eine nahe Bank und stehen später wieder auf.
 *  An einer einzelnen Bank setzt sich in rund 1 von 20 Läufen niemand, auch bei gleichem Seed (Stadtteile kommen aus dem Hintergrund, der
 *  Zeitpunkt verschiebt den Zufallsstrom). Deshalb nach 2500 Schritten ohne Sitzende die nächste Bank. */
for (const seed of [6, 9, 10]) test(`Passanten sitzen auf Bänken (Seed ${seed})`, async ({ page }) => {
  await page.goto(`/?seed=${seed}&manual&norender`);
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    // Bänke in der Stadt suchen; setzt sich an der ersten niemand, geht es an der nächsten weiter
    const seats: any[] = [];
    for (const c of g.city.chunks.values()) if (c.seats.length) { const s = c.seats[0]; if (Math.hypot(s.x, s.z) < 500) seats.push(s); }
    if (!seats.length) return { err: 'keine Bank' };
    let maxSitting = 0, maxSeated = 0, seatedAt = 0;
    for (let i = 0; i < 8000; i++) {
      if (i % 2500 === 0 && !maxSeated) { const seat = seats[(i / 2500) % seats.length]; g.tp(seat.x + 3, seat.z + 3, 0); }
      g.step(0.05);
      const sitting = g.pedestrians.peds.filter((p: any) => p.seat);
      const seated = sitting.filter((p: any) => (p.sitK ?? 0) >= 1);
      if (sitting.length > maxSitting) maxSitting = sitting.length;
      if (seated.length > maxSeated) { maxSeated = seated.length; seatedAt = Math.hypot(seated[0].x + seated[0].ox - seated[0].seat.x, seated[0].z + seated[0].oz - seated[0].seat.z); }
      if (maxSeated >= 1 && sitting.length === 0) break;
    }
    return { maxSitting, maxSeated, seatedAt: +seatedAt.toFixed(2), left: g.pedestrians.peds.filter((p: any) => p.seat).length };
  });
  console.log('SITZEN', JSON.stringify(out));
  expect((out as any).err).toBeUndefined();
  expect((out as any).maxSeated).toBeGreaterThan(0);
  expect((out as any).seatedAt).toBeLessThan(0.2);
});
