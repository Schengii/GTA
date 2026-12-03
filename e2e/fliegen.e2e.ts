import { test, expect, type Page } from '@playwright/test';

/** Fliegen: Hubschrauber einsteigen, steigen, landen, aussteigen (Verdrahtung `gameplay/flightWiring.ts`). */
const g = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`(${fn})(window.__game)`) as Promise<T>;

test('Hubschrauber: einsteigen, steigen, landen, mit F aussteigen', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ boarded: boolean; climbed: number; landed: boolean; exited: boolean; hint: string }>(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const tap = (c) => { kd(c, true); q.step(0.05); kd(c, false); };
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    const heli = q.aircraft.find((a) => a.kind === 'heli');
    q.tp(heli.x + 3, heli.z, 0, heli.y + 0.1); for (let i = 0; i < 4; i++) q.step(0.05);
    tap('KeyF'); for (let i = 0; i < 10; i++) q.step(0.05);
    const boarded = q.getFlying() === heli;
    const y0 = heli.y;
    kd('Space', true); for (let i = 0; i < 60; i++) q.step(0.05); kd('Space', false);
    const climbed = heli.y - y0;
    const hint = document.getElementById('hint')?.textContent ?? '';
    kd('KeyC', true); for (let i = 0; i < 400 && heli.y > y0 + 0.3; i++) q.step(0.05); kd('KeyC', false);
    for (let i = 0; i < 40; i++) q.step(0.05);
    const landed = q.getFlying() === heli;
    tap('KeyF'); for (let i = 0; i < 4; i++) q.step(0.05);
    return { boarded, climbed, landed, exited: q.getFlying() === null, hint };
  }`);
  expect(r.boarded).toBe(true);
  expect(r.climbed).toBeGreaterThan(5);
  expect(r.hint).toContain('Höhe');
  expect(r.landed).toBe(true);
  expect(r.exited).toBe(true);
});
