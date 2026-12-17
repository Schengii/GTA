import { test, expect, type Page } from '@playwright/test';

/** Stadtfluss: Treppe hinunter ins Wasser, unter der Brücke durch, auf der nächsten Treppe wieder hinaus; Autos fallen nicht durch Brücken. */
const g = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`(${fn})(window.__game)`) as Promise<T>;

test('ins Wasser steigen, unter der Brücke durchschwimmen, wieder herausklettern', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ water: number; path: number[][]; under: number; out: { x: number; y: number; z: number } }>(page, `(q) => {
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const p = q.player.position, path = [];
    // läuft auf (x, z) zu: die Blickrichtung wird je Schritt nachgeführt
    const go = (x, z, n) => { kd('KeyW', true); for (let i = 0; i < n && Math.hypot(x - p.x, z - p.z) > 0.6; i++) { q.setYaw(Math.atan2(x - p.x, z - p.z) + Math.PI); q.step(0.05); } kd('KeyW', false); path.push([+p.x.toFixed(1), +p.y.toFixed(2), +p.z.toFixed(1)]); };
    const zm = 2 * 62 + 24; // Treppe in Block 2 (Brücke nach Block 3 ohne Überführung)
    q.tp(377, zm + 1.1, 0); for (let i = 0; i < 5; i++) q.step(0.05);
    go(379.5, zm + 1.1, 200); go(387, zm + 1.1, 300);
    const water = p.y;
    go(391, zm + 22, 500); go(391, zm + 32, 400);
    const under = p.y;
    go(391, zm + 45, 500); go(387, zm + 63.1, 600); go(379, zm + 63.1, 600); go(376, zm + 63.1, 300);
    return { water, path, under, out: { x: p.x, y: p.y, z: p.z } };
  }`);
  console.log('FLUSS', JSON.stringify(r));
  expect(r.water).toBeCloseTo(-2.2, 1);
  expect(r.under).toBeCloseTo(-2.2, 1);
  expect(r.out.y).toBeCloseTo(0.25, 1);
  expect(r.out.z).toBeGreaterThan(200);
});

test('Auto auf der Brücke bleibt oben, im Fluss geht es unter', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ onBridge: number; wrecked: boolean; y: number }>(page, `(q) => {
    q.ui.start(); q.step(0.05);
    q.tp(370, 150, 0); q.step(0.05);
    const C = q.vehicles[0].constructor, spec = q.vehicles[0].spec;
    const a = new C(spec, 396, 2 * 62 + 48 + 7, Math.PI / 2), b = new C(spec, 396, 2 * 62 + 20, 0);
    for (const v of [a, b]) { q.vehicles.push(v); q.scene.add(v.group); }
    for (let i = 0; i < 300; i++) q.step(0.05);
    return { onBridge: a.group.position.y, wrecked: b.wrecked, y: b.group.position.y };
  }`);
  console.log('AUTO', JSON.stringify(r));
  expect(r.onBridge).toBeGreaterThan(-0.05);
  expect(r.wrecked).toBe(true);
});
