/**
 * Fernfassung der Hauptstadt (`public/bonn/fern/`): liest die fertigen Kacheln und schreibt je Block aus 4 × 4 Kacheln eine vereinfachte Datei
 * (`src/bonn/fernFormat.ts`). Braucht keine Rohdaten. Nach jedem Kachelbau aufrufen: `node scripts/bonn/fern.mjs` (rund 15 s).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { Ground, HN, Style, ThingKind as T, readTile } from '../../src/bonn/format.ts';
import { BLOCK, FN, Fern, writeFern } from '../../src/bonn/fernFormat.ts';
import { dachfarbe, wandfarbe } from '../../src/bonn/hausfarben.ts';
import * as F from './flaechen.mjs';

const SIZE = 248, dir = path.join(import.meta.dirname, '../../public/bonn'), out = path.join(dir, 'fern'); fs.mkdirSync(out, { recursive: true });
/** Mittlere Farbe je Belag (linear), abgelesen aus dem Bodenshader in `materials.ts`. */
const FARBE = { becken: [0.2, 0.42, 0.5], tartanblau: [0.03, 0.14, 0.4], tartangrau: [0.4, 0.41, 0.41], rasen: [0.135, 0.2, 0.05], wiese: [0.175, 0.205, 0.07], garten: [0.135, 0.2, 0.05], wald: [0.1, 0.1, 0.045], beet: [0.15, 0.14, 0.09], kies: [0.38, 0.32, 0.24], erde: [0.21, 0.16, 0.105], sand: [0.52, 0.43, 0.3], asphalt: [0.095, 0.098, 0.105], gehasphalt: [0.13, 0.13, 0.13], platten: [0.28, 0.27, 0.25], pflaster: [0.25, 0.24, 0.225], kopfstein: [0.17, 0.162, 0.155], naturstein: [0.3, 0.275, 0.24], schotter: [0.25, 0.235, 0.21], spielfeld: [0.105, 0.2, 0.05], tartan: [0.32, 0.085, 0.05], asche: [0.31, 0.14, 0.085], grund: [0.19, 0.18, 0.17], beton: [0.3, 0.295, 0.28], gebuesch: [0.07, 0.105, 0.036], efeu: [0.088, 0.122, 0.045], fahrpflaster: [0.2, 0.17, 0.155], parkplatz: [0.19, 0.19, 0.185], granit: [0.35, 0.34, 0.33], teichgrund: [0.05, 0.07, 0.06], wildpflaster: [0.37, 0.36, 0.33], steinwurf: [0.3, 0.29, 0.27], kleinpflaster: [0.17, 0.162, 0.155], bogen: [0.155, 0.151, 0.15], bogenrot: [0.168, 0.158, 0.148], klinker: [0.225, 0.13, 0.1], rotplatten: [0.175, 0.114, 0.098], grauplatten: [0.178, 0.174, 0.173], radrot: [0.195, 0.108, 0.094], radpflaster: [0.19, 0.112, 0.093], hofgrau: [0.2, 0.198, 0.195], hofrot: [0.2, 0.145, 0.122], terrasse: [0.31, 0.29, 0.255] };
const BELAG = []; for (const [n, k] of Object.entries(Ground)) BELAG[k] = FARBE[n];
const WASSER = [0.03, 0.06, 0.075];
const fract = (v) => v - Math.floor(v), bhash = (x, y) => { let a = fract(x * 0.1031), b = fract(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fract((a + b) * c); };
/** Felder wechseln alle 140 m die Frucht, dieselbe Zufallszahl wie im Shader. */
const acker = (x, z) => { const f = bhash(Math.floor((x + 10000) / 140), Math.floor(z / 140)); return f < 0.4 ? [0.2, 0.135, 0.085] : f < 0.7 ? [0.15, 0.23, 0.07] : [0.48, 0.38, 0.16]; };

const flaeche = (r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
/** Bodenarten einer Kachel in einem Raster aus 64 × 64 Feldern (3,875 m). */
function raster(t) {
  const N = 64, F = (SIZE * 100) / N, g = new Int8Array(N * N).fill(-1);
  const fuell = (rings, k) => { for (let j = 0; j < N; j++) { const z = (j + 0.5) * F, s = []; for (const r of rings) for (let i = 0, q = r.length - 2; i < r.length; q = i, i += 2) if (r[i + 1] > z !== r[q + 1] > z) s.push(r[i] + ((r[q] - r[i]) * (z - r[i + 1])) / (r[q + 1] - r[i + 1])); s.sort((a, b) => a - b); for (let i = 0; i + 1 < s.length; i += 2) for (let x = Math.max(0, Math.ceil(s[i] / F - 0.5)); x < N && (x + 0.5) * F < s[i + 1]; x++) g[j * N + x] = k; } };
  for (const a of t.areas) fuell(a.rings, a.kind); for (const a of t.water) fuell(a.rings, 100); return g;
}
function gelaende(t, cx, cz, i) {
  const g = raster(t), h = new Int16Array(FN * FN), c = new Uint8Array(FN * FN * 3);
  for (let j = 0; j < FN; j++) for (let k = 0; k < FN; k++) {
    const n = j * FN + k, y = t.heights[(j * 4 + 1) * HN + k * 4 + 1] / 100, nass = y < -1.9; h[n] = Math.round((nass ? -6 : y) * 10); const s = [0, 0, 0]; let m = 0;
    for (let b = -2; b < 2; b++) for (let a = -2; a < 2; a++) { const x = k * 4 + a, z = j * 4 + b; if (x < 0 || z < 0 || x > 63 || z > 63) continue; const q = g[z * 64 + x], f = q === 100 ? WASSER : q === Ground.acker ? acker(cx * SIZE + x * 3.875, cz * SIZE + z * 3.875) : (BELAG[q] ?? BELAG[0]); for (let e = 0; e < 3; e++) s[e] += f[e]; m++; }
    for (let e = 0; e < 3; e++) c[n * 3 + e] = Math.round(255 * Math.min(1, (nass ? WASSER[e] : s[e] / m)) ** (1 / 2.2));
  }
  return { i, h, c };
}
/** Kleinstes Rechteck um einen Ring: Mitte, Seiten, Winkel. */
function rechteck(r) {
  let best = null; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = Math.hypot(dx, dz); if (l < 60) continue; const c = dx / l, s = dz / l; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (let k = 0; k < r.length; k += 2) { const a = r[k] * c + r[k + 1] * s, b = -r[k] * s + r[k + 1] * c; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } const F = (a1 - a0) * (b1 - b0); if (!best || F < best.F) best = { F, w: a1 - a0, d: b1 - b0, ang: Math.atan2(s, c), x: ((a0 + a1) / 2) * c - ((b0 + b1) / 2) * s, z: ((a0 + a1) / 2) * s + ((b0 + b1) / 2) * c }; }
  return best;
}
/** Umriss vereinfachen: Punkte weglassen, die weniger als `tol` cm neben der Verbindung liegen. */
function glaetten(r, tol) { let p = []; for (let i = 0; i < r.length; i += 2) p.push([r[i], r[i + 1]]); for (let weg = true; weg && p.length > 4;) { weg = false; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 1 || Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l < tol) { p.splice(i, 1); weg = true; break; } } } return p.flat(); }
const ART = { [Style.schuppen]: Fern.blind, [Style.halle]: Fern.blind, [Style.kirche]: Fern.blind, [Style.buero]: Fern.buero, [Style.glas]: Fern.glas, [Style.treibhaus]: Fern.glas };

