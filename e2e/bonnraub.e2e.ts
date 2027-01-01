import { expect, test } from '@playwright/test';

/** Bankraub in Bonn: Planung am Kontakt, Tresor, Belagerung durch das SEK und die drei Auswege. */
for (const [nr, weg] of ['durch', 'geiseln', 'keller'].entries()) test(`Bonn: Bankraub mit Belagerung, Ausweg „${weg}“`, async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game?.quests);
  const r = await page.evaluate(async ([nr]) => {
    const g = (window as any).__game, W = window as any, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), text = () => document.getElementById('story')!.textContent!;
    const lauf = async (n: number, je?: () => boolean | void) => { for (let i = 0; i < n; i++) { g.stats.health = 200; g.step(0.05); if (i % 10 === 0) await warte(1); if (je?.()) return i; } return -1; };
    const key = (code: string) => { W.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); W.dispatchEvent(new KeyboardEvent('keyup', { code })); g.step(0.05); };
    const talk = () => { for (let k = 0; k < 14 && document.getElementById('dialog')!.style.display === 'block'; k++) key('Enter'); };
    const wahl = (i: number) => { const b = [...document.querySelectorAll<HTMLButtonElement>('[data-act="choice"]')].filter((q) => q.offsetParent); b[i]?.click(); return b.length; };
    g.ui.start(); g.step(0.05); g.ui.setTestMode(false); g.setTime(0.5); const s = g.bonnStory; s.index = s.total; s.phase = 'done';
    await g.bonn.arrive(-10560, -806); g.tp(-10560, -806, 0); for (let k = 0; k < 600 && !g.bonn.funk; k++) await warte(50); for (let k = 0; k < 200 && !g.bankHeist(); k++) { g.step(0.05); await warte(20); }
    await lauf(20); const angebot = g.bankHeist().offer; g.tp(angebot.x, angebot.z, 0); await lauf(6); key('KeyE'); const menues = [wahl(0), wahl(0), wahl(0), wahl(0)]; await lauf(4); talk(); await lauf(4);
    const wagen = text(), R = g.bankHeist().runner, ziel = R.chapter.objectives, tuer = ziel.find((o: any) => o.type === 'enter'); R.begin(ziel.indexOf(tuer)); await g.bonn.arrive(tuer.x, tuer.z); g.tp(tuer.x + 0.5, tuer.z, 0); await lauf(10); // Fahrt zur Bank übersprungen
    key('KeyE'); for (let k = 0; k < 300 && !g.shop.state().interior; k++) { g.step(0.05); await warte(10); } await lauf(4); const tresor = text();
    await lauf(560, () => R.objective?.type === 'hold' && R.objective.text.includes('umstellt')); talk(); const umstellt = text(), sterne = g.wanted.stars; let busted = 0; g.police.onBusted.push(() => { busted++; }); let hp = 200; g.step(0.05);
    for (let i = 0; i < 800 && R.objective?.type === 'hold'; i++) { const h = g.stats.health; g.step(0.05); hp = Math.min(hp, 200 - (h - g.stats.health)); if (i % 10 === 0) await warte(1); talk(); }
    const P = g.police, leute = P.officers.filter((o: any) => o.state === 'run'), ort = leute.map((o: any) => [o.x, o.z]), ruhig = (() => { for (let k = 0; k < 6; k++) g.step(0.05); return leute.filter((o: any, i: number) => Math.hypot(o.x - ort[i][0], o.z - ort[i][1]) < 0.1); })(), abstand = ruhig.map(/* wer noch zu seinem Platz läuft, darf dicht an der Tür vorbei */ (o: any) => Math.round(Math.hypot(o.x - tuer.x, o.z - tuer.z))), sek = leute.filter((o: any) => o.kraft).length + P.cops.filter((c: any) => c.vehicle.spec.kraft).length, sterne2 = g.wanted.stars, belagert = !!g.bonn.funk.b.zugriff.belagert;
    await lauf(4); const optionen = wahl(nr); g.step(0.05); talk(); for (let k = 0; k < 60; k++) { g.step(0.05); await warte(10); talk(); } const danach = text(), sterne3 = g.wanted.stars, p = { x: g.player.position.x, y: g.player.position.y, z: g.player.position.z };
    return { angebot, menues, wagen, tresor, umstellt, sterne, sterne2, sterne3, busted, hp, abstand, sek, belagert, optionen, danach, drin: !!g.shop.state().interior, weit: Math.hypot(p.x - tuer.x, p.z - tuer.z), rauch: g.gear.clouds.length };
  }, [nr] as const);
  console.log(weg, JSON.stringify(r)); expect(errors).toEqual([]); expect(r.menues).toEqual([3, 2, 2, 2]); expect(r.umstellt).toContain('umstellt'); expect(r.sterne).toBeGreaterThanOrEqual(4); expect(r.sterne2).toBeGreaterThanOrEqual(4); expect(r.busted).toBe(0); expect(r.belagert).toBe(true); expect(Math.min(...r.abstand)).toBeGreaterThan(4); expect(r.abstand.length).toBeGreaterThan(0); expect(r.sek).toBeGreaterThan(0);
  expect(r.optionen).toBe(3); expect(r.danach).toContain(weg === 'keller' ? 'Unauffällig' : 'Fluchtwagen'); if (weg === 'geiseln') expect(r.sterne3).toBeLessThanOrEqual(3); if (weg === 'keller') expect(r.weit).toBeGreaterThan(44);
});
