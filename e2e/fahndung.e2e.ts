import { expect, test, type Page } from '@playwright/test';

/** Fahndung nach dem Wagen (`gameplay/plateWatch.ts`): notiertes Kennzeichen, Wiedererkennen, Umlackieren, ungesehener Wagenwechsel, Reifenspuren. */
test.describe('Fahndung nach dem Kennzeichen', () => {
  const start = async (page: Page) => {
    await page.goto('/?seed=5&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game?.plates);
    await page.evaluate(() => {
      const g = (window as any).__game, w = window as any;
      g.ui.start(); g.step(0.05); g.setTestMode?.(true);
      w.run = (n: number, still?: any) => { for (let i = 0; i < n; i++) { g.stats.hp = 200; if (still) { still.vx = still.vz = 0; } g.step(0.05); } };
      w.quiet = () => { g.police.clear(); g.wanted.clear(); };
      w.board = (spec: any, x: number, z: number) => {
        const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
        const car = new g.VehicleCls(spec, x, z, 0); g.scene.add(car.group); g.vehicles.push(car); car.sync();
        g.tp(x + 2.5, z, 0); g.step(0.05); kd('KeyF', true); g.step(0.05); kd('KeyF', false);
        for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
        return car;
      };
      // Streife mit freier Sicht im Abstand d
      w.patrol = (car: any, d: number) => {
        for (let a = 0; a < 6.28; a += 0.2) { const x = car.x + Math.sin(a) * d, z = car.z + Math.cos(a) * d; if (g.police.copLos(x, z, car.x, car.z)) { const c = g.police.makeCopCar(x, z, a + Math.PI); g.police.cops.push(c); return c.vehicle; } }
        return null;
      };
      w.watchText = () => document.getElementById('watch')!.textContent;
    });
  };

  test('Beamte notieren das Kennzeichen und erkennen den Wagen später wieder; umlackiert sucht ihn keiner', async ({ page }) => {
    await start(page);
    const r = await page.evaluate(() => {
      const w = window as any, g = w.__game, out: any = {};
      const car = w.board(g.SPECS.sport, 55, 65); w.quiet();
      out.inCar = g.getDriving() === car;
      w.patrol(car, 14);
      out.who = g.wanted.offense(4, { x: car.x, z: car.z, min: 8 });
      w.run(2); out.level = g.plates.level(car);
      w.quiet(); w.run(4); out.text = /gesucht$/.test(w.watchText()); out.calm = g.wanted.stars;
      const p = w.patrol(car, 14); let t = 0; for (; t < 200 && !g.wanted.stars; t++) w.run(1, p);
      out.found = g.wanted.stars; out.after = t * 0.05;
      w.quiet(); car.replate(); w.run(4); out.fresh = g.plates.level(car); out.none = w.watchText();
      const q = w.patrol(car, 14); w.run(120, q); out.still = g.wanted.stars;
      return out;
    });
    console.log('Kennzeichen', JSON.stringify(r));
    expect(r).toMatchObject({ inCar: true, who: 'police', level: 2, text: true, calm: 0, found: 3, fresh: 0, none: '', still: 0 });
    expect(r.after).toBeGreaterThan(1.5); // nicht sofort, der Beamte muss hinsehen
    expect(r.after).toBeLessThan(6);
  });

  test('Ungesehen umgestiegen: Streifen erkennen den Spieler nur noch aus der Nähe', async ({ page }) => {
    await start(page);
    const r = await page.evaluate(() => {
      const w = window as any, g = w.__game, out: any = {};
      const a = w.board(g.SPECS.sport, 55, 65); w.quiet();
      g.wanted.atLeast(9); w.run(2); g.police.clear();
      const b = w.board(g.SPECS.sedan, 55, 85);
      out.switched = g.getDriving() === b && a !== b;
      for (let i = 0; i < 100 && !g.plates.cover.on; i++) { g.police.clear(); g.wanted.atLeast(9); w.run(1); }
      out.cover = g.plates.cover.on; out.text = w.watchText();
      g.police.clear(); w.patrol(b, 38); out.far = g.police.seesPlayer(b.x, b.z);
      g.police.clear(); w.patrol(b, 9); out.near = g.police.seesPlayer(b.x, b.z); w.run(1); out.blown = !g.plates.cover.on;
      return out;
    });
    console.log('Umsteigen', JSON.stringify(r));
    expect(r).toEqual({ switched: true, cover: true, text: 'Unerkannt unterwegs', far: false, near: true, blown: true });
  });

  test('Das FBI findet Reifenspuren am Tatort und schreibt den Wagen aus', async ({ page }) => {
    await start(page);
    const r = await page.evaluate(() => {
      const w = window as any, g = w.__game;
      const car = w.board(g.SPECS.sport, 55, 65); w.quiet(); w.run(10);
      const before = g.plates.level(car), x = car.x, z = car.z;
      g.plates.evidence(x + 400, z); const other = g.plates.level(car); // anderer Tatort: keine Spur
      g.plates.evidence(x + 5, z);
      return { before, other, after: g.plates.level(car) };
    });
    expect(r).toEqual({ before: 0, other: 0, after: 2 });
  });
});
