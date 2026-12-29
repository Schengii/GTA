import { expect, test } from '@playwright/test';

/** Haus der Geschichte: von der Allee ins Foyer, über beide Rampen in die Ausstellung und zurück, alles zu Fuß mit der Taste W. */
test('Bonn: durch das Haus der Geschichte bis in die Ausstellung und zurück', async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), F = { x: -8791.4, z: 1581.9, c: -0.6237996592591343, s: 0.7815842789540922 }, W = (x: number, z: number): [number, number] => [F.x + x * F.c + z * F.s, F.z - x * F.s + z * F.c], taste = (t: string) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' }));
    g.ui.start(); g.step(0.05); await g.bonn.load(); g.setTime(0.5); const [x, z] = W(-61.7, 1); await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 900 && !g.bonn.museum; i++) { g.step(0.05); await warte(20); }
    const h = g.bonn.museum, p = g.player.position, orte: { name: string; rest: number; y: number; in: boolean }[] = [];
    /** Geht geradeaus zum Ziel (Maß des Modells), höchstens 25 Spielsekunden. */
    const gehe = (name: string, lx: number, lz: number) => { const [a, b] = W(lx, lz); taste('keydown'); let rest = 99; for (let i = 0; i < 500; i++) { rest = Math.hypot(a - p.x, b - p.z); if (rest < 0.4) break; const y = p.y; g.tp(p.x, p.z, Math.atan2(a - p.x, b - p.z), y); g.step(0.05); } taste('keyup'); g.police.clear(); g.wanted.clear(); orte.push({ name, rest, y: p.y - 11.4, in: h.in }); };
    for (let i = 0; i < 40; i++) g.step(0.05); const auf = h.auf; gehe('Windfang', -61.7, -8); gehe('Anbau', -61, -16); gehe('Foyer', -40, -18); const leute = h.besucher; gehe('Fensterseite', -23, -5.5); gehe('Fuß der Rampe', -22.6, -2.1); gehe('Galerie', -50.4, -2.1); gehe('Café', -50.4, -26); gehe('zweite Rampe', -49.6, -29.3); gehe('Steg', -15.6, -29.3); gehe('großer Balkon', -16, -12); gehe('vor der Ausstellung', -15.6, -27.2);
    gehe('Ausstellung', -12.7, -27.2); gehe('Trümmer', -12.8, -24.2); gehe('Mitte', -2, -23.4); gehe('Weltkugel', -2.6, -17); gehe('Mauer', -7, -12.4);
    gehe('zurück zur Mitte', -2.6, -17); gehe('Mitte 2', -2, -23.4); gehe('Tor', -12.8, -24.2); gehe('Tür', -12.7, -27.2); gehe('Steg zurück', -15.6, -29.3); gehe('Rampe hinab', -49.6, -29.3); gehe('Café zurück', -50.4, -26); gehe('Galerie zurück', -50.4, -2.1); gehe('unten', -22.6, -2.1); gehe('Foyer zurück', -23, -5.5); gehe('Information', -40, -18); gehe('Anbau zurück', -61, -16); gehe('Tür innen', -61.7, -8); gehe('Vorplatz', -61.7, 3); return { auf, orte, leute };
  });
  console.log('BONN MUSEUM', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.auf).toBe(1); expect(r.leute).toBeGreaterThan(5);
  for (const o of r.orte) { expect(o.rest, o.name).toBeLessThan(0.45); expect(o.in, o.name).toBe(o.name !== 'Vorplatz'); }
  const y = (n: string) => r.orte.find((o) => o.name === n)!.y; expect(y('Foyer')).toBeCloseTo(4.2, 1); expect(y('Galerie')).toBeCloseTo(7.2, 1); expect(y('großer Balkon')).toBeCloseTo(11, 1); expect(y('Mauer')).toBeCloseTo(11, 1); expect(y('Information')).toBeCloseTo(4.2, 1); expect(y('Vorplatz')).toBeLessThan(4.2);
});
