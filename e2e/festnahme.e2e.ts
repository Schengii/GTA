import { test, expect } from '@playwright/test';

/** Festnahme, Einlieferung, Haft und Entlassung als Ablauf (gameplay/custody.ts) und das Tor am Gefängnis (world/prisonYard.ts). */
test('Festnahme bis Entlassung: Szenen laufen durch, lassen sich überspringen, danach steht der Spieler vor dem Tor', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, out: Record<string, any> = {};
    const until = (done: () => boolean, max = 60) => { let t = 0; while (!done() && t < max) { g.step(0.05); t += 0.05; } return t; };
    g.ui.start(); g.step(0.05);
    g.jailTest.arrest(); out.arrest = g.cine(); out.arrestT = until(() => !g.cine());
    g.jailTest.start(2, true); out.t0 = g.jailTest.state().t; out.intake = g.cine(); out.intakeT = until(() => !g.cine());
    out.t1 = g.jailTest.state().t; // die Haftzeit steht während der Einlieferung
    g.step(0.05); out.hint = document.getElementById('hint')?.textContent;
    const cell = g.player.position.clone(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); for (let i = 0; i < 60; i++) g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    out.moved = Math.hypot(g.player.position.x - cell.x, g.player.position.z - cell.z); // eingesperrt
    g.jailTest.state().t = 0.02; g.step(0.05); g.step(0.05); out.release = g.cine(); out.releaseT = until(() => !g.cine());
    out.end = { x: g.player.position.x, z: g.player.position.z, interior: g.shop.state().interior, jail: g.jailTest.state() };
    // zweites Mal: mit der Leertaste gleich in die Zelle
    g.jailTest.start(1, true); for (let i = 0; i < 12; i++) g.step(0.05);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); g.step(0.05);
    out.skipped = g.cine() === null && !!g.jailTest.state() && g.shop.state().interior;
    return out;
  });
  console.log('FESTNAHME', JSON.stringify(r));
  expect(r.arrest).toBe('bust'); expect(r.arrestT).toBeLessThan(13);
  expect(r.intake).toBe('jailIn'); expect(r.intakeT).toBeGreaterThan(8); expect(r.intakeT).toBeLessThan(18);
  expect(r.t0 - r.t1).toBeLessThan(0.2);
  expect(r.hint).toContain('Zelle');
  expect(r.moved).toBeLessThan(2.5);
  expect(r.release).toBe('release'); expect(r.releaseT).toBeLessThan(15);
  expect(r.end.interior).toBe(false); expect(r.end.jail).toBeNull();
  expect(Math.abs(r.end.x - 272)).toBeLessThan(1); expect(r.end.z).toBeGreaterThan(-265); // draußen vor der Mauer (Tor bei z -265)
  expect(r.skipped).toBe(true);
  expect(errors).toEqual([]);
});
