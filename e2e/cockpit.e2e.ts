import { expect, test } from '@playwright/test';

/** Fahrerplatz in der Ego-Ansicht: einsteigen, lenken, beschädigen, Ansicht umschalten, aussteigen. */
test('Ego-Ansicht: eigener Fahrerplatz je Wagen, lenkt mit und räumt sich beim Umschalten und Aussteigen auf', async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?seed=3&manual'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(false); g.setTime(0.5);
    const { VEHICLE_SPECS } = await import('/src/vehicles/vehicle.ts' as string);
    const taste = (code: string, an: boolean) => window.dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code, key: code }));
    const tippe = (code: string) => { taste(code, true); g.step(0.05); taste(code, false); };
    const bis = async (f: () => boolean, n = 200) => { for (let i = 0; i < n && !f(); i++) { g.step(0.03); await warte(25); } return f(); };
    const aus = (v: any) => v.group.children.filter((o: any) => o.isMesh && !o.userData.cockpit && !o.layers.isEnabled(0)).length, eigene = (v: any) => v.group.children.filter((o: any) => o.userData.cockpit).length;
    const out: any = {};
    for (const [typ, soll] of [['sedan', 'limousine'], ['truck', 'lkw']] as const) {
      const v = new g.VehicleCls(VEHICLE_SPECS[typ], -5, 80, 0); g.scene.add(v.group); g.vehicles.push(v); v.sync();
      for (let k = 0; k < 5 && g.getDriving() !== v; k++) { g.tp(v.x + v.spec.width / 2 + 0.8, v.z + (v.spec.length > 6 ? v.spec.length * 0.35 : 0.3)); g.step(0.05); tippe('KeyF'); await bis(() => g.getDriving() === v, 60); }
      if (!g.cockpit?.platz) { if (typ === 'sedan') tippe('KeyI'); }
      const da = await bis(() => g.cockpit?.platz?.v === v), p = g.cockpit?.platz, o: any = out[typ] = { da, typ: p?.typ, soll, eigene: eigene(v), aus: aus(v) };
      if (!da) return out;
      const rad = () => p.rad.rotation.z; taste('KeyA', true); taste('KeyW', true); for (let i = 0; i < 25; i++) g.step(0.03); o.links = rad(); taste('KeyA', false); taste('KeyD', true); for (let i = 0; i < 40; i++) g.step(0.03); o.rechts = rad(); taste('KeyD', false); taste('KeyW', false);
      const c = g.camera.position, e = v.augen; o.kamera = Math.hypot(c.x - (v.x + Math.cos(v.heading) * e.x + Math.sin(v.heading) * e.z), c.z - (v.z - Math.sin(v.heading) * e.x + Math.cos(v.heading) * e.z));
      if (typ === 'sedan') { v.vx = v.vz = 0; v.body.strike(0, v.spec.length / 2, 0, 1, 0.8); for (let i = 0; i < 5; i++) g.step(0.03); o.nachSchaden = aus(v); }
      tippe('KeyI'); g.step(0.03); o.ohneEgo = [eigene(v), aus(v), !!v.augen, document.body.classList.contains('cockpit')];
      tippe('KeyI'); o.wieder = await bis(() => g.cockpit?.platz?.v === v);
      v.vx = v.vz = 0; tippe('KeyF'); await bis(() => !g.getDriving(), 100); g.step(0.05); o.draussen = [eigene(v), aus(v), !!v.augen];
      v.x += 40; v.sync();
    }
    return out;
  });
  expect(errors).toEqual([]);
  for (const o of Object.values(r) as any[]) {
    expect(o.da, JSON.stringify(o)).toBe(true); expect(o.typ).toBe(o.soll); expect(o.eigene).toBe(1); expect(o.aus).toBeGreaterThan(0);
    expect(o.links).toBeLessThan(-0.3); expect(o.rechts).toBeGreaterThan(0.3); expect(o.kamera).toBeLessThan(0.6);
    expect(o.ohneEgo).toEqual([0, 0, false, false]); expect(o.wieder).toBe(true); expect(o.draussen).toEqual([0, 0, false]);
  }
  expect((r as any).sedan.nachSchaden).toBeGreaterThan(0);
});
