import { expect, test } from '@playwright/test';

/** Neue Stadtteile rechnet im laufenden Spiel ein Web Worker (world/chunkFeed.ts). Ohne `?manual`, dort bleibt alles im Hauptprogramm. */
test('der Web Worker liefert dieselben Chunk-Daten wie das Hauptprogramm', async ({ page }) => {
  await page.goto('/?seed=1&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const res = await page.evaluate(async () => {
    const at = (p: string) => import(/* @vite-ignore */ p);
    const { chunkFeed } = await at('/src/world/chunkFeed.ts'), { generateChunk } = await at('/src/world/city.ts'), { terrainGrid } = await at('/src/world/terrainGrid.ts');
    const out: { key: string; same: boolean; ground: boolean }[] = [];
    for (const [cx, cz] of [[0, 0], [-2, 3], [3, -1], [9, 2]]) {
      const got = await new Promise<any>((ok, no) => chunkFeed.order('chunk', cx, cz, ok, () => no(new Error('Worker ausgefallen'))));
      const { ground, ...data } = got, want = generateChunk(cx, cz);
      const grid = !ground || JSON.stringify([...ground.pos]) === JSON.stringify([...terrainGrid(cx, cz).pos]);
      out.push({ key: `${cx},${cz} ${want.kind}`, same: JSON.stringify(data) === JSON.stringify(want), ground: grid && !!ground === (want.kind === 'wild') });
    }
    return out;
  });
  for (const r of res) expect(r, r.key).toEqual({ key: r.key, same: true, ground: true });
});

test('beim Fahren in einen neuen Stadtteil kommen die Chunks aus dem Hintergrund', async ({ page }) => {
  await page.goto('/?seed=1&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, { chunkFeed } = await import(/* @vite-ignore */ '/src/world/chunkFeed.ts' as string);
    g.ui.start();
    let ordered = 0;
    const order = chunkFeed.order;
    chunkFeed.order = function (kind: string, ...a: unknown[]) { if (kind === 'chunk') ordered++; return order.call(this, kind, ...a); };
    const p = g.player.position, x0 = p.x, key = () => `${Math.floor(p.x / 248) + 1},${Math.floor(p.z / 248)}`;
    const t0 = performance.now();
    await new Promise<void>((ok) => { const f = () => { p.x = x0 + (performance.now() - t0) * 0.04; if (p.x - x0 < 280) requestAnimationFrame(f); else ok(); }; f(); }); // 40 m/s
    for (let i = 0; i < 100 && !g.city.has(key()); i++) await new Promise((r) => setTimeout(r, 50));
    return { ordered, has: g.city.has(key()), alive: chunkFeed.alive };
  });
  expect(res.alive).toBe(true);
  expect(res.ordered).toBeGreaterThan(0);
  expect(res.has).toBe(true);
});
