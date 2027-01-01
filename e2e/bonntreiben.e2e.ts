import { expect, test, type Page } from '@playwright/test';

/** Nebenbeschäftigungen in Bonn: Kopfgeldbüro an der Maxstraße, eigene Gaststätte, Einbruch im Elektronikladen, Sprung in der Rheinaue. */
async function start(page: Page, x: number, z: number) {
  await page.goto('/?seed=5&manual&norender'); await page.waitForFunction(() => !!(window as any).__game?.burglary && !!(window as any).__game?.bounty, null, { timeout: 90_000 });
  await page.evaluate(async ([x, z]) => {
    const w = window as any, g = w.__game; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5);
    w.warte = (ms: number) => new Promise((r) => setTimeout(r, ms)); w.kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c })); w.tap = (c: string) => { w.kd(c, true); g.step(0.05); w.kd(c, false); g.step(0.05); };
    w.lauf = async (n: number, halt: () => unknown = () => false) => { for (let i = 0; i < n && !halt(); i++) { g.stats.health = 200; g.step(0.05); if (i % 10 === 0) await w.warte(1); } }; w.hint = () => document.getElementById('hint')!.textContent;
    await g.bonn.arrive(x, z); g.tp(x, z, 0); for (let k = 0; k < 300 && !g.city.shopsNear(x, z, 300).length; k++) { g.step(0.05); await w.warte(20); } await w.lauf(20);
  }, [x, z]);
}

test('Bonn: Kopfgeldbüro an der Maxstraße, Gesuchter steht am Gehweg', async ({ page }) => {
  test.setTimeout(150_000); await start(page, -10523, -797);
  const r = await page.evaluate(async () => {
    const w = window as any, g = w.__game, B = (await import('/src/gameplay/bountyWiring.ts' as any)).BONN_BUERO, t = { x: B.x + B.nz * 0.85 + B.nx * 1.6, z: B.z - B.nx * 0.85 + B.nz * 1.6 };
    g.tp(t.x, t.z, 0); await w.lauf(4); const hinweis = w.hint(); w.tap('KeyE'); await w.lauf(300, () => g.shop.state().interior); const drin = g.shop.state().interior; await w.lauf(10); g.player.position.z -= 7; await w.lauf(4); w.tap('KeyE'); await w.warte(200);
    const knopf = [...document.querySelectorAll<HTMLButtonElement>('#menus [data-act="choice"]')].map((b) => b.textContent); [...document.querySelectorAll<HTMLButtonElement>('#menus [data-act="choice"]')][0]?.click(); await w.warte(200); g.step(0.05);
    const m = g.bounty.gunmen.find((q: any) => q.target), p = { x: g.shop.state().x ?? t.x, z: t.z }, frei = m && !g.city.pushOutCircle(m.x, m.z, 0.4); g.shop.leave(); await w.lauf(10); const geld = g.stats.money; if (m) g.bounty.foes()[0].hit(900); await w.lauf(5);
    return { hinweis, drin, knopf, name: m?.target?.name, weit: m && Math.hypot(m.x - t.x, m.z - t.z), frei, lohn: g.stats.money - geld, zurueck: Math.hypot(g.player.position.x - t.x, g.player.position.z - t.z), p };
  });
  console.log(JSON.stringify(r)); expect(r.hinweis).toContain('Kopfgeld'); expect(r.drin).toBe(true); expect(r.name).toBeTruthy(); expect(r.weit).toBeGreaterThan(80); expect(r.weit).toBeLessThan(230); expect(r.frei).toBe(true); expect(r.lohn).toBeGreaterThanOrEqual(2000); expect(r.zurueck).toBeLessThan(4);
});

test('Bonn: Gaststätte kaufen, gratis essen, Überfall abwehren, Ware holen', async ({ page }) => {
  test.setTimeout(150_000); await start(page, -10676, -815);
  const r = await page.evaluate(async () => {
    const w = window as any, g = w.__game, sh = g.city.shopsNear(g.player.position.x, g.player.position.z, 200).filter((s: any) => s.kind === 'tavern')[0]; g.tp(sh.x, sh.z, 0); await w.lauf(5); g.shop.enter('tavern', sh.x, sh.z); await w.lauf(200, () => g.shop.state().interior); await w.warte(300); g.step(0.05);
    g.stats.money = 50000; const i = g.bizItems().findIndex((l: string) => l.includes('kaufen')), msg = g.runBizItem(i), spent = 50000 - g.stats.money, b = g.biz.biz.owned[0]; g.shop.leave(); await w.lauf(4);
    b.till = 3000; g.biz.biz.raid = { biz: b, timeLeft: 90, arrived: false }; g.tp(sh.x + sh.nx * 8, sh.z + sh.nz * 8, 0); await w.lauf(6); const foes = g.biz.foes(), frei = foes.map((f: any) => !g.city.pushOutCircle(f.x, f.z, 0.3)); for (const f of foes) f.hit(500); await w.lauf(4); const won = g.biz.biz.raid === null;
    b.supplyLow = true; g.biz.biz.job = null; await w.lauf(2); const q = { ...g.biz.biz.job.pickup }, weit = Math.hypot(q.x - b.x, q.z - b.z); await g.bonn.arrive(q.x, q.z); g.tp(q.x, q.z, 0); await w.lauf(4); const phase = g.biz.biz.job?.phase; g.tp(b.x + sh.nx * 3, b.z + sh.nz * 3, 0); await w.lauf(4);
    return { msg, spent, kind: b.kind, raeuber: foes.length, frei, won, weit, phase, geliefert: !b.supplyLow };
  });
  console.log(JSON.stringify(r)); expect(r).toMatchObject({ spent: 38000, kind: 'tavern', raeuber: 2, frei: [true, true], won: true, phase: 'deliver', geliefert: true }); expect(r.weit).toBeGreaterThan(150); expect(r.weit).toBeLessThan(900);
});

