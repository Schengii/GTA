import { test, expect } from '@playwright/test';

test('Abschleppdienst: Wrack aufladen, zum Schrottplatz bringen, Bezahlung', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game?.rescue?.service); // Abschlepptechnik ist geladen
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: any = {};
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const mod = await import(/* @vite-ignore */ ['', 'src', 'traffic', 'flatbedModel.ts'].join('/'));
    g.tp(117, 70, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    const car = new g.VehicleCls(mod.FLATBED_SPEC, 117 + 3.5, 80, 0); mod.attachFlatbed(car);
    g.scene.add(car.group); g.vehicles.push(car); car.sync();
    g.tp(117 + 6, 80, 0); for (let i = 0; i < 4; i++) g.step(0.05);
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
    kd('KeyJ', true); g.step(0.05); kd('KeyJ', false);
    for (let i = 0; i < 120 && g.duty.phase !== 'goto'; i++) g.step(0.05);
    out.kind = g.duty.kind; out.phase = g.duty.phase;
    const wreck = g.getDutyWreck();
    out.wreck = !!wreck && wreck.wrecked;
    const park = (x: number, z: number, n: number) => { car.x = x; car.z = z; for (let i = 0; i < n; i++) { car.vx = 0; car.vz = 0; g.step(0.05); } };
    const m0 = g.stats.money;
    park(g.duty.target.x + 5, g.duty.target.z, 30); out.beside = g.duty.phase; // daneben: lädt noch nicht
    car.heading = wreck.heading; park(wreck.x + Math.sin(wreck.heading) * 8.8, wreck.z + Math.cos(wreck.heading) * 8.8, 10);
    out.loading = g.duty.phase;
    let tilt = 0, high = 0;
    for (let i = 0; i < 200 && g.duty.phase === 'work'; i++) { car.vx = 0; car.vz = 0; g.step(0.05); tilt = Math.max(tilt, Math.abs(mod.bedOf(car).pivot.rotation.x)); }
    out.tilt = tilt;
    for (let i = 0; i < 400 && g.duty.phase === 'work'; i++) { car.vx = 0; car.vz = 0; g.step(0.05); if (wreck.group.parent === g.scene) high = Math.max(high, wreck.group.position.y - car.group.position.y); }
    out.high = high; out.afterLoad = g.duty.phase; out.wreckGone = !g.vehicles.includes(wreck);
    out.onBedParent = wreck.group.parent === mod.bedOf(car).slide;
    park(g.duty.target.x - 150, g.duty.target.z, 5); out.onBedAfterDrive = wreck.group.parent === mod.bedOf(car).slide;
    park(g.duty.target.x, g.duty.target.z, 20);
    out.gain = g.stats.money - m0; out.offBed = wreck.group.parent !== mod.bedOf(car).slide; out.level = g.duty.level;
    return out;
  });
  console.log('Abschleppdienst:', JSON.stringify(r));
  expect(r.kind).toBe('tow'); expect(r.phase).toBe('goto'); expect(r.wreck).toBe(true);
  expect(r.beside).toBe('goto'); expect(r.loading).toBe('work'); expect(r.tilt).toBeGreaterThan(0.35);
  expect(r.high).toBeGreaterThan(1); // die Winde zieht es sichtbar hinauf
  expect(r.onBedParent).toBe(true); expect(r.onBedAfterDrive).toBe(true); expect(r.offBed).toBe(true);
  expect(r.afterLoad).toBe('deliver'); expect(r.wreckGone).toBe(true);
  expect(r.gain).toBeGreaterThanOrEqual(160); expect(r.level).toBe(2);
  expect(errors).toEqual([]);
});

test('Abschleppwagen im Autohaus kaufen: steht mit Aufbau bereit und ist ein Dienstwagen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    let sh: any = null;
    for (let k = 0; k < 60 && !sh; k++) { g.tp(12 + (k % 8) * 200 - 700, 62 + Math.floor(k / 8) * 200 - 500); for (let i = 0; i < 4; i++) g.step(0.05); sh = g.city.shopsNear(g.player.position.x, g.player.position.z, 400).find((s: any) => s.kind === 'dealer') ?? null; }
    g.stats.money = 90000; g.tp(sh.x + (sh.nx ?? 0) * 3, sh.z + (sh.nz ?? 0) * 3, 0); g.step(0.05);
    g.shop.enter('dealer', sh.x, sh.z); g.step(0.05);
    for (let i = 0; i < 60; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    const m0 = g.stats.money;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); kd('Digit0', true); g.step(0.05); kd('Digit0', false); kd('KeyE', true); g.step(0.05); kd('KeyE', false); g.shop.leave();
    for (let i = 0; i < 40; i++) g.step(0.05);
    const o = g.owned[g.owned.length - 1];
    const mod = await import(/* @vite-ignore */ ['', 'src', 'traffic', 'flatbedModel.ts'].join('/'));
    const paid = m0 - g.stats.money;
    for (let i = 0; i < 100 && o && !mod.bedOf(o.v); i++) await new Promise((done) => setTimeout(done, 50)); // Aufbau wird nachgeladen
    return { key: o?.key, paid, bed: !!(o && mod.bedOf(o.v)), name: o?.v.spec.name };
  });
  console.log('Abschleppwagen kaufen:', JSON.stringify(r));
  expect(r.key).toBe('flatbed'); expect(r.paid).toBeGreaterThanOrEqual(9000); expect(r.bed).toBe(true); expect(r.name).toBe('Abschleppwagen');
  expect(errors).toEqual([]);
});

