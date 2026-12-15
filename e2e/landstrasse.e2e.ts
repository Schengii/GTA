import { test, expect } from '@playwright/test';
/**
 * Massenkarambolage auf der Autobahn: Die Strecke wird gesperrt (Zufahrten an beiden Enden), der Überlandverkehr fährt nicht
 * hinein, die großen Abschleppwagen räumen alle Wracks, kein Einsatzwagen oder Verkehrsteilnehmer wird dabei zum Wrack, danach
 * ist die Sperre aufgehoben.
 */
test('Autobahn-Karambolage: gesperrt, Verkehr bleibt draußen, Wracks geräumt, wieder frei', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=3&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const out = await page.evaluate(async () => {
    const g = (window as any).__game, T = await import(/* @vite-ignore */ ['', 'src', 'world', 'terrain.ts'].join('/'));
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5);
    g.tp(1500, T.HW_Z + 6, 0); for (let q = 0; q < 100; q++) g.step(0.05);
    const ctor = g.vehicles[0].constructor, spec = g.vehicles[0].spec;
    const wrecks = [0, 12, 25, 40, 55, 70].map((dx, k) => { const w = new ctor(spec, 1560 + dx, T.HW_Z + (k % 2 ? -3 : 3) + (k % 3 ? 2 : -2), k % 2 ? 0.1 : 3.2); w.damage(1000); g.vehicles.push(w); g.scene.add(w.group); return w; });
    for (let q = 0; q < 60; q++) g.step(0.05);
    const svc = g.rescue.service, st = svc.wildStretches[0];
    const info = { stretches: svc.wildStretches.length, spots: svc.closureSpots.filter((s: any) => s.wild).length, built: svc.closuresBuilt };
    const resp = new Set(['Abschleppwagen', 'Feuerwehr', 'Krankenwagen', 'Streifenwagen']);
    const box = (v: any, pad: number) => Math.abs(v.z - st.line) < st.hw + pad && v.x > st.from - pad && v.x < st.to + pad;
    const onRoad = (v: any) => box(v, 0); // auf den Fahrspuren der gesperrten Strecke
    const nearRoad = (v: any) => box(v, 8); // Fahrbahn samt Randstreifen: wer von dort aufrückt, kommt nicht von außen
    const prev = new Map<any, boolean>(), entered: string[] = []; let flats = 0, t = 0, gone = -1;
    const seenFlat = new Set<any>();
    for (const v of g.vehicles) prev.set(v, nearRoad(v));
    for (let i = 0; i < 12000; i++) {
      g.step(0.05); t += 0.05;
      for (const v of g.vehicles) {
        if (v.spec.style === 'flatbed') seenFlat.add(v);
        if (!v.aiControlled || v.wrecked || resp.has(v.spec.name)) continue;
        const now = nearRoad(v), was = prev.get(v);
        if (was === false && onRoad(v) && svc.wildStretches.length) entered.push(`${v.spec.name}@${t.toFixed(0)} x${v.x.toFixed(0)} z${v.z.toFixed(0)}`);
        prev.set(v, now);
      }
      if (wrecks.every((w: any) => !g.vehicles.includes(w))) { gone = t; break; }
    }
    flats = seenFlat.size;
    for (let q = 0; q < 40; q++) g.step(0.05);
    const extra = g.vehicles.filter((v: any) => v.wrecked && !wrecks.includes(v)).length;
    return { info, entered, gone, flats, extra, after: svc.wildStretches.length, left: wrecks.filter((w: any) => g.vehicles.includes(w)).length };
  });
  console.log('LANDSTRASSE', JSON.stringify(out));
  expect(out.info.stretches).toBe(1);
  expect(out.info.spots).toBe(2);
  expect(out.info.built).toBeGreaterThan(0);
  expect(out.entered).toEqual([]); // niemand fährt von außen auf die gesperrte Fahrbahn
  expect(out.gone).toBeGreaterThan(0);
  expect(out.left).toBe(0);
  expect(out.flats).toBeGreaterThan(0);
  expect(out.extra).toBe(0); // keine Folgeunfälle, keine zerstörten Einsatzwagen
  expect(out.after).toBe(0);
});
