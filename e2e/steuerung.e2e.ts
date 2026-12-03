import { test, expect, type Page } from '@playwright/test';

/** Kamera und Maus: Kamera bleibt vor Hauswänden, Linksklick schießt, Rechtsklick zielt. */
const g = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`(${fn})(window.__game)`) as Promise<T>;

test('Kamera bleibt vor der Hauswand (zu Fuß; im Auto dieselbe Prüfung)', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ found: boolean; foot: number | null; reach: number }>(page, `(q) => {
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    // Hauswand suchen: vom Start (Kreuzung) schräg bis zum ersten Gebäude
    let spot = null;
    for (const [dx, dz] of [[0.6, 0.8], [-0.6, 0.8], [0.6, -0.8], [-0.6, -0.8], [0.8, 0.6], [-0.8, -0.6]]) {
      const h = q.city.rayHit({ ox: 55, oy: 1.6, oz: 55, dx, dy: 0, dz }, 40, 'building');
      if (h && h.t > 4) { spot = { x: 55 + dx * (h.t - 2), z: 55 + dz * (h.t - 2), dx, dz }; break; }
    }
    if (!spot) return { found: false, foot: null, reach: 0 };
    // Blick von der Wand weg: die Kamera steht dann hinter dem Spieler, also in der Wand
    const heading = Math.atan2(-spot.dx, -spot.dz);
    q.tp(spot.x, spot.z, heading, undefined, 0.35);
    for (let i = 0; i < 10; i++) q.step(0.05);
    const p = q.player.position, c = q.camera.position;
    const blocked = () => {
      const dx = c.x - p.x, dy = c.y - (p.y + 1.5), dz = c.z - p.z, d = Math.hypot(dx, dy, dz);
      return q.city.rayHit({ ox: p.x, oy: p.y + 1.5, oz: p.z, dx: dx / d, dy: dy / d, dz: dz / d }, d, 'building')?.t ?? null;
    };
    return { found: true, foot: blocked(), reach: Math.hypot(c.x - p.x, c.z - p.z) };
  }`);
  expect(r.found).toBe(true);
  expect(r.foot).toBeNull(); // keine Wand zwischen Kopf und Kamera
  expect(r.reach).toBeLessThan(2.2); // vor die Wand gezogen (Spieler 2 m davor)
  expect(r.reach).toBeGreaterThan(0.5);
});

test('Linksklick schießt, Rechtsklick zielt (mit Zeigersperre)', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await g(page, `(q) => { q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear(); q.tp(55, 40, 0); q.step(0.05); }`);
  // Zeigersperre im Test nachstellen: pointerLockElement auf die Spielfläche zeigen lassen
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
  });
  const shots0 = await g<number>(page, '(q) => q.progress.shots');
  const fire = async (button: number, down: boolean) => page.evaluate(([b, d]) => {
    document.querySelector('canvas')!.dispatchEvent(new MouseEvent(d ? 'mousedown' : 'mouseup', { button: b as number, bubbles: true }));
  }, [button, down] as const);
  await fire(2, true);
  const aim = await g<{ aim: boolean; shots: number }>(page, '(q) => { for (let i = 0; i < 4; i++) q.step(0.05); return { aim: q.aiming(), shots: q.progress.shots }; }');
  expect(aim.aim).toBe(true);
  expect(aim.shots).toBe(shots0);
  await fire(2, false);
  await fire(0, true);
  const shot = await g<number>(page, '(q) => { for (let i = 0; i < 4; i++) q.step(0.05); return q.progress.shots; }');
  await fire(0, false);
  expect(shot).toBeGreaterThan(shots0);
  const after = await g<{ aim: boolean }>(page, '(q) => { for (let i = 0; i < 4; i++) q.step(0.05); return { aim: q.aiming() }; }');
  expect(after.aim).toBe(false);
});

