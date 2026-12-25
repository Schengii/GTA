// Ansichten der Rheinaue: node scripts/rheinaue-bilder.mjs <Ordner> <Port> [Namensteil …]
import { mkdirSync } from 'node:fs';
import { launchBrowser } from './lib/browser.mjs';
const [dir = 'test-results/rheinaue', port = '5173', ...nur] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
// Name: [Kamera x, z, Höhe über dem Boden, Ziel x, z, Höhe über dem Boden, Tageszeit]
const ORTE = {
  'luft-west': [-7900, 2150, 130, -7560, 1950, 0], 'luft-ost': [-6950, 2300, 130, -7250, 2450, 0], 'luft-see': [-7450, 1650, 110, -7560, 1980, 0], 'luft-spiel': [-7500, 2350, 90, -7350, 2150, 0],
'boote': [-7690, 1893, 2.2, -7665, 1905, 1], 'kaskade': [-7492, 1986, 2, -7495, 2013, 3], 'loeffel': [-7490, 2050, 1.7, -7497, 2038, 2],
  'japan': [-7580, 2110, 1.7, -7568, 2150, 1], 'japan-teich': [-7603, 2133, 1.7, -7570, 2147, 2], 'rosen': [-7105, 2640, 2, -7075, 2612, 1], 'restaurant': [-7238, 2412, 1.8, -7265, 2386, 4], 'biergarten': [-7236, 2447, 1.8, -7256, 2430, 1.5],
  'turm': [-7385, 1765, 1.7, -7405, 1741, 6], 'wappen': [-7722, 2010, 1.7, -7735, 1994, 5], 'graeber': [-7524, 2085, 1.7, -7529, 2060, 1.5], 'buehne': [-7575, 2050, 2, -7583, 2085, 2],
  'bruecke-3': [-7598, 1812, 2.4, -7602, 1834, 1], 'bruecke-4': [-7345, 1918, 2.4, -7364, 1931, 1], 'spiel-gross': [-7186, 2587, 3, -7203, 2564, 2], 'spiel-klein': [-7078, 2392, 2.5, -7095, 2370, 1.5], 'spiel-balken': [-7283, 2228, 2.2, -7294, 2252, 0.5], 'bruecke-auf': [-7355, 1901, 1.8, -7372, 1955, 1],
  'skate': [-6592, 2604, 4, -6612, 2580, 2], 'skate-innen': [-6632, 2580, 2, -6612, 2584, 2], 'tische': [-7478, 1699, 1.8, -7471, 1693, 0.6], 'plan': [-7674, 2030, 1.7, -7674, 2025, 1.4], 'weiser': [-7372, 2151, 1.7, -7376, 2148, 2],
  'ufer-1': [-7660, 1862, 2, -7690, 1840, 2], 'ufer-2': [-7480, 1905, 2, -7440, 1935, 1], 'ufer-3': [-7215, 1935, 2, -7260, 1900, 1], 'gaense': [-7503, 1909, 1.6, -7514, 1910, 0], 'schwaene': [-7280, 1897, 1.8, -7271, 1906, 0], 'wiesengaense': [-7672, 1811, 1.2, -7678, 1815, 0.2], 'kaskade-nah': [-7499, 2001, 2, -7494, 2013, 2.5], 'ponton-nah': [-7376, 1921, 1.4, -7364, 1931, 1], 'rosen-see': [-7486, 1924, 1.6, -7492, 1929, 0], 'luft-ufer': [-7480, 1830, 45, -7400, 1950, 0],
  'rhein-schiff': [-7575, 1628, 2.5, -7480, 1415, 4], 'rhein-luft': [-7850, 1640, 60, -7990, 1330, 0], 'anleger': [-8022, 1462, 2.2, -8045, 1424, 2], 'anleger-steg': [-8055, 1455, 1.8, -8046, 1428, 1], 'bienenhaus': [-7722, 2041, 1.8, -7712, 2029, 1.5], 'beet': [-7697, 2051, 1.7, -7690, 2043, 0.4],
  'wiese': [-7500, 2100, 1.7, -7480, 2080, 0], 'wiese-ost': [-7000, 2070, 1.7, -6970, 2050, 0], 'rheinwiese': [-7450, 1690, 1.8, -7420, 1660, 0], 'tretboot': [-7502, 1888, 2.4, -7502, 1864, 0], 'picknick': [-7494.5, 2037, 1.7, -7499, 2033, 0.3], 'ballspiel': [-7571, 2012, 1.8, -7581, 2006, 1.2], 'abend-see': [-7490, 1905, 2, -7450, 1935, 2, 0.77], 'nacht-anleger': [-8022, 1462, 2.2, -8045, 1424, 2, 0.95], 'abend-wiese': [-7485, 2045, 1.8, -7499, 2033, 1, 0.77],
};
const b = await launchBrowser({ gpu: true }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=2&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 90000 });
await p.evaluate(() => { const g = window.__game; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); });
for (const [name, [x, z, h, tx, tz, th, t = 0.5]] of Object.entries(ORTE)) {
  if (nur.length && !nur.some((n) => name.includes(n))) continue;
  const luft = h > 40;
  const info = await p.evaluate(async ([x, z, t]) => { const g = window.__game; g.tp(x, z, 0); await g.bonn.arrive(x, z); for (let i = 0; i < 20; i++) { g.setTime(t); g.step(0.05); if (i % 5 === 0) await new Promise((ok) => setTimeout(ok, 30)); } g.police.clear(); g.wanted.clear(); }, luft ? [tx, tz, t] : [x, z, t]);
  for (let k = 0; k < (luft ? 12 : 7); k++) { await p.evaluate(() => { for (let i = 0; i < 4; i++) window.__game.step(0.05); }); await p.waitForTimeout(250); }
  await p.evaluate(async ([x, z, h, tx, tz, th]) => { const g = window.__game, T = (await import('/src/world/terrain.ts')).terrainHeight, keep = g.player.position.clone(); g.look(x, T(x, z) + h, z, tx, T(tx, tz) + th, tz); g.player.position.copy(keep); g.player.visible = false; }, [x, z, h, tx, tz, th]);
  await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${name}.png` }); console.log(name, info ?? '');
}
console.log('Fehler', errs.slice(0, 3)); await b.close();
