import { expect, test } from '@playwright/test';

/** Fahrkartenkontrolle im Bonner Bus: ohne Fahrschein einsteigen, kontrolliert werden, zahlen; dann fliehen, eingeholt werden oder entkommen. */
test('Bonn: Fahrkartenkontrolle im Bus', async ({ page }) => {
  test.setTimeout(180_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=6&manual&norender'); await page.waitForFunction(() => !!(window as any).__game?.fahrkarten);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, F = g.fahrkarten, o: any = {}, hint = () => document.getElementById('hint')?.textContent ?? '', taste = (code: string, shiftKey = false) => { for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true, shiftKey })); g.step(0.05); } }, calm = () => { g.police.clear(); g.stats.health = 200; }, pause = () => new Promise((ok) => setTimeout(ok, 1)), x0 = -9888, z0 = -338;
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); await g.bonn.arrive(x0, z0); g.tp(x0, z0); for (let i = 0; i < 600 && !g.bonn.traffic?.busse; i++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
    const B = g.bonn.traffic.busse, l = B.linien.find((q: any) => q.linie === '604' && q.halte.some((h: any, k: number) => k > 0 && k < q.halte.length - 2 && h.name === 'Markt')), h = l.halte.findIndex((q: any) => q.name === 'Markt'), a = B.halteNah(l.halte[h].x, l.halte[h].z, 30)[0], x = a.x - a.dz * a.q, z = a.z + a.dx * a.q, bus = () => B.fahrer.find((f: any) => f.linie === l);
    const warte = async () => { B.vorbei.clear(); B.uhr = 3000 + l.versatz + l.halte[h].ab - 32; g.tp(x, z); for (let i = 0; i < 2400 && !(bus()?.dwell > 1 && bus().h === h); i++) { g.step(0.05); g.player.position.x = x; g.player.position.z = z; calm(); if (i % 40 === 0) await pause(); } return bus(); };
    g.stats.money = 500; let f = await warte(); g.step(0.05); o.hinweis = hint();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', bubbles: true })); taste('KeyB', true); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', bubbles: true })); o.drin = g.riding; o.geld = g.stats.money; o.abo = hint();
    // zahlen
    F.karten.zusteigen(); g.step(0.05); o.kommen = hint(); for (let i = 0; i < 400 && F.karten.phase !== 'da'; i++) g.step(0.05); g.step(0.05); o.da = hint(); o.imWagen = f.vehicle.group.children.length; taste('KeyE'); o.bezahlt = g.stats.money; o.beleg = F.karten.mit;
    // noch einmal ohne Karte, am nächsten Halt fliehen
    F.karten.mit = false; F.karten.zusteigen(); let ab = false; for (let i = 0; i < 6000 && !(ab && f.dwell > 1); i++) { g.step(0.05); calm(); if (f.h === h + 1) ab = true; if (F.karten.phase === 'da') F.karten.t = 0; if (i % 40 === 0) await pause(); }
    o.phase = F.karten.phase; taste('KeyB'); o.raus = !g.riding; o.leute = F.leute.length; o.foes = F.foes().length; const p = g.player.position, px = p.x, pz = p.z; o.abstand = F.leute.map((m: any) => +Math.hypot(m.x - px, m.z - pz).toFixed(1)); return Object.assign(o, { px, pz });
  }) as any;
  const j = await page.evaluate(async () => {
    const g = (window as any).__game, F = g.fahrkarten, p = g.player.position, x = p.x, z = p.z, o: any = {}; const vor = g.stats.money; let t = 0;
    for (; t < 15 && g.stats.money === vor; t += 0.05) { g.police.clear(); p.x = x; p.z = z; g.step(0.05); } o.gefasst = vor - g.stats.money; o.nach = +t.toFixed(1); o.faelle = F.karten.stand.faelle;
    // zweite Flucht: weit weg, sie geben auf
    F.karten.einsteigen(false, 0); F.karten.mit = false; F.karten.phase = 'da'; F.update(0.05, true); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', bubbles: true })); F.update(0.05, null); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyB', bubbles: true })); o.zweite = F.leute.length; g.tp(x + 60, z); for (let i = 0; i < 10; i++) g.step(0.05); o.ab = F.foes().every((m: any) => !m.threat); for (let i = 0; i < 280; i++) g.step(0.05); o.rest = F.leute.length;
    o.stand = F.sichern(); return o;
  }) as any;
  console.log(JSON.stringify(j)); console.log(JSON.stringify(r)); expect(errors).toEqual([]);
  expect(r.hinweis).toContain('ohne Fahrschein'); expect(r.drin).toBe(true); expect(r.geld).toBe(500); expect(r.abo).toContain('Deutschlandticket'); expect(r.kommen).toContain('Kontrolleure im Wagen'); expect(r.da).toContain('60 € zahlen'); expect(r.bezahlt).toBe(440); expect(r.imWagen).toBeGreaterThan(2); expect(r.beleg).toBe(true);
  expect(r.phase).toBe('da'); expect(r.raus).toBe(true); expect(r.leute).toBe(2); expect(r.foes).toBe(2); expect(j.gefasst).toBe(60); expect(j.faelle).toBe(2); expect(j.zweite).toBe(2); expect(j.ab).toBe(true); expect(j.rest).toBe(0);
});
