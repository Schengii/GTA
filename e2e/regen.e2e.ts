// Regen fällt nicht unter Brücken, Stegen und im Tunnel (render/rainCover.ts, Uniform uCover)
import { test, expect } from '@playwright/test';

test('Regen: unter Überführung, Steg und im Tunnel trocken, im Freien nass', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    const load = (n: string) => import(/* @vite-ignore */ ['', 'src', 'world', n].join('/'));
    const op = await load('overpass.ts'), fb = await load('footbridge.ts'), tr = await load('terrain.ts');
    let top = 0;
    for (let x = -1500; x <= 1500; x += 2) for (let z = -1500; z <= 1500; z += 2) top = Math.max(top, fb.footbridgeHeight(x, z));
    top -= 0.05; // Mitte des Stegs, nicht Treppe oder Auffahrt
    const find = (f: (x: number, z: number) => number, step: number, min: number): [number, number] | null => {
      for (let x = -1500; x <= 1500; x += step) for (let z = -1500; z <= 1500; z += step) if (f(x, z) > min) return [x, z];
      return null;
    };
    g.ui.start(); g.weather.rain = g.weather.target = 1;
    const cover = (x: number, z: number) => { g.tp(x, z); g.player.position.y = 0; for (let i = 0; i < 30; i++) g.step(0.05); return g.rain.mesh.material.uniforms.uCover.value as number; };
    const o = find(op.overpassHeight, 3, 4.55), f = find(fb.footbridgeHeight, 2, top);
    return { free: cover(0, 0), bridge: o ? cover(o[0], o[1]) : -1, steg: f ? cover(f[0], f[1]) : -1, tunnel: cover(tr.TUNNEL_X, tr.TUNNEL_Z), after: cover(0, 0) };
  });
  expect(r.free).toBeLessThan(0.05);
  expect(r.bridge).toBeGreaterThan(0.9);
  expect(r.steg).toBeGreaterThan(0.9);
  expect(r.tunnel).toBeGreaterThan(0.9);
  expect(r.after).toBeLessThan(0.05); // trocknet nicht dauerhaft
});
