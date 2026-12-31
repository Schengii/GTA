import { expect, test, type Page } from '@playwright/test';

/** Bonn am Werktag: Baustellen mit Trupp, umfallende Baken, Verkehr daneben, Müllabfuhr und Kehrmaschine. */
const AM_HOF = [-9936.29, -291.27] as const;
const los = async (page: Page) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(async () => { const g = (window as any).__game; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); for (let k = 0; k < 900 && !g.bonn.werktag; k++) await new Promise((ok) => setTimeout(ok, 50));
    (window as any).__lauf = async (s: number, stunde: number) => { for (let k = 0; k < s * 20; k++) { g.setTime(stunde / 24); g.step(0.05); g.stats.health = 200; if (k % 20 === 0) await new Promise((ok) => setTimeout(ok, 10)); } }; });
  return errors;
};

test('Bonn: Baustelle mit Trupp, umgefahrene Bake, Flucht bei Schüssen, nachts leer', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async ([x, z]) => {
    const g = (window as any).__game, lauf = (window as any).__lauf; await g.bonn.arrive(x, z); const bau = g.bonn.werktag.bau, b = bau.plan(x, z).find((q: any) => Math.hypot(q.x - x, q.z - z) < 1); g.tp(b.x + b.tx * 10 - b.tz * (b.rand + 5), b.z + b.tz * 10 + b.tx * (b.rand + 5));
    for (let k = 0; k < 20 && !bau.orte.some((q: any) => q.b === b && q.bild.leute.length); k++) await lauf(1, 10); const o = bau.orte.find((q: any) => q.b === b).bild, leute = o.leute.length, dreh = o.bagger.oben.rotation.y; await lauf(6, 10); const gedreht = Math.abs(o.bagger.oben.rotation.y - dreh);
    let vorbei = 0; const drin = new Set(); for (let k = 0; k < 90; k++) { await lauf(1, 10); for (const d of g.bonn.traffic.drivers) { const v = d.vehicle, dx = v.x - b.x, dz = v.z - b.z, l = dx * b.tx + dz * b.tz, r = -dx * b.tz + dz * b.tx; if (Math.abs(r) < 8 && Math.abs(l) < 20) drin.add(v); else if (drin.delete(v)) vorbei++; } } const vonSelbst = o.baken.filter((q: any) => q.faellt).length;
    const k0 = o.baken[Math.floor(o.baken.length / 2)], v = g.bonn.traffic.drivers[0].vehicle; o.umfahren(0.05, { fahrzeuge: [{ ...v, spec: v.spec, x: k0.x, z: k0.z, heading: b.heading, vx: b.tx * 8, vz: b.tz * 8, speed: 8 }] }); for (let k = 0; k < 20; k++) o.umfahren(0.05, { fahrzeuge: [] }); const liegt = k0.k;
    g.bonn.werktag.schreck(b.x, b.z); await lauf(1, 10); const flucht = o.leute.filter((q: any) => q.a.flucht).length; await lauf(25, 23); const nachts = o.leute.length; return { leute, gedreht, vorbei, vonSelbst, liegt, flucht, nachts };
  }, AM_HOF);
  expect(r.leute).toBeGreaterThanOrEqual(2); expect(r.gedreht).toBeGreaterThan(0.01); expect(r.vorbei).toBeGreaterThan(1); expect(r.vonSelbst).toBe(0); expect(r.liegt).toBe(1); expect(r.flucht).toBe(r.leute); expect(r.nachts).toBe(0); expect(errors).toEqual([]);
});

test('Bonn: Müllabfuhr leert Tonnen am Straßenrand, die Kehrmaschine fährt langsam mit laufenden Besen', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, lauf = (window as any).__lauf, rein = g.bonn.werktag.rein; await g.bonn.arrive(-10242, -778); g.tp(-10242, -778); let kehr = 0, kipp = 0, neben = 0, n = 0, wo = [-10242, -778];
    for (let k = 0; k < 600 && (!kehr || kipp < 2); k++) {
      await lauf(0.4, 10); const m = g.bonn.traffic.drivers.find((d: any) => d.vehicle.spec.name === 'Müllsammelfahrzeug'), s = g.bonn.traffic.drivers.find((d: any) => d.vehicle.spec.name === 'Kehrmaschine'); if (s?.arbeit && s.vehicle.speed > 1) kehr = s.vehicle.speed;
      if (m && Math.hypot(m.vehicle.x - wo[0], m.vehicle.z - wo[1]) > 60) { const h = m.vehicle.heading; wo = [m.vehicle.x - Math.sin(h) * 45, m.vehicle.z - Math.cos(h) * 45]; g.tp(wo[0], wo[1]); }
      const c = rein.mannschaften[0], v = c?.ai.vehicle; if (c) { const z = c.crew.state; if (z.bins.some((b: any) => b.tip > 1.8)) kipp++; for (const w of z.workers) if (z.p > 0 && w.step < 0.05) { const dx = w.x - v.x, dz = w.z - v.z, f = dx * Math.sin(v.heading) + dz * Math.cos(v.heading), q = dx * Math.cos(v.heading) - dz * Math.sin(v.heading); n++; if (Math.abs(q) < 1.2 && f > -4.8 && f < 4.8) neben++; } }
    } return { kehr, kipp, neben, n };
  });
  expect(r.kehr).toBeGreaterThan(1); expect(r.kehr).toBeLessThan(3.2); expect(r.kipp).toBeGreaterThanOrEqual(2); expect(r.neben, `von ${r.n} Schritten im Wagen`).toBe(0); expect(errors).toEqual([]);
});
