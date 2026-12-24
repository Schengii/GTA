// Startzeit eines Builds messen: node scripts/startzeit.mjs <Ordner alt> [<Ordner neu>] [Mbit/s, sonst 50]
// Liefert jeden Ordner (z. B. dist) roh aus, drosselt die Leitung und misst je Lauf in einem frischen Browser (ohne gemerkte Shader), danach beim
// zweiten Besuch: wann das Startmenü da ist, wie lange die Seite insgesamt stillstand (Abschnitte über 120 ms) und ab wann das Spiel flüssig zeichnet.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { launchBrowser } from './lib/browser.mjs';

const args = process.argv.slice(2), mbit = Number(args.find((a) => /^\d+$/.test(a)) ?? 50), dirs = args.filter((a) => !/^\d+$/.test(a));
if (!dirs.length) { console.error('Aufruf: node scripts/startzeit.mjs <Ordner> [<Ordner>] [Mbit/s]'); process.exit(1); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };
const serve = (dir) => new Promise((ok) => {
  const s = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
    try { const body = await readFile(join(dir, path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'content-length': body.length }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  }).listen(0, '127.0.0.1', () => ok(s));
});
/** Läuft in der Seite: stillstehende Abschnitte, Startmenü, erster Zeichenaufruf. */
function watch() {
  const L = window.__start = { menu: 0, draw: 0, blocks: [] };
  let t = performance.now();
  const beat = () => {
    const n = performance.now();
    if (n - t > 120) L.blocks.push([t, n]);
    t = n;
    if (!L.menu && document.body?.classList.contains('in-menu') && document.querySelector('#menus button')) L.menu = n;
    setTimeout(beat, 4);
  };
  beat();
  const P = WebGL2RenderingContext.prototype;
  for (const k of ['drawElements', 'drawElementsInstanced', 'drawArrays']) { const o = P[k]; P[k] = function (...a) { L.draw ||= performance.now(); return o.apply(this, a); }; }
}
/** Fertig, wenn seit dem ersten Zeichnen zwei Sekunden lang nichts mehr stockt. */
async function measure(page) {
  await page.waitForFunction(() => { const L = window.__start, last = L?.blocks.at(-1)?.[1] ?? 0, n = performance.now(); return L?.menu && L.draw && n - Math.max(L.draw, last) > 2000; }, null, { timeout: 90000, polling: 100 });
  return page.evaluate(() => { const L = window.__start; return { menu: L.menu / 1000, still: L.blocks.reduce((a, [x, y]) => a + y - x, 0) / 1000, play: Math.max(L.draw, L.blocks.at(-1)?.[1] ?? 0) / 1000 }; });
}
const servers = await Promise.all(dirs.map(serve)), runs = dirs.map(() => ({ first: [], again: [], mb: 0 }));
for (let i = 0; i < 3; i++) for (const [k, s] of servers.entries()) {
  const browser = await launchBrowser({ gpu: true }), page = await browser.newPage(), cdp = await page.context().newCDPSession(page);
  let bytes = 0;
  await page.addInitScript(watch);
  await cdp.send('Network.enable');
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: mbit * 125000, uploadThroughput: 1e6 });
  await page.goto(`http://127.0.0.1:${s.address().port}/`, { waitUntil: 'commit' });
  runs[k].first.push(await measure(page)); runs[k].mb = bytes / 1e6;
  await page.reload({ waitUntil: 'commit' });
  runs[k].again.push(await measure(page));
  await browser.close();
}
const mid = (l, key) => l.map((e) => e[key]).sort((a, b) => a - b)[1].toFixed(1);
for (const [k, d] of dirs.entries()) for (const [name, l] of [['erster Besuch', runs[k].first], ['zweiter Besuch', runs[k].again]])
  console.log(`${d}, ${name}: Startmenü nach ${mid(l, 'menu')} s, flüssig ab ${mid(l, 'play')} s, Stillstand ${mid(l, 'still')} s (Median aus 3, ${runs[k].mb.toFixed(1)} MB, ${mbit} Mbit/s)`);
servers.forEach((s) => s.close());
