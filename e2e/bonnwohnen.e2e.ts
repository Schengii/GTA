import { expect, test } from '@playwright/test';

/** Bonn: Wohnung an der Haustür kaufen, betreten, Wagen aus der Garage holen; Päckchen aufheben, beides bleibt im Spielstand. */
test('Bonn: Wohnung kaufen, betreten, ausparken und ein Päckchen finden', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); for (let k = 0; k < 600 && !(g.bonn.traffic && g.bonn.pakete); k++) await warte(50);
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, taste = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, lauf = async (n: number) => { for (let i = 0; i < n; i++) { g.step(0.05); ruhe(); if (i % 20 === 0) await warte(5); } };
    const hinweis = () => document.getElementById('hint')?.textContent ?? '', b = g.homeTest.props.bonnSuedstadt, stand = async () => { await g.bonn.arrive(b.bonn.x, b.bonn.z); g.tp(b.bonn.x + b.bonn.nx * 0.5, b.bonn.z + b.bonn.nz * 0.5); await lauf(20); };
    g.stats.money = 200_000; await stand(); const vorher = hinweis(); taste('KeyE'); const geld = 200_000 - g.stats.money, H = g.homeTest.home(), gekauft = H.properties.includes('bonnSuedstadt'); await lauf(4); const danach = hinweis();
    taste('KeyE'); for (let i = 0; i < 200 && !g.shop.state().interior; i++) { g.step(0.05); await warte(10); } const drin = g.shop.state().interior;
    H.stash.bonnSuedstadt.garage.push('sedan'); const n = g.vehicles.length, raus = g.homeTest.ausparken(), wagen = g.vehicles.at(-1), weg = Math.hypot(wagen.x - b.bonn.x, wagen.z - b.bonn.z), neu = g.vehicles.length - n;
    const P = g.bonn.pakete.liste[1]; g.shop.leave?.(); await g.bonn.arrive(P.x, P.z); g.tp(P.x + 6, P.z); await lauf(30); const gelegt = Math.abs(P.y - g.player.position.y); g.tp(P.x, P.z); await lauf(4); const banner = document.getElementById('banner')?.textContent;
    return { vorher, geld, gekauft, danach, drin, raus, weg, neu, gelegt, banner, maske: g.homeTest.pkgC() };
  });
  console.log('BONN WOHNEN', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.vorher).toContain('kaufen'); expect(r.geld).toBe(75_000); expect(r.gekauft).toBe(true); expect(r.danach).toContain('betreten'); expect(r.drin).toBeTruthy();
  expect(r.raus).toContain('vor der Tür'); expect(r.neu).toBeGreaterThanOrEqual(0); expect(r.weg).toBeLessThan(85); expect(r.gelegt).toBeLessThan(1.5); expect(r.banner).toContain('HOFGARTEN'); expect(r.maske).toBe(2);
});
