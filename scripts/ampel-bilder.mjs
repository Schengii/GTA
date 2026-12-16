// Ampeln (Fahrzeug- und Fußgängerkopf) fotografieren: node scripts/ampel-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const [dir = 'ampel', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const sig = await p.evaluate(() => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.setTime(0.5);
  for (const [x, z] of [[0, 0], [150, 150], [-150, 150], [300, 0]]) {
    g.tp(x, z, 0); for (let i = 0; i < 30; i++) g.step(0.05);
    for (const c of g.city.chunks.values()) if (c.lens && c.lens.count >= 5) { const m = c.lens.instanceMatrix.array; return { x: m[12], y: m[13], z: m[14] }; }
  }
  return null;
});
console.log(JSON.stringify(sig));
if (sig) {
  await p.evaluate((s) => { const g = window.__game; g.tp(s.x, s.z, 0); for (let i = 0; i < 30; i++) g.step(0.05); }, sig);
  for (const [n, c] of [['a', [4, 1.8, 4]], ['b', [-4, 1.8, 4]], ['c', [4, 1.8, -4]], ['d', [-4, 1.8, -4]]]) {
    await p.evaluate(([s, c]) => { const g = window.__game; const k = g.player.position.clone(); g.look(s.x + c[0], c[1], s.z + c[2], s.x, s.y, s.z); g.player.position.copy(k); }, [sig, c]);
    await p.waitForTimeout(400); await p.screenshot({ path: `${dir}/${n}.png` });
  }
}
await b.close();
