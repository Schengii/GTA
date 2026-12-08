import { expect, test } from '@playwright/test';

/**
 * Dauerlauf: 30 min Spielzeit (rund 40 s Laufzeit) mit Ortswechseln in Stadt und Stadtrand, Fahndung, Wracks und
 * Verletzten. Fängt, was einzelne Szenarien übersehen: Seitenfehler, NaN-Lagen und wachsende Objektzahlen (Speicherleck).
 */
test('Dauerlauf: 30 Spielminuten ohne Fehler, NaN oder Wachstum', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=7&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, bad: string[] = [], counts: { veh: number; scene: number; off: number }[] = [];
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05);
    const spots = [[30, 62], [-90, 30], [120, -60], [300, 200], [-250, -150], [55, 300], [500, -40], [-400, 120]];
    const nan = (o: { x: number; z: number }) => !Number.isFinite(o.x) || !Number.isFinite(o.z);
    for (let min = 0; min < 30; min++) {
      const [px, pz] = spots[min % spots.length];
      g.tp(px + (min * 7) % 40, pz, (min * 1.3) % 6);
      for (let i = 0; i < 1200; i++) {
        g.stats.hp = 200;
        if (i === 100 && min % 3 === 1) g.wanted.atLeast(min % 6 === 1 ? 8 : 16);
        if (i === 300 && min % 2 === 0) { // Unfall: nächster KI-Wagen wird zum Wrack
          const v = g.vehicles.filter((v: any) => v.aiControlled && !v.wrecked).sort((a: any, b: any) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
          if (v) v.damage(9999);
        }
        if (i === 500 && min % 4 === 2) { // Passant schwer verletzt und gefunden
          const p = g.pedestrians.peds.find((p: any) => p.state === 'walk' && Math.hypot(p.x - px, p.z - pz) < 60);
          if (p) { g.pedestrians.damage(p, p.hp - 3, 0, 0); p.called = true; }
        }
        if (i === 900) g.wanted.clear();
        g.step(0.05);
        if (i % 100 === 0) {
          for (const v of g.vehicles) if (nan(v)) bad.push(`Wagen ${v.spec.name}`);
          for (const p of g.pedestrians.peds) if (nan(p)) bad.push('Passant');
          for (const o of g.police.officers) if (nan(o)) bad.push('Beamter');
          if (!Number.isFinite(g.player.position.x) || !Number.isFinite(g.player.position.y)) bad.push('Spieler');
        }
      }
      counts.push({ veh: g.vehicles.length, scene: g.scene.children.length, off: g.police.officers.length });
    }
    return { bad: [...new Set(bad)], counts };
  });
  console.log('Dauerlauf', JSON.stringify(r.counts.map((c) => `${c.veh}/${c.scene}/${c.off}`)));
  expect(errors).toEqual([]);
  expect(r.bad).toEqual([]);
  // gemessen (2026-12-08): Fahrzeuge 22 bis 56, Szenenobjekte 441 bis 525, Beamte zu Fuß höchstens 4; kein Anstieg über die Zeit
  expect(Math.max(...r.counts.map((c) => c.veh))).toBeLessThan(90);
  expect(Math.max(...r.counts.map((c) => c.scene))).toBeLessThan(700);
  const early = r.counts.slice(0, 10), late = r.counts.slice(-10), avg = (a: typeof early) => a.reduce((s, c) => s + c.scene, 0) / a.length;
  expect(avg(late)).toBeLessThan(avg(early) * 1.25); // Szene wächst nicht (Leck)
});
