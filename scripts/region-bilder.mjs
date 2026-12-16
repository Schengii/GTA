// Regionallinien fotografieren: node scripts/region-bilder.mjs <Ordner> [Port] [Filter]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const [dir = 'region', port = '5173', only = ''] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
await p.evaluate(() => { const g = window.__game; g.ui.start(); g.step(0.05); g.setTime(0.5); g.police.clear(); g.wanted.clear(); });
await p.waitForFunction(() => window.__game.regionTrains?.length === 5, null, { timeout: 30000 });
const VIEWS = [
  ['zub-ost-start', [985, 20, 300, 1015, 8, 262]],
  ['zub-ost-kurve', [1150, 40, 330, 1240, 10, 250]],
  ['zub-west-start', [-985, 20, 300, -1010, 8, 262]],
  ['zub-west', [-1000, 40, 70, -1030, 10, 160]],
  ['weg-ost', [905, 16, 300, 960, 1, 252]],
  ['weg-ost-ende', [1020, 14, 290, 1000, 2, 255]],
  ['weg-west', [-860, 16, 300, -930, 1, 252]],
  ['hub-ost', [1345, 30, 70, 1310, 12, 0]],
  ['weiche-r1r2', [1440, 40, -90, 1520, 12, -185]],
  ['kraftwerk', [1470, 24, -150, 1498, 12, -190]],
  ['strecke-r2', [2100, 30, -90, 2350, 15, 30]],
  ['r2-kurven', [2200, 90, 200, 2450, 12, 60]],
  ['strand', [940, 22, 1010, 990, 8, 1060]],
  ['flughafen', [2040, 22, -260, 2080, 12, -300]],
  ['hub-sued', [60, 26, 800, -2, 10, 845]],
  ['flugfeld', [-1020, 40, 60, -1062, 26, 10]],
  ['nord', [300, 40, -1180, 330, 20, -1235]],
];
for (const [n, c] of VIEWS) {
  if (only && !n.includes(only)) continue;
  await p.evaluate(([x, z]) => { const g = window.__game; g.tp(x, z, 0); for (let i = 0; i < 40; i++) g.step(0.1); }, [c[0], c[2]]);
  await p.waitForTimeout(1200);
  await p.evaluate((c) => { const g = window.__game; for (let i = 0; i < 5; i++) g.step(0.05); const k = g.player.position.clone(); g.look(...c); g.player.position.copy(k); }, c);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${dir}/${n}.png` });
}
console.log(errs.length ? errs.slice(0, 5) : 'keine Seitenfehler');
await b.close();
