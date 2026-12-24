import { expect, test } from '@playwright/test';

/** Mit Fahndung im Flugzeug: in der Luft keine Festnahme; gelandet wird man festgenommen und sitzt nach der Kaution nicht mehr drin. */
test('Festnahme nur am Boden, danach ist man aus dem Hubschrauber heraus', async ({ page }) => {
  await page.goto('/?seed=7&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game?.airOps);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start();
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true }));
    const step = (n: number) => { for (let i = 0; i < n; i++) { g.step(0.05); g.stats.health = 200; } };
    const bail = () => document.querySelector('#menus [data-act="bail"]') as HTMLElement | null;
    const p = g.aircraft.find((a: any) => a.name === 'Kampfhubschrauber');
    g.tp(p.x, p.z - 5, 0, p.y + 0.1); step(30);
    kd('KeyF', true); step(1); kd('KeyF', false); step(8);
    p.x = -60; p.z = 55; p.y = 28; p.speed = 0; g.stats.money = 50000; Object.assign(g.airOps.record, { best: 71.5, convoys: 2 });
    g.wanted.crime(6); step(900);
    const airborne = { bail: !!bail(), flying: !!g.getFlying(), stars: g.wanted.stars };
    kd('KeyC', true); for (let i = 0; i < 400 && p.y > 0.8; i++) step(1); kd('KeyC', false);
    for (let i = 0; i < 1500 && !bail(); i++) { if (g.wanted.stars < 2) g.wanted.crime(3); step(1); }
    const arrested = !!bail();
    bail()?.click(); step(40);
    return { airborne, arrested, flying: !!g.getFlying(), visible: g.player.visible, y: g.player.position.y, record: g.airOps.record };
  });
  console.log('Flugfestnahme', JSON.stringify(r));
  expect(r.airborne).toMatchObject({ bail: false, flying: true });
  expect(r.arrested).toBe(true);
  expect(r.flying).toBe(false);
  expect(r.visible).toBe(true);
  expect(r.record).toEqual({ best: 71.5, convoys: 2 }); // die Kaution löscht keine Flugrekorde
});
