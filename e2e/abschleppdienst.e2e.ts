import { test, expect } from '@playwright/test';

test('Abschleppdienst: Wrack aufladen, zum Schrottplatz bringen, Bezahlung', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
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
    const m0 = g.stats.money, n0 = mod.bedOf(car).slide.children.length;
    park(g.duty.target.x + 5, g.duty.target.z + 4, 30);
    out.loading = g.duty.phase;
    let tilt = 0;
    for (let i = 0; i < 60 && g.duty.phase === 'work'; i++) { car.vx = 0; car.vz = 0; g.step(0.05); tilt = Math.max(tilt, Math.abs(mod.bedOf(car).pivot.rotation.x)); }
    out.tilt = tilt;
    for (let i = 0; i < 80 && g.duty.phase === 'work'; i++) { car.vx = 0; car.vz = 0; g.step(0.05); }
    out.afterLoad = g.duty.phase; out.wreckGone = !g.vehicles.includes(wreck);
    out.onBed = mod.bedOf(car).slide.children.length - n0; out.onBedParent = wreck.group.parent === mod.bedOf(car).slide;
    park(g.duty.target.x - 150, g.duty.target.z, 5); out.onBedAfterDrive = wreck.group.parent === mod.bedOf(car).slide;
    park(g.duty.target.x, g.duty.target.z, 20);
    out.gain = g.stats.money - m0; out.offBed = wreck.group.parent === null; out.level = g.duty.level;
    return out;
  });
  console.log('Abschleppdienst:', JSON.stringify(r));
  expect(r.kind).toBe('tow'); expect(r.phase).toBe('goto'); expect(r.wreck).toBe(true);
  expect(r.loading).toBe('work'); expect(r.tilt).toBeGreaterThan(0.1);
  expect(r.onBed).toBe(1); expect(r.onBedParent).toBe(true); expect(r.onBedAfterDrive).toBe(true); expect(r.offBed).toBe(true);
  expect(r.afterLoad).toBe('deliver'); expect(r.wreckGone).toBe(true);
  expect(r.gain).toBeGreaterThanOrEqual(220); expect(r.level).toBe(2);
  expect(errors).toEqual([]);
});
