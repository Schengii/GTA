/**
 * Misst Wand- und Stuckfarben an den Fotos der Bonner Denkmallisten (Wikimedia Commons) und schreibt `wandfarben.json` ({Bildname: [Wand, Stuck]}), das
 * `baujahre.mjs` liest. Aufruf: node scripts/bonn/wandfarben.mjs <Datenordner> [laden]. Mit „laden“ holt es zuerst Bildadressen und Vorschaubilder nach
 * <Datenordner>/denkmal/ (langsam, rund eine Stunde, setzt fort). Die Bilder selbst kommen nie ins Projekt, nur die gemessenen Farben.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from '../lib/browser.mjs';

const dir = process.argv[2], ort = path.join(dir ?? '.', 'denkmal'), datei = (n) => path.join(ort, n), lies = (n, sonst) => (fs.existsSync(n) ? JSON.parse(fs.readFileSync(n, 'utf8')) : sonst), warte = (s) => new Promise((r) => setTimeout(r, s * 1000));
if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }

/** Bildadressen in Blöcken zu 50, dann die Vorschaubilder einzeln; bricht ab, wenn der Server mehrmals hintereinander ablehnt. */
async function laden() {
  const H = { 'User-Agent': 'reference-data-fetch/1.0' }, info = lies(datei('info.json'), {}), offen = [...new Set(lies(path.join(dir, 'denkmale.json'), []).map((d) => d.bild).filter((b) => /\.(jpe?g|png)$/i.test(b ?? '')))].filter((t) => !info[t]); let aus = 0; fs.mkdirSync(datei('bild'), { recursive: true });
  for (let i = 0; i < offen.length && aus < 6; ) {
    const r = await fetch('https://commons.wikimedia.org/w/api.php?action=query&maxlag=5&format=json&formatversion=2&prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=Artist|LicenseShortName&iiurlwidth=330&titles=' + encodeURIComponent(offen.slice(i, i + 50).map((t) => 'File:' + t.replace(/_/g, ' ')).join('|')), { headers: H }), j = r.ok ? await r.json() : null; if (!j?.query) { aus++; await warte(Math.max(60, +(r.headers.get('retry-after') ?? 0))); continue; }
    aus = 0; const alt = Object.fromEntries((j.query.normalized ?? []).map((m) => [m.to, m.from])); for (const p of j.query.pages) { const q = p.imageinfo?.[0]; if (q) info[(alt[p.title] ?? p.title).slice(5)] = { url: q.thumburl, wer: (q.extmetadata?.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim().slice(0, 80), lizenz: q.extmetadata?.LicenseShortName?.value }; } i += 50; fs.writeFileSync(datei('info.json'), JSON.stringify(info)); await warte(6);
  }
  const k = Object.keys(info).sort(); fs.writeFileSync(datei('bilder.json'), JSON.stringify(k)); aus = 0;
  for (let i = 0; i < k.length && aus < 6; i++) { const f = datei(`bild/${i}.jpg`); if (fs.existsSync(f) || !info[k[i]].url) continue; const r = await fetch(info[k[i]].url, { headers: H }); if (r.status === 404) continue; if (!r.ok) { aus++; i--; await warte(Math.max(45, +(r.headers.get('retry-after') ?? 0))); continue; } aus = 0; fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); await warte(0.7); }
}
if (process.argv[3] === 'laden') await laden();

