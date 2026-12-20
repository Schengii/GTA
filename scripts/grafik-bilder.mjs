// Feste Ansichten fotografieren, um Grafikänderungen vorher/nachher zu vergleichen.
// Aufruf: node scripts/grafik-bilder.mjs <Zielordner> [Port]   (Dev-Server muss auf dem Port laufen, Standard 5199)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] ?? 'test-results/grafik';
const port = process.argv[3] ?? '5199';
const only = process.argv[4]; // optional: regulärer Ausdruck auf den Namen (mehrere Läufe mit verschiedenen Filtern gehen parallel)
mkdirSync(out, { recursive: true });

/** Ansicht: Tageszeit, Regen, Kamera (cx, cy, cz) relativ zum Boden am Blickziel, Blickziel (tx, ty, tz). */
const VIEWS = [
  { name: '01-strasse-mittag', t: 0.5, rain: 0, cam: [31, 2.2, 60], at: [31, 1.5, 130] },
  { name: '02-strasse-abend', t: 0.74, rain: 0, cam: [31, 2.2, 60], at: [31, 1.5, 130] },
  { name: '03-strasse-nacht', t: 0.9, rain: 0, cam: [31, 2.2, 60], at: [31, 1.5, 130] },
  { name: '04-strasse-regen', t: 0.45, rain: 1, cam: [31, 2.2, 60], at: [31, 1.5, 130] },
  { name: '05-kreuzung-oben', t: 0.4, rain: 0, cam: [0, 40, 0], at: [80, 0, 80] },
  { name: '06-stadt-weit', t: 0.62, rain: 0, cam: [-60, 90, -60], at: [150, 10, 150] },
  { name: '07-gebaeude-nah', t: 0.55, rain: 0, cam: [40, 1.7, 40], at: [70, 8, 56] },
  { name: '09-kreuzung-nacht', t: 0.9, rain: 0, cam: [40, 1.7, 40], at: [70, 8, 56] },
  { name: '10-kreuzung-nacht-regen', t: 0.92, rain: 1, cam: [40, 1.7, 40], at: [70, 4, 56] },
  { name: '11-meer-abend', t: 0.72, rain: 0, cam: [300, 8, 1500], at: [300, 0, 1800], wild: true },
  { name: '12-strasse-nass-abend', t: 0.71, rain: 0.6, cam: [40, 1.7, 40], at: [70, 3, 56] },
  { name: '13-gegenlicht-abend', t: 0.705, rain: 0, cam: [300, 38, 55], sun: true },
  { name: '15-fahrbahn-nacht-regen', t: 0.9, rain: 1, cam: [57, 1.6, 22], at: [57, 1.2, 140] },
  { name: '14-skyline-nacht', t: 0.9, rain: 0, cam: [-60, 90, -60], at: [150, 10, 150] },
  { name: '16-fenster-tag', t: 0.5, rain: 0, cam: [55, 7, 78], at: [44, 9, 92] },
  { name: '17-fenster-nacht', t: 0.9, rain: 0, cam: [55, 7, 78], at: [44, 9, 92] },
  { name: '18-fassade-tag', t: 0.45, rain: 0, cam: [117, 2, 100], at: [104, 9, 80] },
  { name: '19-fassade-nacht', t: 0.9, rain: 0, cam: [117, 2, 100], at: [104, 9, 80] },
  { name: '23-riesenrad', t: 0.6, rain: 0, cam: [970, 4, 985], at: [1030, 12, 1060], wild: true },
  { name: '24-riesenrad-nacht', t: 0.88, rain: 0, cam: [970, 4, 985], at: [1030, 12, 1060], wild: true },
  { name: '25-leuchtturm-nacht', t: 0.9, rain: 0, cam: [1020, 5, 1085], at: [1076, 10, 1140], wild: true },
  { name: '27-laden-spaet', t: 0.98, rain: 0, cam: [117, 2, 100], at: [104, 3, 88] },
  { name: '20-fernsehturm', t: 0.45, rain: 0, cam: [118, 3, -22], at: [86, 62, 24] },
  { name: '21-fernsehturm-nacht', t: 0.9, rain: 0, cam: [118, 3, -22], at: [86, 62, 24] },
  { name: '22-fernsehturm-fern', t: 0.6, rain: 0, cam: [-330, 70, -420], at: [86, 80, 24] },
  { name: '26-laden-abend', t: 0.82, rain: 0, cam: [117, 2, 100], at: [104, 3, 88] },
  { name: '28-altstadt', t: 0.45, rain: 0, cam: [-206, 3.5, -386], at: [-182, 2, -350] },
  { name: '29-hafen', t: 0.45, rain: 0, cam: [-384, 3.5, 110], at: [-364, 1, 145] },
  { name: '30-fernsehturm-platz', t: 0.4, rain: 0, cam: [66, 6, 4], at: [86, 4, 24] },
  { name: '31-park-nah', t: 0.45, rain: 0, cam: [64, 1.9, 2], at: [80, 1.2, 16] },
  { name: '32-strasse-nah', t: 0.45, rain: 0, cam: [57, 1.7, 56], at: [52, 0, 80] },
  { name: '33-hohlweg-nacht', t: 0.9, rain: 0, cam: [55, 1.8, 130], at: [55, 4, 60] },
  { name: '34-hohlweg-nacht-regen', t: 0.92, rain: 1, cam: [55, 1.8, 130], at: [55, 4, 60] },
  { name: '40-rasthof', t: 0.45, rain: 0, cam: [1908, 5, 318], at: [1960, 2, 295], wild: true },
  { name: '41-rasthof-nacht', t: 0.9, rain: 0, cam: [1908, 5, 318], at: [1960, 2, 295], wild: true },
  { name: '42-tafelberg', t: 0.6, rain: 0, cam: [2330, 5, 250], at: [2420, 18, -100], wild: true },
  { name: '43-bogen', t: 0.4, rain: 0, cam: [2861, 2, 600], at: [2861, 8, 636], wild: true },
  { name: '44-sandsturm', t: 0.5, rain: 0, cam: [1890, 4, 240], at: [1945, 4, 290], dust: 1, wild: true },
  { name: '45-nebel-stadt', t: 0.4, rain: 0, cam: [55, 3, -60], at: [86, 10, 24], fog: 1 },
  { name: '46-schiffe', t: 0.5, rain: 0, cam: [985, 6, 1140], at: [900, 6, 1500], wild: true },
  { name: '47-tonnen-nacht', t: 0.9, rain: 0, cam: [985, 4, 1145], at: [985, 3, 1250], wild: true },
  { name: '48-duene', t: 0.7, rain: 0, cam: [2300, 5, 640], at: [2162, 12, 574], wild: true },
  { name: '49-kiosk', t: 0.5, rain: 0, cam: [1972, 2, 304], at: [1984, 2, 282], wild: true },
  { name: '50-hochhaus-strasse', t: 0.45, rain: 0, cam: [55, 1.8, -60], at: [92, 50, -88] },
  { name: '51-hochhaus-mitte', t: 0.45, rain: 0, cam: [55, 48, -60], at: [88, 46, -88] },
  { name: '52-hochhaus-reihe', t: 0.6, rain: 0, cam: [-10, 70, -70], at: [40, 40, 10] },
  { name: '53-hochhaus-nacht', t: 0.85, rain: 0, cam: [55, 48, -60], at: [88, 46, -88] },
  { name: '54-hochhaus-reihe-nacht', t: 0.85, rain: 0, cam: [-10, 70, -70], at: [40, 40, 10] },
  { name: '08-wueste', t: 0.45, rain: 0, cam: [2000, 6, 60], at: [2100, 0, 120], wild: true },
];

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${port}/?seed=1&manual`);
await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
await page.evaluate(() => { const q = window.__game; q.ui.start(); q.step(0.05); });

for (const v of VIEWS.filter((x) => !only || new RegExp(only).test(x.name))) {
  if (v.sun) { // Blick genau zur Sonne (wie sunSkyDir in render/sky.ts)
    const a = (v.t - 0.25) * Math.PI * 2, d = [Math.cos(a) * 0.8, Math.sin(a), 0.35], l = Math.hypot(...d);
    v.at = v.cam.map((c, i) => c + (d[i] / l) * 200);
  }
  await page.evaluate((v) => {
    const q = window.__game;
    q.tp(v.at[0], v.at[2]);
    for (let i = 0; i < 6; i++) q.step(0.05);
    const gy = q.player.position.y - 0.1;
    window.__gy = v.wild ? gy : 0;
    q.setTime(v.t);
    q.weather.rain = v.rain; q.weather.target = v.rain;
    q.weather.fog = q.weather.fogTarget = v.fog ?? 0; q.weather.dust = q.weather.dustTarget = v.dust ?? 0;
    q.wet.value = v.rain;
    for (let i = 0; i < 4; i++) q.step(0.05);
    q.look(v.cam[0], v.cam[1] + (v.wild ? gy : 0), v.cam[2], v.at[0], v.at[1] + (v.wild ? gy : 0), v.at[2]);
  }, v);
  await page.waitForTimeout(1500);
  await page.evaluate((v) => {
    const q = window.__game;
    const gy = window.__gy;
    q.look(v.cam[0], v.cam[1] + gy, v.cam[2], v.at[0], v.at[1] + gy, v.at[2]);
  }, v);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${v.name}.png` });
  const info = await page.evaluate(() => window.__game.info());
  console.log(v.name, `calls ${info.calls}`, `tris ${Math.round(info.tris / 1000)}k`);
}
if (errors.length) console.log('Fehler:', errors.slice(0, 5));
await browser.close();
