import { test, expect } from '@playwright/test';

/** Überführung: Passanten auf dem Deck lassen sich überfahren, von unten führt kein Weg durch die Rampe nach oben. */
test('Brücke: Passanten oben überfahren, unten bleibt man unten', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const c = await page.evaluate(async () => {
    const o = await import('/src/world/overpass.ts' as string);
    for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) if (o.overpassAxis(i, j) === 'z') return o.overpassCenter(i, j) as { x: number; z: number };
    return null;
  });
  const r = await page.evaluate((c) => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    const kd = (code: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code }));
    // Zu Fuß von der Mitte unter der Brücke in alle Richtungen, mit Rennen und Springen
    let top = 0; const trail: number[] = [];
    for (let a = 0; a < 8; a++) {
      g.tp(c.x, c.z, 0, 0); step(2); g.setYaw((a / 8) * Math.PI * 2);
      const base = g.player.position.y; let was = base;
      for (const k of ['KeyW', 'ShiftLeft', 'Space']) kd(k, true);
      let most = 0;
      for (let i = 0; i < 60; i++) { g.step(0.05); most = Math.max(most, g.player.position.y - was); was = g.player.position.y; }
      for (const k of ['KeyW', 'ShiftLeft', 'Space']) kd(k, false);
      trail.push(+most.toFixed(2)); top = Math.max(top, most);
    }
    // Auf der Brücke: Wagen mit Spieler fährt auf einen Passanten zu
    g.tp(c.x, c.z + 70, 0); step(120);
    const car = new g.VehicleCls(g.SPECS.sedan, c.x, c.z + 62, Math.PI); g.scene.add(car.group); g.vehicles.push(car); car.sync();
    g.tp(car.x + 2.2, car.z, 0); step(4);
    for (let k = 0; k < 3 && g.getDriving() !== car; k++) { kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
    const peds = g.pedestrians.peds.filter((p: any) => p.bridge && p.bridge.plan.kind === 'road' && p.bridge.plan.axis === 'z' && p.state === 'walk' && Math.abs(p.bridge.s) < 40);
    const p = peds[0]; if (!p) return { top, trail, boarded: g.getDriving() === car, n: 0 };
    const f = p.human.group.position;
    car.x = f.x; car.z = f.z + 9; car.heading = Math.PI; car.vx = 0; car.vz = -14; car.group.position.y = f.y; car.sync();
    for (let i = 0; i < 30 && p.state === 'walk'; i++) g.step(0.05);
    return { top, trail, boarded: g.getDriving() === car, n: peds.length, state: p.state, y: f.y, carY: car.group.position.y, rammed: g.wanted.heat ?? null };
  }, c!);
  console.log(JSON.stringify(r));
  expect(r.trail.every((t) => t < 0.75), 'kein Hochspringen durch die Rampe').toBe(true);
  expect(r.boarded).toBe(true);
  expect(r.n).toBeGreaterThan(0);
  expect(r.state).toBe('down');
  expect(r.y).toBeGreaterThan(0.6);
  expect(errors).toEqual([]);
});
