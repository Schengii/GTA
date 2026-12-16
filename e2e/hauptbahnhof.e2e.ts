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

test('Drei Gleise: S1, S2 und die Fernlinie R1 fahren getrennt und halten am Hauptbahnhof', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear();
    // Gleis 3 gehört der Fernlinie R1 (Regionalzug auf der Bodenstrecke): gleiche Felder wie ein TrainSystem
    const r1 = g.regionTrains[0];
    const fern = { get x() { return r1.cars[1].x; }, get trackZ() { return r1.cars[1].z; }, get speed() { return r1.speed; }, get atStation() { return r1.atStation; }, get cars() { return r1.cars; } };
    const all = [g.trains, g.trains2, fern];
    let minGap = 1e9; const stops = [0, 0, 0], moved = [0, 0, 0], last = all.map((t: any) => t.x);
    for (let i = 0; i < 12000; i++) { // 10 Minuten
      g.step(0.05);
      for (const [k, t] of all.entries()) { moved[k] += Math.abs(t.x - last[k]); last[k] = t.x; if (t.atStation?.name === 'Hauptbahnhof' && t.speed < 0.3) stops[k]++; }
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) for (const ca of all[a].cars) for (const cb of all[b].cars) if (Math.abs(ca.x - cb.x) < 40) minGap = Math.min(minGap, Math.abs(ca.z - cb.z)); // nur Wagen nebeneinander (S1 und S2 wechseln über Weichen auf dasselbe Gleis, aber an verschiedenen Orten)
    }
    return { z: all.map((t: any) => t.trackZ), minGap, stops, moved: moved.map(Math.round) };
  });
  console.log('GLEISE', JSON.stringify(r));
  expect(r.z[1] - r.z[0]).toBe(9); // Gleis 1 und 2; Gleis 3 (z 290) trägt nur die Bodenstrecke von R1, danach fährt sie auf der Hochbahn
  expect(r.minGap).toBeGreaterThan(8.9);
  for (const m of r.moved) expect(m).toBeGreaterThan(500);
  for (const s of r.stops) expect(s).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Busbahnhof: abgestellte Busse an den Steigen, Linienbusse verschiedener Art halten', async ({ page }) => {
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
  expect(r.parked).toEqual(['Linienbus', 'Linienbus', 'Reisebus', 'Shuttlebus']);
  expect(r.maxHub).toBeGreaterThan(1);
  expect(r.maxHub).toBeLessThanOrEqual(4);
  expect(r.kinds).toEqual(['Linienbus', 'Reisebus', 'Shuttlebus']);
  expect(r.stopped).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Einsteigen an jedem Gleis: Hinweis ohne Absturz, man landet im richtigen Zug', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear();
    // Gleis 3 gehört der Fernlinie R1 (Regionalzug auf der Bodenstrecke): gleiche Felder wie ein TrainSystem
    const r1 = g.regionTrains[0];
    const fern = { get x() { return r1.cars[1].x; }, get trackZ() { return r1.cars[1].z; }, get speed() { return r1.speed; }, get atStation() { return r1.atStation; }, get cars() { return r1.cars; } };
    const all = [g.trains, g.trains2, fern];
    return [[2, 285.8], [1, 277.8]].map(([k, z]) => {
      const t = all[k];
      // warten, bis dieser Zug am Hauptbahnhof steht und Zug 1 unterwegs ist (dort stürzte der Hinweis ab)
      for (let i = 0; i < 40000 && !(t.atStation?.name === 'Hauptbahnhof' && !all[0].atStation); i++) g.step(0.05);
      const tz = t.trackZ; // vor dem Einsteigen: Fernlinie R1 fährt danach weiter bis zur Hochbahn
      g.tp(t.cars[1].x, z, 0); step(3);
      kd('KeyB', true); step(1); kd('KeyB', false); step(5);
      const at = g.player.position.z;
      for (let i = 0; i < 2000 && t.atStation; i++) g.step(0.05);
      for (let i = 0; i < 8000 && !t.atStation; i++) g.step(0.05);
      step(5); kd('KeyB', true); step(1); kd('KeyB', false); step(10);
      return { trackZ: tz, at, out: g.player.position.z, visible: g.player.visible };
    });
  });
  console.log('EINSTEIGEN', JSON.stringify(r));
  for (const x of r) { expect(x.at).toBe(x.trackZ); expect(x.visible).toBe(true); }
  expect(errors).toEqual([]);
});
