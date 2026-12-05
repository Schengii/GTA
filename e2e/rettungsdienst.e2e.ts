import { expect, test } from '@playwright/test';

/** Tote bleiben liegen, ein Zeuge findet sie, die Polizei kommt, dann holt der Rettungswagen den Toten zugedeckt ab (kein Leichenwagen). */
test('Rettungswagen holt einen gefundenen Toten ab, ohne Krankenhaus und ohne Leichenwagen', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=5&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(30, 62, 0); for (let i = 0; i < 100; i++) g.step(0.05);
    const pp = g.player.position;
    const ped = g.pedestrians.peds.filter((p: any) => p.state === 'walk').sort((a: any, b: any) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
    g.pedestrians.damage(ped, 999, 1, 0);
    let lying = 0, called = -1, police = -1, arrive = -1, carried = false, hospital = false, hearseCar = false, dead = false, gone = -1;
    const phases = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      g.step(0.05);
      const t = i * 0.05, job = g.medics.incidents.find((j: any) => j.ped === ped);
      if (job?.dead) dead = true;
      if (job?.phase === 'transport') hospital = true;
      if (g.vehicles.some((v: any) => v.spec === g.SPECS.hearse)) hearseCar = true;
      if (g.pedestrians.peds.includes(ped)) lying = t;
      if (called < 0 && ped.called) called = t;
      if (police < 0 && g.police.investigations.list.length) police = t;
      if (job?.crew) { phases.add(job.crew.phase); if (arrive < 0) arrive = t; }
      if (job?.crew?.phase === 'raise') carried = true;
      if (gone < 0 && !g.pedestrians.peds.includes(ped) && !job) { gone = t; break; }
    }
    return { lying, called, police, arrive, carried, dead, hospital, hearseCar, gone, covered: phases.has('treat') && phases.has('load') };
  });
  console.log('Toter', JSON.stringify(r));
  expect(r.lying).toBeGreaterThan(10); // verschwindet nicht nach Sekunden
  expect(r.called).toBeGreaterThanOrEqual(0); // ein Zeuge findet den Toten
  expect(r.police).toBeGreaterThanOrEqual(0);
  expect(r.arrive).toBeGreaterThan(r.police); // Polizei zuerst, dann der Rettungswagen
  expect(r.carried).toBe(true);
  expect(r.covered).toBe(true);
  expect(r.dead).toBe(true);
  expect(r.hospital).toBe(false); // Tote kommen nicht ins Krankenhaus
  expect(r.hearseCar).toBe(false); // Leichenwagen ist abgeschaltet
  expect(r.gone).toBeGreaterThan(0);
});

test('Rettungswagen holt einen Verletzten mit der Trage und fährt ins Krankenhaus', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=5&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(30, 62, 0); for (let i = 0; i < 100; i++) g.step(0.05);
    const pp = g.player.position;
    const ped = g.pedestrians.peds.filter((p: any) => p.state === 'walk').sort((a: any, b: any) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
    g.pedestrians.damage(ped, ped.hp - 3, 1, 0);
    const phases = new Set<string>(); let transport = false;
    for (let i = 0; i < 3000; i++) {
      g.step(0.05);
      const inc = g.medics.incidents.find((n: any) => n.ped === ped);
      if (inc?.crew) phases.add(inc.crew.phase);
      if (inc?.phase === 'transport') { transport = true; break; }
    }
    return { injured: !!ped.injured, transport, stretcher: phases.has('treat') && phases.has('raise') && phases.has('load') };
  });
  expect(r).toEqual({ injured: true, transport: true, stretcher: true });
});
