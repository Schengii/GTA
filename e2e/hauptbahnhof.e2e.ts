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
    g.tp(-38, 250, 0); // an den Gleisen: dort füllten die Alltagsautos früher das Kontingent, bevor der Taxistand drankam
    for (let i = 0; i < 40; i++) g.step(0.05);
    let taxis = 0, hubBuses = 0, stopped = 0, maxBuses = 0;
    for (let i = 0; i < 6000; i++) {
      g.step(0.05);
      if (i === 100) taxis = g.vehicles.filter((v: any) => v.spec.name === g.SPECS.taxi.name && v.x > -62 && v.x < -14 && v.z > 186 && v.z < 234 && !v.aiControlled).length;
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
  expect(r.taxis).toBe(8);
  expect(r.maxBuses).toBeGreaterThan(0);
  expect(r.stopped).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Ein Gleis: die S1 fährt alle fünf Bahnhöfe an und hält am Hauptbahnhof', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear();
    const t = g.trains, halts = new Set<string>(); let moved = 0, last = t.x, hbfStops = 0;
    for (let i = 0; i < 24000; i++) { // 20 Minuten
      g.step(0.05);
      moved += Math.abs(t.x - last); last = t.x;
      if (t.atStation) halts.add(t.atStation.name);
      if (t.atStation?.name === 'Hauptbahnhof' && t.speed < 0.3) hbfStops++;
    }
    return { z: t.trackZ, halts: [...halts].sort(), moved: Math.round(moved), hbfStops, trains: g.trains2 === undefined };
  });
  console.log('GLEIS', JSON.stringify(r));
  expect(r.trains).toBe(true); // kein zweites Hauptbahn-System mehr
  expect(r.halts).toEqual(['Hauptbahnhof', 'Marktplatz', 'Messe', 'Ostbahnhof', 'Westend']);
  expect(r.moved).toBeGreaterThan(1500);
  expect(r.hbfStops).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Busbahnhof: keine abgestellten Busse mehr, Linienbusse verschiedener Art halten', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear(); g.setTime(0.45);
    g.tp(-38, 303, 0);
    let parked: string[] = [], maxHub = 0, stopped = 0;
    const kinds = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      g.step(0.05);
      if (i === 100) parked = g.vehicles.filter((v: any) => v.spec.kind === 'bus' && !v.aiControlled && v.x > -62 && v.x < -14 && v.z > 310 && v.z < 358).map((v: any) => v.spec.name);
      if (i % 20 === 0) {
        const hub = g.traffic.buses.filter((a: any) => a.loop?.hub);
        maxHub = Math.max(maxHub, hub.length);
        for (const a of hub) kinds.add(a.vehicle.spec.name);
        if (hub.some((a: any) => a.dwell > 0 && Math.hypot(a.vehicle.x + 38, a.vehicle.z - 334) < 45)) stopped++;
      }
    }
    return { parked: parked.sort(), maxHub, stopped, kinds: [...kinds].sort() };
  });
  console.log('ZOB', JSON.stringify(r));
  expect(r.parked).toEqual([]); // die Buchten gehören den Linienbussen (traffic/zobTerminal.ts)
  expect(r.maxHub).toBeGreaterThan(1);
  expect(r.maxHub).toBeLessThanOrEqual(5); // Fahrplan: 1 + 1 + 1 + 2 Busse auf den vier Bahnhofslinien
  expect(r.kinds).toEqual(['Linienbus', 'Reisebus', 'Shuttlebus']);
  expect(r.stopped).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Einsteigen am Bahnsteig: Hinweis ohne Absturz, man landet im Zug und steigt wieder aus', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear();
    const t = g.trains;
    for (let i = 0; i < 40000 && !(t.atStation?.name === 'Hauptbahnhof' && t.speed < 0.3); i++) g.step(0.05);
    g.tp(t.cars[1].x, t.trackZ + 4.5, 0); step(3);
    kd('KeyB', true); step(1); kd('KeyB', false); step(5);
    const at = g.player.position.z;
    for (let i = 0; i < 2000 && t.atStation; i++) g.step(0.05);
    for (let i = 0; i < 8000 && !t.atStation; i++) g.step(0.05);
    step(5); kd('KeyB', true); step(1); kd('KeyB', false); step(10);
    return { trackZ: t.trackZ, at, out: g.player.position.z, visible: g.player.visible };
  });
  console.log('EINSTEIGEN', JSON.stringify(r));
  expect(r.at).toBe(r.trackZ);
  expect(r.visible).toBe(true);
  expect(Math.abs(r.out - r.trackZ)).toBeGreaterThan(1.5);
  expect(errors).toEqual([]);
});
