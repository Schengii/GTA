import { expect, test } from '@playwright/test';

/**
 * Großer Unfallort: zwei Wracks und zwei verletzte Passanten an einer Stelle. Gemessen werden nur die Einsatzwagen dieses Orts
 * (anderer Verkehr erzeugt im Umkreis weitere Einsätze): wie viele gleichzeitig anfahren, Tempo nahe am Ort, Versetzen (Sprünge),
 * Schieben stehender Wagen, Überlappen und ob Einsatzwagen Passanten anfahren.
 * Vorher (2026-12-04): 6 gleichzeitig, 25 m/s, 10 Sprünge, 15 Schübe, 667 Überlappungen, geräumt nach 278 s; nachher 4 (langsam), 12 m/s, 0, 10, 0, 155 s.
 */
test('Unfallort mit mehreren Opfern: Einsatzwagen fahren geordnet an', async ({ browser }) => {
  test.setTimeout(420_000);
  // Der Ablauf hängt stark am Zufallsstrom (neue Grafik verschiebt ihn), daher neun Läufe und Median für die Messwerte.
  const once = async (seed: number) => {
    const context = await browser.newContext(); // eigener Kontext: sonst lädt der nächste Lauf den Spielstand des vorigen
    const page = await context.newPage();
    await page.goto(`/?seed=${seed}&manual&norender`);
    await page.waitForFunction(() => !!(window as any).__game);
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
      g.tp(0, 0); g.step(0.1);
      const ctor = g.vehicles[0].constructor, spec = g.vehicles[0].spec;
      const sx = 27, sz = 37;
      const wrecks = [[25, 36, 0.25], [30, 41, 2.6]].map(([x, z, h]) => { const w = new ctor(spec, x, z, h); w.aiControlled = true; w.damage(1000); g.vehicles.push(w); g.scene.add(w.group); return w; });
      g.tp(30, 62, 0); g.step(0.05);
      // zwei Passanten in der Nähe schwer verletzt und gleich gefunden
      const near = g.pedestrians.peds.filter((p: any) => p.state === 'walk' && !p.bridge).sort((a: any, b: any) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz)).slice(0, 2);
      for (const [k, p] of near.entries()) { p.x = sx + 4 + k * 3; p.z = sz - 6; p.ox = 0; p.oz = 0; g.pedestrians.damage(p, p.hp - 3, 0, 0); p.called = true; } // schwer verletzt: bleiben liegen
      g.police.report(sx, sz, true);
      const last = new Map<any, { x: number; z: number }>(), mine = new Set<any>();
      let maxDriving = 0, maxSpeedNear = 0, jumps = 0, pushes = 0, overlap = 0, cleared = -1, respHits = 0, fastBy = '';
      const log: string[] = [];
      g.pedestrians.onHit.push((v: any) => { if (v.careful) respHits++; });
      for (let i = 0; i < 7200; i++) { // bis 360 s, der zweite Abschleppwagen braucht je nach Verkehr lange
        g.step(0.05);
        for (const n of g.rescue.incidents) if (wrecks.includes(n.wreck)) for (const k of ['fire', 'cop', 'amb', 'tow']) if (n[k]) mine.add(n[k].v);
        for (const n of g.medics.incidents) if (near.includes(n.ped) && n.amb) mine.add(n.amb.v);
        for (const n of g.police.investigations.list) if (Math.hypot(n.x - sx, n.z - sz) < 40) mine.add(n.cop.vehicle);
        const resp = g.vehicles.filter((v: any) => mine.has(v) && !v.wrecked && Math.hypot(v.x - sx, v.z - sz) < 70);
        for (const v of last.keys()) if (!resp.includes(v)) last.delete(v); // nur aufeinanderfolgende Bilder vergleichen (Wagen kann den Kreis verlassen und zurückkommen)
        let driving = 0;
        for (const v of resp) {
          const d = Math.hypot(v.x - sx, v.z - sz);
          if (v.speed > 1.5 && d < 50) driving++;
          if (d < 35 && v.speed > maxSpeedNear) { maxSpeedNear = v.speed; fastBy = `${v.spec.name} ${d.toFixed(0)} m, ${(i * 0.05).toFixed(0)} s`; }
          const p = last.get(v);
          if (p) {
            const step = Math.hypot(v.x - p.x, v.z - p.z);
            if (step > v.speed * 0.05 + 0.6 && !v.towedBy) jumps++; // versetzt
            else if (v.speed < 0.3 && step > 0.08 && !v.towedBy && !v.anchored) pushes++; // steht, wird aber verschoben (feststehende bewegt nur ihre Animation)
          }
          last.set(v, { x: v.x, z: v.z });
        }
        for (let a = 0; a < resp.length; a++) for (let b = a + 1; b < resp.length; b++) if (Math.hypot(resp[a].x - resp[b].x, resp[a].z - resp[b].z) < 3) overlap++;
        maxDriving = Math.max(maxDriving, driving);
        if (i % 200 === 0) log.push(`${i * 0.05}s ` + g.rescue.incidents.filter((n: any) => wrecks.includes(n.wreck)).map((n: any) => `${n.phase}/${n.ambState}`).join(' ') + ' | ' + near.map((p: any) => { const m = g.medics.incidents.find((n: any) => n.ped === p); return m ? m.phase : p.taken ? 'taken' : g.pedestrians.peds.includes(p) ? `${p.state}${p.injured ? '!' : ''}` : 'weg'; }).join(' '));
        if (!wrecks.some((w: any) => g.vehicles.includes(w)) && !g.rescue.incidents.some((n: any) => wrecks.includes(n.wreck))
          && !g.medics.incidents.some((n: any) => near.includes(n.ped)) && near.every((p: any) => p.taken || !g.pedestrians.peds.includes(p))) { cleared = +(i * 0.05).toFixed(1); break; }
      }
      return { maxDriving, maxSpeedNear: +maxSpeedNear.toFixed(1), fastBy, jumps, pushes, overlap, respHits, cleared, log };
    });
    console.log('Unfallort', seed, JSON.stringify({ ...r, log: undefined }));
    if (r.cleared < 0) console.log(r.log.join(String.fromCharCode(10)));
    await context.close();
    return r;
  };
  const runs: Awaited<ReturnType<typeof once>>[] = [];
  for (let seed = 1; seed <= 9; seed += 3) runs.push(...await Promise.all([seed, seed + 1, seed + 2].map(once))); // je drei gleichzeitig: eigene Seiten, gleicher Ablauf
  const median = (k: 'maxSpeedNear' | 'jumps' | 'pushes' | 'overlap') => runs.map((r) => r[k]).sort((x, y) => x - y)[4];
  for (const r of runs) {
    expect(r.cleared).toBeGreaterThan(0); // beide Wracks abgeschleppt, beide Verletzten abgeholt
    expect(r.maxDriving).toBeLessThanOrEqual(5); // nicht alle auf einmal (beim Abrücken fahren mehrere langsam los); über zwölf Startwerte 2 bis 5 (2026-12-10)
    expect(r.respHits).toBe(0); // Einsatzwagen fahren keine Passanten an
  }
  expect(median('maxSpeedNear')).toBeLessThan(15); // langsam am Ort (höchstens rund 50 km/h)
  expect(median('jumps')).toBeLessThanOrEqual(3); // Freisetzen festgefahrener Wagen um 2,5 m (autodrive.ts); 54 Läufe auf zwei Ständen: meist 2 bis 3, Median je Durchgang 2 bis 3 (2026-12-28)
  expect(median('pushes')).toBeLessThan(10); // Einsatzwagen bremsen vor stehenden Wagen (noseBlocked)
  expect(median('overlap')).toBeLessThan(80); // Mittelpunkte unter 3 m: ineinander oder Seite an Seite gedrückt; Bilder, nicht Wagen
});
