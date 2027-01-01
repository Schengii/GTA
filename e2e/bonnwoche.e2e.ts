import { expect, test } from '@playwright/test';

/** Wochentage und Radfahrer in Bonn: samstags schließt der Markt früher, sonntags fehlt er; Radfahrer fahren mit, man kann ein Rad nehmen und losfahren. */
test('Bonn: Markt nach Wochentag, Radfahrer im Verkehr und selbst fahren', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const woche = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), markt = () => g.bonn.alltag?.staende(-9956, -437, 60).length ?? 0; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); g.setTime(0.45); await g.bonn.arrive(-9935, -420); g.tp(-9935, -420);
    for (let i = 0; i < 1200 && !markt(); i++) { g.step(0.05); await warte(20); } const tag = async (t: number, zeit: number) => { g.kalender.tag = t; for (let i = 0; i < 240; i++) { g.setTime(zeit); g.step(0.05); g.stats.health = 200; if (i % 20 === 0) await warte(2); } return markt(); };
    const mi = await tag(2, 0.74), sa = await tag(5, 0.74), saFrueh = await tag(5, 0.45), so = await tag(6, 0.45), uhr = document.getElementById('clock')!.textContent; g.setTime(0.9999); g.step(0.1); return { mi, sa, saFrueh, so, uhr, danach: g.kalender.tag };
  });
  const rad = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), x = -8560, z = -850, kd = (code: string, art = 'keydown') => window.dispatchEvent(new KeyboardEvent(art, { code })); g.kalender.tag = 1; g.setTime(0.5); await g.bonn.arrive(x, z); g.tp(x, z);
    const L = () => g.bonn.traffic?.raeder?.liste ?? []; let meist = 0, weg = 0, zeit = 0; const da = new Map<unknown, [number, number]>();
    for (let i = 0; i < 1600; i++) { g.setTime(0.5); g.step(0.05); g.stats.health = 200; if (i % 20 === 0) await warte(2); meist = Math.max(meist, L().length); for (const d of L()) { const o = da.get(d); if (o) { weg += Math.hypot(d.vehicle.x - o[0], d.vehicle.z - o[1]); zeit += 0.05; } da.set(d, [d.vehicle.x, d.vehicle.z]); } }
    const v = L()[0].vehicle, still = () => { v.vx = v.vz = 0; }; for (let k = 0; k < 6 && g.getDriving() !== v; k++) { still(); g.tp(v.x + Math.cos(v.heading) * 1.2, v.z - Math.sin(v.heading) * 1.2); g.step(0.05); still(); kd('KeyF'); g.step(0.05); kd('KeyF', 'keyup'); for (let i = 0; i < 80 && g.getDriving() !== v; i++) { still(); g.step(0.05); } }
    const faehrt = g.getDriving() === v, sprit = v.fuel; g.wanted.clear(); g.police.clear(); kd('KeyW'); let top = 0; for (let i = 0; i < 160; i++) { g.step(0.05); g.wanted.clear(); top = Math.max(top, v.speed); } kd('KeyW', 'keyup');
    return { meist, kmh: (weg / zeit) * 3.6, faehrt, top, sprit: v.fuel === sprit, hp: v.hp, heil: !v.wrecked };
  });
  console.log('BONN WOCHE', JSON.stringify({ woche, rad })); expect(errors).toEqual([]);
  expect(woche.mi).toBeGreaterThan(15); expect(woche.sa).toBeLessThan(5); expect(woche.saFrueh).toBeGreaterThan(15); expect(woche.so).toBe(0); expect(woche.uhr).toContain('So'); expect(woche.danach).toBe(0);
  expect(rad.meist).toBeGreaterThan(3); expect(rad.kmh).toBeGreaterThan(9); expect(rad.kmh).toBeLessThan(26); expect(rad.faehrt).toBe(true); expect(rad.top).toBeGreaterThan(4); expect(rad.top).toBeLessThan(13); expect(rad.sprit).toBe(true); expect(rad.heil).toBe(true);
});