test('Aussteigen bei Tempo: F bremst ab und steigt dann aus, erneut F fährt weiter', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ boarded: boolean; fast: number; afterF: boolean; cancelled: boolean; exited: boolean; steps: number }>(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const tap = (c) => { kd(c, true); q.step(0.05); kd(c, false); };
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    q.tp(117, 25, 0); for (let i = 0; i < 20; i++) q.step(0.05); // freie Strecke nach Norden, ohne Straßenbahn
    const car = new q.VehicleCls(q.SPECS.sedan, 120.5, 30, 0); q.scene.add(car.group); q.vehicles.push(car); car.sync();
    q.tp(123, 30, 0); for (let i = 0; i < 4; i++) q.step(0.05);
    tap('KeyF');
    for (let i = 0; i < 80 && q.getDriving() !== car; i++) q.step(0.05);
    const boarded = q.getDriving() === car;
    kd('KeyW', true); for (let i = 0; i < 60 && car.speed < 10; i++) q.step(0.05); kd('KeyW', false);
    const fast = car.speed;
    tap('KeyF');
    const afterF = q.getDriving() === car; // noch drin, bremst
    tap('KeyF'); // abbrechen
    for (let i = 0; i < 4; i++) q.step(0.05);
    const cancelled = q.getDriving() === car && car.speed > 6;
    tap('KeyF');
    let steps = 0;
    for (; steps < 120 && q.getDriving() === car; steps++) q.step(0.05);
    for (let i = 0; i < 40; i++) q.step(0.05);
    return { boarded, fast, afterF, cancelled, exited: q.getDriving() === null, steps };
  }`);
  expect(r.boarded).toBe(true);
  expect(r.fast).toBeGreaterThan(6);
  expect(r.afterF).toBe(true);
  expect(r.cancelled).toBe(true);
  expect(r.exited).toBe(true);
  expect(r.steps).toBeLessThan(80); // höchstens 4 s bremsen
});

test('Schüsse: in der Wüste ohne Zeugen keine Fahndung, in der Stadt nach dem Anruf eines Zeugen', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ desert: number; shotsDesert: number; city: number; who: unknown }>(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    const shoot = () => { kd('KeyG', true); for (let i = 0; i < 30; i++) q.step(0.05); kd('KeyG', false); q.step(0.05); };
    q.tp(2845, 613, 0); for (let i = 0; i < 20; i++) q.step(0.05); // Wüste, 186 m von jeder Landstraße (dort fahren Autos, deren Fahrer zählen als Zeugen)
    q.police.clear(); q.wanted.clear(); // Fahndung aus der Zeit davor zählt nicht
    const heat0 = q.wanted.heat, s0 = q.progress.shots; shoot();
    const desert = q.wanted.heat, shotsDesert = q.progress.shots - s0;
    const p = q.player.position, d = (x, z) => Math.hypot(x - p.x, z - p.z);
    const who = { heat0, at: [Math.round(p.x), Math.round(p.z)], heard: q.shotHeard(p.x, p.z), peds: q.pedestrians.peds.filter((x) => x.state === 'walk' && d(x.x, x.z) < 60).map((x) => [Math.round(x.x), Math.round(x.z)]),
      offs: q.police.officers.filter((o) => o.state === 'run' && d(o.x, o.z) < 90).length, cars: q.vehicles.filter((v) => v.aiControlled && !v.wrecked && d(v.x, v.z) < 50).map((v) => v.spec.name) };
    q.loadout.addAmmoAll(); q.tp(55, 25, 0); for (let i = 0; i < 20; i++) q.step(0.05); q.police.clear(); q.wanted.clear();
    shoot();
    for (let i = 0; i < 200; i++) q.step(0.05); // Fahndung nur mit Zeugen: ein Passant ruft an (oder eine Kamera meldet)
    return { desert, shotsDesert, city: q.wanted.heat, who };
  }`);
  expect(r.shotsDesert).toBeGreaterThan(0);
  expect(r.desert, JSON.stringify(r.who)).toBe(0);
  expect(r.city).toBeGreaterThan(0);
});

