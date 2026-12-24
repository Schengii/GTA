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
    for (let i = 0; i < (called < 0 ? 2000 : called * 20 + 3000); i++) { // höchstens 100 s bis zum Fund, danach 150 s für den Einsatz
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

/** Großer Einsatz: Der Großraum-Rettungswagen kommt, ein Beamter leistet bis dahin Erste Hilfe, gefallene Beamte liegen nicht lange. */
test('Viele Verletzte und gefallene Beamte: Erste Hilfe, Großraum-Rettungswagen, alle werden abgeholt', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=5&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game?.SPECS);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05);
    g.tp(30, 62, 0); for (let i = 0; i < 100; i++) g.step(0.05);
    const pp = g.player.position;
    // dichteste Vierergruppe in der Nähe: Der Großraumwagen kommt nur, wenn die Opfer beieinander liegen
    const walk = g.pedestrians.peds.filter((p: any) => p.state === 'walk' && Math.hypot(p.x - pp.x, p.z - pp.z) < 80);
    const four = (c: any) => { const l = walk.map((p: any) => ({ p, d: Math.hypot(p.x - c.x, p.z - c.z) })).sort((a: any, b: any) => a.d - b.d).slice(0, 4); return { peds: l.map((o: any) => o.p), span: l[3]?.d ?? 1e9 }; };
    const hit: any[] = walk.map(four).sort((a: any, b: any) => a.span - b.span)[0].peds;
    hit.forEach((p: any, i: number) => { g.pedestrians.damage(p, i < 2 ? p.hp - 3 : 999, 1, 0); p.called = true; });
    const cops: any[] = [];
    for (let k = 0; k < 2; k++) { const o = g.police.spawnOfficerAt(hit[0].x + 2 + k * 2, hit[0].z + 1.5, true); o.hp = 0; o.state = 'down'; o.human.fall(1); cops.push(o); }
    g.police.report(hit[0].x, hit[0].z); g.wanted.clear();
    let aid = -1, big = false, copsUp = -1, all = -1, gate = false;
    for (let i = 0; i < 6000 && all < 0; i++) {
      g.step(0.05); g.wanted.clear(); g.stats.health = g.stats.maxHealth;
      const t = i * 0.05;
      if (aid < 0 && g.police.investigations.list.some((n: any) => n.aid?.some((a: any) => a.active))) aid = t;
      for (const v of g.medics.vehiclesAll) { if (v.spec === g.SPECS.bigAmbulance) big = true; if (v.gates?.[0].rotation.y < -2) gate = true; }
      if (copsUp < 0 && cops.every((o) => !g.police.officers.includes(o) || o.human.group.position.y > g.player.position.y + 0.3)) copsUp = t;
      if (!hit.some((p: any) => g.pedestrians.peds.includes(p)) && !cops.some((o) => g.police.officers.includes(o))) all = t;
    }
    return { aid, big, gate, copsUp, all };
  });
  console.log('Großeinsatz', JSON.stringify(r));
  expect(r.big).toBe(true);
  expect(r.gate).toBe(true); // Hecktüren weit offen
  expect(r.aid).toBeGreaterThan(0);
  expect(r.copsUp).toBeGreaterThan(0);
  expect(r.copsUp).toBeLessThan(120);
  expect(r.all).toBeGreaterThan(0);
});

test('Rettungshubschrauber landet, lädt über die Türschalen am Heck ein und fliegt geschlossen ab', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game?.SPECS);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5);
    g.tp(0, 0); for (let q = 0; q < 40; q++) g.step(0.05);
    const V = g.vehicles[0].constructor;
    for (const [x, z, h] of [[25, 36, 0.25], [25, 100, 0.1], [25, -30, 0.3]]) { const w = new V(g.SPECS.sedan, x, z, h); w.aiControlled = true; w.damage(1000); w.burn = 0; g.vehicles.push(w); g.scene.add(w.group); }
    g.tp(30, 62, 0);
    const phases: string[] = []; let open = 0, openInAir = 0, parts = 0, lifted = false;
    for (let i = 0; i < 9000; i++) {
      g.step(0.05); g.stats.health = g.stats.maxHealth;
      if (i === 25) g.rescue.incidents.forEach((n: any) => { n.dead = false; });
      if (i % 200 === 0) await new Promise((f) => setTimeout(f, 0)); // Modell wird nachgeladen
      const h = g.rescue.incidents.find((n: any) => n.heliOp)?.heliOp.heli;
      if (!h) { if (lifted) break; continue; }
      if (phases[phases.length - 1] !== h.phase) phases.push(h.phase);
      if (h.phase === 'load') { open = Math.max(open, h.gate); let n = 0; h.group.traverse((o: any) => { if (o.isMesh) n++; }); parts = Math.max(parts, n); } else if (h.phase !== 'unload') openInAir = Math.max(openInAir, h.gate);
      if (h.phase === 'away') lifted = true;
    }
    return { phases, open, openInAir, parts };
  });
  console.log('Hubschrauber', JSON.stringify(r));
  expect(r.phases.slice(0, 6)).toEqual(['approach', 'hold', 'land', 'load', 'lift', 'away']);
  expect(r.open).toBe(1);
  expect(r.openInAir).toBeLessThan(0.02);
  expect(r.parts).toBeGreaterThan(8); // Rumpf, Kanzel, zwei Türschalen, Rotoren, Lichter
});
