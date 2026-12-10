import { expect, test } from '@playwright/test';

/** Militärflugplatz: jede Maschine ist besetzbar und hebt ab (Flugzeuge von der Startbahn), der Fuhrpark steht. */
test('Fliegerhorst: alle sechs Militärmaschinen heben ab, der Fuhrpark steht bereit', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    const calm = () => { g.police.clear(); g.wanted.clear(); };
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05);
    g.tp(3230, 150, 0); step(60);
    const park = g.vehicles.filter((v: any) => v.x > 3192 && v.x < 3265 && v.z > 150 && v.z < 172).map((v: any) => v.spec.name);
    const names = ['Kampfjet', 'Abfangjäger', 'Erdkampfflugzeug', 'Militärtransporter', 'Kampfhubschrauber', 'Transporthubschrauber'];
    const flights = names.map((name) => {
      calm();
      const p = g.aircraft.find((a: any) => a.name === name), home = { x: p.x, y: p.y, z: p.z, heading: p.heading };
      g.tp(p.x, p.z - 5, 0, p.y + 0.1); step(8);
      kd('KeyF', true); step(1); kd('KeyF', false); step(8);
      const boarded = g.getFlying() === p;
      if (p.kind === 'plane') { p.x = 3068; p.z = 181; p.heading = Math.PI / 2; step(2); }
      const y0 = p.y;
      let end = NaN;
      if (p.kind === 'heli') { kd('Space', true); for (let i = 0; i < 200 && p.y - y0 < 20; i++) { calm(); step(1); } kd('Space', false); }
      else {
        kd('KeyW', true); for (let i = 0; i < 300 && p.speed < 28; i++) { calm(); step(1); }
        kd('Space', true); for (let i = 0; i < 400 && g.getFlying() === p && p.y - y0 < 12; i++) { calm(); step(1); }
        kd('Space', false); kd('KeyW', false); end = p.x;
      }
      const out = { name, boarded, alt: p.y - y0, end, hits: p.hits };
      Object.assign(p, home); p.speed = 0; p.vy = 0; p.throttle = 0; step(3);
      kd('KeyF', true); step(1); kd('KeyF', false); step(8);
      return out;
    });
    return { park, flights };
  });
  console.log('FLIEGERHORST', JSON.stringify(r));
  expect(r.park.length).toBe(10);
  for (const f of r.flights) {
    expect(f.boarded, f.name).toBe(true);
    expect(f.alt, f.name).toBeGreaterThan(8);
    expect(f.hits, f.name).toBe(0);
  }
  expect(errors).toEqual([]);
});
