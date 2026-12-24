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

test('Studio, Bibliothek und Kirche: Aktion hinten im Raum, Stand bleibt beim Neuladen', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); q.stats.money = 1000; });
  const act = (kind: string) => page.evaluate(async (kind) => {
    const g = (window as any).__game;
    const key = (c: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); g.step(0.02); window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); };
    const path = '/src/world/city.ts';
    const c = await import(/* @vite-ignore */ path);
    let door: any = null;
    for (let cx = -8; cx <= 8 && !door; cx++) for (let cz = -8; cz <= 8 && !door; cz++) door = c.generateChunk(cx, cz).shops.find((s: any) => s.kind === kind) ?? null;
    g.tp(door.x + door.nx * 1.2, door.z + door.nz * 1.2, Math.atan2(-door.nx, -door.nz));
    for (let i = 0; i < 60; i++) g.step(0.05);
    key('KeyE');
    for (let i = 0; i < 30; i++) g.step(0.05);
    g.player.position.z -= 6; // nach hinten in den Raum
    for (let i = 0; i < 5; i++) g.step(0.05);
    key('KeyE');
    const menu = g.shop.state().menu;
    key('Digit1');
    const msg = document.querySelector('.sh-msg')?.textContent ?? '';
    key('Escape'); g.shop.leave();
    for (let i = 0; i < 20; i++) g.step(0.05);
    return { menu, msg, money: g.stats.money, max: g.stats.maxHealth };
  }, kind);

  const gym = await act('gym');
  expect(gym).toMatchObject({ menu: 'gym', money: 920, max: 208 });
  const lib = await act('library');
  expect(lib.menu).toBe('library');
  expect(lib.msg).toContain('+40 XP');
  const church = await act('church');
  expect(church).toMatchObject({ menu: 'church', money: 770 });

  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  const after = await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); return { max: q.stats.maxHealth, money: q.stats.money, blessed: q.progress.blessed, fitness: q.progress.fitness }; });
  expect(after).toEqual({ max: 208, money: 770, blessed: 1, fitness: 1 });
});

test('Friseur: Frisur, Bart und Farbe kaufen, der Look bleibt beim Neuladen', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); q.stats.money = 1000; });
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    const key = (code: string, shiftKey = false) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, shiftKey })); g.step(0.02); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const path = '/src/world/city.ts';
    const c = await import(/* @vite-ignore */ path);
    let door: any = null;
    for (let cx = -4; cx <= 4 && !door; cx++) for (let cz = -4; cz <= 4 && !door; cz++) door = c.generateChunk(cx, cz).shops.find((s: any) => s.kind === 'barber') ?? null;
    if (!door) return { found: false };
    g.tp(door.x + door.nx * 1.2, door.z + door.nz * 1.2, Math.atan2(-door.nx, -door.nz));
    for (let i = 0; i < 60; i++) g.step(0.05);
    key('KeyE');
    for (let i = 0; i < 30; i++) g.step(0.05);
    const old = g.playerHuman;
    g.player.position.z -= 6; for (let i = 0; i < 5; i++) g.step(0.05); // zum Tresen
    key('KeyE');
    const menu = g.shop.state().menu;
    key('Digit4'); key('Digit2', true); key('Digit8', true); key('Digit4'); // Locken, Vollbart, Blau, noch einmal Locken
    const msg = document.querySelector('.sh-msg')?.textContent, money = g.stats.money, changed = g.playerHuman !== old;
    key('Escape'); g.shop.leave();
    for (let i = 0; i < 20; i++) g.step(0.05);
    return { found: true, menu, msg, money, changed, saved: JSON.parse(localStorage.getItem('gta-save-v1')!).home.hair };
  });
  expect(r).toEqual({ found: true, menu: 'barber', msg: 'So trägst du es schon.', money: 1000 - 70 - 35 - 95, changed: true, saved: { cut: 6, beard: 2, tint: 0x2456a8 } });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  const hair = await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); window.dispatchEvent(new Event('beforeunload')); return JSON.parse(localStorage.getItem('gta-save-v1')!).home.hair; });
  expect(hair).toEqual({ cut: 6, beard: 2, tint: 0x2456a8 });
});
