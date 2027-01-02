import { expect, test } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('Bonn: Beamte klettern über Mauern und gehen unter Beschuss hinter Autos in Deckung', async ({ page }) => {
  test.setTimeout(180_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=2&manual'); await page.waitForFunction(() => !!(window as any).__game?.parkour);
  const r = await page.evaluate(async () => {
    const q = (window as any).__game, { kletterweg } = await import(/* @vite-ignore */ '/src/gameplay/klettern.ts' as string), { groundHeight } = await import(/* @vite-ignore */ '/src/world/city.ts' as string), { Vehicle, VEHICLE_SPECS } = await import(/* @vite-ignore */ '/src/vehicles/vehicle.ts' as string);
    q.ui.start(); q.ui.setTestMode(true); q.step(0.05); q.setTime(0.5); const o: any = { mauern: [], deckung: {} }, p = q.player.position, ox = -10020, oz = 596;
    const ruhe = () => { q.police.clear(); q.wanted.clear(); }, leben = () => { q.stats.health = q.stats.maxHealth; };
    q.tp(ox, oz); await q.bonn.arrive(ox, oz); for (let i = 0; i < 6; i++) q.step(0.05);
    const u = { strahl: (a: any, m: number) => q.city.rayHit(a, m)?.t ?? null, fest: (x: number, y: number, z: number, a: number) => q.city.solidAt(x, y, z, a), boden: groundHeight };
    for (let i = 0; i < 1600 && o.mauern.length < 5; i++) { // Spieler hinter einer Mauer, ein Beamter 4 m davor
      const a = i * 2.4, s = 2 + Math.sqrt(i) * 1.3, x = ox + Math.cos(a) * s, z = oz + Math.sin(a) * s, y = groundHeight(x, z), w = (i % 8) * Math.PI / 4, dx = Math.sin(w), dz = Math.cos(w);
      if (u.fest(x, y + 0.9, z, 0.5) || u.fest(x - dx * 3, y + 0.9, z - dz * 3, 0.5)) continue; const k = kletterweg(u, x, y, z, dx, dz); if (!k || k.kante < 1.3) continue; if (u.strahl({ ox: x, oy: y + 0.6, oz: z, dx: -dx, dy: 0, dz: -dz }, 3.6) !== null || Math.abs(groundHeight(x - dx * 3, z - dz * 3) - y) > 0.6) continue; // freier Anlauf
      const zx = k.nach[0] + dx * 1.5, zz = k.nach[2] + dz * 1.5; if (u.fest(zx, groundHeight(zx, zz) + 0.9, zz, 0.5)) continue;
      ruhe(); leben(); q.tp(zx, zz); q.wanted.atLeast(8); const b = q.police.spawnOfficerAt(x - dx * 3, z - dz * 3, false, false); b.fromCar = true; b.x = x - dx * 3; b.z = z - dz * 3; b.human.group.position.set(b.x, y, b.z); let hoch = 0, t = -1;
      for (let n = 0; n < 200; n++) { q.step(0.05); leben(); q.wanted.atLeast(8); if (b.taktik?.y != null) hoch = Math.max(hoch, b.taktik.y - y); p.set(zx, p.y, zz); if (Math.hypot(b.x - zx, b.z - zz) < 1.6) { t = n * 0.05; break; } }
      o.mauern.push([+k.kante.toFixed(1), +hoch.toFixed(1), +t.toFixed(1)]);
    }
    // Feuergefecht auf dem Markt: ein Wagen zwischen Beamten und Spieler
    ruhe(); q.tp(-9905, -404); await q.bonn.arrive(-9905, -404); for (let i = 0; i < 6; i++) q.step(0.05); const x = p.x, z = p.z;
    const v = new Vehicle(VEHICLE_SPECS.sedan, x, z + 12, Math.PI / 2); v.group.position.y = p.y; v.sync?.(); q.vehicles.push(v); q.scene.add(v.group);
    const b = q.police.spawnOfficerAt(x + 1, z + 17, false, false); b.fromCar = true; b.x = x + 1; b.z = z + 17; b.shootCd = 0; const d = o.deckung; d.sterne = 0; d.hockt = d.auf = d.schuss = d.beimHocken = 0; let dauer = 0; q.police.onOfficerFire.push(() => { d.schuss++; if (b.taktik?.hockt) d.beimHocken++; });
    for (let n = 0; n < 260; n++) { q.wanted.atLeast(60); q.wanted.lethal = true; if (q.wanted.lethalT !== undefined) q.wanted.lethalT = 30; q.police.unterFeuer = 8; leben(); p.set(x, p.y, z); d.sterne = Math.max(d.sterne, q.wanted.stars); const t0 = performance.now(); q.step(0.05); dauer = Math.max(dauer, performance.now() - t0); if (b.taktik?.hockt) { d.hockt++; d.ort = [+(b.x - v.x).toFixed(1), +(b.z - v.z).toFixed(1)]; } else if (b.taktik?.ort) d.auf++; }
    d.ende = [+(b.x - x).toFixed(1), +(b.z - z).toFixed(1), b.state]; d.laengsterSchritt = Math.round(dauer); return o;
  });
  console.log(JSON.stringify(r)); await page.screenshot({ path: 'test-results/gegnertaktik.png' });
  expect(r.mauern.length).toBeGreaterThanOrEqual(3); expect(r.mauern.filter((m: number[]) => m[2] >= 0 && m[1] > 1).length).toBeGreaterThanOrEqual(r.mauern.length - 1);
  expect(r.deckung.hockt).toBeGreaterThan(20); expect(r.deckung.auf).toBeGreaterThan(20); expect(r.deckung.schuss).toBeGreaterThan(0); expect(r.deckung.beimHocken).toBe(0);
  expect(errors).toEqual([]);
});
