import { test, expect } from '@playwright/test';

/**
 * Schilder und Leitkegel umfahren: Der Spieler fährt von der Fahrbahn quer auf ein Schild bzw. einen Baustellenkegel zu.
 * Das Teil fällt um (Collider erlischt, Trümmer), der Wagen fährt hindurch und verliert kaum Tempo.
 */
test('Schilder und Leitkegel lassen sich umfahren', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05);
    g.police.clear(); g.wanted.clear();
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    const kd = (code: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code }));
    g.tp(55, 55, 0); step(20);
    /** Fährt in z-Richtung (dir ±1) aus 14 m auf das Teil zu; liefert Tempo davor und danach. */
    const ram = (o: any, dir: number) => {
      const x = o.x, z0 = o.z - dir * 14;
      for (const v of [...g.vehicles]) if (Math.abs(v.x - x) < 6 && Math.abs(v.z - o.z) < 20) { g.scene.remove(v.group); g.vehicles.splice(g.vehicles.indexOf(v), 1); }
      if (g.getDriving()) { kd('KeyF', true); g.step(0.05); kd('KeyF', false); step(40); }
      const car = new g.VehicleCls(g.SPECS.sedan, x, z0, dir > 0 ? 0 : Math.PI); g.scene.add(car.group); g.vehicles.push(car); car.sync();
      g.tp(x + 2.2, z0, 0); step(4);
      for (let k = 0; k < 3 && g.getDriving() !== car; k++) { kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
      if (g.getDriving() !== car) return { boarded: false };
      o = g.city.collidersNear(o.x, o.z, 0.3).find((q: any) => q.soft === o.soft) ?? o; // nach dem Versetzen kann der Chunk neu gebaut sein: aktuelles Objekt nehmen
      car.x = x; car.z = z0; car.heading = dir > 0 ? 0 : Math.PI; car.vx = 0; car.vz = dir * 14; car.sync();
      const pieces0 = g.debris.pieces.length, poles0 = g.debris.poles.length;
      kd('KeyW', true);
      let before = 0, after = 0, hitAt = -1;
      for (let i = 0; i < 40; i++) {
        const v = Math.hypot(car.vx, car.vz);
        g.step(0.05);
        if (hitAt < 0 && o.r < 0) { hitAt = i; before = v; after = Math.hypot(car.vx, car.vz); }
        if (hitAt >= 0) break;
      }
      kd('KeyW', false);
      return { boarded: true, gone: o.r < 0, before, after, debris: g.debris.pieces.length - pieces0 + g.debris.poles.length - poles0 };
    };
    // Schild bzw. Kegel, vor dem 14 m Fahrbahn frei von anderen Hindernissen liegen
    const all = g.city.collidersNear(55, 55, 400);
    const free = (o: any, dir: number) => !all.some((q: any) => q !== o && q.r > 0 && Math.abs(q.x - o.x) < 1.6 && (q.z - o.z) * dir < 0.5 && (q.z - o.z) * dir > -15)
      && [4, 6, 8, 10, 12, 14].every((k) => !g.city.pushOutCircle(o.x, o.z - dir * k, 1.1, 0)); // auch keine Hausecke
    const pick = (kind: string) => {
      for (const o of all) if (o.soft === kind && o.r > 0) for (const dir of [1, -1]) if (free(o, dir)) return { o, dir };
      return null;
    };
    const sign = pick('sign'), cone = pick('cone');
    return { sign: sign && ram(sign.o, sign.dir), cone: cone && ram(cone.o, cone.dir), kinds: [sign?.o.plate, cone?.o.soft] };
  });
  const sign = r.sign!, cone = r.cone;
  expect(sign, 'kein freies Schild gefunden').toBeTruthy();
  expect(sign.boarded).toBe(true);
  expect(sign.gone).toBe(true);
  expect(sign.debris).toBeGreaterThan(0);
  expect(sign.after).toBeGreaterThan((sign.before ?? 0) * 0.85);
  if (cone) { // Baustellen gibt es nicht an jedem Ort
    expect(cone.gone).toBe(true);
    expect(cone.after).toBeGreaterThan((cone.before ?? 0) * 0.85);
  }
  expect(errors).toEqual([]);
});
