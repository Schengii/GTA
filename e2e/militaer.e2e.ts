import { test, expect } from '@playwright/test';

/**
 * Militärausrüstung: im Kommando Leichtes MG, Militärjeep, Radpanzer, Kampfhubschrauber und Militärjet kaufen
 * (Artikel 11 mit Umschalt + Ziffer); Taste 0 wählt das MG. Der Waffenladen (Artikel 11 und 12) ist per Unit-Test abgedeckt.
 */
test('Kommando und Waffenladen: neue Waffen, Fahrzeuge und Maschinen kaufen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, out: any = {};
    const kd = (c: string, d: boolean, shift = false) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, shiftKey: shift }));
    const tap = (c: string, shift = false) => { kd(c, true, shift); g.step(0.05); kd(c, false, shift); g.step(0.05); };
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const door = { x: 3145.2, z: 112 };
    g.tp(door.x - 3, door.z, Math.PI / 2); for (let i = 0; i < 40; i++) g.step(0.05);
    g.stats.money = 1_000_000; g.progress.xp = 1e6; // hohes Level: genug Platz im Fuhrpark
    g.shop.enter('military', door.x, door.z); g.step(0.05);
    for (let i = 0; i < 60; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    tap('KeyE'); out.menu = g.shop.state().menu;
    const m0 = g.stats.money;
    tap('Digit7'); out.lmg = g.loadout.owned.has('lmg'); // Artikel 7: Leichtes MG
    const before = g.owned.length;
    tap('Digit8'); tap('Digit9'); // Jeep, Radpanzer
    out.vehicles = g.owned.map((o: any) => o.key).slice(before);
    const f0 = g.fleet.length;
    tap('Digit0'); // Artikel 10: Kampfhubschrauber
    tap('Digit1', true); // Artikel 11 (Umschalt + 1): Militärjet
    out.fleet = g.fleet.map((f: any) => f.kind).slice(f0);
    out.spent = m0 - g.stats.money;
    tap('KeyE'); g.shop.leave(); for (let i = 0; i < 20; i++) g.step(0.05);
    // Taste 0 wählt das zehnte Gewehr im Waffenmenü
    g.loadout.select('pistol'); tap('Digit0'); out.current = g.loadout.current;
    return out;
  });
  console.log('Militär:', JSON.stringify(r));
  expect(r.menu).toBe('military');
  expect(r.lmg).toBe(true);
  expect(r.vehicles).toEqual(['jeep', 'apc']);
  expect(r.fleet).toEqual(['mheli', 'mjet']);
  // Preise gelten mit dem Preisfaktor des Levels (bei hohem Level etwas günstiger)
  expect(r.spent).toBeGreaterThan(300_000);
  expect(r.spent).toBeLessThanOrEqual(5200 + 14000 + 48000 + 140000 + 230000);
  expect(r.current).toBe('lmg');
  expect(errors).toEqual([]);
});
