// Zaun-Hitbox: Spieler auf die Zaunlinie setzen, Fußgänger im Gleisfeld zählen. node scripts/zaun-test.mjs [Port]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const port = process.argv[2] ?? '5173';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto(`http://localhost:${port}/?seed=1&manual&norender`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const r = await p.evaluate(() => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.setTime(0.5);
  g.tp(200, 262, 0); for (let i = 0; i < 40; i++) g.step(0.05);
  const out = [];
  for (const [x, z] of [[200, 266.5], [200.6, 266.4], [205, 290.5], [210, 266.0]]) {
    g.player.position.set(x, g.player.position.y, z); for (let i = 0; i < 4; i++) g.step(0.02);
    out.push({ x, z, nach: +g.player.position.z.toFixed(2) });
  }
  let inGleis = 0, n = 0;
  for (let t = 0; t < 1200; t++) { g.step(0.05); if (t % 40 === 0) for (const q of (g.pedestrians?.list ?? [])) { n++; if (q.group && q.group.position.z > 268 && q.group.position.z < 292 && q.group.position.x > 188 && q.group.position.x < 232) inGleis++; } }
  return { out, n, inGleis };
});
console.log(JSON.stringify(r));
await b.close();
