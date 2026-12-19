// Alle Fahrzeugtypen einzeln fotografieren (3/4 vorn, Seite, Heck): node scripts/fahrzeug-galerie.mjs <Ordner> <Port> [Filter]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
// CREW=1 setzt die Besatzung hinein, NAH=0.7 rückt die Kamera heran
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
  const S = g.SPECS, mil = 0x56653d, fire = (name, length, fireKind) => ({ ...S.firetruck, name, length, fireKind }); // Abwandlungen, die nicht in SPECS stehen
  window.__specs = { ...S, leiter: fire('Drehleiter', 10.4, 'ladder'), tanker: fire('Tanklöschfahrzeug', 9.2, 'tanker'), ruest: fire('Rüstwagen', 7.6, 'rescue'), milTruck: { ...S.truck, name: 'Militär-LKW', color: mil },
    geld: { ...S.van, name: 'Geldtransporter', color: 0x2f5a3a }, bau: { ...S.van, name: 'Baustellenwagen', color: 0xff7a00 }, streife: { ...S.sedan, name: 'Streifenwagen', style: 'police', color: 0x1b2a4a },
    milSuv: { ...S.suv, name: 'Militärfahrzeug', style: 'armored', color: mil, length: 5.0, width: 2.1, bodyH: 0.85 }, suvPanzer: { ...S.suv, name: 'Gepanzerter SUV', style: 'armored', color: 0x16191d, length: 5.0, width: 2.1, bodyH: 0.85 } };
  window.__spot = best; return Object.keys(window.__specs); });
await p.evaluate((c) => { window.__crew = c; }, !!process.env.CREW);
console.log('Platz', await p.evaluate(() => JSON.stringify(window.__spot)));
for (const n of names) {
  if (filter && !filter.split(',').includes(n)) continue;
  const ok = await p.evaluate((n) => { const g = window.__game; const ctor = g.vehicles[0]?.constructor ?? null; if (!ctor) return false;
    if (window.__gv) { g.scene.remove(window.__gv.group); const i = g.vehicles.indexOf(window.__gv); if (i >= 0) g.vehicles.splice(i, 1); }
    const px = g.player.position.x, pz = g.player.position.z; const v = new ctor(window.__specs[n], px + 12, pz, 0); v.aiControlled = !!window.__crew; g.vehicles.push(v); g.scene.add(v.group); window.__gv = v; v.sync?.(); g.step(0.02); return true; }, n);
  if (!ok) { console.log('kein Fahrzeug als Vorlage'); break; }
  const views = [['v', 1], ['s', 2], ['h', 3]];
  for (const [tag, k] of views) {
    await p.evaluate(([k, nah]) => { const g = window.__game, v = window.__gv, L = v.spec.length, keep = g.player.position.clone(), R = Math.max(5, L * 1.25 + 2) * nah;
      const ang = k === 1 ? 0.75 : k === 2 ? Math.PI / 2 : Math.PI + 0.75; // relativ zur Fahrtrichtung (z vorn)
      const a = v.heading + ang, cx = v.x + Math.sin(a) * R, cz = v.z + Math.cos(a) * R;
      const gy = v.group.position.y; g.look(cx, gy + 2.6, cz, v.x, gy + 0.9, v.z); g.player.position.copy(keep); g.player.visible = false; if (!document.getElementById('nurBild')) { const c = [...document.querySelectorAll('canvas')].sort((p, q) => q.width - p.width)[0], st = document.createElement('style'); c.dataset.bild = '1'; st.id = 'nurBild'; st.textContent = 'body * { visibility: hidden !important } canvas[data-bild] { visibility: visible !important }'; document.head.append(st); } }, [k, +(process.env.NAH ?? 1)]);
    await p.waitForTimeout(350);
    await p.screenshot({ path: `${dir}/${n}-${tag}.png` });
  }
  console.log('ok', n);
}
console.log('errors', errs.slice(0, 3)); await b.close();
