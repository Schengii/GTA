import { expect, test } from '@playwright/test';

/** Bonner Hauptbahnhof: vom Vorplatz über die Freitreppe durch die Empfangshalle zum Bahnsteig an Gleis 1 und zurück, alles zu Fuß mit der Taste W. */
test('Bonn: durch die Empfangshalle zu Gleis 1 und zurück', async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), F = { x: -10292.9, z: -90.75, c: -0.887053, s: 0.4616675 }, W = (x: number, z: number): [number, number] => [F.x + x * F.c + z * F.s, F.z - x * F.s + z * F.c], taste = (t: string) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' }));
    g.ui.start(); g.step(0.05); await g.bonn.load(); g.setTime(0.5); const [x, z] = W(0, 4); await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 700 && !g.bonn.halle; i++) { g.step(0.05); await warte(20); }
    const h = g.bonn.halle, p = g.player.position, orte: { name: string; rest: number; y: number; in: boolean }[] = [];
    /** Geht geradeaus zum Ziel (Maß des Modells), höchstens 20 Spielsekunden. */
    const gehe = (name: string, lx: number, lz: number) => { const [a, b] = W(lx, lz); taste('keydown'); let rest = 99; for (let i = 0; i < 400; i++) { rest = Math.hypot(a - p.x, b - p.z); if (rest < 0.4) break; const y = p.y; g.tp(p.x, p.z, Math.atan2(a - p.x, b - p.z), y); g.step(0.05); } taste('keyup'); g.police.clear(); g.wanted.clear(); orte.push({ name, rest, y: p.y - 9.2, in: h.in }); };
    for (let i = 0; i < 40; i++) g.step(0.05); const auf = [...h.offen]; gehe('Vorhalle', 0, -0.4); gehe('Halle', 0, -7); const leute = h.besucher, zuege = g.bonn.bahn.abfahrten('Hauptbahnhof').length; gehe('Durchgang', 0, -13.2); gehe('oben', 0, -16.8); gehe('Bahnsteig', 0, -21.5); gehe('Kante', 0, -25.5);
    gehe('zurück am Bahnsteig', 5.11, -21.5); gehe('rechte Tür', 5.11, -17); gehe('Stufen hinab', 4, -13); gehe('an der Auskunft', 3.4, -9.2); gehe('zwischen den Bänken', 1.2, -4.4); gehe('Eingang', 3.19, -3); gehe('Vorplatz', 2.8, 4.2); return { auf, orte, leute, zuege };
  });
  console.log('BONN BAHNHOF', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.auf.slice(0, 3)).toEqual([1, 1, 1]); expect(r.auf.slice(3)).toEqual([0, 0, 0]); expect(r.leute).toBeGreaterThan(3); expect(r.zuege).toBeGreaterThan(5);
  const draussen = ['Bahnsteig', 'Kante', 'zurück am Bahnsteig', 'Vorplatz'], y = (n: string) => r.orte.find((o) => o.name === n)!.y; for (const o of r.orte) { expect(o.rest, o.name).toBeLessThan(0.45); expect(o.in, o.name).toBe(!draussen.includes(o.name)); }
  expect(y('Halle')).toBeCloseTo(0.9, 1); expect(y('oben')).toBeCloseTo(1.86, 1); expect(y('Bahnsteig')).toBeCloseTo(1.86, 1); expect(y('Vorplatz')).toBeLessThan(0.3);
});
