import { expect, test } from '@playwright/test';

/** Schwimmen in Bonn: Freibad (Wasser über Meereshöhe), Rheinauensee und der Rhein mit seiner Strömung. */
test('Bonn: Schwimmen im Freibad, im Rheinauensee und im Rhein', async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05); await g.bonn.load();
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/bonn/region.ts'))!, { bonnWasser, bonnHeight } = await import(/* @vite-ignore */ url), out: any = {};
    const tief = (x0: number, z0: number, w: number) => { let best = { x: 0, z: 0, t: 0 }; for (let x = x0 - w; x <= x0 + w; x += 2) for (let z = z0 - w; z <= z0 + w; z += 2) { const y = bonnWasser(x, z); if (y !== null && y - bonnHeight(x, z) > best.t && [[-2, 0], [2, 0], [0, 2], [0, -2]].every(([a, b]) => bonnWasser(x + a, z + b) !== null)) best = { x, z, t: y - bonnHeight(x, z) }; } return best; };
    const bade = async (name: string, x: number, z: number, w: number) => {
      await g.bonn.arrive(x, z); const p = w ? tief(x, z, w) : { x, z, t: 0 }; g.tp(p.x, p.z); for (let i = 0; i < 30; i++) g.step(0.05); const a = g.player.position.clone(), spiegel = bonnWasser(p.x, p.z);
      for (let i = 0; i < 200; i++) { g.step(0.05); g.police.clear(); } const b = g.player.position; out[name] = { t: p.t, spiegel, y: a.y, ab: Math.hypot(b.x - a.x, b.z - a.z), y2: b.y, x: p.x, z: p.z };
    };
    await bade('bad', -10143, -2456, 14); await bade('see', -6840, 2181, 30); await bade('rhein', -9430, -560, 0);
    // Nach langer Zeit im Strom hilft die Wasserrettung ans Ufer
    for (let i = 0; i < 3400 && g.player.position.y < -1; i++) { g.step(0.05); if (i % 100 === 0) await new Promise((ok) => setTimeout(ok, 5)); } out.ufer = { y: g.player.position.y, x: g.player.position.x };
    return out;
  });
  console.log('BONN SCHWIMMEN', JSON.stringify(r)); expect(errors).toEqual([]);
  for (const k of ['bad', 'see']) { const q = r[k]; expect(q.t, k).toBeGreaterThan(0.6); expect(q.y, k).toBeCloseTo(q.spiegel - 0.7, 1); expect(q.y2, k).toBeCloseTo(q.spiegel - 0.7, 1); expect(q.ab, k).toBeLessThan(0.5); }
  expect(r.rhein.y).toBeCloseTo(-2.2, 1); expect(r.rhein.ab).toBeGreaterThan(5); expect(r.rhein.ab).toBeLessThan(13); expect(r.ufer.y).toBeGreaterThan(-1.1); expect(r.ufer.y, 'am Ufer, nicht auf der Brücke').toBeLessThan(7); expect(r.ufer.x).toBeLessThan(-8500);
});
