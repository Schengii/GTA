import { expect, test } from '@playwright/test';

/** Flughafen: alle flugfähigen Maschinen lassen sich besteigen und bewegen sich (Flugzeug rollt, Hubschrauber steigt). */
const NAMES = ['Propellermaschine', 'Kleinjet', 'Hubschrauber', 'Reiseflugzeug', 'Business-Jet', 'Kunstflugmaschine', 'Rettungshubschrauber', 'Polizeihubschrauber'];
for (const name of NAMES) test(`Flughafen-Flotte: ${name} startet`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate((name: string) => {
    const q = (window as any).__game;
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    const a = q.aircraft.find((x: any) => x.name === name);
    q.tp(a.x + (a.kind === 'plane' ? 3 : 2), a.z, 0, a.y + 0.1); for (let i = 0; i < 4; i++) q.step(0.05);
    kd('KeyF', true); q.step(0.05); kd('KeyF', false); for (let i = 0; i < 6; i++) q.step(0.05);
    const boarded = q.getFlying() === a, x0 = a.x, y0 = a.y;
    const key = a.kind === 'plane' ? 'KeyW' : 'Space';
    kd(key, true); for (let i = 0; i < 80 && q.getFlying() === a; i++) q.step(0.05); kd(key, false);
    return { boarded, moved: Math.hypot(a.x - x0, a.y - y0), still: q.getFlying() === a };
  }, name);
  expect(r.boarded).toBe(true);
  expect(r.moved).toBeGreaterThan(1);
  expect(r.still).toBe(true);
  expect(errors).toEqual([]);
});
