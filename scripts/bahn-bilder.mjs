// Bahn, Bahnhof, Straßenbahn und Bus aus festen Ansichten fotografieren.
// Aufruf: node scripts/bahn-bilder.mjs <Ordner> [Port] [Filter]   (Dev-Server muss laufen)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'test-results/bahn', port = process.argv[3] ?? '5173', only = process.argv[4];
mkdirSync(out, { recursive: true });
const VIEWS = [
  { name: '01-hbf-ueberblick', cam: [-75, 16, 232], at: [-38, 1, 285] },
  { name: '02-bahnsteig-nah', cam: [-14, 3, 262], at: [-45, 2, 280] },
  { name: '03-bahnuebergang', cam: [38, 3.5, 246], at: [55, 1, 275] },
  { name: '04-gleise-strecke', cam: [200, 3, 250], at: [260, 1, 280] },
  { name: '05-hbf-platz', cam: [-60, 14, 190], at: [-38, 0, 240] },
  { name: '07-abfahrtstafel', cam: [-24, 1.8, 276.5], at: [-55, 3.1, 276.5] },
  { name: '08-signal', cam: [-14, 2.4, 266], at: [-12, 3.4, 273.5] },
  { name: '09-zaun', cam: [150, 2.4, 262], at: [190, 1.2, 268] },
  { name: '10-zaun-luft', cam: [120, 30, 230], at: [190, 0, 275] },
  { name: '11-bahnsteig-ausstattung', cam: [-30, 2.2, 264], at: [-40, 1.3, 270] },
  { name: '12-haltelinie', cam: [35, 5, 232], at: [38, 0, 266] },
  { name: '13-weiche-hbf', cam: [-150, 12, 250], at: [-100, 0, 281] },
  { name: '14-weiche-nah', cam: [-122, 4, 262], at: [-108, 0, 278] },
  { name: '15-marktplatz', cam: [-500, 11, 236], at: [-472, 1, 280] },
  { name: '06-bahnhof-westend', cam: [-870, 10, 235], at: [-844, 1, 280] },
];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://localhost:${port}/?seed=1&manual`);
await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate(() => { const q = window.__game; q.ui.start(); q.step(0.05); });
for (const v of VIEWS.filter((x) => !only || x.name.includes(only))) {
  await page.evaluate((v) => { const q = window.__game; q.tp(v.at[0], v.at[2]); q.setTime(0.5); for (let i = 0; i < 40; i++) q.step(0.1); q.look(...v.cam, ...v.at); }, v);
  await page.waitForTimeout(1500);
  await page.evaluate((v) => window.__game.look(...v.cam, ...v.at), v);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${v.name}.png` });
}
if (errors.length) console.log('Fehler:', errors.slice(0, 5));
await browser.close();
