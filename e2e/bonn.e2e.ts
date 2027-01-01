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

/** Verkehr in Bonn: Autos fahren auf ihren Spuren, halten bei Rot und kommen voran; abgestellte Wagen stehen am Rand, nah als Fahrzeug, fern als Instanz. */
test('Bonn: Verkehr fließt, Ampeln gelten, Autos parken, Passanten gehen', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, calm = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }; g.ui.start(); g.step(0.05); const x = -9428, z = 260; await g.bonn.arrive(x, z); g.tp(x + 14, z);
    for (let i = 0; i < 400 && !g.bonn.traffic; i++) await new Promise((ok) => setTimeout(ok, 25)); const T = g.bonn.traffic, last = new Map<any, { x: number; z: number }>(); let weg = 0, wagen = 0, rot = 0, most = 0, durch = 0, leute = 0, schritt = 0, gezaehlt = 0; const fuss = new Map<any, { x: number; z: number }>();
    for (let i = 0; i < 1200; i++) {
      g.step(0.05); calm(); if (i % 20 === 0) await new Promise((ok) => setTimeout(ok, 5)); if (i < 300) continue; most = Math.max(most, T.count);
      if (i % 20 === 0) for (const d of T.drivers) { const v = d.vehicle, l = last.get(d); if (l) { weg += Math.hypot(v.x - l.x, v.z - l.z); wagen++; } last.set(d, { x: v.x, z: v.z }); if (d.redAt < Infinity) { rot++; if (d.s > d.redAt + 3) durch++; } }
    }
    for (const a of g.pedestrians.peds) if (a.track) { leute++; const q = a.human.group.position; fuss.set(a, { x: q.x, z: q.z }); }
    for (let i = 0; i < 100; i++) { g.step(0.05); calm(); } for (const [a, l] of fuss) if (g.pedestrians.peds.includes(a)) { const q = a.human.group.position; gezaehlt++; schritt += Math.hypot(q.x - l.x, q.z - l.z); }
    return { leute, schritt: schritt / Math.max(1, gezaehlt), most, tempo: weg / Math.max(1, wagen), rot, durch, kaputt: T.drivers.filter((d: any) => d.vehicle.hp < 80).length, nah: g.parkedCars.count, fern: T.parked.count };
  });
  console.log('Bonn Verkehr', JSON.stringify(r)); expect(errors).toEqual([]);
  expect(r.most).toBeGreaterThan(8); expect(r.tempo).toBeGreaterThan(3); expect(r.durch).toBe(0); expect(r.kaputt).toBeLessThan(2); expect(r.nah).toBeGreaterThan(5); expect(r.fern).toBeGreaterThan(20); expect(r.leute).toBeGreaterThan(8); expect(r.schritt).toBeGreaterThan(2);
});

test('Bonn: Straße und Brücke sind Asphalt, der Hofgarten ist Gras', async ({ page }) => {
  test.setTimeout(120_000); await page.goto('/?seed=2&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, H = await import('/src/vehicles/handling.ts' as string), C = await import('/src/world/city.ts' as string); g.ui.start(); g.step(0.05); await g.bonn.load(); const out: string[] = [];
    for (const [x, z] of [[-8769, 1594], [-9850, -110], [-9300, -690]]) { await g.bonn.arrive(x, z); g.tp(x, z, 0); g.step(0.05); out.push(H.groundKindAt(x, z, false, C.groundHeight(x, z))); } return out;
  });
  expect(r).toEqual(['asphalt', 'grass', 'asphalt']);
});
