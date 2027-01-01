import { expect, test } from '@playwright/test';

/** Gebäudebrand in Bonn: Haus mit echtem Umriss, der Spieler holt den Bewohner heraus, der Löschzug kommt auf der Straße an und löscht. */
test('Bonn: Haus brennt, Bewohner gerettet, Feuerwehr löscht', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game?.quests, null, { timeout: 90_000 });
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, w = (m: number) => new Promise((q) => setTimeout(q, m)), X = -10560, Z = -820;
    const lauf = async (n: number, halt: () => boolean = () => false) => { for (let i = 0; i < n && !halt(); i++) { g.stats.health = Math.max(g.stats.health, 60); g.step(0.05); if (i % 5 === 0) await w(1); } };
    g.ui.start(); g.step(0.05); g.setTime(0.5); await g.bonn.arrive(X, Z); g.tp(X, Z, 0); for (let k = 0; k < 400 && !(g.bonn.funk && g.buildingFire); k++) { g.step(0.05); await w(20); }
    const h = g.city.buildingNear(X, Z, 90), f = h.front, ok = g.buildingFire.startFire(h), s = g.buildingFire.sites[0], geld = g.stats.money; g.tp(f.x + f.nx * 1.2, f.z + f.nz * 1.2, 0); await lauf(10);
    const taste = (t: string) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', key: 'e' })); const hinweis = document.getElementById('hint')?.textContent ?? ''; taste('keydown'); await lauf(100, () => !!s.figur); taste('keyup');
    const raus = !!s.figur, lohn = g.stats.money - geld, stand = { x: f.x + f.nx * 12 - f.nz * 10, z: f.z + f.nz * 12 + f.nx * 10 }; g.tp(stand.x, stand.z, 0);
    let t = 0; while (s.v.burn > 0 && t < 3600) { await lauf(20); t += 20; } return { ok, ring: h.ring.length, hinweis, raus, lohn, aus: s.v.burn <= 0, sek: t / 20 };
  });
  console.log(JSON.stringify(r)); expect(r.ok).toBe(true); expect(r.ring).toBeGreaterThan(7); expect(r.hinweis).toContain('Bewohner'); expect(r.raus).toBe(true); expect(r.lohn).toBe(450); expect(r.aus).toBe(true); expect(r.sek).toBeLessThan(150);
});
