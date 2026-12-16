// Polizeiwache und Feuerwache außen und innen: node scripts/wachen-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/wachen', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
await p.evaluate(() => { const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5); });
/** Sucht die nächste Tür der Art `kind` (Raster um den Ursprung). */
const find = (kind) => p.evaluate((kind) => {
  const g = window.__game;
  for (let r = 0; r <= 1500; r += 150) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const x = sx * r, z = sz * r; g.tp(x, z, 0); for (let i = 0; i < 12; i++) g.step(0.05);
    const s = g.city.shopsNear(x, z, 320).find((s) => s.kind === kind);
    if (s) return { x: s.x, z: s.z, nx: s.nx, nz: s.nz };
  }
  return null;
}, kind);
const look = async (name, c) => { await p.evaluate(`(() => { const g = window.__game; const keep = g.player.position.clone(); g.look(...${JSON.stringify(c)}); g.player.position.copy(keep); g.player.visible = true; })()`); await p.waitForTimeout(250); await p.screenshot({ path: `${dir}/${name}.png` }); };
const settle = (pr) => p.evaluate((pr) => { const g = window.__game; g.tp(pr.x + pr.nx * 30, pr.z + pr.nz * 30, 0); for (let i = 0; i < 40; i++) g.step(0.05); }, pr);
const inside = async (kind, pr, shots) => {
  await p.evaluate(([kind, pr]) => { const g = window.__game; g.shop.enter(kind, pr.x, pr.z); for (let i = 0; i < 40; i++) g.step(0.05); }, [kind, pr]);
  await p.waitForTimeout(500);
  const iy = -300, { x, z } = pr;
  for (const [n, c] of shots) await look(`${kind}-innen-${n}`, c.map((v, i) => (i % 3 === 0 ? x + v : i % 3 === 1 ? iy + v : z + v)));
};
for (const kind of (process.env.KINDS ?? 'police,fire').split(',')) {
  const pr = await find(kind);
  console.log(kind, JSON.stringify(pr));
  if (!pr) continue;
  await settle(pr);
  const { x, z, nx, nz } = pr; const tx = -nz, tz = nx;
  await look(`${kind}-aussen-front`, [x + nx * 14 + tx * 6, 3.2, z + nz * 14 + tz * 6, x + nx * 1 - tx * 2, 2.6, z + nz * 1 - tz * 2]);
  await look(`${kind}-aussen-luft`, [x + nx * 34 + tx * 22, 22, z + nz * 34 + tz * 22, x - nx * 6, 4, z - nz * 6]);
  await look(`${kind}-aussen-ecke`, [x + nx * 16 - tx * 18, 5, z + nz * 16 - tz * 18, x - nx * 4, 4, z - nz * 4]);
  await look(`${kind}-aussen-tuer`, [x + nx * 5 + tx * 2, 1.9, z + nz * 5 + tz * 2, x, 1.6, z]);
  await inside(kind, pr, [
    ['start', [0, 1.7, 5.2, 0, 1.2, -2]],
    ['links', [7, 2.4, 4.8, -3, 1.2, -2]],
    ['rechts', [-7, 2.4, 4.8, 3, 1.2, -2]],
    ['tresen', [0, 1.8, 2.5, 0, 1.4, -5]],
    ['zellen', [-1, 1.8, 4.5, -7, 1.2, 1.5]],
    ['hinten', [0, 2, -0.5, 4, 1.4, -5.6]],
  ]);
}
console.log('errors', errs.slice(0, 3)); await b.close();
