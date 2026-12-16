// Alle Fahrzeugtypen einzeln fotografieren (3/4 vorn, Seite, Heck): node scripts/fahrzeug-galerie.mjs <Ordner> <Port> [Filter]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/galerie', port = '5173', filter = ''] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game?.SPECS, null, { timeout: 60000 });
const names = await p.evaluate(() => { const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5); let best = null;
  for (let x = 600; x <= 2400 && !best; x += 100) for (const z of [-300, 0, 300, 600]) { g.tp(x, z, 0); g.step(0.05); const y0 = g.player.position.y; let ok = y0 > 4; for (const [dx, dz] of [[20, 0], [-20, 0], [0, 20], [0, -20]]) { g.tp(x + dx, z + dz, 0); g.step(0.05); if (Math.abs(g.player.position.y - y0) > 0.4) ok = false; } if (ok) { best = [x, z]; break; } }
  if (best) { g.tp(best[0], best[1], 0); for (let i = 0; i < 60; i++) g.step(0.05); }
  window.__spot = best; return Object.keys(g.SPECS); });
console.log('Platz', await p.evaluate(() => JSON.stringify(window.__spot)));
for (const n of names) {
  if (filter && !filter.split(',').includes(n)) continue;
  const ok = await p.evaluate((n) => { const g = window.__game; const ctor = g.vehicles[0]?.constructor ?? null; if (!ctor) return false;
    if (window.__gv) { g.scene.remove(window.__gv.group); const i = g.vehicles.indexOf(window.__gv); if (i >= 0) g.vehicles.splice(i, 1); }
    const px = g.player.position.x, pz = g.player.position.z; const v = new ctor(g.SPECS[n], px + 12, pz, 0); v.anchored = true; g.vehicles.push(v); g.scene.add(v.group); window.__gv = v; v.sync?.(); return true; }, n);
  if (!ok) { console.log('kein Fahrzeug als Vorlage'); break; }
  const views = [['v', 1], ['s', 2], ['h', 3]];
  for (const [tag, k] of views) {
    await p.evaluate(([k]) => { const g = window.__game, v = window.__gv, L = v.spec.length, keep = g.player.position.clone(), R = Math.max(5, L * 1.25 + 2);
      const ang = k === 1 ? 0.75 : k === 2 ? Math.PI / 2 : Math.PI + 0.75; // relativ zur Fahrtrichtung (z vorn)
      const a = v.heading + ang, cx = v.x + Math.sin(a) * R, cz = v.z + Math.cos(a) * R;
      const gy = v.group.position.y; g.look(cx, gy + 2.6, cz, v.x, gy + 0.9, v.z); g.player.position.copy(keep); g.player.visible = false; }, [k]);
    await p.waitForTimeout(350);
    await p.screenshot({ path: `${dir}/${n}-${tag}.png` });
  }
  console.log('ok', n);
}
console.log('errors', errs.slice(0, 3)); await b.close();
