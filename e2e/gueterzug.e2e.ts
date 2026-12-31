import { expect, test, type Page } from './test';

/** Güterzug zwischen Hafen und Kieswerk: Bahnübergang ohne Unfall, Überfall auf den Wertwaggon. */
async function start(page: Page) {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game?.outskirts && !!(window as any).__game?.quests, null, { timeout: 60_000 });
  await page.evaluate(() => {
    const w = window as any, g = w.__game;
    g.ui.start(); g.ui.setTestMode(true); g.setTime(0.5); g.step(0.05); g.weather.rain = g.weather.target = 0;
    w.K = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    w.S = (n = 1) => { for (let i = 0; i < n; i++) g.step(0.05); };
  });
  return errors;
}

test('Bahnübergang der Güterbahn: Schranken zu, Verkehr hält, niemand wird erfasst', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await start(page);
  const r = await page.evaluate(() => {
    const { __game: g, S } = window as any, t = g.outskirts.train, seen = new Set(), out = { hits: 0, passes: 0, waited: 0, cars: 0 };
    g.tp(790, 790, 0); S(200);
    for (let k = 0; k < 4; k++) {
      t.run.dwell = 0; t.run.dir = k % 2 ? -1 : 1; t.run.x = k % 2 ? 1150 : 480; t.run.speed = 14;
      for (let i = 0; i < 900; i++) {
        S(1); g.stats.health = 200;
        for (const v of g.vehicles) {
          if (v.staged || Math.abs(v.z - 822) > 40 || Math.abs(v.x - 799) > 12) continue;
          seen.add(v); if (Math.abs(v.speed) < 0.3 && i % 20 === 0) out.waited++;
          for (const c of t.cars) if (Math.abs(c.x - v.x) < c.spec.length / 2 + 1 && Math.abs(v.z - 822) - v.spec.length / 2 - 1.45 < 0) out.hits++;
        }
        if (t.run.dir > 0 ? t.run.x > 900 : t.run.x < 700) { out.passes++; break; }
      }
      S(200);
    }
    out.cars = seen.size;
    return out;
  });
  expect(errors).toEqual([]);
  expect(r.passes).toBe(4); expect(r.hits).toBe(0); expect(r.cars).toBeGreaterThan(5); expect(r.waited).toBeGreaterThan(0);
});

test('Zugüberfall: Wagen auf dem Gleis stoppt den Zug, Tür aufbrechen, Geld nehmen, Fahndung und Wachen', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await start(page);
  const r = await page.evaluate(() => {
    const { __game: g, K, S } = window as any, t = g.outskirts.train, h = g.outskirts.heist, out: any = {};
    g.wanted.clear(); t.run.dwell = 0; t.run.dir = 1; t.run.x = 560; t.run.speed = 14;
    g.tp(703, 822, 0); S(3);
    const v = new g.VehicleCls(g.SPECS.van, 700, 822, 0); g.scene.add(v.group); g.vehicles.push(v); S(1);
    g.tp(690, 850, 0);
    let i = 0; for (; i < 900 && !(t.run.speed < 0.05 && i > 40); i++) S(1);
    out.steht = i * 0.05; out.abstand = v.x - v.spec.width / 2 - t.run.front;
    const d = t.doorSpot; g.tp(d.x, d.z, 0); S(4);
    out.hinweis = document.getElementById('hint')!.textContent;
    const m = g.stats.money; g.stats.health = 200; out.sterneVorher = g.wanted.stars;
    K('KeyE', true); let k = 0; for (; k < 500 && h.phase !== 'leer'; k++) { S(1); g.stats.health = 200; } K('KeyE', false);
    out.phase = h.phase; out.dauer = k * 0.05; out.geld = g.stats.money - m; out.sterne = g.wanted.stars; out.wachen = g.quests.actors.foes().length;
    out.nochmal = h.ready;
    return out;
  });
  expect(errors).toEqual([]);
  expect(r.steht).toBeLessThan(40); expect(r.abstand).toBeGreaterThan(0);
  expect(r.hinweis).toContain('E halten'); expect(r.sterneVorher).toBe(0);
  expect(r.phase).toBe('leer'); expect(r.dauer).toBeLessThan(22);
  expect(r.geld).toBeGreaterThan(3000); expect(r.sterne).toBeGreaterThanOrEqual(2); expect(r.wachen).toBeGreaterThan(0);
  expect(r.nochmal).toBe(false);
});
