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

test('Kleinjet: Hinweis zur Startbahn, Rollen gegen den Zaun ohne Absturz, Start von der Bahn', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const run = (bump: boolean) => g<{ hint: string; flying: boolean; bumped: boolean; alt: number }>(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const tap = (c) => { kd(c, true); q.step(0.05); kd(c, false); };
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    const j = q.aircraft.find((a) => a.name === 'Kleinjet');
    q.tp(j.x + 3, j.z, 0, j.y + 0.1); for (let i = 0; i < 4; i++) q.step(0.05);
    tap('KeyF'); for (let i = 0; i < 6; i++) q.step(0.05);
    const hint = document.getElementById('hint')?.textContent ?? '';
    const y0 = j.y;
    kd('KeyW', true);
    let bumped = false;
    if (${bump}) { // geradeaus nach Osten bis zum Zaun
      for (let i = 0; i < 1200 && q.getFlying() === j; i++) { q.step(0.05); if (j.speed === 0 && j.x > 2200) { bumped = true; break; } }
    } else { // nach Süden zur Bahn, eindrehen, abheben
      const turnTo = (h) => { const k = j.heading > h ? 'KeyD' : 'KeyA'; kd(k, true); for (let i = 0; i < 400 && Math.abs(j.heading - h) > 0.05; i++) q.step(0.05); kd(k, false); };
      for (let i = 0; i < 30; i++) q.step(0.05);
      turnTo(0);
      for (let i = 0; i < 600 && j.z < -414; i++) q.step(0.05);
      turnTo(Math.PI / 2);
      for (let i = 0; i < 200 && q.getFlying() === j && j.speed < 40; i++) q.step(0.05);
      kd('Space', true); for (let i = 0; i < 120 && q.getFlying() === j; i++) q.step(0.05); kd('Space', false);
    }
    kd('KeyW', false);
    return { hint, flying: q.getFlying() === j, bumped, alt: j.y - y0 };
  }`);
  const a = await run(true);
  expect(a.hint).toContain('Startbahn');
  expect(a.bumped).toBe(true);
  expect(a.flying).toBe(true);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game);
  const b = await run(false);
  expect(b.flying).toBe(true);
  expect(b.alt).toBeGreaterThan(30);
});
