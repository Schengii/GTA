// Bildrate zweier Stände im direkten Wechsel messen (einzelne Läufe streuen je nach Auslastung um 20 %).
// Aufruf: node scripts/fps-vergleich.mjs <Port alt> <Port neu> [Durchgänge]   (zwei laufende Dev-Server, z. B. einer im Worktree)
import { launchBrowser } from './lib/browser.mjs';

const ports = [process.argv[2], process.argv[3]], rounds = Number(process.argv[4] ?? 8), MS = 900;
const SPOTS = [
  { name: 'stadt-tag', t: 0.5, cam: [40, 1.7, 40], at: [70, 8, 56] },
  { name: 'hochhaus-nah', t: 0.45, cam: [55, 48, -60], at: [88, 46, -88] },
  { name: 'hochhaus-reihe-nacht', t: 0.85, cam: [-10, 70, -70], at: [40, 40, 10] },
];
const median = (a) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const browser = await launchBrowser({ gpu: true, vsync: false });
const pages = await Promise.all(ports.map(async (port) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => {
    localStorage.setItem('gta-settings-v1', JSON.stringify({ quality: 2, effects: true }));
    // Seite anhalten können: im Headless-Chrome zeichnen sonst beide Seiten gleichzeitig weiter
    const raf = window.requestAnimationFrame.bind(window); let held = [], halt = false;
    window.requestAnimationFrame = (f) => (halt ? (held.push(f), 0) : raf((t) => (halt ? held.push(f) : f(t))));
    window.__halt = (on) => { halt = on; if (!on) { const h = held; held = []; h.forEach((f) => raf(f)); } };
  });
  await page.goto(`http://localhost:${port}/?seed=1&manual`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
  await page.evaluate(() => { const q = window.__game; q.ui.start(); q.step(0.05); });
  return page;
}));
for (const s of SPOTS) {
  for (const page of pages) {
    await page.evaluate(() => window.__halt(false));
    await page.evaluate((s) => { const q = window.__game; q.tp(s.at[0], s.at[2]); for (let i = 0; i < 6; i++) q.step(0.05); q.setTime(s.t); q.step(0.05); q.look(...s.cam, ...s.at); }, s);
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__halt(true));
  }
  const fps = [[], []], ratio = [];
  for (let r = 0; r < rounds; r++) {
    for (const i of [0, 1]) { // strikt abwechselnd: dieselbe Seite zweimal nacheinander misst sich verfälscht langsam
      await pages[i].evaluate(() => window.__halt(false));
      await pages[i].waitForTimeout(250);
      fps[i].push(await pages[i].evaluate(([s, ms]) => new Promise((res) => {
        const q = window.__game; let n = -10, t0 = 0;
        const f = () => { q.look(...s.cam, ...s.at); if (++n === 0) t0 = performance.now(); if (n > 0 && performance.now() - t0 > ms) res(n / ((performance.now() - t0) / 1000)); else requestAnimationFrame(f); };
        requestAnimationFrame(f);
      }), [s, MS]));
      await pages[i].evaluate(() => window.__halt(true));
    }
  }
  // Ausreißer (mehr als 30 % neben dem Median ihrer Seite, Messartefakt) werden ausgeschlossen und gemeldet
  const med = fps.map(median), bad = fps.map((a, i) => a.map((v) => Math.abs(v / med[i] - 1) > 0.3));
  const dropped = bad[0].filter(Boolean).length + bad[1].filter(Boolean).length;
  for (let r = 0; r + 1 < rounds; r++) {
    if (bad[1][r] || bad[0][r] || bad[0][r + 1]) continue;
    ratio.push((2 * fps[1][r]) / (fps[0][r] + fps[0][r + 1])); // gegen beide Nachbarn, gleicht Drift aus
  }
  if (dropped) console.warn(`  Warnung ${s.name}: ${dropped} Ausreißer (>30 % vom Median) ausgeschlossen, Messung unsicher`);
  if (ratio.length < 3) { console.log(s.name.padEnd(22), 'zu wenige gültige Durchgänge'); continue; }
  const d = ratio.map((x) => ((x - 1) * 100).toFixed(0)).join(' ');
  console.log(s.name.padEnd(22), `alt ${median(fps[0]).toFixed(0)} · neu ${median(fps[1]).toFixed(0)} · Unterschied ${((median(ratio) - 1) * 100).toFixed(1)} % (je Durchgang: ${d})`);
}
await browser.close();
