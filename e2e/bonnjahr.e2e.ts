import { expect, test } from '@playwright/test';

/** Jahreszeit Winter und Hochwasser aus den Einstellungen: Weihnachtsmarkt mit Einkauf, abends zu; am Beueler Ufer steht Wasser, kein Auto fährt hindurch, auf Wunsch fällt der Rhein wieder. */
test('Bonn: Weihnachtsmarkt im Winter und Hochwasser am Beueler Ufer', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('gta-settings-v1', JSON.stringify({ season: 3, flood: true })));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const markt = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), da = () => g.bonn.alltag?.orte.find((o: any) => o.ort.name === 'Weihnachtsmarkt Münsterplatz');
    g.ui.start(); g.step(0.05); await g.bonn.load(); g.setTime(0.6); await g.bonn.arrive(-10110, -285); g.tp(-10112, -290); for (let i = 0; i < 1200 && !da(); i++) { g.step(0.05); await warte(20); }
    for (let i = 0; i < 100; i++) g.step(0.05); const s = g.bonn.alltag.staende(-10112, -290, 60), n = s.length, a = s[0]; g.tp(a.x, a.z - a.back * 2.2); g.step(0.05); g.step(0.05); const hinweis = document.body.innerText.includes('Weihnachtsmarkt (Essen und Punsch)');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })); g.step(0.05); const punsch = document.body.innerText.includes('Heißer Punsch'), leute = g.bonn.alltag.leute;
    g.setTime(0.95); for (let i = 0; i < 80; i++) g.step(0.05); return { n, hinweis, punsch, leute, nachts: g.bonn.alltag.staende(-10112, -290, 60).length, steht: !!da() };
  });
  const flut = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), url = performance.getEntriesByType('resource').find((e) => e.name.includes('/bonn/region.ts'))!.name, m = await import(/* @vite-ignore */ url);
    g.setTime(0.5); await g.bonn.arrive(-9095, -600); g.tp(-9060, -560); for (let i = 0; i < 1200 && !(m.bonnFlut.hoehe && g.bonn.traffic?.roads.graph.zu); i++) { g.step(0.05); await warte(20); }
    let nasse = 0, meiste = 0; for (let i = 0; i < 900; i++) { g.step(0.05); if (i % 30 === 0) await warte(5); const d = g.bonn.traffic.drivers; meiste = Math.max(meiste, d.length); for (const q of d) { const v = q.vehicle, y = m.bonnFlutAt(v.x, v.z); if (y !== null && y - m.bonnHeight(v.x, v.z) > 0.35 && v.group.position.y < y) nasse++; } }
    const strasse = m.bonnFlutAt(-9110, -600), schiffe = g.bonn.town.schiffe.ruht, gesperrt = g.bonn.traffic.roads.graph.zu.reduce((a: number, b: number) => a + b, 0), wasser = !!g.scene?.getObjectByName?.('Hochwasser');
    return { strasse, schiffe, gesperrt, nasse, meiste, wasser };
  });
  console.log('BONN JAHR', JSON.stringify({ markt, flut })); expect(errors).toEqual([]);
  expect(markt.n).toBeGreaterThan(15); expect(markt.hinweis).toBe(true); expect(markt.punsch).toBe(true); expect(markt.leute).toBeGreaterThan(5); expect(markt.nachts).toBe(0); expect(markt.steht).toBe(true);
  expect(flut.strasse).toBe(4.5); expect(flut.schiffe).toBe(true); expect(flut.gesperrt).toBeGreaterThan(20); expect(flut.meiste).toBeGreaterThan(3); expect(flut.nasse).toBe(0);
});
