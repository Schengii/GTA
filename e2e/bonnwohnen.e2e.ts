import { expect, test } from '@playwright/test';

/** Bonn: Wohnung an der Haustür kaufen, betreten, Wagen aus der Garage holen; Päckchen aufheben, beides bleibt im Spielstand. */
test('Bonn: Wohnung kaufen, betreten, ausparken und ein Päckchen finden', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); for (let k = 0; k < 600 && !(g.bonn.traffic && g.bonn.pakete); k++) await warte(50);
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, taste = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, lauf = async (n: number) => { for (let i = 0; i < n; i++) { g.step(0.05); ruhe(); if (i % 20 === 0) await warte(5); } };
    const hinweis = () => document.getElementById('hint')?.textContent ?? '', b = g.homeTest.props.bonnSuedstadt, stand = async () => { await g.bonn.arrive(b.bonn.x, b.bonn.z); g.tp(b.bonn.x + b.bonn.nx * 0.5, b.bonn.z + b.bonn.nz * 0.5); await lauf(20); };
    g.stats.money = 200_000; await stand(); const vorher = hinweis(); taste('KeyE'); const geld = 200_000 - g.stats.money, H = g.homeTest.home(), gekauft = H.properties.includes('bonnSuedstadt'); await lauf(4); const danach = hinweis();
    taste('KeyE'); for (let i = 0; i < 200 && !g.shop.state().interior; i++) { g.step(0.05); await warte(10); } const drin = g.shop.state().interior;
    H.stash.bonnSuedstadt.garage.push('sedan'); const n = g.vehicles.length, raus = g.homeTest.ausparken(), wagen = g.vehicles.at(-1), weg = Math.hypot(wagen.x - b.bonn.x, wagen.z - b.bonn.z), neu = g.vehicles.length - n;
    const P = g.bonn.pakete.liste[1]; g.shop.leave?.(); await g.bonn.arrive(P.x, P.z); g.tp(P.x + 6, P.z); await lauf(30); const gelegt = Math.abs(P.y - g.player.position.y); g.tp(P.x, P.z); await lauf(4); const banner = document.getElementById('banner')?.textContent;
    return { vorher, geld, gekauft, danach, drin, raus, weg, neu, gelegt, banner, maske: g.homeTest.pkgC() };
  });
  console.log('BONN WOHNEN', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.vorher).toContain('kaufen'); expect(r.geld).toBe(75_000); expect(r.gekauft).toBe(true); expect(r.danach).toContain('betreten'); expect(r.drin).toBeTruthy();
  expect(r.raus).toContain('vor der Tür'); expect(r.neu).toBeGreaterThanOrEqual(0); expect(r.weg).toBeLessThan(85); expect(r.gelegt).toBeLessThan(1.5); expect(r.banner).toContain('HOFGARTEN'); expect(r.maske).toBe(2);
});

