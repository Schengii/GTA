// Bildrate ohne V-Sync-Grenze messen, je Ansicht mit und ohne Lichteffekte (und Grafikstufe).
// Aufruf: node scripts/fps-messung.mjs [Port] [Breite] [Höhe]   (Dev-Server muss laufen)
import { chromium } from '@playwright/test';

const port = process.argv[2] ?? '5199';
const W = Number(process.argv[3] ?? 1280), H = Number(process.argv[4] ?? 720);
const SPOTS = [
  { name: 'stadt-tag', t: 0.5, cam: [40, 1.7, 40], at: [70, 8, 56] },
  { name: 'stadt-nacht', t: 0.9, cam: [40, 1.7, 40], at: [70, 8, 56] },
  { name: 'stadt-weit', t: 0.6, cam: [-60, 90, -60], at: [150, 10, 150] },
  { name: 'fahrbahn-regen', t: 0.9, rain: 1, cam: [57, 1.6, 22], at: [57, 1.2, 140] },
];
const MODES = [
  { name: 'hoch+effekte', quality: 2, effects: true },
  { name: 'hoch', quality: 2, effects: false },
  { name: 'mittel+effekte', quality: 1, effects: true },
];

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
for (const mode of MODES) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.addInitScript((m) => { localStorage.setItem('gta-settings-v1', JSON.stringify({ quality: m.quality, effects: m.effects })); }, mode);
  await page.goto(`http://localhost:${port}/?seed=1&manual`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
  await page.evaluate(() => { const q = window.__game; q.ui.start(); q.step(0.05); });
  const row = [];
  for (const s of SPOTS) {
    await page.evaluate((s) => { const q = window.__game; q.tp(s.at[0], s.at[2]); for (let i = 0; i < 6; i++) q.step(0.05); q.setTime(s.t); const r = s.rain ?? 0; q.weather.rain = r; q.weather.target = r; q.wet.value = r; q.step(0.05); q.look(...s.cam, ...s.at); }, s);
    await page.waitForTimeout(1500);
    const fps = await page.evaluate((s) => new Promise((res) => {
      const q = window.__game; let n = 0; const t0 = performance.now();
      const f = () => { q.look(...s.cam, ...s.at); n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); };
      requestAnimationFrame(f);
    }), s);
    row.push(`${s.name} ${fps.toFixed(0)}`);
  }
  console.log(mode.name.padEnd(16), row.join(' · '));
  await page.close();
}
await browser.close();
