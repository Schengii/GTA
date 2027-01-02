// Wege am Rheinufer: node scripts/rheinwege-bilder.mjs <Ordner> <Port> [Namensteil …] (je Bild rund 3 s, drei Seiten gleichzeitig)
import { mkdirSync } from 'node:fs';
import { launchBrowser } from './lib/browser.mjs';
const [dir = 'test-results/rheinwege', port = '5173', ...nur] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
// Name: [Kamera x, z, Höhe über dem Boden, Ziel x, z, Höhe über dem Boden]; der Blick geht am Weg entlang
const ORTE = {
  stresemann: [-8341, 1320, 1.7, -8385, 1296, 1], spiritus: [-9285, 320, 1.7, -9292, 270, 1], gronau: [-8911, 868, 1.7, -8945, 832, 1], nord: [-9580, -688, 1.7, -9588, -740, 1], beuel: [-9161, -809, 1.7, -9168, -860, 1],
  beuel2: [-9138, -659, 1.7, -9128, -610, 1], oberkassel: [-5350, 2763, 1.7, -5320, 2800, 1], sandt: [-5340, 3939, 1.7, -5325, 3985, 1], plittersdorf: [-5315, 4093, 1.7, -5310, 4140, 1], mehlem: [-3563, 7766, 1.7, -3590, 7722, 1],
  'luft-zoll': [-9440, 60, 28, -9320, 120, 0], 'luft-beuel': [-9060, -700, 28, -9180, -780, 0],
};
const liste = Object.entries(ORTE).filter(([n]) => !nur.length || nur.some((q) => n.includes(q))), b = await launchBrowser({ gpu: true }), errs = [];
await Promise.all([0, 1, 2].map(async () => {
  if (!liste.length) return; const p = await b.newPage({ viewport: { width: 900, height: 506 } }); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://localhost:${port}/?seed=2&manual`); await p.waitForFunction(() => !!window.__game, null, { timeout: 90000 });
  await p.evaluate(() => { const g = window.__game; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); });
  for (let e; (e = liste.shift());) { const [name, [x, z, h, tx, tz, th]] = e;
    await p.evaluate(async ([x, z]) => { const g = window.__game; g.tp(x, z, 0); await g.bonn.arrive(x, z); g.police.clear(); g.wanted.clear(); }, [x, z]);
    for (let k = 0; k < 6; k++) { await p.evaluate(() => { window.__game.setTime(0.5); for (let i = 0; i < 4; i++) window.__game.step(0.05); }); await p.waitForTimeout(120); }
    await p.evaluate(async ([x, z, h, tx, tz, th]) => { const g = window.__game, T = (await import('/src/world/terrain.ts')).terrainHeight, keep = g.player.position.clone(); g.look(x, T(x, z) + h, z, tx, T(tx, tz) + th, tz); g.player.position.copy(keep); g.player.visible = false; }, [x, z, h, tx, tz, th]);
    await p.waitForTimeout(250); await p.screenshot({ path: `${dir}/${name}.png` }); console.log(name); }
}));
console.log('Fehler', errs.slice(0, 3)); await b.close();
