import { expect, test } from '@playwright/test';

/** Ein Passant wird niedergestreckt, ein Zeuge ruft an und bleibt am Ort; die Streife sperrt ab und befragt ihn, erst dann fährt sie. */
test('Zeuge wartet am Ort und wird von der Polizei befragt', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=5&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(30, 62, 0); for (let i = 0; i < 100; i++) g.step(0.05);
    const pp = g.player.position;
    const victim = g.pedestrians.peds.filter((p: any) => p.state === 'walk').sort((a: any, b: any) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
    g.pedestrians.damage(victim, 999, 1, 0);
    g.tp(pp.x + 25, pp.z, 0); // Spieler geht ein Stück weg (sonst ist er der Nächste am Tatort)
    let mine: any = null, forced = false, witness: any = null, witnessAt = -1, questionedAt = -1, maxAsk = 0, gap = 99, releasedAt = -1, policeGone = -1, waited = 0;
    for (let i = 0; i < 4000; i++) {
      g.step(0.05);
      const t = i * 0.05;
      if (t > 60 && !victim.called) { // niemand kam vorbei (Zufallsverkehr): der nächste Passant findet ihn, wie in scanVictims
        const c = g.pedestrians.peds.filter((p: any) => p !== victim && p.state === 'walk' && !p.help && !p.bridge).sort((a: any, b: any) => Math.hypot(a.x - victim.x, a.z - victim.z) - Math.hypot(b.x - victim.x, b.z - victim.z))[0];
        if (c) { victim.called = true; c.help = { x: victim.x, z: victim.z, mode: 'call', t: 4 }; forced = true; }
      }
      if (!witness) { witness = g.pedestrians.peds.find((p: any) => p.help?.mode === 'witness'); if (witness) witnessAt = t; }
      const list = g.police.investigations.list;
      const n = (witness && list.find((m: any) => m.witness === witness)) || mine; // mehrere Einsätze möglich
      if (n && n.witness === witness) mine = n;
      if (witness && witness.help?.mode === 'witness' && !witness.help.asker && questionedAt < 0) waited = t - witnessAt;
      if (n?.witness === witness && witness) {
        if (questionedAt < 0) questionedAt = t;
        maxAsk = Math.max(maxAsk, n.askT ?? 0);
        for (const o of n.cops) if (o.state === 'run') gap = Math.min(gap, Math.hypot(o.x - witness.x, o.z - witness.z)); // fällt ein Beamter aus, befragt der andere
      }
      if (witness && questionedAt >= 0 && releasedAt < 0 && !witness.help && !witness.dodge) releasedAt = t; // Sprung zur Seite zählt nicht
      if (questionedAt >= 0 && policeGone < 0 && mine && !list.includes(mine)) { policeGone = t; break; }
    }
    return { forced, witnessAt, waited: Math.round(waited), questionedAt, maxAsk: +maxAsk.toFixed(1), gap: +gap.toFixed(2), releasedAt, policeGone };
  });
  console.log('Befragung', JSON.stringify(r));
  expect(r.witnessAt).toBeGreaterThan(0); // ein Zeuge bleibt am Ort
  expect(r.questionedAt).toBeGreaterThan(r.witnessAt); // die Streife kommt zu ihm
  expect(r.maxAsk).toBeGreaterThanOrEqual(6.5); // Befragung dauert rund 7 s
  expect(r.gap).toBeLessThan(2); // Beamter steht vor dem Zeugen
  expect(r.releasedAt).toBeGreaterThan(r.questionedAt); // danach geht der Zeuge weiter
  expect(r.policeGone).toBeGreaterThan(r.releasedAt); // die Streife fährt erst nach der Befragung
});

/** Zeuge einer Tat des Spielers: nach der Befragung flammt die abgekühlte Fahndung wieder auf; eingeschüchtert sagt er nichts. */
for (const scare of [false, true]) test(scare ? 'eingeschüchterter Zeuge sagt nicht aus' : 'Aussage liefert Täterbeschreibung', async ({ page }) => {
  test.setTimeout(240_000);
  // Welcher Passant zusieht, hängt davon ab, was beim Start schon geladen ist. Steckt die Streife im Verkehr fest, gibt der Zeuge nach
  // `WITNESS_WAIT` planmäßig auf; dann gilt der nächste Startwert.
  const run = () => page.evaluate((scare) => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(30, 62, 0); for (let i = 0; i < 100; i++) g.step(0.05);
    const pp = g.player.position;
    const near = g.pedestrians.peds.filter((p: any) => p.state === 'walk' && !p.help && !p.bridge).sort((a: any, b: any) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
    const cx = near.x + 15, cz = near.z; // Tatort 15 m neben einem Passanten (sonst hängt der Test vom Zufallsverkehr ab)
    const ok = g.pedestrians.witnessCrime(cx, cz, 40, true); // Passant sieht eine Tat des Spielers und ruft an
    g.tp(cx + 60, cz, 0); // Spieler entfernt sich
    let witness: any = null, scared = 0, starsAfter = -1, told = false, cooled = false;
    g.pedestrians.onTestimony.push((_x: number, _z: number, culprit: boolean) => { if (culprit) told = true; });
    for (let i = 0; i < 4000; i++) {
      g.step(0.05);
      if (!witness) witness = g.pedestrians.peds.find((p: any) => p.help?.mode === 'witness' && p.help.culprit);
      if (witness && !cooled) { g.wanted.clear(); cooled = true; } // Fahndung abgekühlt, Polizei ermittelt trotzdem
      if (witness && scare && !scared && witness.help?.mode === 'witness') { // hinlaufen und zielen
        const w = witness.human.group.position;
        g.tp(w.x - 6, w.z, 0); g.player.rotation.y = Math.PI / 2;
        g.loadout.cooldown = 99; // nur zielen, nicht schießen (wie rechte Maustaste; ein Schuss würde neue Zeugen rufen)
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG' })); // Waffe ziehen und zielen
        g.player.rotation.y = Math.PI / 2; g.step(0.05);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG' }));
        scared = witness.help?.mode === 'witness' ? 0 : 1;
        g.tp(cx + 60, cz, 0);
      }
      if (told) { starsAfter = g.wanted.stars; break; }
      if (cooled && !g.police.investigations.list.length && i > 600) break;
    }
    return { ok, witness: !!witness, scared, told, starsAfter, streife: g.police.investigations.list.map((q: any) => `${q.phase} ${Math.round(q.t)} s`) };
  }, scare);
  let r!: Awaited<ReturnType<typeof run>>;
  for (const seed of [9, 5, 3, 4]) {
    await page.goto(`/?seed=${seed}&manual&norender`);
    await page.waitForFunction(() => !!(window as any).__game);
    r = await run();
    console.log('Taeter', scare, seed, JSON.stringify(r));
    if (r.ok && r.witness && (scare ? r.scared === 1 : r.told)) break;
  }
  expect(r.ok).toBe(true);
  expect(r.witness).toBe(true);
  if (scare) { expect(r.scared).toBe(1); expect(r.told).toBe(false); }
  else { expect(r.told).toBe(true); expect(r.starsAfter).toBeGreaterThanOrEqual(1); }
});
