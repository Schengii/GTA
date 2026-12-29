import { expect, test } from '@playwright/test';

/** Bonner Innenstadt: Läden an Markt, Sternstraße und Remigiusstraße betreten, einkaufen und wieder vor derselben Tür stehen. */
test('Bonn: Läden der Innenstadt sind begehbar und tragen innen ihren Namen', async ({ page }) => {
  test.setTimeout(180_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), druck = (c: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); g.step(0.02); window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); };
    g.ui.start(); g.step(0.05); await g.bonn.load(); g.setTime(0.5); const out: any[] = [], arten = new Set<string>(), hint = () => document.getElementById('hint')?.textContent ?? '';
    const besuch = async (ort: string, d: any) => {
      g.setTime(0.5); g.tp(d.x + d.nx * 0.5, d.z + d.nz * 0.5, Math.atan2(-d.nx, -d.nz)); for (let i = 0; i < 6; i++) g.step(0.05); g.police.clear(); g.wanted.clear();
      const vor = { y: g.player.position.y, hint: hint() }; druck('KeyE'); for (let i = 0; i < 200 && !g.shop.state().interior; i++) { g.step(0.05); await warte(5); }
      const innen = g.shop.state().interior; g.player.position.set(d.x, g.player.position.y, d.z - 0.9); g.step(0.05); const tresen = hint(); druck('KeyE'); g.step(0.05);
      const menu = g.shop.state().menu, titel = document.querySelector('.sh-title')?.textContent ?? ''; g.stats.money = 5000; g.stats.health = 30; druck(d.kind === 'clothes' ? 'Digit2' : 'Digit1'); const bezahlt = 5000 - g.stats.money; druck('KeyE'); g.step(0.05);
      g.player.position.set(d.x, g.player.position.y, d.z + 5.1); g.step(0.05); druck('KeyE'); for (let i = 0; i < 60 && g.shop.state().interior; i++) g.step(0.05); for (let i = 0; i < 6; i++) g.step(0.05);
      const p = g.player.position; out.push({ ort, kind: d.kind, name: d.name, vor, innen, tresen, menu, titel, bezahlt, draussen: !g.shop.state().interior, weg: Math.hypot(p.x - d.x, p.z - d.z), hoehe: p.y - vor.y, tuer: d.y });
    };
    for (const [ort, x, z] of [['Markt', -9600, -385], ['Sternstraße', -9878, -454], ['Remigiusstraße', -9685, -302]] as const) {
      await g.bonn.arrive(x, z); g.tp(x, z); g.step(0.05); const nah = g.city.shopsNear(x, z, 200).sort((a: any, b: any) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); await besuch(ort, nah[0]);
      for (const d of nah) if (!arten.has(d.kind)) { arten.add(d.kind); await besuch(ort, d); }
    }
    return out;
  });
  console.log('BONN LAEDEN', JSON.stringify(r)); expect(errors).toEqual([]); expect(new Set(r.map((q) => q.kind)).size).toBeGreaterThan(14);
  for (const q of r) {
    const wo = `${q.ort} ${q.kind} ${q.name}`; expect(q.vor.hint, wo).toContain(q.name); expect(q.innen, wo).toBe(true); expect(q.draussen, wo).toBe(true); expect(q.weg, wo).toBeLessThan(1); expect(Math.abs(q.hoehe), wo).toBeLessThan(0.6);
    if (q.menu) expect(q.titel, wo).toContain(q.name);
  }
  for (const k of ['bakery', 'clothes', 'pharmacy', 'tavern']) { const q = r.find((s) => s.kind === k); if (q) { expect(q.menu, k).toBe(k); expect(q.bezahlt, k).toBeGreaterThan(0); } }
});