test('Bonn: im Parkhaus parken, Wagen steht nach dem Neuladen noch da und zahlt bei der Ausfahrt', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  const los = async () => {
    await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
    await page.evaluate(async () => {
      const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); await g.bonn.arrive(-9905, -404); g.tp(-9905, -404); for (let k = 0; k < 900 && !(g.bonn.garagen && g.parken); k++) { g.step(0.02); await warte(40); }
    });
  };
  await los();
  const a = await page.evaluate(async () => {
    const g = (window as any).__game, G = g.bonn.garagen, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), taste = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, p = G.liste.filter((q: any) => q.n > 1).sort((x: any, y: any) => Math.hypot(x.x + 9905, x.z + 404) - Math.hypot(y.x + 9905, y.z + 404))[0], in3 = p.art === 'haus' ? 0 : p.n - 1;
    const welt = (u: number, w: number) => [p.x + u * p.c - w * p.s, p.z - u * p.s - w * p.c]; await g.bonn.arrive(p.x, p.z); g.tp(p.x + p.s * 6, p.z + p.c * 6); for (let i = 0; i < 40; i++) { g.step(0.05); ruhe(); await warte(3); }
    const q = p.plaetze.find((e: any) => e.k === in3 && !g.vehicles.some((v: any) => { const [x, z] = welt(e.u, e.w); return Math.hypot(v.x - x, v.z - z) < 4; })), [x, z] = welt(q.u, q.w), y = p.unten + q.k * p.h, h = Math.atan2(q.du * p.c - q.dw * p.s, -q.du * p.s - q.dw * p.c);
    g.tp(...welt(q.u + q.du * 4.5, q.w + q.dw * 4.5), 0, y + 0.05, 0.12); for (let i = 0; i < 20; i++) { g.step(0.05); ruhe(); }
    const car = new g.VehicleCls({ ...g.SPECS.hatch, color: 0x2244aa }, x, z, h); car.group.position.y = y; for (const o of g.vehicles.filter((v: any) => Math.hypot(v.x - x, v.z - z) < 9)) { g.vehicles.splice(g.vehicles.indexOf(o), 1); g.scene.remove(o.group); } /* sonst steigt die Figur nebenan ein */ g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(...welt(q.u + q.dw * 1.4, q.w - q.du * 1.4), 0, y + 0.05, 0.12);
    for (let k = 0; k < 4 && g.getDriving() !== car; k++) { taste('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) { g.step(0.05); ruhe(); } } const sitzt = g.getDriving() === car;
    for (let k = 0; k < 4 && g.getDriving(); k++) { taste('KeyF'); for (let i = 0; i < 60 && g.getDriving(); i++) { g.step(0.05); ruhe(); } } g.step(0.05); const banner = document.getElementById('banner')?.textContent, scheine = g.parken.scheine.length, hoch = car.group.position.y - y;
    g.tp(p.x + 400, p.z); for (let i = 0; i < 40; i++) { g.step(0.05); ruhe(); await warte(3); } const weg = !g.vehicles.includes(car); g.saveGame(); return { sitzt, banner, scheine, hoch, weg, noch: g.parken.scheine.length, x: p.x, z: p.z, s: p.s, c: p.c };
  });
  await los();
  const b = await page.evaluate(async (a) => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }; const scheine = g.parken.scheine.length; await g.bonn.arrive(a.x, a.z); g.tp(a.x + a.s * 6, a.z + a.c * 6); for (let i = 0; i < 60; i++) { g.step(0.05); ruhe(); await warte(3); }
    const da = g.vehicles.find((v: any) => v.paint === 0x2244aa && !v.disposable), y = da?.group.position.y; if (!da) return { scheine, da: false }; const geld = g.stats.money = 500; for (const o of g.vehicles.filter((v: any) => v !== da && Math.hypot(v.x - da.x, v.z - da.z) < 9)) { g.vehicles.splice(g.vehicles.indexOf(o), 1); g.scene.remove(o.group); }
    g.tp(da.x + Math.cos(da.heading) * 1.4, da.z - Math.sin(da.heading) * 1.4, 0, y + 0.05, 0.12); const taste = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    for (let k = 0; k < 4 && g.getDriving() !== da; k++) { taste('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== da; i++) { g.step(0.05); ruhe(); } } const sitzt = g.getDriving() === da; da.x = a.x + a.s * 9; da.z = a.z + a.c * 9; for (let i = 0; i < 3; i++) g.step(0.05);
    return { scheine, da: true, sitzt, bezahlt: geld - g.stats.money, rest: g.parken.scheine.length, banner: document.getElementById('banner')?.textContent };
  }, a);
  console.log('BONN PARKEN', JSON.stringify(a), JSON.stringify(b)); expect(errors).toEqual([]); expect(a.sitzt).toBe(true); expect(a.banner).toContain('PARKSCHEIN'); expect(a.scheine).toBe(1); expect(Math.abs(a.hoch)).toBeLessThan(0.4); expect(a.weg).toBe(true); expect(a.noch).toBe(1);
  expect(b.scheine).toBe(1); expect(b.da).toBe(true); expect(b.sitzt).toBe(true); expect(b.bezahlt).toBeGreaterThan(0); expect(b.rest).toBe(0); expect(b.banner).toContain('PARKGEBÜHR');
});
