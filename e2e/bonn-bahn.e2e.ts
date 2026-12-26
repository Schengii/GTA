import { expect, test } from '@playwright/test';

/** Bahnen in Bonn: am U-Bahn-Zugang Juridicum einsteigen, unter der Erde eine Station fahren, aussteigen. */
test('Bonn: mit der U-Bahn fahren', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, key = (code: string) => { for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); g.step(0.05); } }, calm = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, x = -9465.4, z = 232.1;
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05); await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 400 && !g.bonn.bahn; i++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
    const B = g.bonn.bahn, D = B.betrieb, halt = B.hier(x, z).find((p: any) => p.kurs.linie === '66' && p.kurs.nach === 'Siegburg'), zug = D.zuege.find((q: any) => q.kurs === halt.kurs); for (const o of D.zuege) if (o.pause <= 0 && !o.kurs.bauart.zug) D.raus(o); D.stelleAuf(zug, D.ziel(zug, halt.h) - 60);
    const hinweis = B.prompt(x, z)?.hint as string; for (let i = 0; i < 1200 && !B.boardable(x, z); i++) { g.step(0.05); calm(); g.player.position.x = x; g.player.position.z = z; } key('KeyB'); const drin = g.riding, unten: boolean[] = []; let roehren = 0;
    for (let i = 0; i < 4000 && !(zug.halt === halt.h + 1 && zug.warte > 3); i++) { g.step(0.05); calm(); if (i % 40 === 0) { unten.push(B.unten); roehren = Math.max(roehren, B.roehre.anzahl); await new Promise((ok) => setTimeout(ok, 1)); } } const name = zug.kurs.halte[zug.halt].name; key('KeyB'); const p = g.player.position;
    return { hinweis, drin, unten: unten.every(Boolean), roehren, name, raus: !g.riding, sichtbar: g.player.visible, x: p.x, y: p.y, z: p.z };
  });
  console.log('Bonn U-Bahn', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.hinweis).toContain('66 nach Siegburg'); expect(r.drin).toBe(true); expect(r.unten).toBe(true); expect(r.roehren).toBeGreaterThan(3); expect(r.name).toContain('Universität'); expect(r.raus).toBe(true); expect(r.sichtbar).toBe(true);
  expect(Math.hypot(r.x + 9905.7, r.z + 95.1)).toBeLessThan(8); expect(r.y).toBeGreaterThan(12); // oben am Zugang im Hofgarten
});

/** Bahnübergang Rheinweg: Die Schranken schließen vor dem Zug, kein Auto steht auf dem Gleis, danach gehen sie wieder auf. */
test('Bonn: Schranken schließen vor dem Zug', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=5&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, calm = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); const x = -8962, z = 1763; await g.bonn.arrive(x + 20, z + 12); g.tp(x + 20, z + 12); for (let i = 0; i < 400 && !g.bonn.bahn; i++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
    const B = g.bonn.bahn, D = B.betrieb, U = D.daten.uebergaenge.find((u: any) => u.name === 'Rheinweg' && !u.weg), spur = U.spuren.find((s: any) => D.daten.kurse[s.kurs].linie === 'RE5'), zug = D.zuege.find((q: any) => q.kurs.nr === spur.kurs); for (const o of D.zuege) if (o.pause <= 0 && o.kurs.bauart.zug) D.raus(o); for (const o of D.zuege) if (o !== zug && o.kurs.bauart.zug) o.pause = 1e6;
    for (let i = 0; i < 300; i++) { g.step(0.05); calm(); if (i % 20 === 0) await new Promise((ok) => setTimeout(ok, 1)); } const s = B.uebergaenge.stand(U.nr), offen = !s.zu, folge: string[] = []; D.stelleAuf(zug, spur.s - 1300); let zuBeiZug = true, daGewesen = false, imWeg = 0, gewartet = 0;
    for (let i = 0; i < 3600; i++) { g.step(0.05); calm(); if (folge.at(-1) !== s.licht) folge.push(s.licht); const t = D.ankunft(zug, spur.s); if (t === 0) { daGewesen = true; if (s.ein < 1 || s.licht !== 'rot') zuBeiZug = false; for (const v of g.vehicles) if (Math.hypot(v.x - U.x, v.z - U.z) < 2) imWeg++; } gewartet = Math.max(gewartet, g.bonn.traffic.drivers.filter((d: any) => d.why === 'rail').length); if (i % 20 === 0) await new Promise((ok) => setTimeout(ok, 1)); if (daGewesen && !s.zu) break; }
    return { offen, folge, zuBeiZug, daGewesen, imWeg, gewartet, auf: !s.zu };
  });
  console.log('Bonn Schranken', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.offen).toBe(true); expect(r.folge).toEqual(['aus', 'gelb', 'rot', 'aus']); expect(r.daGewesen).toBe(true); expect(r.zuBeiZug).toBe(true); expect(r.imWeg).toBe(0); expect(r.auf).toBe(true);
});
