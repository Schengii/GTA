import { test, expect, type Page } from '@playwright/test';

/** Realistisches Fahrverhalten (Einstellung), Überschlag, Rückstoß, Aufsätze, Einschusslöcher und Sturzschaden. */
async function start(page: Page, settings: Record<string, unknown> = {}) {
  await page.addInitScript((s) => localStorage.setItem('gta-settings-v1', JSON.stringify(s)), settings);
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.waitForLoadState('networkidle'); // nachgeladene Teile (roadFeel, gunFx) sind da
  await page.evaluate(() => {
    const g = (window as any).__game, w = window as any;
    g.ui.start(); g.setTime(0.5); g.step(0.05);
    w.key = (c: string, d: boolean, shiftKey = false) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, shiftKey }));
    w.tap = (c: string, shiftKey = false) => { w.key(c, true, shiftKey); g.step(1 / 60); w.key(c, false, shiftKey); g.step(1 / 60); };
    w.tick = (sec: number) => { for (let t = 0; t < sec; t += 1 / 60) g.step(1 / 60); };
    w.calm = () => { g.police.clear(); g.wanted.clear(); };
    /** Setzt den Spieler in eine frische Limousine und räumt die Umgebung frei. */
    w.car = (x: number, z: number, h: number) => {
      for (const o of g.vehicles) if (o !== g.getDriving() && Math.hypot(o.x - x, o.z - z) < 90) { o.x += 900; o.sync(); }
      const c = new g.VehicleCls({ ...g.vehicles.find((o: any) => o.spec.name === 'Limousine').spec }, x, z, h);
      g.scene.add(c.group); g.vehicles.push(c);
      g.tp(x + 2, z, 0); w.tap('KeyF');
      for (let i = 0; i < 400 && g.getDriving() !== c; i++) g.step(1 / 60);
      w.calm();
      return g.getDriving() === c ? c : null;
    };
  });
}

/** Handbremskurve aus voller Fahrt: größter Schlupf und Winkel zwischen Fahrtrichtung und Front (Grad). */
const slide = (page: Page) => page.evaluate(() => {
  const w = window as any, c = w.car(55, -60, 0);
  if (!c) return null;
  w.key('KeyW', true); w.tick(2); w.key('KeyW', false);
  const v0 = c.speed;
  w.key('Space', true); w.key('KeyA', true);
  let slip = 0, drift = 0;
  for (let i = 0; i < 40; i++) {
    (window as any).__game.step(1 / 60);
    slip = Math.max(slip, c.slip);
    if (c.speed > 4) { const a = Math.atan2(c.vx, c.vz) - c.heading; drift = Math.max(drift, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 57.3); }
  }
  w.key('Space', false); w.key('KeyA', false);
  return { v0, slip, drift };
});

test('Fahrverhalten: realistisch rutscht das Heck, klassisch bleibt es beim Alten', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, { handling: 1 });
  const real = await slide(page);
  expect(real).not.toBeNull();
  expect(real!.v0).toBeGreaterThan(9);
  expect(real!.slip).toBeGreaterThan(0.4);
  expect(real!.drift).toBeGreaterThan(12);
  const other = await context.newPage();
  other.on('pageerror', (e) => errors.push(e.message));
  await start(other, { handling: 0 });
  const classic = await slide(other);
  expect(classic!.v0).toBeGreaterThan(9);
  expect(classic!.slip).toBe(0); // keine Reifenrechnung
  expect(errors).toEqual([]);
});

