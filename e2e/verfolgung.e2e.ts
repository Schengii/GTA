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
      g.police.onBusted.length = 0; // ohne Festnahme: sonst misst der Rest eine Verfolgung nach Spielende
      const out: { reach: number; copHits: number; hits: string[] }[] = [];
      let copHits = 0; const hits: string[] = [];
      // nur Treffer durch Polizeiwagen zählen (Unfälle des übrigen Verkehrs sind nicht Gegenstand dieses Tests)
      g.pedestrians.onHit.push((v: any) => { const cop = g.police.cops.some((c: any) => c.vehicle === v); if (cop) copHits++; hits.push(`${v.spec.name}${cop ? '(Verfolger)' : ''} v=${v.speed.toFixed(1)} dP=${Math.hypot(v.x - g.player.position.x, v.z - g.player.position.z).toFixed(0)} @${v.x.toFixed(0)},${v.z.toFixed(0)} h=${v.heading.toFixed(2)}`); });
      for (const [px, pz] of [[30, 62], [-90, 30], [120, -60]]) {
        g.tp(px, pz, 0); for (let i = 0; i < 20; i++) g.step(0.05);
        g.police.clear(); g.wanted.clear(); g.wanted.atLeast(16);
        copHits = 0; let reach = -1, minD = 1e9;
        for (let i = 0; i < 1200; i++) {
          g.stats.hp = 200; g.wanted.atLeast(16);
          g.step(0.05);
          for (const c of g.police.cops) minD = Math.min(minD, Math.hypot(c.vehicle.x - px, c.vehicle.z - pz));
          if (reach < 0 && minD < 25) reach = i * 0.05;
        }
        out.push({ reach, copHits, hits: hits.splice(0) });
      }
      return out;
    });
    console.log('Verfolgung', JSON.stringify(res));
    for (const r of res) expect(r.reach).toBeGreaterThanOrEqual(0); // jede Streife kommt an
    expect(res.reduce((a, r) => a + r.copHits, 0)).toBeLessThanOrEqual(3); // vorher 9 umgefahrene Passanten; Streifen streifen beim Rangieren selten einen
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

  test('Flucht vor 5 Sternen: schnelle gerade Fahrt hängt Hubschrauber und Streifen ab', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/?seed=2&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game);
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
      g.ui.start(); g.step(0.05); g.setTestMode?.(true);
      const car = new g.VehicleCls(g.SPECS.sport, 55, 65, 0); g.scene.add(car.group); g.vehicles.push(car); car.sync();
      g.tp(57.5, 65, 0); g.step(0.05); kd('KeyF', true); g.step(0.05); kd('KeyF', false);
      for (let i = 0; i < 60 && g.getDriving() !== car; i++) g.step(0.05);
      g.wanted.atLeast(45);
      // Wagen fährt mit 40 m/s die Straße z = 55 nach Westen (fest geführt: misst Sicht und Abkühlen, nicht das Ausweichen)
      let gx = car.x, gz = 55;
      for (let i = 0; i < 2400; i++) {
        g.stats.hp = 200; car.hp = 100;
        gx -= 40 * 0.05; car.x = gx; car.z = gz; car.heading = -Math.PI / 2; car.vx = -40; car.vz = 0; car.sync();
        const h0 = g.wanted.heat; g.step(0.05); if (g.wanted.heat > h0) g.wanted.heat = h0; // Streifen-Rammen durch die feste Führung nicht werten
        car.x = gx; car.z = gz; car.sync();
        if (g.wanted.stars === 0) return { free: i * 0.05 };
      }
      return { free: -1 };
    });
    expect(r.free).toBeGreaterThan(0); // vorher unmöglich
    expect(r.free).toBeLessThan(90);
  });

  test('Verkehr bleibt nicht an Hindernissen hängen', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/?seed=4&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game);
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      g.ui.start(); g.step(0.05);
      const still = new Map<any, number>(); const bad: string[] = [];
      for (const [px, pz] of [[250, -180], [400, 300]]) {
        g.tp(px, pz, 0);
        for (let i = 0; i < 1800; i++) {
          g.step(0.05);
          if (i % 20) continue;
          for (const a of g.traffic.ais) {
            const v = a.vehicle;
            still.set(v, Math.abs(v.speed) < 0.3 && !a.holdNow ? (still.get(v) ?? 0) + 1 : 0);
            if (still.get(v) === 30) bad.push(`${v.spec.name}@${Math.round(v.x)},${Math.round(v.z)}`);
          }
        }
      }
      return bad;
    });
    expect(r).toEqual([]); // vorher standen Wagen bis über 2 Minuten an Masten und Straßenmöbeln
  });
});
