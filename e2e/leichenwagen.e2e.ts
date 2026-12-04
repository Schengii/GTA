import { expect, test } from '@playwright/test';

/** Tote bleiben liegen, ein Zeuge findet sie, die Polizei kommt, dann holt der Leichenwagen den Toten mit der Trage ab. */
test('Leichenwagen holt einen gefundenen Toten ab, Rettungswagen nicht', async ({ page }) => {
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
    let lying = 0, called = -1, police = -1, arrive = -1, carried = false, ambulance = false, gone = -1;
    const phases = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      g.step(0.05);
      const t = i * 0.05, job = g.hearses.jobs.find((j: any) => j.ped === ped);
      if (g.pedestrians.peds.includes(ped)) lying = t;
      if (called < 0 && ped.called) called = t;
      if (police < 0 && g.police.investigations.list.length) police = t;
      if (job?.crew) { phases.add(job.crew.phase); if (arrive < 0) arrive = t; }
      if (job?.crew?.phase === 'raise') carried = true;
      if (g.medics.incidents.some((n: any) => n.ped === ped)) ambulance = true;
      if (gone < 0 && !g.pedestrians.peds.includes(ped) && !job) { gone = t; break; }
    }
    return { lying, called, police, arrive, carried, ambulance, gone, covered: phases.has('treat') && phases.has('load') };
  });
  console.log('Leichenwagen', JSON.stringify(r));
  expect(r.lying).toBeGreaterThan(10); // verschwindet nicht nach Sekunden
  expect(r.called).toBeGreaterThanOrEqual(0); // ein Zeuge findet den Toten
  expect(r.police).toBeGreaterThanOrEqual(0);
  expect(r.arrive).toBeGreaterThan(r.police); // Polizei zuerst, dann der Leichenwagen
  expect(r.carried).toBe(true);
  expect(r.covered).toBe(true);
  expect(r.ambulance).toBe(false); // Tote holt nicht der Rettungswagen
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
    const phases = new Set<string>(); let transport = false, hearse = false;
    for (let i = 0; i < 3000; i++) {
      g.step(0.05);
      const inc = g.medics.incidents.find((n: any) => n.ped === ped);
      if (inc?.crew) phases.add(inc.crew.phase);
      if (inc?.phase === 'transport') { transport = true; break; }
      if (g.hearses.jobs.some((j: any) => j.ped === ped)) hearse = true;
    }
    return { injured: !!ped.injured, transport, hearse, stretcher: phases.has('treat') && phases.has('raise') && phases.has('load') };
  });
  expect(r).toEqual({ injured: true, transport: true, hearse: false, stretcher: true });
});
