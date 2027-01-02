// Bilder von Beamten in Deckung und beim Klettern in Bonn: node scripts/gegner-bilder.mjs <Ordner> <Port>
import { mkdirSync } from 'node:fs';
import { launchBrowser } from './lib/browser.mjs';
const [dir = 'test-results/gegner', port = '5173'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const b = await launchBrowser({ gpu: true }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=2&manual`); await p.waitForFunction(() => !!window.__game?.parkour, null, { timeout: 90000 });
await p.evaluate(async () => {
  const g = window.__game; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); g.tp(-9905, -404, 0); await g.bonn.arrive(-9905, -404); for (let i = 0; i < 6; i++) g.step(0.05);
  const q = g.player.position, [x, y, z] = [q.x, q.y, q.z], { Vehicle, VEHICLE_SPECS } = await import('/src/vehicles/vehicle.ts'), v = new Vehicle(VEHICLE_SPECS.sedan, x, z + 12, Math.PI / 2); v.group.position.y = y; v.sync?.(); g.vehicles.push(v); g.scene.add(v.group);
  window.B = [0, 1].map((i) => { const o = g.police.spawnOfficerAt(x + i * 2, z + 17, false, false); o.fromCar = true; o.x = x - 1 + i * 2; o.z = z + 17; o.human.group.position.set(o.x, y, o.z); return o; });
  window.L = (n, bis = null) => { for (let i = 0; i < n; i++) { g.wanted.atLeast(60); g.wanted.markLethal(); g.police.unterFeuer = 8; g.stats.health = g.stats.maxHealth; q.set(x, q.y, z); g.step(0.05); if (bis?.()) return true; } return false; };
  window.K = (o, a, r, h) => { const c = g.camera, m = o.human.group.position; c.position.set(m.x + Math.sin(a) * r, m.y + h, m.z + Math.cos(a) * r); c.lookAt(m.x, m.y + 0.9, m.z); c.updateMatrixWorld(); };
});
const bild = async (n) => { await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/${n}.png` }); console.log(n); };
console.log(await p.evaluate(() => { const r = L(300, () => B[0].taktik?.hockt); K(B[0], 0.8, 5.5, 2.4); return r; })); await bild('1 Beamte hinter dem Auto');
console.log(await p.evaluate(() => { const r = L(200, () => B[0].taktik?.auf && B[0].taktik.hock === 0); L(3); K(B[0], 2.3, 5.5, 1.9); return r; })); await bild('2 taucht auf und schießt');
console.log(await p.evaluate(async () => {
  const g = window.__game, { kletterweg } = await import('/src/gameplay/klettern.ts'), { groundHeight } = await import('/src/world/city.ts'), u = { strahl: (r, q) => g.city.rayHit(r, q)?.t ?? null, fest: (x, y, z, r) => g.city.solidAt(x, y, z, r), boden: groundHeight }, ox = -10020, oz = 596; g.police.clear(); g.wanted.clear(); g.tp(ox, oz); await g.bonn.arrive(ox, oz); for (let i = 0; i < 6; i++) g.step(0.05);
  for (let i = 0; i < 1600; i++) { const a = i * 2.4, s = 2 + Math.sqrt(i) * 1.3, x = ox + Math.cos(a) * s, z = oz + Math.sin(a) * s, y = groundHeight(x, z), w = (i % 8) * Math.PI / 4, dx = Math.sin(w), dz = Math.cos(w); if (u.fest(x, y + 0.9, z, 0.5)) continue; const k = kletterweg(u, x, y, z, dx, dz); if (!k || k.kante < 1.5) continue;
    g.tp(k.nach[0] + dx * 2, k.nach[2] + dz * 2); g.wanted.atLeast(8); const o = g.police.spawnOfficerAt(x, z, false, false); o.fromCar = true; o.x = x; o.z = z; o.human.group.position.set(x, y, z); window.B = [o];
    for (let n = 0; n < 60; n++) { g.wanted.atLeast(8); g.step(0.05); if (o.taktik?.y > y + k.kante * 0.75) { K(o, w + 2.4, 4.5, 1.6); return k.kante; } } } return null; })); await bild('3 klettert hinterher');
console.log('Fehler', errs.slice(0, 3)); await b.close();
