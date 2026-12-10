import { expect, test } from '@playwright/test';

/** Einsätze des Fliegerhorsts: im Kampfjet auf der Basis E, Konvoi zerstören, Zielflug mit Bordwaffen treffen. */
test('Flugzeug-Einsätze: Konvoi und Zielflug', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?seed=4&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game?.airOps);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    const tap = (c: string) => { kd(c, true); step(1); kd(c, false); step(2); };
    const pick = (label: string) => { [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!.click(); step(2); };
    g.ui.start(); step(2);
    g.tp(3230, 150, 0); step(60);
    const jet = g.aircraft.find((a: any) => a.name === 'Kampfjet');
    g.tp(jet.x, jet.z - 5, 0, jet.y + 0.1); step(8);
    tap('KeyF');
    const boarded = g.getFlying() === jet;
    for (let i = 0; i < 100 && !jet.armor; i++) step(1);
    g.wanted.clear(); step(2);
    tap('KeyE');
    const menu = document.body.innerText.includes('Konvoi stoppen') && g.ui.state() === 'paused';
    pick('Konvoi stoppen');
    const trucks = g.airOps.trucks.length, started = g.airOps.mission?.kind;
    if (!trucks) return { fail: { boarded, menu, armor: jet.armor, flying: !!g.getFlying(), state: g.ui.state(), stars: g.wanted.stars, y: jet.y, text: document.body.innerText.slice(0, 700) } } as any;
    const x0 = g.airOps.trucks[0].x; step(100);
    const drove = x0 - g.airOps.trucks[0].x;
    // Explosionen am Konvoi bringen keine Fahndung; die Lastwagen gehen dabei zu Bruch
    g.wanted.clear();
    const money = g.stats.money;
    for (let k = 0; k < 8 && g.airOps.mission; k++) {
      for (const t of g.airOps.trucks) if (!t.wrecked) g.explodeGrenade(t.x, t.group.position.y + 1, t.z);
      step(4);
    }
    const convoy = { won: !g.airOps.mission, paid: g.stats.money - money, stars: g.wanted.stars, record: g.airOps.record.convoys };
    // Zielflug
    step(2); tap('KeyE'); pick('Zielflug');
    const kind = g.airOps.mission?.kind, count = g.airOps.targets.length;
    const m = g.airOps.targets[0].mark;
    g.bullets.fire(m.x - 40, m.y0 + 8.5, m.z, 1, 0, 0, 200, 9, 'player');
    step(20);
    const gunHit = g.airOps.targets[0].down;
    const money2 = g.stats.money;
    for (const t of g.airOps.targets) if (!t.down) g.explodeGrenade(t.mark.x, t.mark.y0 + 8, t.mark.z);
    step(4);
    const range = { won: !g.airOps.mission, paid: g.stats.money - money2, best: g.airOps.record.best, stars: g.wanted.stars };
    return { boarded, menu, started, trucks, drove, convoy, kind, count, gunHit, range };
  });
  expect(r.fail).toBeUndefined();
  expect(errors).toEqual([]);
  expect(r.boarded).toBe(true);
  expect(r.menu).toBe(true);
  expect(r.started).toBe('convoy');
  expect(r.trucks).toBe(3);
  expect(r.drove).toBeGreaterThan(40);
  expect(r.convoy).toEqual({ won: true, paid: 8000, stars: 0, record: 1 });
  expect(r.kind).toBe('range');
  expect(r.count).toBe(8);
  expect(r.gunHit).toBe(true);
  expect(r.range).toMatchObject({ won: true, paid: 2000, stars: 0 });
  expect(r.range.best).toBeGreaterThan(0);
});
