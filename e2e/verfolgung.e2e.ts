import { expect, test } from '@playwright/test';

/** Verfolgung in der Stadt: Streifen erreichen den Spieler, ohne Passanten umzufahren. Soldaten der Basis lassen sich anfahren. */
test.describe('Polizei und Militär', () => {
  test('Streifen fahren mit Rücksicht und kommen trotzdem an', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/?seed=3&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game);
    const res = await page.evaluate(() => {
      const g = (window as any).__game;
      g.ui.start(); g.step(0.05);
      const out: { reach: number; downs: number; all: number }[] = [];
      for (const [px, pz] of [[30, 62], [-90, 30], [120, -60]]) {
        g.tp(px, pz, 0); for (let i = 0; i < 20; i++) g.step(0.05);
        g.police.clear(); g.wanted.clear(); g.wanted.atLeast(16);
        const seen = new Set(g.pedestrians.peds.filter((p: any) => p.hp <= 0 || p.state === 'down'));
        let downs = 0, all = 0, reach = -1, minD = 1e9;
        for (let i = 0; i < 1200; i++) {
          g.stats.hp = 200; g.wanted.atLeast(16);
          g.step(0.05);
          for (const p of g.pedestrians.peds) if ((p.hp <= 0 || p.state === 'down') && !seen.has(p)) {
            seen.add(p); all++;
            // nur Passanten zählen, die eine Streife umgefahren hat (der übrige Zufallsverkehr weicht zwischen Rechnern ab)
            if (g.police.cops.some((c: any) => Math.hypot(c.vehicle.x - p.x, c.vehicle.z - p.z) < 6)) downs++;
          }
          for (const c of g.police.cops) minD = Math.min(minD, Math.hypot(c.vehicle.x - px, c.vehicle.z - pz));
          if (reach < 0 && minD < 25) reach = i * 0.05;
        }
        out.push({ reach, downs, all });
      }
      return out;
    });
    console.log('Verfolgung', JSON.stringify(res));
    for (const r of res) expect(r.reach).toBeGreaterThanOrEqual(0); // jede Streife kommt an
    expect(res.reduce((a, r) => a + r.downs, 0)).toBeLessThanOrEqual(3); // vorher 9; lokal 0, in der CI (andere Chrome-Version, Verkehr läuft anders) bis 3
  });

  test('Soldat in der Basis wird angefahren', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/?seed=1&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game);
    const r = await page.evaluate(async () => {
      const g = (window as any).__game;
      const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
      g.ui.start(); g.step(0.05);
      const M = await import('/src/world/military.ts' as any);
      const gate = M.BASE_GATES[0];
      g.tp(gate.x + 30, gate.z, Math.PI / 2);
      for (let i = 0; i < 100 && !g.police.officers.some((o: any) => o.soldier); i++) { g.wanted.clear(); g.stats.hp = 200; g.step(0.05); }
      const o = g.police.officers.find((q: any) => q.soldier);
      if (!o) return { soldier: false };
      let dir = 0;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        let ok = true;
        for (let d = 2; d < 26; d++) if (g.city.pushOutCircle(o.x + Math.sin(a) * d, o.z + Math.cos(a) * d, 1.3)) { ok = false; break; }
        if (ok) { dir = a; break; }
      }
      const car = new g.VehicleCls(g.SPECS.sedan, o.x + Math.sin(dir) * 25, o.z + Math.cos(dir) * 25, dir + Math.PI);
      g.scene.add(car.group); g.vehicles.push(car); car.sync();
      g.tp(car.x + Math.cos(dir) * 2.5, car.z - Math.sin(dir) * 2.5, 0); g.step(0.05);
      kd('KeyF', true); g.step(0.05); kd('KeyF', false);
      for (let i = 0; i < 60 && g.getDriving() !== car; i++) g.step(0.05);
      if (g.getDriving() !== car) return { soldier: true, inCar: false };
      kd('KeyW', true);
      for (let i = 0; i < 80 && o.state !== 'down'; i++) { car.heading = Math.atan2(o.x - car.x, o.z - car.z); g.wanted.clear(); g.stats.hp = 200; g.step(0.05); }
      kd('KeyW', false);
      return { soldier: true, inCar: true, state: o.state };
    });
    expect(r).toEqual({ soldier: true, inCar: true, state: 'down' });
  });
});
