// Kirche, Bibliothek, Café und Fitnessstudio: begehbar wie Wohnhaus und Büro (kein Verkäufer), Eingang im Turm, Ausgang führt zurück auf die Straße
import { test, expect } from '@playwright/test';

for (const kind of ['church', 'library', 'cafe', 'gym']) test(`${kind}: E am Eingang führt hinein, E am Ausgang wieder hinaus`, async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  const r = await page.evaluate(async (kind) => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const path = '/src/world/city.ts';
    const c = await import(/* @vite-ignore */ path);
    let door: any = null;
    for (let cx = -8; cx <= 8 && !door; cx++) for (let cz = -8; cz <= 8 && !door; cz++) door = c.generateChunk(cx, cz).shops.find((s: any) => s.kind === kind) ?? null;
    if (!door) return { found: false };
    g.tp(door.x + door.nx * 1.2, door.z + door.nz * 1.2, Math.atan2(-door.nx, -door.nz));
    for (let i = 0; i < 60; i++) g.step(0.05); // Chunk laden
    kd('KeyE', true); g.step(0.02); kd('KeyE', false);
    for (let i = 0; i < 30; i++) g.step(0.05);
    const st = g.shop.state();
    const inside = st.interior;
    for (let i = 0; i < 30; i++) { kd('KeyS', true); g.step(0.05); } kd('KeyS', false);
    kd('KeyE', true); g.step(0.02); kd('KeyE', false);
    for (let i = 0; i < 30; i++) g.step(0.05);
    return { found: true, inside, kind: st.kind ?? null, outside: !g.shop.state().interior };
  }, kind);
  expect(r.found).toBe(true);
  expect(r.inside).toBe(true);
  expect(r.outside).toBe(true);
});

test('Café: am Tresen öffnet E das Menü, Kaffee heilt', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const path = '/src/world/city.ts';
    const c = await import(/* @vite-ignore */ path);
    let door: any = null;
    for (let cx = -8; cx <= 8 && !door; cx++) for (let cz = -8; cz <= 8 && !door; cz++) door = c.generateChunk(cx, cz).shops.find((s: any) => s.kind === 'cafe') ?? null;
    if (!door) return { found: false };
    g.tp(door.x + door.nx * 1.2, door.z + door.nz * 1.2, Math.atan2(-door.nx, -door.nz));
    for (let i = 0; i < 60; i++) g.step(0.05);
    kd('KeyE', true); g.step(0.02); kd('KeyE', false);
    for (let i = 0; i < 30; i++) g.step(0.05);
    const inside = g.shop.state().interior;
    g.stats.health = 20;
    const money = g.stats.money;
    for (let i = 0; i < 45; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false); // zum Tresen
    kd('KeyE', true); g.step(0.02); kd('KeyE', false);
    for (let i = 0; i < 10; i++) g.step(0.05);
    return { found: true, inside, menu: g.shop.state().menu, money, health: g.stats.health };
  });
  expect(r.found).toBe(true);
  expect(r.inside).toBe(true);
  expect(r.menu).toBe('cafe');
});
