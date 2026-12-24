import { test, expect } from '@playwright/test';
/**
 * Vollsperrung mit Umleitung: Zwei Wracks auf einer Hauptstraße sperren den Abschnitt (Gitter, Schilder), der Zivilverkehr
 * fährt Umleitungen und nicht hinein, bis die Wracks abgeschleppt sind; danach ist die Straße wieder frei.
 */
test('Unfall mit zwei Wracks: Vollsperrung, Umleitung, Freigabe nach dem Abschleppen', async ({ page }, info) => {
  test.setTimeout(300_000);
  await page.goto('/?seed=2&manual');
  await page.waitForFunction(() => !!(window as any).__game?.rescue?.service);
  const setup = await page.evaluate(async () => {
    const g = (window as any).__game;
    const ai = await import('/src/traffic/trafficAI.ts' as string), net = await import('/src/world/network.ts' as string);
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    // Hauptstraße in x-Richtung nahe der Stadtmitte, in beide Richtungen befahrbar
    let seg: [number, number] | null = null;
    for (let i = -3; i < 3 && !seg; i++) for (let j = -3; j < 3 && !seg; j++) if (net.segmentFrom(i, j, 1, 0).type === 'main' && net.canLeave(i, j, 1, 0) && net.canLeave(i + 1, j, -1, 0)) seg = [i, j];
    const c = ai.intersectionCenter(seg![0], seg![1]);
    g.tp(c.x + 31, c.z + 40, Math.PI); for (let q = 0; q < 60; q++) g.step(0.05);
    const ctor = g.vehicles[0].constructor, spec = g.vehicles[0].spec;
    const wrecks = [[c.x + 26, c.z + 2, 1.4], [c.x + 34, c.z - 2.5, -1.9]].map(([x, z, h]) => { const w = new ctor(spec, x, z, h); w.aiControlled = true; w.damage(1000); g.vehicles.push(w); g.scene.add(w.group); return w; });
    for (let q = 0; q < 40; q++) g.step(0.05);
    const svc = g.rescue.service;
    (window as any).__t = { wrecks, closed: ai.roadClosure, c };
    return { closed: !!ai.roadClosure.at && ai.roadClosure.at(wrecks[0].x, wrecks[0].z), built: svc.closuresBuilt, banner: document.querySelector('#banner')?.textContent ?? '', major: svc.major.active, c };
  });
  expect(setup.closed).toBe(true);
  expect(setup.built).toBeGreaterThan(0);
  expect(setup.major).toBe(false);
  expect(setup.banner).toContain('UMLEITUNG');

  // Bild der Sperre mit Schildern (zur Ansicht in test-results)
  await page.evaluate(() => { const g = (window as any).__game, c = (window as any).__t.c; g.setTime(0.5); g.step(0.05); g.look(c.x - 6, 4.5, c.z + 13, c.x + 22, 0.5, c.z); });
  await page.screenshot({ path: info.outputPath('sperre.png') });
  await page.evaluate(() => { const g = (window as any).__game, c = (window as any).__t.c; g.step(0.05); g.look(c.x - 25, 2.1, c.z + 4.5, c.x - 18, 2.0, c.z + 7.6); });
  await page.screenshot({ path: info.outputPath('schilder.png') });

  const run = await page.evaluate(() => {
    const g = (window as any).__game, t = (window as any).__t;
    const civil = (v: any) => v.aiControlled && !v.wrecked && v.spec.style !== 'police' && !/Feuerwehr|Kranken|Abschlepp|Baustelle/.test(v.spec.name);
    const inside = new Set(g.vehicles.filter((v: any) => civil(v) && t.closed.at?.(v.x, v.z))); // waren schon drin: dürfen hinaus
    let entered = 0, detours = 0, releasedAt = -1;
    const seenDetour = new Set<any>();
    for (let i = 0; i < 6000 && releasedAt < 0; i++) {
      g.step(0.05);
      if (!t.closed.at) { releasedAt = i * 0.05; break; }
      for (const v of g.vehicles) if (civil(v) && !inside.has(v) && t.closed.at(v.x, v.z)) { entered++; inside.add(v); }
      for (const a of g.traffic.ais) if (a.detour && !seenDetour.has(a)) { seenDetour.add(a); detours++; }
    }
    return { entered, detours, releasedAt, wrecksLeft: t.wrecks.filter((w: any) => g.vehicles.includes(w) && !w.towedBy).length, built: g.rescue.service.closuresBuilt, banner: document.querySelector('#banner')?.textContent ?? '' };
  });
  console.log('Umleitung:', JSON.stringify(run));
  expect(run.entered).toBe(0); // kein Zivilwagen fährt in die Sperre
  expect(run.detours).toBeGreaterThan(0); // Wagen fahren die Umleitung
  expect(run.releasedAt).toBeGreaterThan(0); // nach dem Abschleppen freigegeben
  expect(run.wrecksLeft).toBe(0);
  expect(run.built).toBe(0);
});
