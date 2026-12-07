import { test, expect, type Page } from '@playwright/test';

/** Unternehmen: Burger-Bude kaufen, Gratis-Essen, Kasse leeren, Überfall abwehren, Lieferengpass, Spielstand. */
async function start(page: Page) {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.ui.setTestMode(true); g.setTime(0.4); g.step(0.05); });
}

test('Burger-Bude: kaufen, Vorteil, Kasse, Überfall abwehren, Lieferung', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, step = (n: number, fn?: () => void) => { for (let i = 0; i < n; i++) { fn?.(); g.step(0.05); } };
    let sh: any = null;
    for (let k = 0; k < 60 && !sh; k++) { g.tp(12 + (k % 8) * 200 - 700, 62 + Math.floor(k / 8) * 200 - 500); step(4); sh = g.city.shopsNear(g.player.position.x, g.player.position.z, 400).find((s: any) => s.kind === 'food') ?? null; }
    g.tp(sh.x + sh.nx * 3, sh.z + sh.nz * 3, 0); step(2);
    g.shop.enter('food', sh.x, sh.z); await new Promise((res) => setTimeout(res, 300)); step(2);
    g.stats.money = 40000;
    const before = g.bizItems();
    const nItems = before.length;
    const idx = g.bizItems().findIndex((l: string) => l.includes('kaufen'));
    const msg = g.runBizItem(idx);
    const owned = g.biz.biz.owned.map((b: any) => b.kind);
    const spent = 40000 - g.stats.money;
    const after = g.bizItems();
    // Kasse leeren
    const b = g.biz.biz.owned[0]; b.till = 2000;
    const m1 = g.stats.money; g.runBizItem(0); const collected = g.stats.money - m1;
    g.shop.leave(); step(4);
    // Überfall: Räuber erscheinen in der Nähe, werden gestellt
    b.till = 3000;
    g.biz.biz.raid = { biz: b, timeLeft: 90, arrived: false };
    g.tp(sh.x + sh.nx * 25, sh.z + sh.nz * 25, 0); step(4);
    const robbers = g.biz.foes().length;
    const stars0 = g.wanted.stars;
    const m2 = g.stats.money;
    for (const f of g.biz.foes()) f.hit(500);
    step(4);
    const won = g.biz.biz.raid === null, defended = g.biz.biz.defended, reward = g.stats.money - m2, tillKept = b.till >= 3000;
    // Lieferengpass: Ware abholen und bringen
    b.supplyLow = true; g.biz.biz.job = null; step(2);
    const job = g.biz.biz.job;
    const pick = job ? { x: job.pickup.x, z: job.pickup.z } : null;
    if (pick) { g.tp(pick.x, pick.z, 0); step(3); }
    const phase = g.biz.biz.job?.phase;
    g.tp(b.x + sh.nx * 3, b.z + sh.nz * 3, 0); step(3);
    return { found: !!sh, nItems, msg, owned, spent, after, collected, robbers, stars0, won, defended, reward, tillKept, pick: !!pick, phase, delivered: !b.supplyLow, save: g.biz.biz.toJSON() };
  });
  expect(r.found).toBe(true);
  expect(r.nItems).toBe(2);
  expect(r.owned).toEqual(['food']);
  expect(r.spent).toBe(30000);
  expect(r.after[0]).toContain('Kasse leeren');
  expect(r.collected).toBe(2000);
  expect(r.robbers).toBe(2);
  expect(r.won).toBe(true);
  expect(r.defended).toBe(1);
  expect(r.reward).toBeGreaterThanOrEqual(500);
  expect(r.tillKept).toBe(true);
  expect(r.pick).toBe(true);
  expect(r.phase).toBe('deliver');
  expect(r.delivered).toBe(true);
  expect(r.save.owned).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('Räuber sind mit Kugeln treffbar, Notwehr bringt keine Fahndung', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, step = (n: number, fn?: () => void) => { for (let i = 0; i < n; i++) { fn?.(); g.step(0.05); } };
    const sx = 55, sz = 40;
    g.tp(sx, sz, 0); step(4);
    g.biz.biz.owned.push({ kind: 'garage', x: sx, z: sz - 12, till: 5000, staff: 0, security: 0, ads: 0, supplyLow: false });
    const b = g.biz.biz.owned[0];
    g.biz.biz.raid = { biz: b, timeLeft: 90, arrived: false };
    step(4);
    const n0 = g.biz.foes().length;
    // Kugel direkt auf den ersten Räuber (Brusthöhe)
    const f = g.biz.foes()[0], y = f.feetY + 1.3;
    for (let i = 0; i < 12 && g.biz.foes().length === n0; i++) {
      const d = Math.hypot(f.x - sx, f.z - sz);
      g.bullets.fire(sx, y, sz, (f.x - sx) / d, 0, (f.z - sz) / d, 300, 40, 'player');
      step(3);
    }
    return { n0, n1: g.biz.foes().length, stars: g.wanted.stars };
  });
  expect(r.n0).toBe(2);
  expect(r.n1).toBeLessThan(2);
  expect(r.stars).toBe(0);
  expect(errors).toEqual([]);
});
