import { expect, test } from '@playwright/test';

/** Bonner Einsatzkräfte: Bei fünf Sternen kommen SEK und GSG 9 statt Militär und FBI, der Trupp seilt sich ab, geht vor und greift zu, der Funk meldet es. */
test('Bonn: SEK und GSG 9 seilen sich ab und greifen zu', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, x = -9800, z = -140, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), funk: string[] = [], phasen = new Set<string>(), wagen = new Set<string>(); let taue = false, letzter: unknown = null;
    g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.arrive(x, z); for (let k = 0; k < 600 && !g.bonn.funk; k++) await warte(50);
    g.tp(x, z); g.setTime(0.5); for (let i = 0; i < 60; i++) { g.step(0.05); await warte(5); }
    for (let i = 0; i < 1400 && !(phasen.has('zugriff') && wagen.size > 1); i++) {
      g.stats.health = 200; g.wanted.atLeast(200); g.wanted.unseen = 0; g.police.arrestTimer = 0; g.player.position.x = x; g.player.position.z = z; g.step(0.05);
      const a = g.bonn.funk.funk.aktiv; if (a && a.s !== letzter) { letzter = a.s; funk.push(`${a.s.kanal}: ${a.s.text}`); }
      for (const t of g.bonn.funk.b.zugriff.trupps.values()) phasen.add(t.phase);
      taue ||= !!g.police.armyHeli?.gast; for (const c of g.police.cops) wagen.add(c.vehicle.spec.name); if (i % 10 === 0) await warte(1);
    }
    const kraefte = [...new Set(g.police.officers.map((o: any) => o.kraft).filter(Boolean))].sort();
    return { phasen: [...phasen], wagen: [...wagen], taue, kraefte, funk, panzer: g.vehicles.some((v: any) => v.spec.name === 'Kampfpanzer') };
  });
  console.log('Bonn Behörden', JSON.stringify(r)); expect(errors).toEqual([]);
  expect(r.taue).toBe(true); expect(r.phasen).toContain('zugriff'); expect(r.kraefte).toContain('gsg9'); expect(r.panzer).toBe(false);
  expect(r.wagen.some((n) => /Sonderwagen|SEK/.test(n))).toBe(true); expect(r.wagen.join()).not.toContain('FBI'); expect(r.funk.some((t) => t.startsWith('zugriff: '))).toBe(true);
});

/** Straßensperre: Die Wagen bleiben quer stehen (sie wurden einmal als Verfolger übernommen und fuhren weg), der Rettungsdienst wartet auf die Freigabe. */
test('Bonn: Sperre bleibt stehen, Rettungsdienst wartet auf die Polizei', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, P = g.police, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), ort = { x: -9233.2, z: 806.6 };
    const lauf = async (n: number) => { for (let i = 0; i < n; i++) { g.stats.health = 200; P.arrestTimer = 0; g.step(0.05); if (i % 10 === 0) await warte(1); } };
    g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.arrive(ort.x, ort.z); for (let k = 0; k < 600 && !g.bonn.funk; k++) await warte(50); const K = g.bonn.funk.b;
    g.tp(ort.x, ort.z); await lauf(40);
    let s: any = null; for (let a = 0; a < 16 && !s; a++) s = K.sperrOrt(ort.x, ort.z, Math.cos(a * Math.PI / 8) * 15, Math.sin(a * Math.PI / 8) * 15, 150);
    if (!s) return null;
    g.tp(s.x - s.dx * 60, s.z - s.dz * 60); await lauf(30); g.wanted.atLeast(60); P.sperreBonn(s); const cars = P.blocks[0].cars.map((c: any) => c.vehicle), vor = cars.map((v: any) => [v.x, v.z, v.heading]);
    await lauf(120); const weg = Math.max(...cars.map((v: any, i: number) => Math.hypot(v.x - vor[i][0], v.z - vor[i][1]))), gedreht = Math.max(...cars.map((v: any, i: number) => Math.abs(v.heading - vor[i][2])));
    g.wanted.clear(); P.clear(); g.tp(ort.x, ort.z); await lauf(60);
    const p = g.pedestrians.peds.filter((q: any) => q.state !== 'down').sort((a: any, b: any) => Math.hypot(a.x - ort.x, a.z - ort.z) - Math.hypot(b.x - ort.x, b.z - ort.z))[0]; p.state = 'down'; p.injured = true; p.hp = 5;
    let gewartet = false, da = false; for (let i = 0; i < 2400 && !da; i++) { if (i < 600) { g.wanted.atLeast(12); g.wanted.unseen = 0; } if (i === 600) { g.wanted.clear(); P.clear(); } await lauf(1); const m = g.medics.incidents[0], w = m && K.wartend.get(m); gewartet ||= !!w && !w.frei; da = m?.phase === 'crew'; }
    return { wagen: cars.length, weg, gedreht, gewartet, da };
  });
  console.log('Bonn Sperre', JSON.stringify(r)); expect(errors).toEqual([]); expect(r).not.toBeNull(); expect(r!.wagen).toBeGreaterThan(0); expect(r!.weg).toBeLessThan(0.5); expect(r!.gedreht).toBeLessThan(0.1); expect(r!.gewartet).toBe(true); expect(r!.da).toBe(true);
});