/** Baukörper eines Hauses ohne die Teilung an Durchfahrten: aus der Ferne sieht man sie nicht. */
function koerper(h) {
  if (!h.tore.length) return h.solids; const l = new Map(); for (const s of h.solids) { if (Math.abs(flaeche(s.ring)) < 5e3) continue; const p = []; for (let i = 0; i < s.ring.length; i += 2) p.push({ X: s.ring[i], Y: s.ring[i + 1] }); if (!l.has(s.top)) l.set(s.top, []); l.get(s.top).push(p); }
  return [...l].flatMap(([top, p]) => F.groups(F.offset(F.offset(F.evenOdd(p), 0.03, 'miter'), -0.03, 'miter')).map((g) => ({ top, ring: g[0].flatMap((q) => [q.X, q.Y]) })));
}
function haeuser(t, ox, oz, b) {
  const dm = (v, o) => Math.round((v + o * 100) / 10);
  for (const h of t.houses) {
    if (h.style === Style.dach) continue; const solids = koerper(h), summe = solids.reduce((s, q) => s + Math.abs(flaeche(q.ring)), 0) / 1e4, hoch = Math.max(...solids.map((s) => s.top)) - h.base, art = ART[h.style] ?? Fern.wohnen, y = (v) => Math.round(v / 10), wand = wandfarbe(h);
    if (hoch > 2800 || h.style === Style.kirche || h.style === Style.prunk || (h.name && summe > 250)) { // genau: Wände und Dachflächen aus dem Gebäudemodell
      const p = []; for (const f of h.facades) for (const q of f.polys) { if (Math.abs(flaeche(q)) < 2e4) continue; const o = []; for (let i = 0; i < q.length; i += 2) o.push(dm(f.x + (f.dx * q[i]) / 1e4, ox), y(q[i + 1]), dm(f.z + (f.dz * q[i]) / 1e4, oz)); p.push(o); }
      for (const f of h.roofs) { const q = f.rings[0], o = []; for (let i = 0; i < q.length; i += 3) o.push(dm(q[i], ox), y(q[i + 1]), dm(q[i + 2], oz)); p.push(o); }
      b.fein.push({ base: y(h.base), eave: Math.max(y(h.base), y(h.eave)), top: Math.max(y(h.eave), y(h.base + hoch)), wand, dach: dachfarbe(h, 0.6), art, flaechen: p }); continue;
    }
    for (const s of solids) {
      const a = Math.abs(flaeche(s.ring)) / 1e4; if (a < 35 || s.top - h.base < 300) continue; const q = rechteck(s.ring); if (!q) continue; const steil = s.top > h.eave + 120, eave = steil ? h.eave : s.top, k = { base: y(h.base) - 5, eave: y(eave), top: y(s.top), wand, dach: dachfarbe(h, steil ? 0.6 : 0), art };
      if ((a * 1e4) / q.F < 0.8) { const r = glaetten(s.ring, 90); if (steil) k.eave = k.top = y(h.eave + (s.top - h.eave) * 0.45); b.haeuser.push({ ...k, x: dm(q.x, ox), z: dm(q.z, oz), w: 0, d: 0, ang: 0, first: 0, ring: r.map((v, i) => dm(v, i % 2 ? oz : ox)) }); continue; }
      let first = 15, { w, d, ang } = q; // Richtung und Länge des Firsts aus den obersten Dachkanten
      if (steil) { let c = 0, e = 0, l0 = 0; for (const f of h.roofs) { const p = f.rings[0]; for (let i = 0, j = p.length - 3; i < p.length; j = i, i += 3) { if (Math.min(p[i + 1], p[j + 1]) < s.top - 35) continue; const l = Math.hypot(p[i] - p[j], p[i + 2] - p[j + 2]); if (l < 60) continue; const t2 = 2 * Math.atan2(p[i + 2] - p[j + 2], p[i] - p[j]); c += l * Math.cos(t2); e += l * Math.sin(t2); l0 = Math.max(l0, l); } }
        if (l0) { if (Math.cos(Math.atan2(e, c) - 2 * ang) < 0) { [w, d] = [d, w]; ang += Math.PI / 2; } first = Math.max(0, Math.min(15, Math.round((l0 / w) * 15))); if (first > 12) first = 15; } else { if (d > w) { [w, d] = [d, w]; ang += Math.PI / 2; } first = 0; } }
      b.haeuser.push({ ...k, x: dm(q.x, ox), z: dm(q.z, oz), w: Math.max(1, Math.round(w / 10)), d: Math.max(1, Math.round(d / 10)), ang: Math.round((ang / Math.PI) * 256) & 255, first, ring: null });
    }
  }
}
const G = GEBIET, bloecke = []; for (let bz = Math.floor(G.cz0 / BLOCK); bz <= Math.floor(G.cz1 / BLOCK); bz++) for (let bx = Math.floor(G.cx0 / BLOCK); bx <= Math.floor(G.cx1 / BLOCK); bx++) bloecke.push([bx, bz]);
/** Mittlere Farbe je Viertelkachel (sRGB) für den Horizont: Boden, darüber Dächer und Kronen nach ihrem Anteil. */
const BW = G.cx1 - G.cx0 + 1, bunt = new Uint8Array(BW * (G.cz1 - G.cz0 + 1) * 12), lin = (v) => (v / 255) ** 2.2;
function mittel(k, b, h0, t0, i0, j0, cx, cz) {
  const v = [0, 1, 2, 3].map(() => ({ s: [0, 0, 0], n: 0, dach: [0, 0, 0], a: 0, laub: 0 })), H = 1240; for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const q = v[(j > 8 ? 2 : 0) + (i > 8 ? 1 : 0)]; for (let e = 0; e < 3; e++) q.s[e] += lin(k.c[(j * FN + i) * 3 + e]); q.n++; }
  for (const h of b.haeuser.slice(h0)) { const q = v[(h.z - j0 * 2480 > H ? 2 : 0) + (h.x - i0 * 2480 > H ? 1 : 0)], a = h.ring ? Math.abs(flaeche(h.ring)) / 100 : (h.w * h.d) / 100; q.a += a; [16, 8, 0].forEach((s, e) => { q.dach[e] += a * (0.6 * lin((h.dach >> s) & 255) + 0.4 * lin((h.wand >> s) & 255)); }); }
  for (const [x, z, n] of t0) v[(z - j0 * 2480 > H ? 2 : 0) + (x - i0 * 2480 > H ? 1 : 0)].laub += 0.12 * ((n >> 1) / 10) ** 2;
  v.forEach((q, p) => { const F = 124 * 124, d = Math.min(0.7, (q.a * 1.4) / F), l = Math.min(0.9, q.laub / F) * (1 - d); for (let e = 0; e < 3; e++) bunt[((cz - G.cz0) * BW + cx - G.cx0) * 12 + p * 3 + e] = Math.round(255 * ((q.s[e] / q.n) * (1 - d - l) + (q.a ? q.dach[e] / q.a : 0) * d + [0.075, 0.13, 0.03][e] * l) ** (1 / 2.2)); });
}
const t0 = Date.now(), sum = { bloecke: 0, bytes: 0, haeuser: 0, fein: 0, baeume: 0, lampen: 0, decks: 0 }, da = new Set();
for (const [bx, bz] of bloecke) {
  const b = { kacheln: [], haeuser: [], fein: [], decks: [], baeume: [], lampen: [] }, baum = [];
  for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) {
    const cx = bx * BLOCK + i, cz = bz * BLOCK + j, f = path.join(dir, `${cx}_${cz}.bin`); if (!fs.existsSync(f)) continue; const t = readTile(zlib.gunzipSync(fs.readFileSync(f))), ox = i * SIZE, oz = j * SIZE;
    const h0 = b.haeuser.length, n0 = baum.length; b.kacheln.push(gelaende(t, cx, cz, j * BLOCK + i)); haeuser(t, ox, oz, b);
    for (const o of t.things) if (o.kind === T.laubbaum || o.kind === T.nadelbaum) baum.push([Math.round(o.x / 10) + ox * 10, Math.round(o.z / 10) + oz * 10, o.n * 2 + (o.kind === T.nadelbaum ? 1 : 0)]); else if (o.kind === T.laterne || (o.kind === T.lichtrand && o.n && Math.min(o.x, o.z) >= 0 && Math.max(o.x, o.z) < SIZE * 100)) b.lampen.push(Math.round(o.x / 10) + ox * 10, Math.round(o.z / 10) + oz * 10);
    mittel(b.kacheln.at(-1), b, h0, baum.slice(n0), i, j, cx, cz);
    for (const d of t.decks) { const art = d.kind & 15; let l = 0; for (let k = 3; k < d.pts.length; k += 3) l += Math.hypot(d.pts[k] - d.pts[k - 3], d.pts[k + 2] - d.pts[k - 1]); if (l < 1200 || d.w < 250 || (art !== 0 && art !== 2 && art !== 6 && l < 3000)) continue; b.decks.push({ w: Math.round(d.w / 10), pts: d.pts.map((v, k) => (k % 3 === 1 ? Math.round(v / 10) : Math.round(v / 10) + (k % 3 ? oz : ox) * 10)) }); }
  }
  if (!b.kacheln.length) continue; b.baeume = baum.sort((p, q) => (q[2] >> 1) - (p[2] >> 1) || p[0] - q[0]).flat();
  const z = zlib.gzipSync(writeFern(b), { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(path.join(out, `${bx}_${bz}.bin`), z); da.add(`${bx}_${bz}.bin`);
  sum.bloecke++; sum.bytes += z.length; sum.haeuser += b.haeuser.length; sum.fein += b.fein.length; sum.baeume += baum.length; sum.lampen += b.lampen.length / 2; sum.decks += b.decks.length;
}
{ const z = zlib.gzipSync(bunt, { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(path.join(out, 'farben.bin'), z); da.add('farben.bin'); }
for (const f of fs.readdirSync(out)) if (!da.has(f)) fs.unlinkSync(path.join(out, f)); // Blöcke, die es nicht mehr gibt
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`, JSON.stringify(sum));
