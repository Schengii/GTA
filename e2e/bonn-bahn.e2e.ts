import { expect, test } from '@playwright/test';

/** Bahnen in Bonn: am Juridicum zu Fuß vom Gehweg auf den Bahnsteig, dort einsteigen, unter der Erde eine Station fahren, auf dem Bahnsteig aussteigen. */
test('Bonn: mit der U-Bahn fahren', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, key = (code: string) => { for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); g.step(0.05); } }, calm = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, x = -9465.4, z = 232.1;
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05); await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 400 && !g.bonn.bahn; i++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
    const B = g.bonn.bahn, D = B.betrieb, halt = B.hier(x, z).find((p: any) => p.kurs.linie === '66' && p.kurs.nach === 'Siegburg'), zug = D.zuege.find((q: any) => q.kurs === halt.kurs); for (const o of D.zuege) if (o.pause <= 0 && !o.kurs.bauart.zug) D.raus(o); D.stelleAuf(zug, D.ziel(zug, halt.h) - 60);
    const hinweis = B.prompt(x, z)?.hint as string, oben = B.boardable(x, z), S = B.stationen.zu('Juridicum'), w = S.wege.find((q: any) => q.zu === 'U-Faehrgasse-Sued'), p0 = g.player.position, W = (s: number, q: number) => [S.o[0] + S.d[0] * s + S.r[0] * q, S.o[1] + S.d[1] * s + S.r[1] * q];
    const L = S.gleise.findIndex((q: any) => q.kurse.some((c: any) => c.k === halt.kurs)), steig = S.steige.find((q: any) => Math.abs(Math.abs(q.a[8] - S.gleise[L].q[8]) - 1.45) < 0.1 || Math.abs(Math.abs(q.b[8] - S.gleise[L].q[8]) - 1.45) < 0.1), c = (steig.a[8] + steig.b[8]) / 2, e = Math.sign((w.p.at(-1)[0] - S.o[0]) * S.d[0] + (w.p.at(-1)[1] - S.o[1]) * S.d[1]);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })); D.raus(zug); zug.pause = 1e6;
    for (const [zx, zz] of [...w.p, W(e * 46, c), W(e * 30, c), W(0, c)]) for (let i = 0; i < 900 && Math.hypot(zx - p0.x, zz - p0.z) > 0.6; i++) { g.setYaw(Math.atan2(zx - p0.x, zz - p0.z) + Math.PI); g.step(0.05); calm(); if (i % 60 === 0) await new Promise((ok) => setTimeout(ok, 1)); }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })); const gelaufen = Math.abs(p0.y - S.steig) < 0.2 && B.imBahnhof; zug.pause = 0; D.stelleAuf(zug, D.ziel(zug, halt.h) - 60); const bx = p0.x, bz = p0.z; let zuSehen = false;
    for (let i = 0; i < 1200 && !B.boardable(bx, bz); i++) { g.step(0.05); calm(); zuSehen ||= B.bilder.some((q: any) => q.bild.zug === zug && q.bild.cars[0].group.visible); if (i % 20 === 0) await new Promise((ok) => setTimeout(ok, 1)); } key('KeyB'); const drin = g.riding, unten: boolean[] = []; let roehren = 0;
    for (let i = 0; i < 4000 && !(zug.halt === halt.h + 1 && zug.warte > 3); i++) { g.step(0.05); calm(); if (i % 40 === 0) { unten.push(B.unten); roehren = Math.max(roehren, B.roehre.anzahl); await new Promise((ok) => setTimeout(ok, 1)); } } const name = zug.kurs.halte[zug.halt].name; key('KeyB'); const p = g.player.position;
    return { hinweis, oben: !!oben, gelaufen, zuSehen, steig: B.stationen.liste.find((q: any) => q.name.startsWith('Univers')).steig, imBahnhof: (g.step(0.05), B.imBahnhof), drin, unten: unten.every(Boolean), roehren, name, raus: !g.riding, sichtbar: g.player.visible, x: p.x, y: p.y, z: p.z };
  });
  console.log('Bonn U-Bahn', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.hinweis).toContain('66 nach Siegburg'); expect(r.oben).toBe(false); expect(r.gelaufen).toBe(true); expect(r.zuSehen).toBe(true); expect(r.drin).toBe(true); expect(r.unten).toBe(true); expect(r.roehren).toBeGreaterThan(3); expect(r.name).toContain('Universität'); expect(r.raus).toBe(true); expect(r.sichtbar).toBe(true);
  expect(r.imBahnhof).toBe(true); expect(Math.abs(r.y - r.steig)).toBeLessThan(0.3); // unten auf dem Bahnsteig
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