test('Müllabfuhr: drei Haltestellen, Deponie, Bezahlung', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, out: any = { stops: 0 };
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    g.tp(117, 70, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    const car = new g.VehicleCls(g.SPECS.garbage, 117 + 3.5, 80, 0); g.scene.add(car.group); g.vehicles.push(car); car.sync();
    g.tp(117 + 6, 80, 0); for (let i = 0; i < 4; i++) g.step(0.05);
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
    kd('KeyJ', true); g.step(0.05); kd('KeyJ', false);
    for (let i = 0; i < 120 && g.duty.phase !== 'goto'; i++) g.step(0.05);
    out.kind = g.duty.kind;
    const park = (x: number, z: number, n: number) => { car.x = x; car.z = z; for (let i = 0; i < n; i++) { car.vx = 0; car.vz = 0; g.step(0.05); } };
    const m0 = g.stats.money;
    for (let k = 0; k < 6 && g.duty.phase === 'goto'; k++) {
      const left = g.duty.stopsLeft;
      for (let i = 0; i < 100 && g.duty.phase !== 'deliver' && g.duty.stopsLeft === left; i++) park(g.duty.target.x, g.duty.target.z, 10); // längs geparkt knapp 19 s; hier steht der Wagen an Querstraßen quer, dann rund 40 s
      out.stops++;
      if (g.duty.phase === 'deliver') break;
    }
    out.phase = g.duty.phase;
    park(g.duty.target.x, g.duty.target.z, 20);
    out.gain = g.stats.money - m0; out.level = g.duty.level;
    return out;
  });
  console.log('Müllabfuhr:', JSON.stringify(r));
  expect(r.kind).toBe('garbage'); expect(r.stops).toBe(3); expect(r.phase).toBe('deliver');
  expect(r.gain).toBeGreaterThanOrEqual(265); expect(r.level).toBe(2);
  expect(errors).toEqual([]);
});

test('Buslinie: vier Haltestellen anfahren, Fahrt wird bezahlt', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, out: any = { stops: 0 };
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    g.tp(117, 70, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    const car = new g.VehicleCls(g.SPECS.bus, 117 + 3.5, 80, 0); g.scene.add(car.group); g.vehicles.push(car); car.sync();
    g.tp(117 + 6, 80, 0); for (let i = 0; i < 4; i++) g.step(0.05);
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
    kd('KeyJ', true); g.step(0.05); kd('KeyJ', false);
    for (let i = 0; i < 160 && g.duty.phase !== 'goto'; i++) g.step(0.05);
    out.kind = g.duty.kind; out.phase = g.duty.phase;
    const m0 = g.stats.money;
    for (let k = 0; k < 6 && g.duty.phase === 'goto'; k++) {
      const t = { ...g.duty.target }; // Platz freiräumen und den Bus festhalten: Steht dort zufällig ein Auto, schiebt es ihn sonst weg
      for (const v of g.vehicles) if (v !== car && Math.hypot(v.x - t.x - 2, v.z - t.z) < 16) v.x += 300;
      const stop = g.city.busStopsNear(t.x, t.z, 5)[0]; if (stop) car.heading = Math.atan2(stop.dx, stop.dz); // längs zur Straße, quer steckt er auf Brücken im Geländer
      for (let i = 0; i < 140; i++) { car.vx = 0; car.vz = 0; car.hp = 100; car.x = t.x + 2; car.z = t.z; g.step(0.05); } // lädt auch die Chunks
      out.stops++;
    }
    out.gain = g.stats.money - m0; out.level = g.duty.level;
    return out;
  });
  console.log('Buslinie:', JSON.stringify(r));
  expect(r.kind).toBe('bus'); expect(r.phase).toBe('goto'); expect(r.stops).toBeGreaterThanOrEqual(3);
  expect(r.gain).toBeGreaterThanOrEqual(345); expect(r.level).toBe(2);
  expect(errors).toEqual([]);
});
