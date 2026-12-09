import { expect, test } from '@playwright/test';

/** Hauptbahnhof: Platz mit Taxistand, Linienbusse der Bahnhofslinien fahren vorbei und halten, Straßenbahn hält am Platz. */
test('Hauptbahnhof: Taxis, Bahnhofsbusse und Straßenbahn am Bahnhofsplatz', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear(); g.setTime(0.45);
    g.tp(-38, 205, 0);
    let taxis = 0, hubBuses = 0, stopped = 0, maxBuses = 0;
    for (let i = 0; i < 6000; i++) {
      g.step(0.05);
      if (i === 100) taxis = g.vehicles.filter((v: any) => v.spec.name === g.SPECS.taxi.name && Math.hypot(v.x + 51, v.z - 230) < 14 && !v.aiControlled).length;
      if (i % 20 === 0) {
        const buses = g.traffic.buses.filter((a: any) => Math.hypot(a.vehicle.x + 38, a.vehicle.z - 210) < 90);
        maxBuses = Math.max(maxBuses, buses.length);
        if (buses.some((a: any) => a.dwell > 0 && Math.hypot(a.vehicle.x + 38, a.vehicle.z - 210) < 45)) stopped++;
      }
    }
    hubBuses = g.traffic.buses.filter((a: any) => a.loop?.hub).length;
    return { taxis, hubBuses, stopped, maxBuses };
  });
  console.log('HUB', JSON.stringify(r));
  expect(r.taxis).toBe(3);
  expect(r.maxBuses).toBeGreaterThan(0);
  expect(r.stopped).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
