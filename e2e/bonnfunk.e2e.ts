import { expect, test } from '@playwright/test';

/** Funk der Bonner Einsatzkräfte: ein Fahrzeugbrand vom Alarm bis zur freien Straße, dazu die Handyseite mit Einsatzstellen. */
test('Bonn: Fahrzeugbrand wird über Funk abgearbeitet, bis die Stadt die Fahrbahn gereinigt hat', async ({ page }) => {
  test.setTimeout(300_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async ([X, Z]) => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); await g.bonn.arrive(X, Z); g.tp(X, Z); for (let k = 0; k < 900 && !(g.bonn.werktag && g.bonn.funk); k++) await warte(50);
    const { bonnTown } = await import('/src/bonn/region.ts' as string), { VEHICLE_SPECS } = await import('/src/vehicles/vehicle.ts' as string), netz = bonnTown.map.drive, s = netz.snap(X, Z, 80, (w: any) => w.cls >= 2 && w.cls <= 7), e = netz.edges[s.edge], c = netz.cut(e, s.s, Math.min(e.len, s.s + 3)).at(-1), h = Math.atan2(c.x - s.x, c.z - s.z), rx = -Math.cos(h), rz = Math.sin(h);
    const v = new g.VehicleCls(VEHICLE_SPECS.sedan, s.x + rx * 1.7, s.z + rz * 1.7, h); g.tp(v.x - rx * 11, v.z - rz * 11); v.aiControlled = true; g.scene.add(v.group); g.vehicles.push(v); v.sync();
    const f = g.bonn.funk, raeum = g.bonn.werktag.raeum, funk: { kanal: string; text: string }[] = []; let letzt: unknown = null, stellen: string[] = [], status: number[] = [], gereinigt = false, haken = false, vorAuftrag = false, weit = 0;
    const lauf = async (n: number) => { for (let i = 0; i < n; i++) { g.setTime(0.5); g.stats.health = 200; g.step(0.05); const a = f.funk.aktiv?.s; if (a && a !== letzt) { letzt = a; funk.push({ kanal: a.kanal, text: a.text }); } if (i % 20 === 0) await warte(4); } };
    await lauf(40); v.damage(1000);
    for (let t = 0; t < 420; t++) {
      await lauf(20); weit = Math.max(weit, Math.hypot(v.x - s.x, v.z - s.z)); const q = g.rescue.incidents.find((k: any) => k.wreck === v), a = raeum.auftraege[0]; if (t === 60) { const y = f.handy(); stellen = y.stellen.map((k: any) => k.name); status = y.einheiten.map((k: any) => k.status); }
      if (q?.tow && !haken) { haken = true; vorAuftrag = !funk.some((k) => k.text.startsWith('Bitte abholen')); } if (a?.phase === 'arbeit') gereinigt = true; if (gereinigt && !a) break;
    }
    return { funk, stellen, status, gereinigt, haken, vorAuftrag, weit, rest: raeum.auftraege.length };
  }, [-9233, 806]);
  const alle = r.funk.map((q) => q.text).join('\n'), stelle = (t: string) => { const i = alle.indexOf(t); expect(i, `${t}\n${alle}`).toBeGreaterThanOrEqual(0); return i; };
  const folge = ['Fahrzeugbrand, Limousine, Adenauerallee', 'sperren Adenauerallee ab', 'Feuer aus', 'Bitte abholen: Limousine', 'Brauchen die Bereitschaft', 'streuen ab und fegen'].map(stelle); expect(folge).toEqual([...folge].sort((a, b) => a - b));
  expect(r.haken).toBe(true); expect(r.vorAuftrag, 'der Abschleppwagen fuhr vor dem Auftrag los').toBe(false); expect(r.gereinigt).toBe(true); expect(r.weit, 'das Wrack wurde weggefahren').toBeGreaterThan(30); expect(r.rest).toBe(0);
  expect(r.stellen.length).toBeGreaterThan(0); for (const s of r.status) expect([1, 2, 3, 4, 7, 8]).toContain(s); for (const k of ['gemeinsam', 'feuerwehr', 'polizei', 'abschlepp', 'stadt']) expect(r.funk.some((q) => q.kanal === k), k).toBe(true); expect(errors).toEqual([]);
});
