// Startzeit eines Builds messen: node scripts/startzeit.mjs <Ordner alt> [<Ordner neu>] [Mbit/s, sonst 50]
// Liefert jeden Ordner (z. B. dist) roh aus, drosselt die Leitung und stoppt die Zeit, bis das Startmenü zu sehen ist (Median aus 3, abwechselnd).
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
const servers = await Promise.all(dirs.map(serve)), browser = await launchBrowser({ gpu: true }), runs = dirs.map(() => []);
for (let i = 0; i < 3; i++) for (const [k, s] of servers.entries()) {
  const page = await (await browser.newContext()).newPage(), cdp = await page.context().newCDPSession(page);
  let bytes = 0;
  await cdp.send('Network.enable');
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: mbit * 125000, uploadThroughput: 1e6 });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${s.address().port}/`, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.body?.classList.contains('in-menu') && !!document.querySelector('#menus button'), null, { timeout: 90000 });
  runs[k].push({ s: (Date.now() - t0) / 1000, mb: bytes / 1e6 });
  await page.context().close();
}
for (const [k, d] of dirs.entries()) { const r = runs[k].sort((a, b) => a.s - b.s); console.log(`${d}: Startmenü nach ${r[1].s.toFixed(2)} s (${r.map((e) => e.s.toFixed(2)).join(' / ')}), bis dahin ${r[1].mb.toFixed(1)} MB, ${mbit} Mbit/s`); }
await browser.close();
servers.forEach((s) => s.close());
