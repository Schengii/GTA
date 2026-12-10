import { expect, test } from '@playwright/test';

/** Bordwaffen am Fliegerhorst: Kanone beschädigt und Rakete zerstört ein Fahrzeug vor dem Hubschrauber; auch das Gewehr trifft im Umland. */
test('Bordkanone und Raketen treffen Fahrzeuge im Umland', async ({ page }) => {
  await page.goto('/?seed=4&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true);
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true }));
    const step = (n: number) => { for (let i = 0; i < n; i++) { g.step(0.05); g.police.clear(); g.wanted.clear(); g.stats.health = 200; } };
    const p = g.aircraft.find((a: any) => a.name === 'Kampfhubschrauber');
    g.tp(p.x, p.z - 5, 0, p.y + 0.1); step(30);
    kd('KeyF', true); step(1); kd('KeyF', false); step(8);
    kd('Space', true); step(50); kd('Space', false); p.heading = Math.PI / 2; step(30);
    const car = (dx: number) => { const c = new g.VehicleCls(g.SPECS.sedan, p.x + dx, p.z, 0); g.scene.add(c.group); g.vehicles.push(c); step(2); return c; };
    const first = car(60);
    kd('KeyG', true); step(20); kd('KeyG', false); step(10);
    const gunHp = first.hp, ground = first.group.position.y;
    first.damage(1000); step(5); // aus der Erfassung nehmen
    const second = car(75);
    kd('KeyB', true); step(1); kd('KeyB', false); step(40);
    return { boarded: g.getFlying() === p, ground, gunHp, rocketWreck: second.wrecked || second.hp < 40, hint: document.body.innerText.match(/B Rakete \d\/8/)?.[0] ?? '' };
  });
  console.log('Bordwaffen', JSON.stringify(r));
  expect(r.boarded).toBe(true);
  expect(r.ground).toBeGreaterThan(3); // wirklich Umland
  expect(r.gunHp).toBeLessThan(60);
  expect(r.rocketWreck).toBe(true);
  expect(r.hint).toBe('B Rakete 7/8');
});
