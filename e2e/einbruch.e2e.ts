import { expect, test, type Page } from '@playwright/test';

/** Einbruch bei Nacht (`gameplay/burglary.ts`): Schloss knacken, leise ausräumen, Hehler zahlt; Alarm bringt die Polizei. */
test.describe('Einbruch bei Nacht', () => {
  const start = async (page: Page, kind: string) => {
    await page.goto('/?seed=5&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game?.burglary);
    await page.evaluate((kind) => {
      const w = window as any, g = w.__game;
      g.ui.start(); g.setTestMode?.(true); g.step(0.05);
      w.kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
      w.tap = (c: string) => { w.kd(c, true); g.step(0.05); w.kd(c, false); };
      w.run = (s: number) => { for (let i = 0; i < s * 20; i++) { g.stats.hp = 200; g.step(0.05); } };
      w.hold = (c: string, s: number) => { w.kd(c, true); w.run(s); w.kd(c, false); };
      w.hint = () => document.getElementById('hint')!.textContent;
      w.door = null;
      for (let ring = 0; ring < 14 && !w.door; ring++) for (let a = 0; a < 6.28 && !w.door; a += 0.4) {
        const x = Math.cos(a) * ring * 60, z = Math.sin(a) * ring * 60; g.city.update(x, z, 20);
        w.door = g.city.shopsNear(x, z, 90).find((s: any) => s.kind === kind) ?? null;
      }
      g.setTime(0.95); g.tp(w.door.x, w.door.z, 0); w.run(0.3); g.police.clear(); g.wanted.clear();
      w.crack = () => { w.tap('KeyE'); for (let n = 0; n < 4000 && !g.burglary.inside; n++) { const k = g.burglary.pick; if (k && Math.abs(k.pos - k.zone) < k.width / 4) w.tap('KeyE'); else g.step(0.02); } };
      w.to = (x: number, z: number) => { const p = g.player.position; p.x = w.door.x + x; p.z = w.door.z + z; g.step(0.05); };
    }, kind);
  };

  test('Wohnhaus: am Tag offen, nachts Schloss knacken, Beute holen, der Hehler zahlt', async ({ page }) => {
    await start(page, 'house');
    const r = await page.evaluate(async () => {
      const w = window as any, g = w.__game, out: any = {}, B = await import('/src/gameplay/burglary.ts' as any);
      out.closed = /geschlossen/.test(w.hint());
      w.crack(); const raid = g.burglary.raid; out.inside = !!raid;
      out.slow = []; // Beute, die einen zweiten Griff brauchte (sehr selten; steht dann im Protokoll)
      for (const l of raid.spots) for (let n = 0, left = raid.left; n < 2 && raid.left === left; n++) { if (n) out.slow.push([l.label, +l.k.toFixed(2)]); const at = B.standPoint('house', l); w.to(at.x, at.z); w.run(1.5); w.hold('KeyE', l.time + 0.2); w.run(3); }
      out.left = raid.left; out.bag = raid.bag; out.sleeper = raid.sleeper;
      const money = g.stats.money;
      w.to(0, 4.6); w.run(0.5); out.hint = w.hint(); w.tap('KeyE'); w.run(1.5);
      out.outside = !g.shop.state().interior; g.police.clear(); g.wanted.clear();
      w.run(6); out.waits = g.stats.money === money;
      g.tp(w.door.x + 150, w.door.z, 0); g.wanted.clear(); w.run(7);
      out.paid = g.stats.money - money; out.count = g.progress.burglaries;
      g.setTime(0.95); g.tp(w.door.x, w.door.z, 0); w.run(0.3); out.again = w.hint();
      g.setTime(0.5); w.run(0.1); out.day = w.hint();
      return out;
    });
    console.log('Einbruch', JSON.stringify(r));
    expect(r).toMatchObject({ closed: true, inside: true, left: 0, sleeper: 'asleep', outside: true, waits: true, count: 1, again: 'Hier ist nichts mehr zu holen', day: 'E: Wohnhaus betreten' });
    expect(r.hint).toContain('verschwinden');
    expect(r.bag).toBeGreaterThan(500); expect(r.paid).toBe(r.bag);
  });

  test('Neuladen: Beute wartet weiter auf den Hehler, das Haus bleibt leer', async ({ page }) => {
    await start(page, 'house');
    const before = await page.evaluate(async () => {
      const w = window as any, g = w.__game, B = await import('/src/gameplay/burglary.ts' as any);
      w.crack(); const l = g.burglary.raid.spots[0], at = B.standPoint('house', l); w.to(at.x, at.z); w.run(1.5); w.hold('KeyE', l.time + 0.6);
      const bag = g.burglary.raid.bag; w.run(3); w.to(0, 4.6); w.run(0.5); w.tap('KeyE'); w.run(1.5);
      g.police.clear(); g.wanted.clear();
      return { bag, worth: g.burglary.goods.worth, money: g.stats.money, door: { x: w.door.x, z: w.door.z } };
    });
    expect(before.bag).toBeGreaterThan(50); expect(before.worth).toBe(before.bag);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__game?.burglary);
    const after = await page.evaluate((door) => {
      const g = (window as any).__game, run = (s: number) => { for (let i = 0; i < s * 20; i++) { g.stats.hp = 200; g.step(0.05); } };
      g.ui.start(); g.setTestMode?.(true); g.step(0.05);
      const worth = g.burglary.goods.worth;
      g.setTime(0.95); g.tp(door.x, door.z, 0); run(0.3); const hint = document.getElementById('hint')!.textContent;
      const money = g.stats.money; g.tp(door.x + 150, door.z, 0); g.police.clear(); g.wanted.clear(); run(7);
      return { worth, hint, paid: g.stats.money - money };
    }, before.door);
    expect(after).toEqual({ worth: before.bag, hint: 'Hier ist nichts mehr zu holen', paid: before.bag });
  });

  test('Juwelier: Alarmanlage nicht abgeschaltet, die Polizei kommt', async ({ page }) => {
    await start(page, 'jewelry');
    const r = await page.evaluate(() => {
      const w = window as any, g = w.__game, out: any = {};
      w.crack(); out.inside = g.burglary.inside; g.wanted.clear();
      w.run(19); out.before = g.burglary.raid.alarmed; w.run(2); out.alarm = g.burglary.raid.alarmed; out.stars = g.wanted.stars;
      w.run(16); out.hunted = g.wanted.stars;
      w.run(60); out.stays = g.wanted.stars; // drinnen klingt die Fahndung nicht ab
      const lamps = g.shop.state().interior;
      w.to(0, 4.6); w.run(0.3); w.tap('KeyE'); w.run(1.5); out.outside = lamps && !g.shop.state().interior;
      return out;
    });
    console.log('Alarm', JSON.stringify(r));
    expect(r).toEqual({ inside: true, before: false, alarm: true, stars: 0, hunted: 2, stays: 3, outside: true });
  });
});