test('Überschlag: Wagen liegt auf dem Dach, Hinweis, Aufrichten, Aussteigen erst wenn er liegt', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, { handling: 1 });
  const r = await page.evaluate(() => {
    const g = (window as any).__game, w = window as any, c = w.car(55, 20, 0);
    if (!c) return null;
    const flip = () => { c.x = 55; c.z = 20; c.heading = 0; c.vx = -11; c.vz = 9; g.step(1 / 60); c.vx = -1; g.step(1 / 60); };
    c.vx = 0; c.vz = 0; g.step(1 / 60);
    flip(); w.tick(0.2);
    const rolling = c.rolling;
    w.tap('KeyF'); w.tick(0.3);
    const seated = g.getDriving() === c;
    w.tap('KeyF'); // Aussteigen wieder abbestellen
    w.tick(2.5);
    const flipped = c.flipped, hint = document.body.innerText.includes('Auf dem Dach');
    w.key('KeyA', true); w.tick(2.4); w.key('KeyA', false);
    const upright = !c.flipped && c.tumble === 0, still = g.getDriving() === c;
    // Zweiter Überschlag: aussteigen, wenn er auf dem Dach liegt
    c.vx = 0; c.vz = 0; g.step(1 / 60); flip(); w.tick(3);
    const again = c.flipped;
    w.tap('KeyF'); for (let i = 0; i < 300 && g.getDriving(); i++) g.step(1 / 60);
    return { rolling, seated, flipped, hint, upright, still, again, out: !g.getDriving(), hp: c.hp };
  });
  expect(r).toMatchObject({ rolling: true, seated: true, flipped: true, hint: true, upright: true, still: true, again: true, out: true });
  expect(r!.hp).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Waffen: Rückstoß, Visier und Schalldämpfer, Aufsätze aus dem Laden', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  // Aufsätze kaufen
  const buy = await page.evaluate(async () => {
    const g = (window as any).__game, w = window as any;
    g.loadout.give('rifle'); g.loadout.select('pistol'); g.stats.money = 9000;
    let sh: any = null;
    for (let x = -700; x <= 700 && !sh; x += 140) for (let z = -700; z <= 700 && !sh; z += 140) { g.tp(x, z, 0); g.step(0.05); sh = g.city.shopsNear(x, z, 200).find((s: any) => s.kind === 'gun') ?? null; }
    if (!sh) return null;
    g.shop.enter('gun', sh.x, sh.z);
    for (let i = 0; i < 100 && !g.shop.state().interior; i++) { g.step(0.05); await new Promise((r) => setTimeout(r, 20)); }
    w.key('KeyW', true); w.tick(3); w.key('KeyW', false); w.tap('KeyE'); // zum Tresen, Menü auf
    const text = document.body.innerText, before = g.stats.money;
    w.tap('Digit3', true); // Artikel 13: Schalldämpfer für die Pistole
    const silencer = g.loadout.hasMod('pistol', 'silencer'), paid = before - g.stats.money;
    w.tap('Digit6', true); // Artikel 16: andere Waffe
    const other = g.loadout.current;
    return { text: /Schalldämpfer/.test(text) && /Visier/.test(text), silencer, paid, other };
  });
  expect(buy).not.toBeNull();
  expect(buy!.text).toBe(true);
  expect(buy!.silencer).toBe(true);
  expect(buy!.paid).toBeGreaterThan(0);
  expect(buy!.other).not.toBe('pistol');
  expect(errors).toEqual([]);
});

test('Waffen: Rückstoß hebt das Ziel, Schalldämpfer bleibt ungehört, Schüsse hinterlassen Spuren', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, w = window as any, L = g.loadout;
    L.give('rifle'); g.tp(48, -10, 0); w.tick(0.3); w.calm();
    const up = () => { const m = g.camera.matrixWorld.elements; g.camera.updateMatrixWorld(); return Math.asin(-m[9]) * 57.3; };
    const burst = (sec: number) => { w.key('KeyG', true); w.tick(sec); w.key('KeyG', false); };
    L.select('rifle'); L.ammo.rifle = { mag: 30, reserve: 60 }; w.tick(0.5);
    const p0 = up(); burst(0.8); const p1 = up(), shots = 30 - L.ammo.rifle.mag;
    // Schalldämpfer: Fußgänger in 20 m Abstand hören nichts
    const heat = (mods: string[]) => {
      delete L.mods.pistol; for (const m of mods) L.addMod('pistol', m);
      L.select('pistol'); L.ammo.pistol = { mag: 12, reserve: 40 }; w.calm();
      w.tick(0.2); w.calm(); // erst unmittelbar vor dem Schuss aufstellen, hinter dem Spieler und nicht mehr am Telefon: Sonst laufen sie näher heran, geraten in die Schusslinie oder melden noch den letzten Schuss
      g.pedestrians.peds.forEach((o: any, i: number) => { const a = g.player.rotation.y + Math.PI + ((i % 9) - 4) * 0.25; g.pedestrians.dropHelp(o); o.x = 48 + Math.sin(a) * 20; o.z = -10 + Math.cos(a) * 20; });
      w.tap('KeyG'); w.tick(0.4);
      const h = g.wanted.heat + g.wanted.stars + g.wanted.pending.length; w.calm(); return h; // gemeldet oder von einem Zeugen gehört
    };
    return { p0, p1, shots, loud: heat([]), quiet: heat(['silencer']) };
  });
  expect(r.shots).toBeGreaterThan(3);
  expect(r.p1 - r.p0).toBeGreaterThan(0.8); // Blick wandert nach oben
  expect(r.loud).toBeGreaterThan(0);
  expect(r.quiet).toBe(0);
  expect(errors).toEqual([]);
});

test('Sturzschaden: Sprung und kleine Stufe harmlos, aus großer Höhe gefährlich', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, w = window as any;
    return [0, 2, 6, 12].map((h) => {
      g.tp(48, -10, 0); w.tick(0.1); g.stats.health = g.stats.maxHealth;
      if (h) g.player.position.y += h; else w.tap('Space');
      w.tick(2.2);
      return 1 - g.stats.health / g.stats.maxHealth;
    });
  });
  expect(r[0]).toBe(0);
  expect(r[1]).toBe(0);
  expect(r[2]).toBeGreaterThan(0.05);
  expect(r[2]).toBeLessThan(0.6);
  expect(r[3]).toBeGreaterThan(r[2]);
  expect(errors).toEqual([]);
});
