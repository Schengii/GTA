import { expect, test } from '@playwright/test';

/** Ein- und Aussteigen: Die Figur geht zur Fahrertür (bei Lieferwagen und Lkw weit vorn), nicht zur Wagenmitte, und steigt dort wieder aus. */
for (const kind of ['sedan', 'van', 'truck']) test(`Fahrertür: ${kind}`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate((kind: string) => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.step(0.05);
    g.tp(55, 55, 0); step(10);
    const car = new g.VehicleCls(g.SPECS[kind], 57.5, 55, 0); g.scene.add(car.group); g.vehicles.push(car);
    const door = car.doorPoint(1);
    g.tp(door.x + 0.6, door.z - 0.5, 0); step(3);
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    let endIn = { x: 0, z: 0 };
    for (let i = 0; i < 40 && g.getDriving() !== car; i++) { g.step(0.05); endIn = { x: g.player.position.x, z: g.player.position.z }; }
    const driving = g.getDriving() === car;
    step(20);
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    const start = { x: g.player.position.x, z: g.player.position.z };
    let endOut = start;
    for (let i = 0; i < 20; i++) { g.step(0.05); endOut = { x: g.player.position.x, z: g.player.position.z }; }
    return { doorZ: +car.doorZ.toFixed(2), driving, dIn: Math.hypot(endIn.x - door.x, endIn.z - door.z), dOutDoor: Math.hypot(endOut.x - door.x, endOut.z - door.z), doorOffCentre: Math.abs(door.z - car.z) };
  }, kind);
  console.log('TUER', kind, JSON.stringify(r));
  expect(r.driving).toBe(true);
  expect(r.dIn).toBeLessThan(0.8); // stand an der Tür, bevor er einstieg
  expect(r.dOutDoor).toBeLessThan(2); // und steigt wieder an der Tür aus
  if (kind !== 'sedan') expect(r.doorOffCentre).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
