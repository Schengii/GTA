// Bilder von Deckung und Klettern in Bonn: node scripts/deckung-bilder.mjs <Ordner> <Port>
import { mkdirSync } from 'node:fs';
import { launchBrowser } from './lib/browser.mjs';
const [dir = 'test-results/deckung', port = '5173'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const b = await launchBrowser({ gpu: true }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=2&manual`); await p.waitForFunction(() => !!window.__game?.parkour, null, { timeout: 90000 });
const X = -9905, Z = -404;
await p.evaluate(async ([X, Z]) => {
  const g = window.__game; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); g.tp(X, Z, 0); await g.bonn.arrive(X, Z);
  const { Vehicle, VEHICLE_SPECS } = await import('/src/vehicles/vehicle.ts'), v = new Vehicle(VEHICLE_SPECS.sedan, X, Z + 2, Math.PI / 2); v.group.position.y = g.player.position.y; v.sync?.(); g.vehicles.push(v); g.scene.add(v.group);
  window.T = (c, an) => dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code: c, bubbles: true })); window.L = (n) => { for (let i = 0; i < n; i++) g.step(0.05); };
}, [X, Z]);
const bild = async (n, k = null) => { await p.evaluate((k) => { const g = window.__game; if (k !== null) { const q = g.player.position, c = g.camera; const a = g.player.rotation.y + k; c.position.set(q.x + Math.sin(a) * 4, q.y + 1.9, q.z + Math.cos(a) * 4); c.lookAt(q.x, q.y + 0.9, q.z); c.updateMatrixWorld(); } }, k); await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/${n}.png` }); console.log(n); };
await p.evaluate(() => { const g = window.__game; L(6); g.player.rotation.y = 0; T('KeyC', true); L(2); T('KeyC', false); L(20); }); await bild('1 hinter dem Auto', 0.9); await p.evaluate(() => L(1)); await bild('2 Blick der Kamera');
await p.evaluate(() => { T('KeyG', true); L(14); }); await bild('3 zielt über das Auto', 2.2); await p.evaluate(() => { T('KeyG', false); L(10); T('Space', true); L(1); T('Space', false); L(9); }); await bild('4 über das Auto', 1.4); await p.evaluate(() => L(40));
// hohe Wand: nächste Hauswand, dann zur Ecke
const ecke = await p.evaluate(async () => { const g = window.__game, { Deckung } = await import('/src/gameplay/deckung.ts'), { groundHeight } = await import('/src/world/city.ts'), u = { strahl: (r, q) => g.city.rayHit(r, q)?.t ?? null, fest: (x, y, z, r) => g.city.solidAt(x, y, z, r), boden: groundHeight }, ox = -10020, oz = 596; g.tp(ox, oz); await g.bonn.arrive(ox, oz); L(6);
  for (let r = 3; r < 30; r += 5) for (let a = 0; a < 6.28; a += 1.3) for (const s of [1, -1]) { const x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r, y = groundHeight(x, z), d = new Deckung(); if (u.fest(x, y + 1, z, 0.5) || !d.rein(u, x, y, z, a) || d.tief) continue; for (let i = 0, q; i < 120; i++) { q = d.update(0.1, u, y, -d.nz * s, d.nx * s, false); if (!q) break; if (d.kante === s) { g.tp(q.x, q.z); const w = Math.atan2(-d.nx, -d.nz); g.player.rotation.y = w; L(2); g.player.rotation.y = w; T('KeyC', true); L(2); T('KeyC', false); L(12); g.setYaw(w + Math.PI); return [q.x, q.z, g.parkour.deckung.kante, g.parkour.deckung.an]; } } } return null; });
console.log('Ecke', ecke); await p.evaluate(() => L(10)); await bild('5 hinter dem Baum', 0.9); await p.evaluate(() => { T('KeyG', true); L(14); }); await bild('6 lehnt sich heraus', 2.4); await p.evaluate(() => { T('KeyG', false); L(10); });
// Gartenmauer
const m = await p.evaluate(async () => { const g = window.__game, { kletterweg } = await import('/src/gameplay/klettern.ts'), { groundHeight } = await import('/src/world/city.ts'), u = { strahl: (r, q) => g.city.rayHit(r, q)?.t ?? null, fest: (x, y, z, r) => g.city.solidAt(x, y, z, r), boden: groundHeight }, ox = -10020, oz = 596; g.tp(ox, oz); await g.bonn.arrive(ox, oz); L(6);
  for (let i = 0; i < 1600; i++) { const a = i * 2.4, r = 2 + Math.sqrt(i) * 1.3, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r, y = groundHeight(x, z), w = (i % 8) * Math.PI / 4; if (u.fest(x, y + 0.9, z, 0.5)) continue; const k = kletterweg(u, x, y, z, Math.sin(w), Math.cos(w)); if (k && k.kante > 1.6) { g.tp(x, z); g.player.rotation.y = w; L(3); g.player.rotation.y = w; T('Space', true); L(1); T('Space', false); L(7); return k.kante; } } return null; });
console.log('Mauer', m); await bild('7 greift die Mauer', 2.4); await p.evaluate(() => L(8)); await bild('8 über die Mauer', 1.4);
console.log('Fehler', errs.slice(0, 3)); await b.close();
