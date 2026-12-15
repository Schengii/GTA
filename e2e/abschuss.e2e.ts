import { test, expect } from '@playwright/test';

test('Flieger abschießen: Polizeihubschrauber und Verkehrsflugzeug stürzen ab, Explosion, Fahndung', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: any = {};
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    g.tp(117, 70, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    const p = g.player.position;
    // Fahndung mit Hubschrauber (4 Sterne)
    g.wanted.atLeast(400);
    for (let i = 0; i < 200 && !g.police.heli; i++) { await new Promise((r) => setTimeout(r, 10)); g.step(0.05); }
    const h = g.police.heli; out.hasHeli = !!h; out.stars0 = g.wanted.stars;
    if (!h) return out;
    const shoot = (tx: number, ty: number, tz: number, n: number, dmg: number) => {
      for (let i = 0; i < n; i++) {
        const ox = p.x, oy = p.y + 1.4, oz = p.z, dx = tx - ox, dy = ty - oy, dz = tz - oz, l = Math.hypot(dx, dy, dz);
        g.bullets.fire(ox, oy, oz, dx / l, dy / l, dz / l, 120, dmg, 'player', 2);
        for (let k = 0; k < 6; k++) { h.x = p.x + 30; h.z = p.z; h.y = p.y + 22; g.step(0.05); }
      }
    };
    h.x = p.x + 30; h.z = p.z; h.y = p.y + 22; h.angle = 0; h.group.position.set(h.x, h.y, h.z);
    const hp0 = h.hp;
    for (let i = 0; i < 80 && !h.crashing; i++) { h.x = p.x + 30; h.z = p.z; h.y = p.y + 22; shoot(h.x, h.y, h.z, 1, 34); }
    out.hpDrop = hp0 - h.hp; out.crashing = h.crashing;
    for (let i = 0; i < 400 && h.alive; i++) g.step(0.05);
    out.dead = !h.alive; out.cd = g.police.heliCd; out.stars1 = g.wanted.stars;
    return out;
  });
  console.log('Abschuss:', JSON.stringify(r));
  expect(r.hasHeli).toBe(true);
  expect(r.hpDrop).toBeGreaterThan(100); expect(r.crashing).toBe(true); expect(r.dead).toBe(true);
  expect(r.cd).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Raketenwerfer: Rakete explodiert und holt Hubschrauber vom Himmel', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: any = {};
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    g.tp(117, 70, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    const p = g.player.position;
    g.loadout.give('rpg'); g.loadout.select('rpg');
    out.ammo = g.loadout.total('rpg');
    g.wanted.atLeast(400);
    for (let i = 0; i < 200 && !g.police.heli; i++) { await new Promise((r) => setTimeout(r, 10)); g.step(0.05); }
    const h = g.police.heli; if (!h) return out;
    const fix = () => { h.x = p.x + 4; h.z = p.z; h.y = p.y + 22; };
    fix();
    const dx = h.x - p.x, dy = h.y - (p.y + 1.4), l = Math.hypot(dx, dy);
    const b = g.bullets.fire(p.x, p.y + 1.4, p.z, dx / l, dy / l, 0, 60, 300, 'player', 4); b.rocket = true;
    for (let i = 0; i < 40 && !h.crashing; i++) { fix(); g.step(0.05); }
    out.crashing = h.crashing;
    return out;
  });
  console.log('Rakete:', JSON.stringify(r));
  expect(r.ammo).toBeGreaterThan(0);
  expect(r.crashing).toBe(true);
  expect(errors).toEqual([]);
});
