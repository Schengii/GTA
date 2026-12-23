import { expect, test } from '@playwright/test';

/** Getöteter Beamter: Kopfgeld, Sonderkommission mit Absperrung und Befragung, Kopfgeldbüro, Freikauf. */
test('Kopfgeld vom Schuss bis zum Freikauf', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let asked = 0;
  // In rund jedem neunten Lauf bleibt kein Passant als Zeuge stehen (4 von 36 Startwerten, 2026-12-23): dann der nächste Startwert
  for (const seed of [3, 4, 5]) {
    await page.goto(`/?seed=${seed}&manual&norender`);
    await page.waitForFunction(() => !!(window as any).__game?.bounty);
    const r = await page.evaluate(async () => {
      const g = (window as any).__game;
      const key = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
      const step = (n: number) => { for (let i = 0; i < n; i++) { g.step(0.05); g.stats.health = 200; } };
      const calm = () => { if (g.wanted.stars) { g.wanted.clear(); g.police.clear(); } };
      g.ui.start(); g.tp(55, 40, 0); step(40);
      const p = g.player.position;
      g.wanted.atLeast(8);
      const o = g.police.spawnOfficerAt(p.x, p.z + 6, true);
      key('KeyG', true);
      for (let i = 0; i < 300 && o.hp > 0; i++) { g.setYaw(Math.atan2(o.x - p.x, o.z - p.z) + Math.PI); step(1); }
      key('KeyG', false);
      const out: any = { dead: o.hp <= 0, stars: g.wanted.stars, amount: g.bounty.bounty.amount };
      const seen = new Set<string>();
      let asked = 0, markers = 0, cars = 0;
      g.tp(55, 66, 0);
      for (let i = 0; i < 4000; i++) {
        calm(); step(1);
        const c = g.bounty.taskForce.current;
        if (!c) break;
        seen.add(c.phase); asked = Math.max(asked, c.asked); markers = Math.max(markers, c.markers); cars = Math.max(cars, c.cars.length);
      }
      Object.assign(out, { phases: [...seen], gone: !g.bounty.taskForce.current, asked, markers, cars });
      const office = g.bounty.office;
      calm(); g.tp(office.x + 0.85, office.z + 1.2, 0); step(4);
      key('KeyE', true); step(1); key('KeyE', false); step(80); // durch die Tür ins Büro
      out.inside = g.shop.state().interior;
      g.player.position.z -= 7; step(4); // an den Tresen
      key('KeyE', true); step(1); key('KeyE', false);
      await new Promise((res) => setTimeout(res, 200));
      out.menu = g.ui.state();
      const money = g.stats.money = 50000;
      (document.querySelector('#menus [data-act="choice"]') as HTMLButtonElement).click();
      await new Promise((res) => setTimeout(res, 200));
      Object.assign(out, { paid: money - g.stats.money, after: g.bounty.bounty.amount });
      return out;
    });
    expect(r).toMatchObject({ dead: true, stars: 2, amount: 5000, gone: true, cars: 2, markers: 5, inside: true, menu: 'paused', paid: 7500, after: 0 });
    expect(r.phases).toEqual(['wait', 'drive', 'work', 'return', 'leave']);
    asked = r.asked;
    if (asked) break;
  }
  expect(asked).toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});
