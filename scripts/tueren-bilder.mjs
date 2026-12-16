// Gebäudetüren: node scripts/tueren-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/tueren', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game);
const shops = await p.evaluate(() => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.setTime(0.5);
  const seen = new Map();
  for (let r = 0; r < 25; r++) { g.tp((r % 5) * 90 - 180, Math.floor(r / 5) * 90 - 180, 0); for (let q = 0; q < 4; q++) g.step(0.1);
    for (const s of g.city.shopsNear(g.player.position.x, g.player.position.z, 130)) if (!seen.has(s.kind)) seen.set(s.kind, { x: s.x, z: s.z, nx: s.nx, nz: s.nz, kind: s.kind }); }
  return [...seen.values()];
});
console.log(shops.map((s) => s.kind).join(','));
for (const s of shops.slice(0, 14)) {
  await p.evaluate((s) => { const g = window.__game; g.tp(s.x + s.nx * 7, s.z + s.nz * 7, 0); for (let q = 0; q < 6; q++) g.step(0.1);
    const keep = g.player.position.clone(); g.look(s.x + s.nx * 7, 1.7, s.z + s.nz * 7, s.x, 1.8, s.z); g.player.position.copy(keep); g.player.visible = true; }, s);
  await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/${s.kind}.png` });
}
console.log('errors', errs.slice(0, 3)); await b.close();
