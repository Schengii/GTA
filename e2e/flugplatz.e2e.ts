import { expect, test } from '@playwright/test';

/** Stadtflugplatz im Westen: Gelände eben, Maschinen stehen, Propellermaschine startet von der Piste. */
test('Stadtflugplatz: Maschinen stehen auf ebenem Grund und die Piste trägt', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(-1250, -100, 0); for (let i = 0; i < 60; i++) g.step(0.05);
    const near = g.aircraft.filter((a: any) => a.x > -1420 && a.x < -1080 && a.z > -300 && a.z < 40);
    return { near: near.map((a: any) => ({ n: a.name, y: +a.y.toFixed(1) })), py: +g.player.position.y.toFixed(1) };
  });
  console.log('FLUGPLATZ', JSON.stringify(out));
  expect(out.near.length).toBe(8);
  for (const a of out.near) expect(Math.abs(a.y - out.py)).toBeLessThan(4);
});

/** Das Sportflugzeug hebt auf der kurzen Piste ab, bevor sie endet. */
test('Stadtflugplatz: Sportflugzeug startet von der Piste', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(() => {
    const q = (window as any).__game;
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    const p = q.aircraft.find((a: any) => a.name === 'Sportflugzeug');
    q.tp(p.x, p.z - 4, 0, p.y + 0.1); for (let i = 0; i < 4; i++) q.step(0.05);
    kd('KeyF', true); q.step(0.05); kd('KeyF', false); for (let i = 0; i < 6; i++) q.step(0.05);
    const boarded = q.getFlying() === p;
    const y0 = p.y;
    kd('KeyW', true);
    for (let i = 0; i < 200 && q.getFlying() === p && p.speed < 25; i++) q.step(0.05);
    kd('Space', true);
    let liftX = NaN;
    for (let i = 0; i < 200 && q.getFlying() === p; i++) { q.step(0.05); if (p.y - y0 > 3) { liftX = p.x; break; } }
    kd('Space', false); kd('KeyW', false);
    return { boarded, liftX: +liftX.toFixed(0), alt: +(p.y - y0).toFixed(1) };
  });
  console.log('FLUGPLATZ-START', JSON.stringify(out));
  expect(out.boarded).toBe(true);
  expect(out.alt).toBeGreaterThan(3);
  expect(out.liftX).toBeLessThan(-1100);
});
