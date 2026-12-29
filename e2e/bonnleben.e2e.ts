import { expect, test } from '@playwright/test';

/** Bonn nach Uhrzeit: Wochenmarkt, Biergarten, Hofgarten, Schultor. */
test('Bonn: Markt am Tag, Biergarten am Abend, Picknick und Schultor', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), P = () => g.player.position; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); for (let k = 0; k < 900 && !g.bonn.alltag; k++) await warte(50);
    const A = g.bonn.alltag, lauf = async (n: number, zeit: number, je?: () => void) => { for (let i = 0; i < n; i++) { g.setTime(zeit); g.step(0.05); g.police.clear(); g.stats.health = 200; je?.(); if (i % 40 === 0) await warte(1); } }, hin = async (x: number, z: number, zeit: number, n = 200) => { g.setTime(zeit); g.weather.rain = g.weather.target = 0; await g.bonn.arrive(x, z); g.tp(x, z); await lauf(n, zeit); };
    const hint = () => [...document.querySelectorAll('body *')].map((e) => (e.children.length ? '' : e.textContent ?? '')).find((t) => t.includes('Marktstand')) ?? '';
    // Wochenmarkt um 11 Uhr
    await hin(-9950, -437, 0.46); const staende = A.staende(-9956, -437, 60), s = staende[0], markt = { staende: staende.length, leute: A.leute, hint: '', imStand: 0, schritte: 0, nachts: 0, wer: '' };
    await lauf(900, 0.46, () => { for (const p of g.pedestrians.peds) { const o = p.human.group.position; if (Math.hypot(o.x + 9956, o.z + 437) > 45) continue; markt.schritte++; if (staende.some((q: any) => Math.abs(o.x - q.x) < 1.5 && Math.abs(o.z - q.z) < 0.6)) markt.imStand++; } });
    g.tp(s.x, s.z - s.back * 1.9); await lauf(3, 0.46); markt.hint = hint(); await lauf(120, 0.9); markt.nachts = A.staende(-9956, -437, 60).length;
    // Biergarten am Alten Zoll: abends voll, bei Regen leer
    await hin(-9486, -262, 0.83); const garten = { abend: A.leute, sitzt: 0, regen: 0 }; for (const a of A.orte) for (const q of a.gaeste.values()) if (q.p.art === 'bank' && q.was === 'da') garten.sitzt++;
    for (let i = 0; i < 700; i++) { g.weather.rain = g.weather.target = 1; g.setTime(0.83); g.step(0.05); if (i % 40 === 0) await warte(1); } garten.regen = A.leute;
    await hin(-9800, -140, 0.75); const hof = A.leute;
    // Schultor um acht: niemand auf der Fahrbahn, nach dem Schuss sind alle weg
    await hin(-9716, -915, 0.325); const tor = A.orte.find((a: any) => a.ort.name === 'Schule' && Math.hypot(a.ort.x + 9713.7, a.ort.z + 909.1) < 1), schule = { plaetze: tor?.ort.plaetze.map((p: any) => [+(p.x - tor.ort.x).toFixed(1), +(p.z - tor.ort.z).toFixed(1)]), da: tor?.gaeste.size, flucht: 0 };
    g.pedestrians.alarm(P().x, P().z, 40, 5); await lauf(260, 0.325); schule.flucht = tor?.gaeste.size;
    g.tp(-8300, 2500); await lauf(30, 0.5); return { markt, garten, hof, schule };
  });
  console.log('BONN LEBEN', JSON.stringify(r)); expect(errors).toEqual([]);
  expect(r.markt.staende).toBeGreaterThan(15); expect(r.markt.leute).toBeGreaterThan(5); expect(r.markt.hint).toContain('E: Marktstand'); expect(r.markt.nachts).toBe(0); expect(r.markt.imStand / Math.max(1, r.markt.schritte)).toBeLessThan(0.01);
  expect(r.garten.sitzt).toBeGreaterThan(15); expect(r.garten.regen).toBeLessThan(r.garten.abend / 3); expect(r.hof).toBeGreaterThan(12); expect(r.schule.da).toBeGreaterThan(0); expect(r.schule.flucht).toBe(0);
});
