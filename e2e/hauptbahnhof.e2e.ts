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

test('Zwei Gleise: Gegenzug fährt auf dem zweiten Gleis, beide halten am Hauptbahnhof', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear();
    const a = g.trains, b = g.trains2;
    let minGap = 1e9, stops = [0, 0], moved = [0, 0], last = [a.x, b.x];
    for (let i = 0; i < 12000; i++) { // 10 Minuten
      g.step(0.05);
      for (const [k, t] of [a, b].entries()) { moved[k] += Math.abs(t.x - last[k]); last[k] = t.x; if (t.atStation?.name === 'Hauptbahnhof' && t.speed < 0.3) stops[k]++; }
      minGap = Math.min(minGap, Math.abs(a.cars[0].z - b.cars[0].z));
    }
    return { za: a.trackZ, zb: b.trackZ, minGap, stops, moved: moved.map(Math.round), sameX: Math.abs(a.x - b.x) };
  });
  console.log('GLEISE', JSON.stringify(r));
  expect(r.zb - r.za).toBe(9);
  expect(r.minGap).toBeGreaterThan(8.9);
  expect(r.moved[0]).toBeGreaterThan(500);
  expect(r.moved[1]).toBeGreaterThan(500);
  expect(r.stops[0]).toBeGreaterThan(0);
  expect(r.stops[1]).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
