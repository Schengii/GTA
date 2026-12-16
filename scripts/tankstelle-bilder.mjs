// Tankstellenbrand: node scripts/tankstelle-bilder.mjs <Ordner> <Port>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const [dir = 'test-results/tank', port = '5173'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game);
const found = await p.evaluate(async () => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5);
  // Tankstelle suchen: Spieler im Umkreis versetzen, bis Säulen geladen sind
  for (let r = 0; r < 60; r++) {
    const x = (r % 8) * 120 - 400, z = Math.floor(r / 8) * 120 - 300;
    g.tp(x, z, 0); for (let q = 0; q < 6; q++) g.step(0.1);
    const c = g.city.pumpColumnsNear(x, z, 150)[0];
    if (c) return { x, z, c };
  }
  return null;
});
console.log('Tankstelle', JSON.stringify(found));
if (!found) { await b.close(); process.exit(1); }
await p.evaluate((f) => { const g = window.__game; g.tp(f.c.x + 18, f.c.z + 6, 0); for (let q = 0; q < 10; q++) g.step(0.1); }, found);
const seen = new Set(); const log = [];
await p.evaluate((f) => { window.__game.buildingFire.ignite(f.c, false); }, found);
for (let i = 0; i < 1500; i++) {
  const r = await p.evaluate(() => {
    const g = window.__game, bf = g.buildingFire; for (let k = 0; k < 10; k++) g.step(0.05);
    const inc = g.rescue.incidents.find((n) => n.wreck.site);
    return { fuses: bf.fuses.length, sites: bf.sites.length, ph: inc?.phase ?? '-', cp: inc?.fireCrew?.phase ?? '-', cop: inc?.copState ?? '-', amb: (inc?.ambState ?? "-") + ":" + (inc?.crew?.phase ?? "-"), burn: bf.sites[0] ? Math.round(bf.sites[0].v.burn) : -1 };
  });
  const key = `${r.sites}/${r.ph}/${r.cp}/${r.cop}/${r.amb}`;
  if (!seen.has(key)) { seen.add(key); log.push(`${(i * 0.5).toFixed(1)}s ${key} burn=${r.burn}`);
    const shot = ['burn', 'spray'].includes(r.ph) && !['doors'].includes(r.cp) ? `${r.ph}-${r.cp}` : null;
    if (shot) {
      for (const [k, [ox, oz, hd]] of [[0, 24, Math.PI], [1, -24, 0], [2, 26, Math.PI]].entries()) {
        await p.evaluate(([ox, oz, hd]) => { const g = window.__game, s = g.buildingFire.sites[0]; if (!s) return; g.tp(s.box.x + (oz === 26 ? 20 : 0), s.box.z + (oz === 26 ? ox : oz === -24 ? oz : ox), oz === 26 ? hd + 1.5 : hd); for (let q = 0; q < 4; q++) g.step(0.05); }, [ox, oz, hd]);
        await p.screenshot({ path: `${dir}/${shot}-${k}.png` });
      }
    }
  }
  if (r.sites === 0 && i > 60 && seen.size > 3) break;
}
console.log(log.join('\n')); console.log('errors', errs.slice(0, 3));
await b.close();
