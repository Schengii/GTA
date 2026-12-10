import { expect, test } from '@playwright/test';

/** Notruf, Unfallermittlung und Wrack-Einsatz (Feuerwehr, Polizei, Rettung, Abschleppen) funktionieren auch außerhalb der Stadt. */
const spots: [string, number, number][] = [['Wüste', 2700, 80], ['Strand', 67, 745], ['Militärbasis', 3130, 118]];
for (const [name, x, z] of spots) test(`Einsätze im Umland: ${name}`, async ({ page }) => {
  test.setTimeout(200_000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(([x, z]) => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    const calm = () => { g.police.officers.length; g.stats.health = 200; if (g.wanted.stars) g.wanted.clear(); };
    const step = (n: number) => { for (let i = 0; i < n; i++) { g.step(0.05); calm(); } };
    g.tp(x, z, 0); step(40);
    const out: any = { notruf: {} };
    for (const kind of ['police', 'ambulance', 'fire']) {
      g.stats.money = 100000;
      const ok = g.dispatch.call(kind, g.player.position.x, g.player.position.z);
      let t = 0; for (; ok && t < 90 && g.dispatch.calls[0] && g.dispatch.calls[0].phase !== 'serve'; t += 0.5) step(10);
      const c = g.dispatch.calls[0];
      out.notruf[kind] = !ok ? 'abgelehnt' : c?.phase === 'serve' ? `${t}s, ${Math.hypot(c.r.v.x - x, c.r.v.z - z).toFixed(0)} m` : `nicht da (${c?.phase})`;
      for (let k = 0; k < 400 && g.dispatch.calls.length; k++) step(10);
    }
    g.police.clear(); out.unfall = g.police.report(x + 20, z, true) && g.police.investigations.list.length === 1;
    for (let k = 0; k < 90 && g.police.investigations.list[0]?.phase === 'drive'; k++) step(10);
    out.unfallPhase = g.police.investigations.list[0]?.phase ?? 'fertig';
    g.police.clear(); step(10);
    const ctor = g.vehicles[0].constructor, spec = g.SPECS.sedan;
    const w = new ctor(spec, x + 12, z + 6, 0.4); w.group.position.y = g.player.position.y; g.scene.add(w.group); g.vehicles.push(w); step(2); w.damage(1000);
    const seen = new Set<string>(); let cleared = -1;
    for (let i = 0; i < 6000; i++) {
      step(1);
      const n = g.rescue.incidents.find((q: any) => q.wreck === w);
      if (n) { if (n.fire && n.phase === 'spray') seen.add('Feuerwehr'); if (n.copState === 'scene') seen.add('Polizei'); if (n.ambState && n.ambState !== 'pending' && n.ambState !== 'drive' && n.ambState !== 'wait') seen.add('Rettung'); if (n.phase === 'hook') seen.add('Abschlepper-da'); if (n.phase === 'haul') seen.add('abgeschleppt'); }
      if (i > 100 && !n && !g.vehicles.includes(w)) { cleared = +(i * 0.05).toFixed(0); break; }
    }
    const n = g.rescue.incidents.find((q: any) => q.wreck === w);
    out.wrack = { gesehen: [...seen], geraeumtNach: cleared, stand: n ? `${n.phase}/${n.copState}/${n.ambState}` : null };
    return out;
  }, [x, z]);
  console.log('UMLAND', name, JSON.stringify(r));
  for (const [kind, res] of Object.entries(r.notruf)) expect(res, kind).toMatch(/^\d/);
  expect(r.unfall).toBe(true);
  expect(r.unfallPhase).not.toBe('drive'); // Streife ist angekommen
  expect(r.wrack.gesehen).toEqual(expect.arrayContaining(['Feuerwehr', 'Polizei', 'Rettung', 'abgeschleppt']));
  expect(r.wrack.geraeumtNach).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