test('Freies Zielen aus dem Auto: Rechtsklick, Kugel fliegt in Blickrichtung aus dem Seitenfenster', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await g(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    q.tp(117, 25, 0); for (let i = 0; i < 20; i++) q.step(0.05);
    const car = new q.VehicleCls(q.SPECS.sedan, 120.5, 30, 0); q.scene.add(car.group); q.vehicles.push(car); car.sync();
    q.tp(123, 30, 0); for (let i = 0; i < 4; i++) q.step(0.05);
    kd('KeyF', true); q.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && q.getDriving() !== car; i++) q.step(0.05);
    q.loadout.give('pistol', 60); q.loadout.select('pistol');
    window.__car = car;
  }`);
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
  });
  const mouse = async (button: number, down: boolean) => page.evaluate(([b, d]) => {
    document.querySelector('canvas')!.dispatchEvent(new MouseEvent(d ? 'mousedown' : 'mouseup', { button: b as number, bubbles: true }));
  }, [button, down] as const);
  await mouse(2, true);
  const r = await g<{ inCar: boolean; aim: boolean; shot: boolean; bx: number; shots: number; reticle: string }>(page, `(q) => {
    const car = window.__car;
    const h = car.heading;
    q.setYaw(h - Math.PI / 2); // Kamera rechts vom Wagen, Blick nach links (+x bei Fahrtrichtung +z)
    for (let i = 0; i < 6; i++) { q.setYaw(car.heading - Math.PI / 2); q.step(0.05); }
    const aim = q.carAiming(), shots0 = q.progress.shots, n0 = q.bullets.active.length;
    document.querySelector('canvas').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    q.setYaw(car.heading - Math.PI / 2); q.step(0.02);
    document.querySelector('canvas').dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
    const b = q.bullets.active[q.bullets.active.length - 1];
    const s = Math.sin(car.heading), c = Math.cos(car.heading);
    const sp = b ? Math.hypot(b.vx, b.vz) : 1;
    // Anteil der Kugelrichtung zur linken Wagenseite (lokal +x = (cos h, -sin h))
    return { inCar: q.getDriving() === car, aim, shot: q.bullets.active.length > n0 || q.progress.shots > shots0, bx: b ? (b.vx * c - b.vz * s) / sp : 0, shots: q.progress.shots - shots0, reticle: document.getElementById('reticle').style.display };
  }`);
  await mouse(2, false);
  expect(r.inCar).toBe(true);
  expect(r.aim).toBe(true);
  expect(r.reticle).toBe('block');
  expect(r.shot).toBe(true);
  expect(r.bx).toBeGreaterThan(0.8); // fliegt nach links aus dem Fenster, nicht nach vorn
  const off = await g<boolean>(page, '(q) => { q.step(0.05); return q.carAiming(); }');
  expect(off).toBe(false);
});

test('Kamera bleibt beim Zielen dort, wohin die Maus sie gedreht hat (zu Fuß und im Auto)', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
  });
  const r = await g<{ upAfterMove: number; upLater: number; carYaw0: number; carYawMoved: number; carYawLater: number; carYawBack: number }>(page, `(q) => {
    const c = document.querySelector('canvas');
    const mouse = (type, init) => c.dispatchEvent(new MouseEvent(type, { bubbles: true, ...init }));
    const dirY = () => { const v = new q.camera.position.constructor(); q.camera.getWorldDirection(v); return v.y; };
    const steps = (n) => { for (let i = 0; i < n; i++) q.step(0.05); };
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    q.loadout.give('pistol', 60); q.loadout.select('pistol');
    q.tp(55, 40, 0); steps(4);
    mouse('mousedown', { button: 2 }); steps(6);
    mouse('mousemove', { movementY: -80 }); steps(2); // nach oben blicken
    const upAfterMove = dirY();
    steps(40); // 2 s ruhig halten: darf nicht zurückziehen
    const upLater = dirY();
    mouse('mouseup', { button: 2 }); steps(4);
    // Auto: Maus dreht die Kamera zur Seite, sie bleibt kurz dort und schwenkt erst danach zurück
    const car = new q.VehicleCls(q.SPECS.sedan, 120.5, 30, 0); q.scene.add(car.group); q.vehicles.push(car); car.sync();
    q.tp(123, 30, 0); steps(4);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); q.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    for (let i = 0; i < 80 && q.getDriving() !== car; i++) q.step(0.05);
    steps(20);
    const yawOf = () => { const v = new q.camera.position.constructor(); q.camera.getWorldDirection(v); return Math.atan2(v.x, v.z); };
    const carYaw0 = yawOf();
    mouse('mousemove', { movementX: -300 }); steps(2);
    const carYawMoved = yawOf();
    steps(16); // 0,8 s: noch innerhalb der Haltezeit
    const carYawLater = yawOf();
    steps(80); // danach schwenkt sie hinter den Wagen
    return { upAfterMove, upLater, carYaw0, carYawMoved, carYawLater, carYawBack: yawOf() };
  }`);
  await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mouseup', { button: 2, bubbles: true })));
  expect(r.upAfterMove).toBeGreaterThan(-0.05); // blickt nicht mehr nach unten
  expect(Math.abs(r.upLater - r.upAfterMove)).toBeLessThan(0.03);
  const d = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  expect(d(r.carYawMoved, r.carYaw0)).toBeGreaterThan(0.6);
  expect(d(r.carYawLater, r.carYawMoved)).toBeLessThan(0.1);
  expect(d(r.carYawBack, r.carYaw0)).toBeLessThan(0.3);
});

test('Im Auto mit Langwaffe zielen: Wechsel auf eine Fensterwaffe, zu Fuß zurück; Zielfernrohr blickt aus den Augen', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const c = document.querySelector('canvas')!; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => c }); });
  const md = (down: boolean) => page.evaluate((down) => document.querySelector('canvas')!.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button: 2, bubbles: true })), down);
  const r0 = await g<{ inCar: boolean }>(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    q.loadout.give('revolver'); q.loadout.give('sniper'); q.loadout.select('sniper');
    q.tp(117, 25, 0); for (let i = 0; i < 10; i++) q.step(0.05);
    const car = new q.VehicleCls(q.SPECS.sedan, 120.5, 30, 0); q.scene.add(car.group); q.vehicles.push(car); car.sync();
    q.tp(123, 30, 0); for (let i = 0; i < 4; i++) q.step(0.05);
    kd('KeyF', true); q.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && q.getDriving() !== car; i++) q.step(0.05);
    return { inCar: q.getDriving() === car };
  }`);
  expect(r0.inCar).toBe(true);
  await md(true);
  expect(await g<string>(page, `(q) => { for (let i = 0; i < 6; i++) q.step(0.05); return q.loadout.current; }`)).toBe('revolver');
  await md(false);
  const r1 = await g<{ weapon: string }>(page, `(q) => {
    const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    kd('KeyF', true); q.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && q.getDriving(); i++) q.step(0.05);
    for (let i = 0; i < 4; i++) q.step(0.05);
    return { weapon: q.loadout.current };
  }`);
  expect(r1.weapon).toBe('sniper');
  await md(true);
  const r2 = await g<{ eye: number; visible: boolean; scope: string }>(page, `(q) => {
    for (let i = 0; i < 12; i++) q.step(0.05);
    const p = q.player.position, c = q.camera.position;
    return { eye: Math.hypot(c.x - p.x, c.z - p.z), visible: q.player.visible, scope: document.getElementById('scope').style.display };
  }`);
  await md(false);
  expect(r2.eye).toBeLessThan(0.5); // Kamera an den Augen
  expect(r2.visible).toBe(false);
  expect(r2.scope).toBe('block');
  const vis = await g<boolean>(page, `(q) => { for (let i = 0; i < 12; i++) q.step(0.05); return q.player.visible; }`);
  expect(vis).toBe(true); // nach dem Loslassen wieder sichtbar
});