test('Bonn: nachts in den Elektronikladen einbrechen', async ({ page }) => {
  test.setTimeout(150_000); await start(page, -10100, -520);
  const r = await page.evaluate(async () => {
    const w = window as any, g = w.__game, B = await import('/src/gameplay/burglary.ts' as any); let d: any = null; const P = [[-10100, -520], [-10000, -450], [-10200, -450], [-9900, -500], [-10150, -350]];
    for (const [x, z] of P) { await g.bonn.arrive(x, z); g.tp(x, z, 0); await w.lauf(30); d = g.city.shopsNear(x, z, 250).find((s: any) => s.kind === 'tech'); if (d) break; } if (!d) return { laden: false };
    g.setTime(0.95); g.tp(d.x, d.z, 0); await w.lauf(6); g.police.clear(); g.wanted.clear(); const zu = w.hint(); w.tap('KeyE'); for (let n = 0; n < 6000 && !g.burglary.inside; n++) { const k = g.burglary.pick; if (k && Math.abs(k.pos - k.zone) < k.width / 4) w.tap('KeyE'); else g.step(0.02); if (n % 50 === 0) await w.warte(1); }
    const raid = g.burglary.raid, drin = !!raid, rest: string[] = [], to = (x: number, z: number) => { g.player.position.x = d.x + x; g.player.position.z = d.z + z; g.step(0.05); }; const halte = async (c: string, s: number) => { w.kd(c, true); await w.lauf(s * 20, ohneZeugen); w.kd(c, false); }, ohneZeugen = () => { g.pedestrians.cancelReports(); g.police.clear(); g.wanted.clear(); return false; }; // sonst ruft ein Passant vor der Tür die Polizei, und der Spieler wird drinnen festgenommen
    const k = B.standPoint('tech', { ...B.PANEL }); to(k.x, k.z); await halte('KeyE', 3); const aus = raid?.arm === null; for (const l of raid?.spots ?? []) { const a = B.standPoint('tech', l); const vor = raid.left; to(a.x, a.z); await w.lauf(30, ohneZeugen); await halte('KeyE', l.time + 0.8); if (raid.left === vor) rest.push(l.label); }
    return { laden: true, zu, drin, aus, rest, beute: raid?.bag, sterne: g.wanted.stars };
  });
  console.log(JSON.stringify(r)); expect(r).toMatchObject({ laden: true, drin: true, aus: true, rest: [] }); expect(r.zu).toContain('Schloss knacken'); expect(r.beute).toBeGreaterThan(1300);
});

test('Bonn: Sprung über die Rampe in der Rheinaue', async ({ page }) => {
  test.setTimeout(150_000); await start(page, -6665, 2666);
  const r = await page.evaluate(async () => {
    const w = window as any, g = w.__game, ramp = g.ramps()[20], s = Math.sin(ramp.heading), c = Math.cos(ramp.heading), x = ramp.x - s * 45, z = ramp.z - c * 45; g.tp(x + c * 3, z - s * 3, 0); await w.lauf(20);
    const car = new g.VehicleCls(g.SPECS.sport, x, z, ramp.heading); g.scene.add(car.group); g.vehicles.push(car); car.sync(); w.tap('KeyF'); await w.lauf(80, () => g.getDriving() === car); car.vx = s * 33; car.vz = c * 33; w.kd('KeyW', true); let hoch = 0, flog = false;
    for (let i = 0; i < 160; i++) { g.step(0.05); if (car.airborne) { flog = true; hoch = Math.max(hoch, car.group.position.y - ramp.base); } else if (flog) break; } w.kd('KeyW', false); await w.lauf(10); return { flog, hoch, maske: g.progress.stuntMask, weit: g.progress.bestJump, kaputt: car.wrecked };
  });
  console.log(JSON.stringify(r)); expect(r.flog).toBe(true); expect(r.hoch).toBeGreaterThan(3); expect(r.maske).toBe(2 ** 20); expect(r.weit).toBeGreaterThanOrEqual(24); expect(r.kaputt).toBe(false);
});
