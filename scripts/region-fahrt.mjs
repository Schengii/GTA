// Mitfahrt Regionallinie: einsteigen, bis zur nächsten Haltestelle fahren, aussteigen. node scripts/region-fahrt.mjs [Port] [Linie 0-4]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const [port = '5173', li = '0'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=1&manual&norender`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const r = await p.evaluate(async (li) => {
  const g = window.__game; g.ui.start(); g.step(0.05); g.setTime(0.5); g.police.clear(); g.wanted.clear();
  while (!g.regionTrains?.length) { await new Promise((r) => setTimeout(r, 100)); g.step(0.05); }
  const t = g.regionTrains[li], st = t.stations;
  const key = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })), 0); };
  // Zug am Start abwarten: zur Starthaltestelle gehen und warten, bis er dort hält
  const out = { line: t.label };
  const hub = t.dir > 0 ? 0 : st.length - 1;
  g.tp(st[hub].ex, st[hub].ez, 0);
  let n = 0; while (!(t.atStation && t.stations[t.target] === st[hub]) && n++ < 6000) g.step(0.05);
  out.wartete = n * 0.05;
  g.tp(st[hub].ex, st[hub].ez, 0); g.step(0.05); key('KeyB'); g.step(0.05); await new Promise((r) => setTimeout(r, 50));
  out.eingestiegen = g.riding;
  const from = t.target; n = 0;
  while (n++ < 4000 && !(t.atStation && t.target !== from)) g.step(0.05);
  out.naechsterHalt = t.stations[t.target].name; out.fahrzeit = n * 0.05;
  key('KeyB'); g.step(0.05); await new Promise((r) => setTimeout(r, 50)); for (let i = 0; i < 30; i++) g.step(0.05);
  out.ausgestiegen = !g.riding;
  const p = g.player.position, s = t.stations[t.target];
  out.abstandZumAufgang = +Math.hypot(p.x - s.ex, p.z - s.ez).toFixed(1);
  return out;
}, Number(li));
console.log(JSON.stringify(r), errs.length ? errs.slice(0, 3) : '');
await b.close();
