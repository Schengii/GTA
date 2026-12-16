// Haltestellen und Bahnsteige: node scripts/haltestellen-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/halte', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game && !!window.__game.stopDecor, null, { timeout: 60000 }).catch(() => {});
const shot = async (name, fn) => { await p.evaluate(fn); await p.waitForTimeout(600); await p.screenshot({ path: `${dir}/${name}.png` }); };
await p.evaluate(() => { const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5); });
const spots = await p.evaluate(() => { const g = window.__game, f = g.stopDecor.fixed[0]; const sig = g.stationFx.signals[3];
  return { tram: { x: f.x, z: f.z }, rail: { x: g.stationFx.xs[1], z: sig.z - 2.9 } }; });
console.log(JSON.stringify(spots));
// Tram
await shot('tram', () => { const g = window.__game, f = g.stopDecor.fixed[0]; g.tp(f.x, f.z + 6, Math.PI); for (let i = 0; i < 40; i++) g.step(0.05); });
await p.evaluate(() => window.__game.stopDecor.tick = 0);
// Bus: nächste Haltestelle suchen
const bus = await p.evaluate(() => { const g = window.__game; for (let r = 0; r < 12; r++) { g.tp(r * 60 - 200, 20 + (r % 3) * 60, 0); for (let i = 0; i < 30; i++) g.step(0.05); const s = g.city.busStopsNear(g.player.position.x, g.player.position.z, 90)[0]; if (s) return s; } return null; });
console.log('bus', JSON.stringify(bus));
const look = async (name, fn) => { await p.evaluate(`(() => { const g = window.__game; const keep = g.player.position.clone(); const c = (${fn.toString()})(g); g.look(...c); g.player.position.copy(keep); g.player.visible = true; })()`); await p.waitForTimeout(600); await p.screenshot({ path: `${dir}/${name}.png` }); };
if (bus) await p.evaluate(() => { const g = window.__game; g.tp(g.city.busStopsNear(g.player.position.x, g.player.position.z, 90)[0].x, g.city.busStopsNear(g.player.position.x, g.player.position.z, 90)[0].z, 0); for (let i = 0; i < 40; i++) g.step(0.05); });
if (bus) await look('bus', (g) => { const s = g.city.busStopsNear(g.player.position.x, g.player.position.z, 90)[0], rx = -s.dz, rz = s.dx;
  const tx = s.x + s.dx * 3 + rx * 4.4, tz = s.z + s.dz * 3 + rz * 4.4; return [s.x - s.dx * 5 - rx * 3, 2.6, s.z - s.dz * 5 - rz * 3, tx, 1.4, tz]; });
if (bus) await look('bus2', (g) => { const s = g.city.busStopsNear(g.player.position.x, g.player.position.z, 90)[0], rx = -s.dz, rz = s.dx;
  const tx = s.x + s.dx * 3 + rx * 4.4, tz = s.z + s.dz * 3 + rz * 4.4; return [s.x + s.dx * 9 + rx * 4.5, 2.2, s.z + s.dz * 9 + rz * 4.5, tx - s.dx * 2, 1.2, tz - s.dz * 2]; });
await p.evaluate(() => { const g = window.__game; g.tp(g.stationFx.xs[1], g.stationFx.signals[3].z - 2.9 + 4.5, 0); for (let i = 0; i < 40; i++) g.step(0.05); });
await look('bahnsteig', (g) => { const z = g.stationFx.signals[3].z - 2.9 + 4.5, x = g.stationFx.xs[1]; return [x - 19, 1.9, z + 1, x + 4, 1.4, z]; });
await look('bahnsteig2', (g) => { const z = g.stationFx.signals[3].z - 2.9 + 4.5, x = g.stationFx.xs[1]; return [x + 6, 1.6, z - 1.2, x - 8, 1.1, z + 1]; });
await look('tram2', (g) => { const f = g.stopDecor.fixed[0]; return [f.x + 9, 2.4, f.z + 8, f.x, 1.3, f.z]; });
console.log('errors', errs.slice(0, 3)); await b.close();
