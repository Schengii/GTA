import { expect, test } from '@playwright/test';

/** Autoradio in Bonn: Sender einschalten, Stau, Falschfahrt und Verfolgung kommen als Meldung ins laufende Programm, Pause hält es an. */
test('Radio: Musik läuft, Stau, Falschfahrer und Verfolgung unterbrechen das Programm', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const an = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load(); await g.bonn.arrive(-9465, 232); g.tp(-9465, 232); for (let k = 0; k < 900 && !(g.bonn.traffic && g.bonn.funk); k++) { g.step(0.05); await warte(30); }
    // gerades Stück Autobahn mit zwei Spuren
    const T = g.bonn.traffic, net = T.roads; let l = -1; for (let q = 0; q < net.good.length && l < 0; q++) { const w = net.way(q); if (net.good[q] && w.cls === 0 && w.name && !(w.flags & 38) && net.graph.edges[q >> 1].len > 60) l = q; }
    const p = net.at(l, 30); await g.bonn.arrive(p.x, p.z); const { VEHICLE_SPECS } = await import('/src/vehicles/vehicle.ts' as string); g.tp(p.x + 3, p.z); g.step(0.05);
    const v = new g.VehicleCls(VEHICLE_SPECS.wagon, p.x, p.z, Math.atan2(p.tx, p.tz)); g.scene.add(v.group); g.vehicles.push(v); v.sync(); const taste = (d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: 'KeyF', key: 'f' }));
    for (let k = 0; k < 6 && g.getDriving() !== v; k++) { g.tp(v.x + Math.cos(v.heading) * 1.8, v.z - Math.sin(v.heading) * 1.8); g.step(0.05); taste(true); g.step(0.05); taste(false); for (let i = 0; i < 60 && g.getDriving() !== v; i++) g.step(0.05); }
    (window as any).radio = { v, p, l, name: net.way(l).name }; return { faehrt: g.getDriving() === v, name: net.way(l).name };
  });
  expect(an.faehrt).toBe(true); await page.keyboard.press('KeyQ'); await page.waitForFunction(() => { const g = (window as any).__game; g.step(0.02); return !!g.radio.sendung?.lauf?.quellen.length; }, null, { timeout: 40_000 });
  const r: any = await page.evaluate(async () => {
    const g = (window as any).__game, { v, p, l, name } = (window as any).radio, s = g.radio.sendung, saetze: string[] = [], warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); s.stimme.an = false; const zeile = document.getElementById('radio')!.textContent!;
    const lauf = async (sek: number, richtung: number, bis?: string) => { for (let i = 0; i < sek * 20; i++) { v.x = p.x; v.z = p.z; v.heading = Math.atan2(p.tx * (richtung || 1), p.tz * (richtung || 1)); v.vx = p.tx * richtung * 15; v.vz = p.tz * richtung * 15; g.stats.health = 200; v.hp = 100; g.step(0.05); const d = s.stand.dran; if (d?.satz && saetze.at(-1) !== d.satz) saetze.push(d.satz); if (i % 20 === 0) await warte(2); if (bis && saetze.some((q) => q.includes(bis))) return true; } return !bis; };
    const st = g.bonn.traffic.roads.staus; for (const q of [...st.liste]) st.liste.splice(st.liste.indexOf(q), 1); const stau = st.bilde(l, 300, 600), out: any = { zeile, name, stau: !!stau };
    out.stauDa = await lauf(90, 0, 'Stau.'); out.falsch = await lauf(60, -1, 'Falschfahrer'); out.entwarnt = await lauf(60, 0, 'besteht nicht mehr');
    g.wanted.atLeast(16); out.jagd = await lauf(60, 0, 'Verfolgung durch die Polizei'); out.kasten = document.getElementById('radiotext')!.style.opacity; const zustand = () => s.ctx.state; out.laeuft = zustand();
    g.radio.setActive(false); await warte(300); out.pause = [zustand(), document.getElementById('radiotext')!.style.opacity]; g.radio.setActive(true); await warte(300); out.weiter = zustand(); out.saetze = saetze; return out;
  });
  const info = JSON.stringify(r); expect(r.zeile, info).toMatch(/^Drachenfels FM · .+/); expect(r.stau, info).toBe(true); expect(r.stauDa, info).toBe(true); expect(r.saetze.some((q: string) => q.startsWith(r.name) && q.includes('Stau')), info).toBe(true);
  expect(r.falsch, info).toBe(true); expect(r.entwarnt, info).toBe(true); expect(r.jagd, info).toBe(true); expect(r.kasten).toBe('1'); expect([r.laeuft, ...r.pause, r.weiter], info).toEqual(['running', 'suspended', '0', 'running']); expect(errors).toEqual([]);
});
