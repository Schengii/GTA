// Feuerwehr-Fuhrpark: node scripts/feuerwehr-flotte.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/flotte', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game);
const info = await p.evaluate(() => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5); g.tp(0, 0); for (let q = 0; q < 40; q++) g.step(0.05);
  const box = g.city.buildingNear(60, 40, 140, 60);
  let best = null; for (let dx = -120; dx <= 120; dx += 30) for (let dz = -120; dz <= 120; dz += 30) { const bx = g.city.buildingNear(dx, dz, 12, 60); if (bx && bx.h >= 12 && (!best || bx.h > best.h)) best = bx; }
  g.tp(best.x + 40, best.z + 4, 0); for (let q = 0; q < 8; q++) g.step(0.1);
  g.buildingFire.startFire(best); return { h: best.h, x: best.x, z: best.z };
});
console.log('Gebäude', JSON.stringify(info));
const seen = new Set(); const log = [];
for (let i = 0; i < 700; i++) {
  const r = await p.evaluate(() => { const g = window.__game; for (let k = 0; k < 10; k++) g.step(0.05);
    const inc = g.rescue.incidents.find((n) => n.wreck.site);
    return inc ? { ph: inc.phase, cp: inc.fireCrew?.phase ?? '-', fire: inc.fire?.v.spec.name, sup: inc.support?.v.spec.name, lad: inc.fire?.v.ladderK?.toFixed(2), anch: inc.support?.v.anchored } : null; });
  if (!r) { if (i > 40) break; continue; }
  const key = `${r.ph}/${r.cp}/${r.fire}/${r.sup}/${r.anch}`;
  if (!seen.has(key)) { seen.add(key); log.push(`${(i * 0.5).toFixed(1)}s ${key} lad=${r.lad}`);
    if (r.cp === 'spray' || (r.ph === 'fireArrive' && r.sup && r.anch)) {
      await p.evaluate(() => { const g = window.__game, inc = g.rescue.incidents.find((n) => n.wreck.site); const t = inc.fire.v, s = inc.wreck; const keep = g.player.position.clone();
        const dx = t.x - s.x, dz = t.z - s.z, d = Math.hypot(dx, dz) || 1; g.look(t.x + dz / d * 14 + dx / d * 6, 8, t.z - dx / d * 14 + dz / d * 6, t.x, 3, t.z); g.player.position.copy(keep); g.player.visible = true; });
      await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${r.cp}-${i}.png` });
    }
  }
}
console.log(log.join('\n')); console.log('errors', errs.slice(0, 3)); await b.close();