const k = lies(datei('bilder.json'), []), b = await launchBrowser(), aus = {}, hex = (c) => (c ? (c[0] << 16) | (c[1] << 8) | c[2] : 0);
// Häufigste Farbe der Bildmitte in Lab, Himmel und Grün ausgenommen, Weißabgleich an den hellsten Flächen; drei Seiten teilen sich die Bilder
await Promise.all([0, 1, 2].map(async (teil) => {
  const p = await b.newPage(); await p.setContent('<body></body>');
  await p.evaluate(() => { window.messen = async (url) => {
    const im = new Image(); im.src = url; await im.decode(); const W = 132, H = Math.round((im.height / im.width) * W), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
    const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), inv = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787), s = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))));
    const lab = (r, q, e) => { r = lin(r); q = lin(q); e = lin(e); const x = f((0.4124 * r + 0.3576 * q + 0.1805 * e) / 0.9505), y = f(0.2126 * r + 0.7152 * q + 0.0722 * e), z = f((0.0193 * r + 0.1192 * q + 0.9505 * e) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }, rgb = ([L, a, bb]) => { const y = (L + 16) / 116, x = 0.9505 * inv(y + a / 500), z = 1.089 * inv(y - bb / 200), Y = inv(y); return [s(3.2406 * x - 1.5372 * Y - 0.4986 * z), s(-0.9689 * x + 1.8758 * Y + 0.0415 * z), s(0.0557 * x - 0.204 * Y + 1.057 * z)]; };
    const px = []; for (let y = Math.round(H * 0.1); y < H * 0.74; y++) for (let x = Math.round(W * 0.16); x < W * 0.84; x++) { const i = (y * W + x) * 4, q = lab(d[i], d[i + 1], d[i + 2]), gew = 1 - 0.55 * Math.abs(x / W - 0.5) * 2; if (q[0] < 24 || (q[2] < -7 && q[0] > 45) || (q[1] < -7 && q[2] > 9) || q[0] > 98.5) continue; px.push([...q, gew]); }
    if (px.length < 600) return null; const hell = px.map((q) => q[0]).sort((a, b) => a - b)[Math.floor(px.length * 0.96)], w = px.filter((q) => q[0] > hell - 9 && Math.hypot(q[1], q[2]) < 16), wa = w.reduce((a, q) => a + q[1], 0) / Math.max(1, w.length), wb = w.reduce((a, q) => a + q[2], 0) / Math.max(1, w.length);
    const bins = new Map(); for (const q of px) { const n = `${Math.round(q[0] / 9)},${Math.round(q[1] / 5)},${Math.round(q[2] / 5)}`; bins.set(n, (bins.get(n) ?? 0) + q[3]); } let best = null, m = 0; for (const [n, v] of bins) { const [i, j, o] = n.split(',').map(Number); if (i * 9 < 38) continue; let t = v; for (const [e, r, u] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) t += (bins.get(`${i + e},${j + r},${o + u}`) ?? 0) * 0.7; { const C = Math.hypot(j * 5, o * 5); if (i * 9 < 50 && C < 9) t *= 0.5; else if (i * 9 < 64) t *= 0.8; t *= 1 + Math.min(C, 28) / 45; } if (t > m) { m = t; best = [i * 9, j * 5, o * 5]; } }
    const nah = px.filter((q) => Math.abs(q[0] - best[0]) < 12 && Math.hypot(q[1] - best[1], q[2] - best[2]) < 8), n = nah.length || 1, mi = [0, 1, 2].map((i) => nah.reduce((a, q) => a + q[i], 0) / n), k1 = w.length > px.length * 0.02 ? 0.6 : 0.3, kor = (q) => { const L = Math.min(95, (q[0] / Math.max(62, hell)) * 95 + 2); let a = (q[1] - (wa - 0.8) * k1) * 1.2, b = (q[2] - (wb - 5) * k1) * 1.2; const C = Math.hypot(a, b), g = C > 44 ? 44 / C : 1; return [L, a * g, b * g]; }, wand = kor(mi); if (Math.hypot(wand[1], wand[2]) < 10) wand[0] = wand[0] < 62 ? 80 : wand[0] + (90 - wand[0]) * 0.55; // helles Haus im Schatten, hell war nur der Himmel
    const st = px.filter((q) => q[0] > mi[0] + 11 && Math.hypot(q[1], q[2]) < 20), stuck = st.length > px.length * 0.05 ? kor([0, 1, 2].map((i) => st.reduce((a, q) => a + q[i], 0) / st.length)) : null; return { wand: rgb(wand), lab: wand.map((v) => +v.toFixed(1)), stuck: stuck && rgb(stuck), anteil: n / px.length };
  }; });
  for (let i = teil; i < k.length; i += 3) { if (!fs.existsSync(datei(`bild/${i}.jpg`))) continue; const r = await p.evaluate((q) => window.messen(q), `data:image/jpeg;base64,${fs.readFileSync(datei(`bild/${i}.jpg`)).toString('base64')}`).catch(() => null); if (r && r.anteil > 0.2) aus[k[i]] = [hex(r.wand), hex(r.stuck)]; }
}));
await b.close();
const l = Object.keys(aus).sort(); fs.writeFileSync(new URL('./wandfarben.json', import.meta.url), '{\n' + l.map((n) => JSON.stringify(n) + ':' + JSON.stringify(aus[n])).join(',\n') + '\n}\n'); console.log(`${l.length} Farben aus ${k.length} Bildern`);
