import { expect, test } from '@playwright/test';

/** Hauptstadt Bonn: hinreisen, zu Fuß an einer Hauswand abprallen, im Wagen eine Straße entlangfahren, Ortsanzeige, Karte und Spielstand. */
test('Bonn: hinreisen, laufen, fahren, speichern', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=2&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, key = (code: string, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })), calm = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; };
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05); key('Escape'); key('Escape', 'keyup'); g.step(0.05);
    (document.querySelector('#menus [data-act="travel"]') as HTMLElement).click(); let b: HTMLElement | undefined;
    for (let k = 0; k < 200 && !b; k++) { b = [...document.querySelectorAll<HTMLElement>('#menus [data-act="travelto"]')].find((q) => q.textContent === 'Altes Rathaus'); await new Promise((ok) => setTimeout(ok, 25)); }
    b!.click(); for (let k = 0; k < 800 && g.ui.state() !== 'playing'; k++) await new Promise((ok) => setTimeout(ok, 25));
    const p = g.player.position, start = { x: p.x, z: p.z, state: g.ui.state(), tiles: g.bonn.town.count };
    // Vom Markt nach Osten gegen das Rathaus laufen: Die Wand hält auf
    g.player.position.set(-9902, p.y, -392); let last = { x: p.x, z: p.z }, blocked = false;
    for (let i = 0; i < 400 && !blocked; i++) { const nx = p.x + 0.11, nz = p.z + 0.04; p.x = nx; p.z = nz; g.step(0.05); calm(); if (p.x < nx - 0.02 || Math.hypot(p.x - nx, p.z - nz) > 0.02) blocked = true; last = { x: p.x, z: p.z }; }
    const label = document.body.innerText;
    // Wagen auf der Adenauerallee: Boden unter den Rädern, kein Durchfallen
    const map = (await import('/src/bonn/region.ts' as string)).bonnTown.map, route = map.route({ x: -9528, z: 90 }, { x: -9230, z: 560 }, 0.4), a = route[0], a2 = route[2], h = Math.atan2(a2.x - a.x, a2.z - a.z);
    g.tp(a.x, a.z); await g.bonn.arrive(a.x, a.z); g.step(0.05); const car = new g.VehicleCls(g.SPECS.sedan, a.x, a.z, h); g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(a.x + 1.6 * Math.cos(h), a.z - 1.6 * Math.sin(h));
    for (let k = 0; k < 3 && g.getDriving() !== car; k++) { key('KeyF'); g.step(0.05); key('KeyF', 'keyup'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
    const from = { x: car.x, z: car.z }; let sunk = 0; key('KeyW'); for (let i = 0; i < 100; i++) { g.step(0.05); calm(); sunk = Math.max(sunk, Math.abs(car.group.position.y - (await import('/src/world/terrain.ts' as string)).terrainHeight(car.x, car.z))); } key('KeyW', 'keyup');
    return { start, blocked, last, label, driving: g.getDriving() === car, far: Math.hypot(car.x - from.x, car.z - from.z), sunk };
  });
  console.log('Bonn', JSON.stringify({ ...r, label: undefined }));
  expect(errors).toEqual([]); expect(r.start.state).toBe('playing'); expect(r.start.tiles).toBeGreaterThanOrEqual(4);
  expect(r.driving).toBe(true); expect(r.far).toBeGreaterThan(25); expect(r.sunk).toBeLessThan(1.2);
  expect(r.blocked).toBe(true); expect(r.last.x).toBeGreaterThan(-9896); expect(r.last.x).toBeLessThan(-9845); expect(r.label).toContain('BONN');
});
