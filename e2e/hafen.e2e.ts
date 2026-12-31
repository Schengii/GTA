import { expect, test, type Page } from './test';

/** Hafen und Orte im Umland: Klappbrücke, Boot im Becken, begehbare Häuser und die Leute dort. */
async function start(page: Page) {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game?.outskirts, null, { timeout: 60_000 });
  await page.evaluate(() => {
    const w = window as any, g = w.__game;
    g.ui.start(); g.ui.setTestMode(true); g.setTime(0.5); g.step(0.05); g.weather.rain = g.weather.target = 0;
    w.K = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    w.S = (n = 1) => { for (let i = 0; i < n; i++) { g.step(0.05); g.stats.health = 200; if (g.wanted.stars) g.wanted.clear(); } };
    w.CAR = (spec: string, x: number, z: number, h: number) => { // Wagen hinstellen und einsteigen
      g.tp(x + 3, z, 0); w.S(3);
      const v = new g.VehicleCls(g.SPECS[spec], x, z, h); g.scene.add(v.group); g.vehicles.push(v); w.S(2);
      const s = v.doorPoint(0.9); g.tp(s.x, s.z, 0); w.K('KeyF', true); w.S(1); w.K('KeyF', false); w.S(60);
      return g.getDriving() === v ? v : null;
    };
  });
  return errors;
}

test('Klappbrücke: geschlossen befahrbar, öffnet für den Schlepper, offene Klappe hält Fußgänger und Autos auf', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await start(page);
  const r = await page.evaluate(() => {
    const { __game: g, K, S, CAR } = window as any, o = g.outskirts, out: any = {};
    const v = CAR('sedan', 232.5, 870, 0); let top = 0;
    K('KeyW', true); for (let i = 0; i < 300 && v.z < 1003; i++) { S(1); top = Math.max(top, v.group.position.y); } K('KeyW', false);
    out.drueben = v.z; out.hoch = top; out.hp = v.hp;
    g.tp(500, 700); S(4); K('KeyF', true); S(1); K('KeyF', false); S(40);
    let t = 0; for (; t < 9000 && o.life.bridge.phase !== 'offen'; t++) S(1);
    out.offenNach = t * 0.05; out.schranken = o.life.gates.down;
    g.tp(234.5, 926, 0); S(3); K('KeyW', true); S(100); K('KeyW', false);
    out.fuss = [g.player.position.z, g.player.position.y];
    let u = 0; for (; u < 3000 && o.life.bridge.phase !== 'zu'; u++) S(1);
    out.wiederZu = u * 0.05; S(60); out.schrankenAuf = !o.life.gates.down;
    return out;
  });
  expect(errors).toEqual([]);
  expect(r.drueben).toBeGreaterThan(1000); expect(r.hoch).toBeGreaterThan(1.4); expect(r.hoch).toBeLessThan(3); expect(r.hp).toBeGreaterThan(95);
  expect(r.offenNach).toBeLessThan(400); expect(r.schranken).toBe(true);
  expect(r.fuss[0]).toBeLessThan(932); expect(r.fuss[1]).toBeGreaterThan(1); // steht vor der Klappe auf der Brücke
  expect(r.wiederZu).toBeLessThan(120); expect(r.schrankenAuf).toBe(true);
});

test('Boot: prallt am Kai ab und fährt unter der Brücke durch', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await start(page);
  const r = await page.evaluate(() => {
    const { __game: g, K, S } = window as any;
    g.tp(358, 912, 0); S(20);
    const b = g.vehicles.find((v: any) => v.spec.kind === 'boat' && Math.abs(v.x - 358) < 8);
    if (!b) return null;
    g.tp(b.x, b.z - 3, 0); S(5); K('KeyF', true); S(1); K('KeyF', false); S(60);
    const go = (x: number, z: number, h: number, sec: number) => { b.x = x; b.z = z; b.heading = h; b.vx = b.vz = 0; b.sync(); K('KeyW', true); for (let i = 0; i < sec * 20; i++) { g.outskirts.life.tug.s = 600; S(1); } K('KeyW', false); return [b.x, b.z]; };
    return { drin: g.getDriving() === b, wand: go(200, 940, Math.PI, 6), bruecke: go(290, 946, -Math.PI / 2, 9), insel: go(300, 950, 0, 5) };
  });
  expect(errors).toEqual([]);
  expect(r, 'Motorboot am Nordkai').not.toBeNull();
  expect(r!.drin).toBe(true);
  expect(r!.wand[1]).toBeGreaterThan(915); expect(r!.bruecke[0]).toBeLessThan(220); expect(r!.insel[1]).toBeLessThan(977);
});

test('Häuser in Hafen, Dorf, Hof, Campingplatz, Sägewerk, Kieswerk und Raststätte sind begehbar, Leute sind da', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await start(page);
  const r = await page.evaluate(() => {
    const { __game: g, K, S } = window as any, out: any = { doors: {}, people: {} };
    const spots: [string, string, number, number][] = [['hafen', 'wirtshaus', 188, 829.3], ['hafen', 'meister', 221.3, 824], ['hafen', 'fisch', 281, 902.3], ['dorf', 'hirsch', 106.7, -1388], ['dorf', 'laden', 151.4, -1390], ['dorf', 'kirche', 129, -1370.9],
      ['hof', 'hof', -352, -1382.6], ['camp', 'kiosk', 678.9, -1412], ['saege', 'buero', -1407, 585.2], ['kies', 'buero', 1700, 847.2], ['', 'rast', 1974, 285.7], ['', 'motel', 1954, 319.3]];
    for (const [site, n, x, z] of spots) {
      g.tp(x, z, 0); S(50);
      if (site) out.people[site] = g.outskirts.staff.people(site).filter((p: any) => p.hp > 0).length;
      K('KeyE', true); S(1); K('KeyE', false); S(40);
      const st = g.shop.state(); let back = -1;
      if (st.interior) { g.shop.leave(); S(30); back = Math.hypot(g.player.position.x - x, g.player.position.z - z); }
      out.doors[`${site || 'rast'}/${n}`] = [st.interior, st.interior && back >= 0 && back < 3];
    }
    return out;
  });
  expect(errors).toEqual([]);
  for (const [n, v] of Object.entries(r.doors)) expect(v, n).toEqual([true, true]);
  expect(Object.keys(r.people).sort()).toEqual(['camp', 'dorf', 'hafen', 'hof', 'kies', 'saege']);
  for (const [n, k] of Object.entries(r.people)) expect(k, n).toBeGreaterThan(1);
});
