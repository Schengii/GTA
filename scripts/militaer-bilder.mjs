// Militärbasis außen und innen: node scripts/militaer-bilder.mjs <Ordner> <Port> [Filter]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/militaer', port = '5173', filter = ''] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
await p.evaluate((t) => { const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(t); }, Number(process.env.TIME ?? 0.5));
const settle = (x, z) => p.evaluate(([x, z]) => { const g = window.__game; g.tp(x, z, 0); for (let i = 0; i < 60; i++) g.step(0.05); }, [x, z]);
const look = async (name, c) => { if (filter && !name.includes(filter)) return; await p.evaluate(`(() => { const g = window.__game; const keep = g.player.position.clone(); g.look(...${JSON.stringify(c)}); g.player.position.copy(keep); g.player.visible = true; })()`); await p.waitForTimeout(250); await p.screenshot({ path: `${dir}/${name}.png` }); };
const X0 = 3052, Z0 = 60;
const gy = await p.evaluate(() => { const g = window.__game; g.tp(3100, 120, 0); for (let i = 0; i < 20; i++) g.step(0.05); return g.player.position.y; });
await settle(X0 + 60, 120);
await p.waitForTimeout(1500);
await p.evaluate(() => { for (let i = 0; i < 10; i++) window.__game.step(0.05); });
const outside = [
  ['tor-west', [X0 - 22, 4, 125, X0, 2.5, 115]],
  ['tor-sued', [X0 + 33, 4, 212, X0 + 33, 2.5, 190]],
  ['hof', [X0 + 10, 8, 150, X0 + 55, 2, 110]],
  ['hallen', [X0 + 50, 12, 112, X0 + 50, 4, 86]],
  ['kaserne', [X0 + 56, 5, 140, X0 + 56, 2.5, 152]],
  ['kommando', [3110, 5, 135, 3154, 4, 112]],
  ['luft', [X0 + 100, 90, 230, X0 + 100, 0, 120]],
  ['vorfeld', [3180, 22, 190, 3235, 3, 120]],
  ['flieger-hallen', [3233, 9, 125, 3233, 5, 88]],
  ['container', [X0 + 22, 6, 62, X0 + 6, 1.5, 80]],
  ['tanks', [3140, 5, 140, 3160, 1.5, 152]],
  ['bahn', [3120, 8, 205, 3190, 1, 181]],
];
for (const [n, c] of outside) await look(`aussen-${n}`, c.map((v, i) => (i % 3 === 1 ? v + gy : v)));
const doors = { military: [3154 - 8.8, 112], armory: [X0 + 22, 170 - 22 - 5.75], barracks: [X0 + 56, 170 - 22 - 5.75], infirmary: [X0 + 90, 170 - 22 - 5.75] };
for (const [kind, [x, z]] of Object.entries(doors)) {
  if (process.env.KINDS && !process.env.KINDS.split(',').includes(kind)) continue;
  await settle(x, z);
  await p.evaluate(([kind, x, z]) => { const g = window.__game; g.shop.enter(kind, x, z); for (let i = 0; i < 40; i++) g.step(0.05); }, [kind, x, z]);
  await p.waitForTimeout(500);
  const iy = -300;
  for (const [n, c] of [['start', [0, 1.7, 5.2, 0, 1.2, -2]], ['links', [7, 2.4, 4.8, -3, 1.2, -2]], ['rechts', [-7, 2.4, 4.8, 3, 1.2, -2]], ['tresen', [0, 1.8, 2.5, 0, 1.4, -5]], ['hinten', [0, 2, -0.5, 4, 1.4, -5.6]]])
    await look(`${kind}-innen-${n}`, c.map((v, i) => (i % 3 === 0 ? x + v : i % 3 === 1 ? iy + v : z + v)));
  await p.evaluate(() => window.__game.shop.leave?.());
}
console.log('Seitenfehler:', errs.length ? errs : 'keine');
await b.close();
