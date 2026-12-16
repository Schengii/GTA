// Gefängnis außen und innen: node scripts/gefaengnis-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/knast', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const pr = await p.evaluate(() => { const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5);
  for (const [x, z] of [[400, -700], [500, -800], [300, -600], [400, -500]]) { g.tp(x, z, 0); for (let i = 0; i < 20; i++) g.step(0.05); const s = g.city.shopsNear(x, z, 400).find((s) => s.kind === 'prison'); if (s) { window.__pr = s; return { x: s.x, z: s.z }; } }
  return null; });
console.log('Gefängnis', JSON.stringify(pr));
if (!pr) { await b.close(); process.exit(1); }
const look = async (name, c) => { await p.evaluate(`(() => { const g = window.__game; const keep = g.player.position.clone(); g.look(...${JSON.stringify(c)}); g.player.position.copy(keep); g.player.visible = true; })()`); await p.waitForTimeout(700); await p.screenshot({ path: `${dir}/${name}.png` }); };
await p.evaluate((pr) => { const g = window.__game; g.tp(pr.x, pr.z + 40, 0); for (let i = 0; i < 40; i++) g.step(0.05); }, pr);
const { x, z } = pr; const cz = z - 5.2;
await look('aussen-tor', [x - 6, 4, z + 30, x, 5, cz]);
await look('aussen-luft', [x - 55, 38, z + 55, x, 4, cz]);
await look('aussen-ecke', [x + 38, 10, z + 38, x + 12, 6, cz + 2]);
await look('hof', [x - 14, 7, z + 15, x + 6, 1.5, z + 10]);
await look('eingang', [x + 5, 2.6, z + 15, x, 2.2, z - 1]);
await look('turm', [x + 30, 13, z + 28, x + 21, 12, z + 16]);
await look('hof-luft', [x + 30, 26, z + 40, x, 2, z + 4]);
await look('aussen-hinten', [x + 40, 18, cz - 60, x, 5, cz]);
await p.evaluate((pr) => { const g = window.__game; g.shop.enter('prison', pr.x, pr.z); for (let i = 0; i < 40; i++) g.step(0.05); }, pr);
await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/innen-start.png` });
const iy = -300;
await look('innen-zelle', [x - 2.5, iy + 1.7, z + 2.6, x - 7.5, iy + 1.1, z + 1.2]);
await look('innen-tuer', [x + 1, iy + 1.7, z - 3.5, x, iy + 1.5, z + 5]);
await look('innen-rechts', [x - 1, iy + 2.0, z + 1.5, x + 7.5, iy + 1.2, z - 0.5]);
await look('innen-a', [x + 7, iy + 2.4, z + 4.8, x - 3, iy + 1.2, z - 2]);
await look('innen-b', [x - 7, iy + 2.4, z + 4.8, x + 3, iy + 1.2, z - 2]);
await look('innen-c', [x, iy + 2, z + 5, x - 6, iy + 1.2, z + 1]);
console.log('errors', errs.slice(0, 3)); await b.close();
