// Rettungshubschrauber: node scripts/heli-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/heli', port = '5173'] = process.argv.slice(2);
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
  window.__ws = [[25, 36, 0.25], [25, 100, 0.1], [25, -30, 0.3]].map(([x, z, h]) => { const w = new ctor(spec, x, z, h); w.damage(1000); w.burn = 0; g.vehicles.push(w); g.scene.add(w.group); return w; });
  g.tp(30, 62, 0); g.step(0.05);
});
console.log('start');
const seen = new Set(); const log = [];
for (let i = 0; i < 1500; i++) {
  const r = await p.evaluate(() => { const g = window.__game; for (let k = 0; k < 10; k++) g.step(0.05);
    const inc = g.rescue.incidents.find((n) => n.heliOp); if (!inc) return window.__seenHeli ? 'end' : null; window.__seenHeli = true; const o = inc.heliOp;
    return { hp: o.heli.phase, cp: o.heli.crew?.phase ?? '-', cop: o.copState, cd: !!o.cordon?.build.done, amb: inc.ambState, y: Math.round(o.heli.y - 0), x: Math.round(o.heli.x), z: Math.round(o.heli.z), lz: o.lz, w: [inc.wreck.x, inc.wreck.z] }; });
  if (i === 1) await p.evaluate(() => window.__game.rescue.incidents.forEach((n) => { n.dead = false; }));
  if (i % 6 === 2 && i < 40) console.log(i, await p.evaluate(() => JSON.stringify(window.__game.rescue.incidents.map((n) => [n.ambState, n.copState, !!n.heliOp, !!n.injured, Math.round(n.age)]))));
  if (r === 'end') break;
  if (!r) { if (i > 200) { console.log('kein Heli', await p.evaluate(() => JSON.stringify(window.__game.rescue.incidents.map((n) => [n.ambState, n.copState, !!n.heliOp, !!n.injured])))); break; } continue; }
  const key = `${r.hp}/${r.cp}/${r.cop}/${r.cd}`;
  if (!seen.has(key)) { seen.add(key); log.push(`${(i * 0.5).toFixed(1)}s ${key} amb=${r.amb} heli=(${r.x},${r.y},${r.z}) lz=(${Math.round(r.lz.x)},${Math.round(r.lz.z)})`);
    if (['hold', 'land', 'load'].includes(r.hp)) {
      await p.evaluate(() => { const g = window.__game, inc = g.rescue.incidents.find((n) => n.heliOp), h = inc.heliOp.heli; const keep = g.player.position.clone();
        g.look(h.x + 12, h.y + 5, h.z + 14, h.x, h.y + 1, h.z); g.player.position.copy(keep); g.player.visible = true; });
      await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${r.hp}-${r.cp}-${i}.png` });
    }
  }
}
console.log(log.join('\n')); console.log('errors', errs.slice(0, 3)); await b.close();
