import { expect, test } from '@playwright/test';

/** Bonner Münster: durch das Nordportal hinein, die Treppe zum Hochchor hinauf und wieder auf den Platz, alles zu Fuß mit der Taste W. */
test('Bonn: Münster betreten, zum Chor hinauf und wieder hinaus', async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), F = { x: -10105.2, z: -210.77, c: 0.98393, s: -0.17856 }, W = (x: number, z: number): [number, number] => [F.x + x * F.c + z * F.s, F.z - x * F.s + z * F.c], taste = (t: string) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' }));
    g.ui.start(); g.step(0.05); await g.bonn.load(); g.setTime(0.5); const [x, z] = W(-19.7, -16); await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 600 && !g.bonn.muenster; i++) { g.step(0.05); await warte(20); }
    const m = g.bonn.muenster, p = g.player.position, orte: { name: string; rest: number; y: number; in: boolean }[] = [];
    /** Geht geradeaus zum Ziel (Maß des Modells), höchstens 20 Spielsekunden. */
    const gehe = (name: string, lx: number, lz: number) => { const [a, b] = W(lx, lz); taste('keydown'); let rest = 99; for (let i = 0; i < 400; i++) { rest = Math.hypot(a - p.x, b - p.z); if (rest < 0.4) break; const y = p.y; g.tp(p.x, p.z, Math.atan2(a - p.x, b - p.z), y); g.step(0.05); } taste('keyup'); g.police.clear(); g.wanted.clear(); orte.push({ name, rest, y: p.y - 11.2, in: m.in }); };
    for (let i = 0; i < 30; i++) g.step(0.05); const auf = m.auf; gehe('Seitenschiff', -19.7, -9); gehe('Mittelgang West', -31, 0); gehe('Mittelgang', -3, 0); const zu = m.auf; gehe('Treppenfuß', 9.6, 3.2); gehe('Treppe oben', 15.2, 3.2); gehe('Chor', 23, 0); gehe('Altarraum', 31, 0); gehe('zurück', 15.2, -3); gehe('unten', 9.6, -3); gehe('Vierung', -3, 0); gehe('Westen', -31, 0); gehe('Tür', -19.7, -9);
    const wand = (() => { const [a, b] = W(-10, 11); g.tp(a, b, 0, 11.75); taste('keydown'); for (let i = 0; i < 60; i++) g.step(0.05); taste('keyup'); const [c, d] = [p.x - F.x, p.z - F.z]; return c * F.s + d * F.c; })(); { const [a, b] = W(-19.7, -9); g.tp(a, b, 0, 11.75); }
    gehe('Platz', -19.7, -17); return { auf, zu, orte, wand };
  });
  console.log('BONN MUENSTER', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.auf).toBe(1); expect(r.zu).toBe(0);
  for (const o of r.orte) { expect(o.rest, o.name).toBeLessThan(0.45); expect(o.in, o.name).toBe(o.name !== 'Platz'); }
  const y = (n: string) => r.orte.find((o) => o.name === n)!.y; expect(y('Mittelgang')).toBeCloseTo(0.5, 1); expect(y('Chor')).toBeCloseTo(3, 1); expect(y('Altarraum')).toBeCloseTo(3.5, 1); expect(y('Platz')).toBeLessThan(0.3); expect(r.wand).toBeLessThan(11.65);
});
