import { expect, test } from '@playwright/test';

/** Passanten in Bonn reden: Gruß beim Vorbeigehen, Rufe bei Schüssen, Blase über dem Kopf, still im Menü. */
test('Bonn: Passanten reden', async ({ page }) => {
  test.setTimeout(120_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); await g.bonn.arrive(-9905, -404); g.tp(-9905, -404); g.setTime(0.5);
    for (let k = 0; k < 900 && !(g.bonn.stimmen && g.pedestrians.peds.length > 8); k++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 10)); }
    const S = g.bonn.stimmen; S.rnd = () => 0; /* jeder Anlass zählt */ const P = g.pedestrians, box = () => document.getElementById('passant'), lagen = () => S.protokoll.map((q: any) => q.lage), out: any = { leute: P.peds.length, merkmale: P.peds.every((p: any) => typeof p.frau === 'boolean' && typeof p.alt === 'boolean') };
    for (let k = 0; k < 40 && !lagen().includes('gruss') && !lagen().includes('telefon'); k++) { const p = P.peds.filter((q: any) => q.state === 'walk' && !q.panic)[k % 8]; if (!p) continue; const q = p.human.group.position; g.tp(q.x + 7, q.z); for (let i = 0; i < 6; i++) g.step(0.05); g.tp(q.x + 1.6, q.z); for (let i = 0; i < 10; i++) g.step(0.05); }
    out.gruss = lagen().some((l: string) => l === 'gruss' || l === 'telefon');
    const opfer = P.peds.find((q: any) => q.state === 'walk'), o = opfer.human.group.position; g.tp(o.x + 6, o.z); for (let i = 0; i < 5; i++) g.step(0.05); P.alarm(g.player.position.x, g.player.position.z, 40, 8);
    for (let k = 0; k < 60 && S.jetzt?.lage !== 'panik'; k++) { g.step(0.05); if (k % 20 === 19) { P.peds.forEach((q: any) => { q.panic = 0; }); for (let i = 0; i < 4; i++) g.step(0.05); P.alarm(g.player.position.x, g.player.position.z, 40, 8); } } out.ruf = lagen().includes('panik'); out.text = S.jetzt?.text === box()?.textContent && !!box()?.textContent;
    for (let i = 0; i < 160; i++) { P.peds.forEach((q: any) => { q.panic = 0; }); g.step(0.05); } g.tp(0, 0); for (let i = 0; i < 5; i++) g.step(0.05); out.still = !S.jetzt && box()!.style.display === 'none'; out.protokoll = S.protokoll; return out;
  });
  console.log(JSON.stringify(r)); expect(r.leute).toBeGreaterThan(8); expect(r).toMatchObject({ merkmale: true, gruss: true, ruf: true, text: true, still: true }); expect(errors).toEqual([]);
});
