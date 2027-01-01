import { expect, test, type Page } from '@playwright/test';

/** Blitzer und Verkehrskontrollen in Bonn: geblitzt werden, herausgewunken werden, durchfahren, KI-Wagen in der Haltebucht. */
const los = async (page: Page) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(async () => {
    const w = window as any, g = w.__game; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); for (let k = 0; k < 900 && !g.bonn.kontrolle; k++) await new Promise((ok) => setTimeout(ok, 50)); await g.bonn.arrive(-9500, 100); g.tp(-9500, 100); g.step(0.05); g.step(0.05); g.bonn.kontrolle.recht.stoss = () => {}; // versetzte Wagen stoßen hier an andere
    w.__lauf = async (s: number) => { for (let k = 0; k < s * 20; k++) { g.setTime(0.45); g.step(0.05); g.stats.health = 200; if (k % 20 === 0) await new Promise((ok) => setTimeout(ok, 10)); } };
    /** Setzt den Spieler in einen eigenen Wagen bei (x, z). */
    w.__wagen = async (x: number, z: number, h: number) => {
      const key = (code: string, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); await g.bonn.arrive(x, z); g.tp(x, z); await w.__lauf(1);
      const car = new g.VehicleCls(g.SPECS.sedan, x + 1.6 * Math.cos(h), z - 1.6 * Math.sin(h), h); g.scene.add(car.group); g.vehicles.push(car); car.sync();
      for (let k = 0; k < 4 && g.getDriving() !== car; k++) { key('KeyF'); g.step(0.05); key('KeyF', 'keyup'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); } g.owned.push({ key: 'sedan', v: car }); g.wanted.clear(); return car;
    };
    /** Fährt den Wagen mit `v` m/s entlang der Messstelle oder Kontrolle: `r` rechts der Straßenmitte, von Meter `a` bis `b`. */
    w.__fahr = async (car: any, m: any, r: (v: number) => number, a: number, b: number, v: number) => {
      const h = Math.atan2(m.tx, m.tz); for (let s = a; s < b; s += v * 0.05) { car.x = m.x + m.tx * s - m.tz * r(s); car.z = m.z + m.tz * s + m.tx * r(s); car.heading = h; car.vx = m.tx * v; car.vz = m.tz * v; g.setTime(0.45); g.step(0.05); } car.vx = car.vz = 0;
    };
  });
  return errors;
};

test('Bonn: Blitzer löst bei zu hohem Tempo aus und kostet Geld, bei erlaubtem Tempo nicht', async ({ page }) => {
  test.setTimeout(120_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const w = window as any, g = w.__game, B = g.bonn.kontrolle.blitzer, m = B.stellen.find((q: any) => q.name === 'Mainzer Straße'), car = await w.__wagen(m.x - m.tx * 60, m.z - m.tz * 60, m.heading); g.stats.money = 5000;
    for (let k = 0; k < 20 && !B.stehend.some((s: any) => s.m === m); k++) await w.__lauf(0.5); const n0 = B.fotos; await w.__fahr(car, m, () => m.rand / 2, -30, 12, 13); const brav = 5000 - g.stats.money; await w.__lauf(1); await w.__fahr(car, m, () => m.rand / 2, -40, 14, 22); return { steht: B.stehend.length, brav, fotos: B.fotos - n0, geld: 5000 - g.stats.money, text: document.getElementById('banner')!.textContent, stars: g.wanted.stars };
  });
  expect(r.steht).toBeGreaterThan(0); expect(r.brav).toBe(0); expect(r.fotos).toBeGreaterThanOrEqual(1); expect(r.geld).toBe(180); expect(r.text).toContain('GEBLITZT'); expect(r.stars).toBe(0); expect(errors).toEqual([]);
});

test('Bonn: Verkehrskontrolle prüft den Spieler, ein KI-Wagen hält in der Bucht, Durchfahren löst die Fahndung aus', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const w = window as any, g = w.__game, K = g.bonn.kontrolle.stellen; await g.bonn.arrive(-9500, 100); g.tp(-9500, 100); await w.__lauf(3); const lage = () => ({ px: g.player.position.x, pz: g.player.position.z, fahrzeuge: g.vehicles });
    let k: any = null; for (let i = 0; i < 200 && !k; i++) { k = K.suche(lage(), 10, 230); if (k && k.name !== 'Adenauerallee') k = null; } g.tp(k.x - k.tz * (k.rand + 4), k.z + k.tx * (k.rand + 4)); await w.__lauf(2); const b = K.baue(k, g.vehicles); await w.__lauf(0.3); b.schreck(k.x + 30, k.z, 60); b.schreck(b.leute.posten.x, b.leute.posten.z, 18); const bleibt = !b.aus && !!b.leute; // weder ein fremder Überfall in der Nähe noch ein Blechschaden daneben löst die Kontrolle nicht auf
    for (let i = 0; i < 170 && !b.fertig; i++) await w.__lauf(1); const ki = b.fertig; for (let i = 0; i < 40 && b.phase !== 'frei'; i++) await w.__lauf(0.5);
    const rechts = (v: number) => (v < -26 ? 1.5 : v > -10 ? k.haltR : 1.5 + ((k.haltR - 1.5) * (v + 26)) / 16); K.rnd = b.rnd = () => 0.1; b.pause = 1e9; const start = { x: k.x - k.tx * 80 - k.tz * 1.5, z: k.z - k.tz * 80 + k.tx * 1.5 }, car = await w.__wagen(start.x, start.z, k.heading); g.stats.money = 1000;
    await w.__fahr(car, k, rechts, -70, 1, 9); const gemeint = b.spieler === car; const soll = b.fertig + 1; const taten = new Set<string>(); for (let i = 0; i < 80 && b.fertig < soll; i++) { await w.__lauf(0.5); taten.add(b.leute.prueft.tat); } const geprueft = b.fertig === soll, stars1 = g.wanted.stars, geld = 1000 - g.stats.money;
    for (let i = 0; i < 40 && b.phase !== 'frei'; i++) await w.__lauf(0.5); b.gefragt = new WeakSet(); await w.__fahr(car, k, () => -1.6 + Math.min(1.6, k.r0), -70, 25, 11); const stars2 = g.wanted.stars; if (!b.aus) b.schreck(b.leute.kelle.x, b.leute.kelle.z, 50); const echte = g.police.officers.length; return { bleibt, ki, gemeint, geprueft, taten: [...taten], stars1, geld, stars2, aus: b.aus, echte };
  });
  expect(r.bleibt).toBe(true); expect(r.ki).toBeGreaterThanOrEqual(1); expect(r.gemeint).toBe(true); expect(r.geprueft).toBe(true); expect(r.taten).toEqual(expect.arrayContaining(['ansprechen', 'reichen', 'pruefen', 'pusten'])); expect(r.stars1).toBe(0); expect(r.geld).toBe(0); expect(r.stars2).toBeGreaterThan(0); expect(r.aus).toBe(true); expect(r.echte).toBeGreaterThanOrEqual(3); expect(errors).toEqual([]);
});
