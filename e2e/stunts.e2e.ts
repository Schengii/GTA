import { test, expect } from '@playwright/test';

/** Stunt-Sprung: Sportwagen fährt mit Schwung über eine Rampe im Umland, fliegt, landet, Sprung wird gewertet. */
test('Stunt-Sprung über eine Rampe: Flug, Landung, Bonus und Statistik', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05);
    g.police.clear(); g.wanted.clear();
    const ramp = g.ramps()[0], s = Math.sin(ramp.heading), c = Math.cos(ramp.heading);
    const sx = ramp.x - s * 45, sz = ramp.z - c * 45; // Anlauf 45 m vor der Rampenmitte
    g.tp(sx + c * 3, sz - s * 3, 0);
    for (let i = 0; i < 40; i++) g.step(0.05); // Umland-Chunks laden
    const car = new g.VehicleCls(g.SPECS.sport, sx, sz, ramp.heading); g.scene.add(car.group); g.vehicles.push(car);
    car.sync();
    const kd = (code: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code }));
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
    const boarded = g.getDriving() === car;
    const money0 = g.stats.money;
    car.vx = s * 33; car.vz = c * 33; // 120 km/h
    kd('KeyW', true);
    let flew = false, maxY = -1e9, landedAt = -1, air = 0;
    for (let i = 0; i < 160; i++) {
      g.step(0.05);
      if (car.airborne) { flew = true; air += 0.05; maxY = Math.max(maxY, car.group.position.y); }
      else if (flew) { landedAt = i; break; }
    }
    kd('KeyW', false);
    for (let i = 0; i < 10; i++) g.step(0.05);
    return { boarded, flew, air, height: maxY - ramp.base, landed: landedAt >= 0, gained: g.stats.money - money0, mask: g.progress.stuntMask, best: g.progress.bestJump, hp: car.hp, wrecked: car.wrecked };
  });
  console.log('Stunt:', JSON.stringify(r));
  expect(r.boarded).toBe(true);
  expect(r.flew).toBe(true);
  expect(r.air).toBeGreaterThan(0.8);
  expect(r.height).toBeGreaterThan(3); // über die Absprungkante hinaus
  expect(r.landed).toBe(true);
  expect(r.mask % 2).toBe(1); // Rampe 0 geschafft
  expect(r.best).toBeGreaterThanOrEqual(24);
  expect(r.gained).toBeGreaterThanOrEqual(250);
  expect(r.wrecked).toBe(false);
});
