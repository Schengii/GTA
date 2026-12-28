import { expect, test } from '@playwright/test';

/** Bleibt der Spieler im Auto stehen, steigen die Beamten aus den Streifenwagen, gehen zum Wagen und holen ihn heraus (Festnahme). */
for (const lethal of [false, true]) test(`Stehender Spieler im Auto wird von ausgestiegenen Beamten festgenommen (schwere Tat: ${lethal})`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Welcher Beamte zuerst am Wagen ist, hängt vom Startwert ab (mal ein Fußpolizist vom Gehweg). Geprüft wird die Festnahme
  // durch eine Streifenbesatzung, deshalb der erste Startwert, bei dem eine beteiligt ist.
  let r: any;
  for (const seed of [3, 1, 4, 7, 8, 9]) {
    await page.goto(`/?seed=${seed}&norender&manual`);
    await page.waitForFunction(() => !!(window as any).__game);
    r = await page.evaluate((lethalCrime: boolean) => {
      const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
      const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
      g.ui.start(); g.ui.setTestMode(false); g.setTime(0.4); g.step(0.05);
      g.tp(55, 55, 0); step(10);
      const car = new g.VehicleCls(g.SPECS.sedan, 57.5, 55, 0); g.scene.add(car.group); g.vehicles.push(car);
      step(2); kd('KeyF', true); g.step(0.05); kd('KeyF', false); step(30);
      const out: any = { driving: g.getDriving() === car, crewMax: 0, state: '' };
      g.wanted.atLeast(lethalCrime ? 15 : 6); if (lethalCrime) g.wanted.markLethal();
      for (let i = 0; i < 2400 && g.ui.state() === 'playing'; i++) { // 120 s
        g.step(0.05);
        out.crewMax = Math.max(out.crewMax, g.police.officers.filter((o: any) => o.fromCar).length);
      }
      out.state = g.ui.state(); out.sec = 0;
      return out;
    }, lethal);
    if (r.crewMax > 0) break;
  }
  console.log('FESTNAHME-STEHT', lethal, JSON.stringify(r));
  expect(r.driving).toBe(true);
  expect(r.crewMax).toBeGreaterThan(0);
  expect(r.state).toBe('dead'); // festgenommen (oder bei Schüssen gestorben): das Menü erscheint
  const menu = await page.evaluate(() => document.querySelector('#menus')?.textContent ?? '');
  expect(menu).toContain('FESTGENOMMEN');
  expect(errors).toEqual([]);
});

/** Endet die Fahndung, gehen die ausgestiegenen Beamten zum Streifenwagen zurück, steigen ein, und erst dann fährt der Wagen weg. */
test('Beamte steigen nach der Fahndung wieder in ihren Streifenwagen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Ob eine Besatzung aussteigt, hängt am Zufallsstrom: Startwerte nacheinander, bis es so weit ist.
  const run = () => page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    g.ui.start(); g.ui.setTestMode(false); g.setTime(0.4); g.step(0.05);
    g.tp(55, 55, 0); step(10);
    const car = new g.VehicleCls(g.SPECS.sedan, 57.5, 55, 0); g.scene.add(car.group); g.vehicles.push(car);
    step(2); kd('KeyF', true); g.step(0.05); kd('KeyF', false); step(30);
    let out = 0;
    for (let i = 0; i < 1500 && out === 0; i++) { g.wanted.atLeast(6); g.step(0.05); out = g.police.officers.filter((o: any) => o.fromCar).length; }
    const cars = g.police.officers.filter((o: any) => o.fromCar).map((o: any) => o.car);
    g.wanted.clear(); // Fahndung vorbei
    let maxCarSpeed = 0, left = -1;
    for (let i = 0; i < 600; i++) { // 30 s
      g.step(0.05);
      const out = g.police.officers.filter((o: any) => o.fromCar), n = out.length;
      for (const c of cars) if (out.some((o: any) => o.car === c)) maxCarSpeed = Math.max(maxCarSpeed, Math.abs(c.speed)); // solange jemand aus diesem Wagen draußen ist, steht er; andere dürfen schon fahren
      if (n === 0 && left < 0) left = i * 0.05;
    }
    return { out, boardedAfter: left, maxCarSpeed };
  });
  let r = { out: 0, boardedAfter: -1, maxCarSpeed: 0 };
  for (const seed of [5, 1, 3, 4, 7, 8]) {
    await page.goto(`/?seed=${seed}&norender&manual`);
    await page.waitForFunction(() => !!(window as any).__game);
    r = await run();
    if (r.out > 0) break;
  }
  expect(r.out).toBeGreaterThan(0);
  expect(r.boardedAfter).toBeGreaterThan(-1); // alle sind wieder eingestiegen
  expect(r.boardedAfter).toBeLessThan(15);
  expect(r.maxCarSpeed).toBeLessThan(2);
  expect(errors).toEqual([]);
});
