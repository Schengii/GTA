import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('Bonn: Deckung hinter einem Auto hält Schüsse ab, Leertaste klettert über Auto und Mauer', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=2&manual'); await page.waitForFunction(() => !!(window as any).__game?.parkour);
  await page.evaluate(async () => {
    const q = (window as any).__game; q.ui.start(); q.ui.setTestMode(true); q.step(0.05); q.setTime(0.5);
    q.tp(-9905, -404, 0); await q.bonn.arrive(-9905, -404); for (let i = 0; i < 10; i++) q.step(0.05);
  });
  const auto = await page.evaluate(async () => {
    const q = (window as any).__game, { Vehicle, VEHICLE_SPECS } = await import(/* @vite-ignore */ '/src/vehicles/vehicle.ts' as string), p = q.player.position, o: any = {};
    const taste = (code: string, an: boolean) => dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code, bubbles: true })), lauf = (n: number) => { for (let i = 0; i < n; i++) q.step(0.05); };
    const ruhe = () => { q.police.clear(); q.wanted.clear(); };
    const x = p.x, z = p.z, v = new Vehicle((VEHICLE_SPECS.sedan ?? Object.values(VEHICLE_SPECS)[0]), x, z + 2, Math.PI / 2); v.group.position.y = p.y; v.sync?.(); q.vehicles.push(v); q.scene.add(v.group); lauf(4); // Wagen quer vor der Figur
    const schuesse = () => { const h0 = (q.stats.health = q.stats.maxHealth); for (let i = 0; i < 30; i++) { q.police.onOfficerFire.forEach((f: any) => f(x + 0.5, z + 14, p.x, p.z)); lauf(3); } const weg = h0 - q.stats.health; q.stats.health = q.stats.maxHealth; ruhe(); return weg; };
    q.player.rotation.y = 0; o.frei = schuesse(); p.set(x, p.y, z); q.player.rotation.y = 0; lauf(1);
    taste('KeyC', true); lauf(2); taste('KeyC', false); lauf(12); const d = q.parkour.deckung; o.an = d.an; o.tief = d.tief; o.hocke = q.parkour.hocke; o.abstand = Math.hypot(p.x - v.x, p.z - v.z);
    o.gedeckt = schuesse(); o.sicht = q.police.copLos(x, z + 14, p.x, p.z); o.vonHinten = q.police.copLos(x, z - 8, p.x, p.z); o.hinweis = document.getElementById('hint')?.textContent;
    taste('Space', true); lauf(1); taste('Space', false); o.klettert = q.parkour.klettert; lauf(40); o.drueben = p.z - v.z; o.y = p.y - v.group.position.y; return o;
  });
  await page.screenshot({ path: 'test-results/deckung-auto.png' });
  console.log('AUTO', JSON.stringify(auto));
  const mauer = await page.evaluate(async () => {
    const q = (window as any).__game, { kletterweg } = await import(/* @vite-ignore */ '/src/gameplay/klettern.ts' as string), { groundHeight } = await import(/* @vite-ignore */ '/src/world/city.ts' as string), o: any = { wege: 0, drueben: 0, verletzt: 0, hoehen: [] };
    const lauf = (n: number) => { for (let i = 0; i < n; i++) q.step(0.05); }, p = q.player.position;
    const u = { strahl: (r: any, m: number) => q.city.rayHit(r, m)?.t ?? null, fest: (x: number, y: number, z: number, r: number) => q.city.solidAt(x, y, z, r), boden: groundHeight };
    for (const [ox, oz] of [[-10020, 596], [-9024, -1042]]) {
      q.tp(ox, oz); await q.bonn.arrive(ox, oz); lauf(6); let n = 0;
      for (let i = 0; i < 1600 && n < 8; i++) {
        const a = i * 2.4, r = 2 + Math.sqrt(i) * 1.3, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r, y = groundHeight(x, z), yaw = (i % 8) * Math.PI / 4;
        if (u.fest(x, y + 0.9, z, 0.5)) continue; const w = kletterweg(u, x, y, z, Math.sin(yaw), Math.cos(yaw)); if (!w || w.kante < 0.9) continue;
        n++; o.wege++; o.hoehen.push(+w.kante.toFixed(1)); q.tp(x, z); q.player.rotation.y = yaw; lauf(3); q.player.rotation.y = yaw; const h = (q.stats.health = q.stats.maxHealth);
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true })); lauf(1); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true })); lauf(50);
        if (Math.hypot(p.x - w.nach[0], p.z - w.nach[2]) < 0.8) o.drueben++; if (q.stats.health < h - 1) o.verletzt++; q.police.clear(); q.wanted.clear();
      }
    }
    return o;
  });
  console.log('MAUER', JSON.stringify(mauer));
  expect(auto.frei).toBeGreaterThan(5);
  expect(auto).toMatchObject({ an: true, tief: true, hocke: true, gedeckt: 0, sicht: false, vonHinten: true, klettert: true });
  expect(auto.drueben).toBeGreaterThan(0.9); expect(Math.abs(auto.y)).toBeLessThan(0.6);
  expect(mauer.wege).toBeGreaterThan(5); expect(mauer.drueben).toBeGreaterThanOrEqual(mauer.wege - 1); expect(mauer.verletzt).toBe(0);
  expect(errors).toEqual([]);
});
