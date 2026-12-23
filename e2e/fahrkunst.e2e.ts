import { test, expect } from '@playwright/test';

/**
 * Fahrkunst: Auf der Ost-West-Hauptstraße j = 0 (z = 55) auf der Gegenspur nach Osten, ein entgegenkommendes Auto
 * knapp passieren, danach anhalten: Kombo wird ausgezahlt und als Bestwert gespeichert.
 */
test('Fahrkunst: Beinahe-Unfall und Gegenspur werden ausgezahlt', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?seed=3&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05);
    g.police.clear(); g.wanted.clear();
    const RC = 55, CELL = 62, E = Math.PI / 2;
    const sx = RC + CELL + 10, sz = RC - 3.5; // Gegenspur (Rechtsverkehr nach Osten wäre z + 3,5)
    g.tp(sx, sz + 3, 0);
    for (let i = 0; i < 20; i++) g.step(0.05);
    // Verkehr auf dem Abschnitt räumen, damit nur das gestellte Auto entgegenkommt
    for (const v of [...g.vehicles]) if (Math.abs(v.z - RC) < 12 && v.x > sx - 20 && v.x < sx + 260) { g.scene.remove(v.group); g.vehicles.splice(g.vehicles.indexOf(v), 1); }
    const car = new g.VehicleCls(g.SPECS.sport, sx, sz, E); g.scene.add(car.group); g.vehicles.push(car); car.sync();
    const kd = (code: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code }));
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
    if (g.getDriving() !== car) g.tp(car.x - 1, car.z + 2.5, 0);
    for (let k = 0; k < 2 && g.getDriving() !== car; k++) { kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
    const boarded = g.getDriving() === car;
    const money0 = g.stats.money;
    // entgegenkommendes Auto 0,6 m neben der Karosserie, fährt mit 10 m/s nach Westen
    const other = new g.VehicleCls(g.SPECS.sedan, car.x + 70, sz - (car.spec.width / 2 + 0.6 + g.SPECS.sedan.width / 2), -E);
    g.scene.add(other.group); g.vehicles.push(other); other.sync();
    car.vx = 22; car.vz = 0;
    kd('KeyW', true);
    let near = 0, maxPts = 0, label = '';
    for (let i = 0; i < 90; i++) {
      // Gegenverkehr laufend räumen: Welcher Wagen hier einbiegt, hängt am Zufallsstrom (schon ein neues Netz verschiebt ihn)
      for (const v of [...g.vehicles]) if (v !== car && v !== other && Math.abs(v.z - RC) < 12 && Math.abs(v.x - car.x) < 90) { g.scene.remove(v.group); g.vehicles.splice(g.vehicles.indexOf(v), 1); }
      other.x -= 10 * 0.05; other.vx = -10; other.vz = 0; other.sync();
      if (car.speed > 24) kd('KeyW', false); else if (car.speed < 20) kd('KeyW', true);
      g.step(0.05);
      near = Math.max(near, g.driveSkill.near);
      maxPts = Math.max(maxPts, g.driveSkill.points);
      if (g.driveSkill.active) label = document.getElementById('hint')?.textContent ?? label;
    }
    kd('KeyW', false); kd('KeyS', true);
    for (let i = 0; i < 60; i++) g.step(0.05);
    kd('KeyS', false);
    for (let i = 0; i < 80; i++) g.step(0.05);
    return { boarded, near, maxPts, label, active: g.driveSkill.active, gained: g.stats.money - money0, best: g.progress.bestSkill, banner: document.getElementById('banner')?.textContent, hp: car.hp };
  });
  console.log('Fahrkunst:', JSON.stringify(r));
  expect(r.boarded).toBe(true);
  expect(r.near).toBe(1);
  expect(r.maxPts).toBeGreaterThanOrEqual(25 + 8 * 2); // Beinahe-Unfall und mindestens zwei Sekunden Gegenspur (Faktor 2)
  expect(r.label).toContain('FAHRKUNST');
  expect(r.active).toBe(false);
  expect(r.gained).toBe(r.best);
  expect(r.best).toBeGreaterThanOrEqual(41);
});
