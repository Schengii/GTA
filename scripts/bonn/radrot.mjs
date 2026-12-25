/**
 * Misst im amtlichen Luftbild (Geobasis NRW, dl-de/zero-2-0), wo Bonner Fahrbahnen rot eingefärbt sind: Radfurten an Einmündungen, Radfahr- und Busstreifen,
 * dazu rot gepflasterte Radwege daneben. Die Karte kennt die Farbe nicht. Ergebnis `radrot.json`: je Streifen [Breite, x, z, x, z, …] in Dezimetern; Dächer und Äcker, die
 * mit hineingeraten, sortiert `kacheln.mjs` nach Fahrbahn und Straßenland aus, `boden.mjs` legt den Rest als Belag in die Straße.
 * Aufruf: node scripts/bonn/radrot.mjs <Datenordner>. Bilder landen in <Datenordner>/dop/ und nie im Projekt; ein zweiter Lauf lädt nur, was fehlt.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { launchBrowser } from '../lib/browser.mjs';
import { E0, N0 } from './geo.mjs';
import { RANK, isTunnel } from './strassen.mjs';

const dir = process.argv[2], K = 100, PX = 4, W = K * PX, R = 13; if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }
const ort = path.join(dir, 'dop'); fs.mkdirSync(ort, { recursive: true });
const D = v8.deserialize(fs.readFileSync(path.join(dir, 'daten.v8'))), rad = (t) => /lane/.test([t.cycleway, t['cycleway:left'], t['cycleway:right'], t['cycleway:both']].join()) || t.bicycle_road === 'yes';
const wege = D.wege.filter((w) => { const k = RANK[w.t.highway]; return k >= 2 && k <= 5 && (k < 5 || rad(w.t)) && !isTunnel(w.t) && w.t.area !== 'yes'; });
/** Punkte alle `d` m: [x, z, Richtung]. */
function schritte(p, d) { const o = []; let rest = 0; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue; let s = rest; for (; s < l; s += d) o.push([ax + (dx * s) / l, az + (dz * s) / l, dx / l, dz / l]); rest = s - l; } return o; }
const zellen = new Set(), zelle = (x, z) => `${Math.floor(x / K)}_${Math.floor(z / K)}`;
for (const w of wege) for (const [x, z, dx, dz] of schritte(w.p, 8)) for (const v of [-R, 0, R]) zellen.add(zelle(x - dz * v, z + dx * v));
const liste = [...zellen], offen = liste.filter((n) => !fs.existsSync(path.join(ort, `${n}.jpg`))); console.log(`${wege.length} Wege, ${liste.length} Bilder, ${offen.length} fehlen`);
await Promise.all([0, 1, 2, 3, 4, 5].map(async (teil) => {
  for (let i = teil; i < offen.length; i += 6) {
    const [a, b] = offen[i].split('_').map((v) => v * K), u = `https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=nw_dop_rgb&STYLES=&CRS=EPSG:25832&BBOX=${a + E0},${N0 - b - K},${a + K + E0},${N0 - b}&WIDTH=${W}&HEIGHT=${W}&FORMAT=image/jpeg`;
    for (let n = 0; n < 3; n++) { const r = await fetch(u).catch(() => null); if (r?.ok && /jpeg/.test(r.headers.get('content-type'))) { fs.writeFileSync(path.join(ort, `${offen[i]}.jpg`), Buffer.from(await r.arrayBuffer())); break; } await new Promise((f) => setTimeout(f, 3000 * (n + 1))); }
  }
}));
// Rötliche Bildpunkte: Farbe der Beschichtung und roter Pflastersteine; Autos sind kräftiger, Erde und Laub gelblicher
const maske = new Map(), da = liste.filter((n) => fs.existsSync(path.join(ort, `${n}.jpg`))), b = await launchBrowser();
await Promise.all([0, 1, 2].map(async (teil) => {
  const p = await b.newPage(); await p.setContent('<body></body>');
  for (let i = teil; i < da.length; i += 3) {
    const t = await p.evaluate(async ([url, W]) => {
      const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, W, W).data, o = new Uint8Array((W * W) / 8);
      for (let k = 0; k < W * W; k++) { const r = d[k * 4], q = d[k * 4 + 1], e = d[k * 4 + 2]; if (r - q > 9 && r - e > 10 && r - q < 60 && Math.abs(q - e) < 15 && r > 85 && r < 225) o[k >> 3] |= 1 << (k & 7); }
      return btoa(String.fromCharCode(...o.subarray(0, 10000))) + '|' + btoa(String.fromCharCode(...o.subarray(10000)));
    }, [`data:image/jpeg;base64,${fs.readFileSync(path.join(ort, `${da[i]}.jpg`)).toString('base64')}`, W]);
    maske.set(da[i], Buffer.concat(t.split('|').map((q) => Buffer.from(q, 'base64'))));
  }
})); await b.close();
const rot = (x, z) => { const m = maske.get(zelle(x, z)); if (!m) return 0; const i = Math.floor((x - Math.floor(x / K) * K) * PX), j = Math.floor((z - Math.floor(z / K) * K) * PX), k = j * W + i; return (m[k >> 3] >> (k & 7)) & 1; };
// Längs jedes Wegs Meter für Meter quer abtasten, zusammenhängende Stücke gleicher Lage zu Streifen verbinden
const Q = 0.25, N = Math.round((2 * R) / Q) + 1, streifen = [];
for (const w of wege) {
  const s = schritte(w.p, 1), offeneS = [];
  const fertig = (q) => { if (q.l.length < 6 /* kürzer sind rote Autos */ || q.l.length / (q.bis - q.von + 1) < 0.7) return; const m = (k) => { const v = q.l.map((a) => a[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, breit = m(2), quer = m(1), pts = []; for (let i = q.von; i <= q.bis; i += Math.max(1, Math.min(6, q.bis - i || 1))) pts.push(s[i]); if (breit < 0.9 || breit > 4.2) return; streifen.push([breit, ...pts.flatMap(([x, z, dx, dz]) => [x - dz * quer, z + dx * quer])].map((v) => Math.round(v * 10))); };
  for (let i = 0; i < s.length; i++) {
    const [x, z, dx, dz] = s[i], l = []; let a = -1, leer = 0;
    for (let k = 0; k <= N; k++) { const v = -R + k * Q, an = k < N && rot(x - dz * v, z + dx * v); if (an) { if (a < 0) a = k; leer = 0; } else if (a >= 0 && (++leer > 1 || k === N)) { const e = k - leer, br = (e - a + 1) * Q; if (br >= 0.9 && br <= 4.6) l.push([i, -R + ((a + e) / 2) * Q, br]); a = -1; leer = 0; } }
    for (let n = offeneS.length - 1; n >= 0; n--) { const q = offeneS[n], h = l.findIndex((c) => Math.abs(c[1] - q.v) < 0.6 && Math.abs(c[2] - q.b) < 1.3); if (h >= 0) { const c = l.splice(h, 1)[0]; q.l.push(c); q.bis = i; q.v += (c[1] - q.v) * 0.3; q.b += (c[2] - q.b) * 0.3; } else if (i - q.bis > 2) { fertig(q); offeneS.splice(n, 1); } }
    for (const c of l) offeneS.push({ von: i, bis: i, v: c[1], b: c[2], l: [c] });
  }
  offeneS.forEach(fertig);
}
fs.writeFileSync(process.argv[3] ?? 'scripts/bonn/radrot.json', JSON.stringify(streifen)); const lang = (q) => { let l = 0; for (let i = 3; i < q.length; i += 2) l += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]); return l / 10; };
console.log(`${streifen.length} rote Streifen, zusammen ${Math.round(streifen.reduce((a, q) => a + lang(q), 0))} m`);
