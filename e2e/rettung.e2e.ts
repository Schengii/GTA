import { test, expect } from '@playwright/test';
/**
 * Wrack-Einsatz ohne Ruckeln: Sanitäter, Trage, Verletzter, Fahrer und Abschleppwagen springen nicht (je Schritt 0,05 s),
 * das Wrack dreht sich beim Einhängen nie und schwenkt bei der Fahrt nach; die Sanitäter
 * übernehmen, wenn abgesperrt ist oder ein Beamter schon Erste Hilfe leistet.
 */
test('Wrack-Einsatz: Erste Hilfe durch die Polizei, Absperrung, Trage und Abschleppen ohne Sprünge', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    g.tp(0, 0); g.step(0.1); for (let q = 0; q < 40; q++) g.step(0.05);
    const ctor = g.vehicles[0].constructor, spec = g.vehicles[0].spec;
    const wreck = new ctor(spec, 25, 36, 0.25); /* auf der Straße, leicht quer */ wreck.aiControlled = true; wreck.damage(1000); g.vehicles.push(wreck); g.scene.add(wreck.group);
    g.tp(30, 62, 0); g.step(0.05);
    const last = new Map<any, { x: number; z: number; h: number }>();
    const jumps: Record<string, number> = {}, maxJ: Record<string, number> = {};
    const wo: string[] = []; /* Stelle eines Sprungs, für die Fehlersuche */ const phaseLog: string[] = []; let lastPh = '';
    const track = (key: string, o: any, x: number, z: number, h: number, lim = 0.3, ref?: { dx: number; dz: number }) => {
      const p = last.get(o);
      if (p) {
        let dx = x - p.x, dz = z - p.z; if (ref) { dx -= ref.dx; dz -= ref.dz; }
        const d = Math.hypot(dx, dz), dh = Math.abs(Math.atan2(Math.sin(h - p.h), Math.cos(h - p.h)));
        maxJ[key] = Math.max(maxJ[key] ?? 0, d);
        if (d > lim || dh > 0.6) { jumps[key] = (jumps[key] ?? 0) + 1; if (wo.length < 3) wo.push(`${key} ${p.x.toFixed(1)}/${p.z.toFixed(1)}/${p.h.toFixed(2)} → ${x.toFixed(1)}/${z.toFixed(1)}/${h.toFixed(2)}, Tempo ${o.speed?.toFixed?.(1)}, nah: ${g.vehicles.filter((v: any) => v !== o && Math.hypot(v.x - x, v.z - z) < 12).map((v: any) => `${v.spec.name} ${v.x.toFixed(1)}/${v.z.toFixed(1)}`).join(', ')}`); }
      }
      last.set(o, { x, z, h });
    };
    let truckPrev: any = null, gone = -1, cordonDoneAt = -1, treatAt = -1, aidAt = -1;
    for (let i = 0; i < 5000; i++) { // bis 250 s: Anfahrt und Rückweg des Abschleppwagens schwanken mit dem Verkehr
      g.step(0.05);
      const inc = g.rescue.incidents.find((k: any) => k.wreck === wreck);
      if (!inc) { if (!g.vehicles.includes(wreck)) { gone = i * 0.05; break; } continue; }
      if (!lastPh) inc.dead = false; // ob der Fahrer überlebt, würfelt das Spiel; hier geht es um die Erste Hilfe
      const ph = `${inc.phase}/${inc.copState}/${inc.ambState}/${inc.crew?.phase ?? '-'}`;
      if (ph !== lastPh) { phaseLog.push(`${(i * 0.05).toFixed(1)} ${ph}`); lastPh = ph; }
      if (cordonDoneAt < 0 && inc.cordon?.build.done) cordonDoneAt = i * 0.05;
      if (aidAt < 0 && inc.cordon?.aid.active) aidAt = i * 0.05;
      if (treatAt < 0 && inc.crew && inc.crew.phase === 'treat') treatAt = i * 0.05;
      const c = inc.crew;
      if (c) {
        c.medics.forEach((m: any, k: number) => { if (m.group.visible) track('sanitäter' + k + ':' + c.phase, m, m.group.position.x, m.group.position.z, m.group.rotation.y); else last.delete(m); });
        if (c.stretcher.visible) track('trage', c.stretcher, c.stretcher.position.x, c.stretcher.position.z, c.stretcher.rotation.y); else last.delete(c.stretcher);
      }
      if (inc.injured?.h.group.visible) track('verletzter', inc.injured.h, inc.injured.h.group.position.x, inc.injured.h.group.position.z, inc.injured.h.group.rotation.y);
      const rig = inc.rig, tr = inc.tow?.v;
      if (rig && tr) {
        if (rig.driver.group.visible) track('fahrer', rig.driver, rig.driver.group.position.x, rig.driver.group.position.z, rig.driver.group.rotation.y);
        const ref = truckPrev ? { dx: tr.x - truckPrev.x, dz: tr.z - truckPrev.z } : undefined;
        if (inc.phase === 'hook') track('wrack-winde', wreck, wreck.x, wreck.z, wreck.heading, 0.3);
        else { // Fahrt: Haken-Abstand konstant, keine Drehsprünge
          const p = last.get(wreck); if (p) { const dh = Math.abs(Math.atan2(Math.sin(wreck.heading - p.h), Math.cos(wreck.heading - p.h))); maxJ['wrack-dreh'] = Math.max(maxJ['wrack-dreh'] ?? 0, dh); if (dh > 0.25) jumps['wrack-dreh'] = (jumps['wrack-dreh'] ?? 0) + 1; }
          last.set(wreck, { x: wreck.x, z: wreck.z, h: wreck.heading });
          const f = rig.front(), a = rig.anchor(); const gap = Math.hypot(f.x - a.x, f.z - a.z); maxJ['haken-min'] = Math.min(maxJ['haken-min'] ?? 99, gap); maxJ['haken-max'] = Math.max(maxJ['haken-max'] ?? 0, gap);
        }
        void ref;
        track('abschlepper:' + inc.phase + (rig.maneuvering ? '-rangieren' : ''), tr, tr.x, tr.z, tr.heading, inc.phase === 'haul' ? 2.0 : 0.5);
        truckPrev = { x: tr.x, z: tr.z };
      }
    }
    return { gone, cordonDoneAt, treatAt, aidAt, jumps, wo, maxJ: Object.fromEntries(Object.entries(maxJ).map(([k, v]) => [k, +v.toFixed(2)])), phaseLog };
  });
  console.log('EINSATZ', JSON.stringify(out));
  expect(out.gone).toBeGreaterThan(0); // abgeschleppt
  expect(out.jumps).toEqual({}); // keine Sprünge, keine ruckartigen Drehungen
  expect(out.aidAt).toBeGreaterThan(0); // ein Beamter hilft, der andere sperrt ab
  expect(out.treatAt).toBeGreaterThan(out.aidAt); // dann übernehmen die Sanitäter
  expect(out.cordonDoneAt).toBeGreaterThan(0);
  expect(out.maxJ['haken-max'] - out.maxJ['haken-min']).toBeLessThan(0.5); // Seil bleibt gespannt
});
