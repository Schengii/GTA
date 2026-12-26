import { expect, test } from '@playwright/test';

/** Linienbus in Bonn: an der Haltestelle Markt warten, einsteigen, bis zum nächsten Halt fahren, am Bordstein aussteigen. */
test('Bonn: mit dem Linienbus fahren', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=6&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, key = (code: string) => { for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); g.step(0.05); } }, calm = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, pause = () => new Promise((ok) => setTimeout(ok, 1)), x0 = -9888, z0 = -338;
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); await g.bonn.arrive(x0, z0); g.tp(x0, z0); for (let i = 0; i < 600 && !g.bonn.traffic?.busse; i++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
    // Fahrplan so stellen, dass die 604 eine halbe Minute vor dem Markt ist
    const B = g.bonn.traffic.busse, l = B.linien.find((q: any) => q.linie === '604' && q.halte.some((h: any, k: number) => k > 0 && k < q.halte.length - 2 && h.name === 'Markt')), h = l.halte.findIndex((q: any) => q.name === 'Markt'), o = B.halteNah(l.halte[h].x, l.halte[h].z, 30)[0], x = o.x - o.dz * o.q, z = o.z + o.dx * o.q;
    const warte = () => { g.player.position.x = x; g.player.position.z = z; calm(); }, bus = () => B.fahrer.find((f: any) => f.linie === l); B.vorbei.clear(); B.uhr = 3000 + l.versatz + l.halte[h].ab - 32; g.tp(x, z);
    let hinweis = ''; for (let i = 0; i < 2400 && !(bus()?.dwell > 1 && bus().h === h); i++) { g.step(0.05); warte(); if (i === 60) hinweis = B.prompt(x, z)?.hint ?? ''; if (i % 40 === 0) await pause(); }
    const f = bus(); if (!f) return { hinweis, drin: false }; const an = { x: f.vehicle.x, z: f.vehicle.z, dwell: f.dwell }; key('KeyB'); const drin = g.riding === f.vehicle || !!g.riding, ziel = f.linie.halte[h + 1].name; let ab = false, hatte = 0;
    for (let i = 0; i < 6000 && !(ab && f.dwell > 1); i++) { g.step(0.05); calm(); if (f.h === h + 1) ab = true; hatte = Math.max(hatte, f.vehicle.speed); if (i % 40 === 0) await pause(); }
    const name = f.halt.name, v = f.vehicle; key('KeyB'); const p = g.player.position, dx = p.x - v.x, dz = p.z - v.z; return { hinweis, an, drin, name, ziel, hatte, raus: !g.riding, sichtbar: g.player.visible, rechts: -(dx * Math.cos(v.heading) - dz * Math.sin(v.heading)), weit: Math.hypot(v.x - an.x, v.z - an.z) };
  }) as any;
  console.log('Bonn Bus', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.hinweis).toContain('604 nach'); expect(r.drin).toBe(true); expect(r.name).toBe(r.ziel); expect(r.weit).toBeGreaterThan(80); expect(r.hatte).toBeGreaterThan(5);
  expect(r.raus).toBe(true); expect(r.sichtbar).toBe(true); expect(r.rechts).toBeGreaterThan(1.5); // Ausstieg auf der Bordsteinseite
});
