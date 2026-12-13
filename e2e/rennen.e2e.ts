import { test, expect } from '@playwright/test';

/**
 * Straßenrennen mit Gegnern: Mission im Auto starten, bis ein Rennen kommt. Die Gegner warten den Countdown ab,
 * fahren durch die echte Stadt alle Checkpoints ab, der erste kommt vor dem Zeitlimit ins Ziel; der Spieler (hier per
 * Teleport kurz danach) wird Zweiter oder Dritter und bekommt 55 bzw. 30 % der Prämie.
 */
test('Straßenrennen: Gegner fahren die Strecke, Prämie nach Platz', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/?seed=5&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05);
    g.police.clear(); g.wanted.clear();
    const px = g.player.position.x, pz = g.player.position.z;
    const car = new g.VehicleCls(g.SPECS.sport, px + 2, pz, 0); g.scene.add(car.group); g.vehicles.push(car); car.sync();
    const kd = (code: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code }));
    kd('KeyF', true); g.step(0.05); kd('KeyF', false);
    for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
    const boarded = g.getDriving() === car;
    const put = (x: number, z: number) => { car.x = x; car.z = z; car.vx = 0; car.vz = 0; car.sync(); g.step(0.05); };
    let tries = 0;
    for (; tries < 40 && !g.missions.def?.race; tries++) {
      if (g.missions.def) g.missions.fail();
      put(px, pz); // sonst wandert der Wagen mit den Angeboten aus der Stadt, wo es kein Straßenrennen gibt
      g.missions.forceOffer(car.x, car.z);
      put(g.missions.offer.x, g.missions.offer.z);
      for (let i = 0; i < 5 && !g.missions.def; i++) g.step(0.05);
    }
    const def = g.missions.def;
    const rivals = g.race.rivals.length;
    const start = g.race.rivals.map((x: any) => [x.v.x, x.v.z]);
    const carStart = [car.x, car.z];
    for (let i = 0; i < 40; i++) g.step(0.05); // Countdown (3 s): alle stehen
    const heldPlayer = Math.hypot(car.x - carStart[0], car.z - carStart[1]);
    const heldRivals = Math.max(...g.race.rivals.map((x: any, k: number) => Math.hypot(x.v.x - start[k][0], x.v.z - start[k][1])));
    const label = document.getElementById('mission')?.textContent ?? '';
    let t = 0, firstAt = -1, seen = 0;
    while (t < def.timeLimit - 6 && (firstAt < 0 || t < firstAt + 3)) { // bis kurz nach dem ersten Gegner im Ziel
      car.hp = 100; g.wanted.clear(); // der wartende Testwagen steht mitten auf der Kreuzung (im Spiel fährt man los)
      g.step(0.05); t += 0.05;
      if (firstAt < 0 && g.race.rivals.some((x: any) => x.place !== null)) firstAt = t;
      if (g.race.active) seen = g.race.rivals.filter((x: any) => x.place !== null).length;
    }
    const finished = seen, timedOut = !g.race.active;
    const out = g.race.rivals.filter((x: any) => x.out).length;
    const money0 = g.stats.money;
    for (const s of def.steps) put(s.x, s.z);
    for (let i = 0; i < 5; i++) g.step(0.05);
    return { boarded, tries, title: def.title, steps: def.steps.length, timeLimit: def.timeLimit, rivals, heldPlayer, heldRivals, label, firstAt: Math.round(firstAt), lastAt: Math.round(t), finished, timedOut, out, gained: g.stats.money - money0, reward: def.reward, banner: document.getElementById('banner')?.textContent, active: g.race.active };
  });
  console.log('Rennen:', JSON.stringify(r));
  expect(r.boarded).toBe(true);
  expect(r.title).toBe('Straßenrennen');
  expect(r.rivals).toBe(2);
  expect(r.heldPlayer).toBeLessThan(0.5);
  expect(r.heldRivals).toBeLessThan(0.5);
  expect(r.label).toContain('START IN');
  expect(r.timedOut).toBe(false);
  expect(r.finished).toBeGreaterThanOrEqual(1); // mindestens ein Gegner kommt durch die Stadt ins Ziel
  expect(r.firstAt).toBeLessThan(r.timeLimit);
  expect(r.active).toBe(false);
  expect(r.banner).toMatch(/^[23]\. PLATZ/);
  expect(r.gained).toBeLessThan(r.reward);
  expect(r.gained).toBeGreaterThanOrEqual(Math.round(r.reward * 0.3));
});
