// Löschtrupp-Bilder: node scripts/feuer-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/feuer', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game);
await p.evaluate(() => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5);
  g.tp(0, 0); g.step(0.1); for (let q = 0; q < 40; q++) g.step(0.05);
  const ctor = g.vehicles[0].constructor, spec = g.vehicles[0].spec;
  const w = new ctor(spec, 25, 36, 0.25); w.damage(1000); g.vehicles.push(w); g.scene.add(w.group);
  g.tp(30, 62, 0); g.step(0.05); window.__w = w;
});
const seen = new Set(); const log = [];
for (let i = 0; i < 4000; i++) {
  const r = await p.evaluate(() => {
    const g = window.__game, w = window.__w; for (let k = 0; k < 10; k++) g.step(0.05);
    const inc = g.rescue.incidents.find((n) => n.wreck === w);
    return inc ? { ph: inc.phase, cp: inc.fireCrew?.phase ?? '-', burn: Math.round(w.burn), men: inc.fireCrew?.men.map((m) => m.mode).join(',') ?? '' } : null;
  });
  if (!r) { if (i > 50) break; continue; }
  const key = `${r.ph}/${r.cp}`;
  if (!seen.has(key)) { seen.add(key); log.push(`${(i * 0.5).toFixed(1)}s ${key} burn=${r.burn} ${r.men}`);
    if (r.ph === 'spray' && ['exit', 'attack', 'spray', 'retreat', 'board'].includes(r.cp)) {
      await p.evaluate(() => { const g = window.__game, w = window.__w, inc = g.rescue.incidents.find((n) => n.wreck === w), t = inc.fire.v; const keep = g.player.position.clone();
        const m = inc.fireCrew.men[0].h.group.position, d = Math.hypot(w.x - t.x, w.z - t.z) || 1, ux = (w.x - t.x) / d, uz = (w.z - t.z) / d; g.look(m.x - ux * 6 - uz * 3, 6.5, m.z - uz * 6 + ux * 3, m.x + ux * 3, 0.8, m.z + uz * 3); g.player.position.copy(keep); g.player.visible = true; });
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${dir}/${r.cp}.png` });
    }
  }
}
console.log(log.join('\n')); console.log('errors', errs.slice(0, 3));
await b.close();
