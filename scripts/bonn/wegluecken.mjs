/**
 * Durchgänge in Zäunen, Mauern und Hecken der Kacheln: Die Karte zeichnet sie oft quer über einen öffentlichen Weg, ohne die Pforte einzutragen. Wo ein Weg der
 * Stadtkarte (`karte.bin`) eine solche Linie kreuzt, bekommt sie eine Lücke in seiner Breite. Brücken, Tunnel und private Wege zählen nicht, ebenso wenig Mauern,
 * die einen Hang stützen (Boden beiderseits mehr als 0,9 m verschieden). Beliebig oft wiederholbar; nach `bahnbruecken.mjs`, vor `orte.mjs`:
 * Treppen reichen in der Karte bis zur Straßenmitte und laufen auf dem ebenen Gehweg weiter; hier enden sie am Bordstein und dort, wo der Hang aufhört.
 *   node --no-warnings scripts/bonn/wegluecken.mjs [pruefen]   (rund 15 s; `pruefen` zählt nur)
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { HN, LineKind, readTile, writeTile } from '../../src/bonn/format.ts';
import { Way, WayFlag, readMap } from '../../src/bonn/mapFormat.ts';

const SIZE = 248, X0 = GEBIET.cx0 * SIZE, Z0 = GEBIET.cz0 * SIZE, FELD = 31, nur = process.argv[2] === 'pruefen', ordner = 'public/bonn/', zahl = { kacheln: 0, zaun: 0, mauer: 0, hecke: 0, stuetz: 0, treppe: 0 };
const offen = (f) => { const b = fs.readFileSync(f); return new Uint8Array(b[0] === 0x1f ? zlib.gunzipSync(b) : b); };
/** Zäune der Bahn und Stützmauern aus `bahnbruecken.mjs` halten Übergänge schon frei. */
const fremd = (l) => l.name === 'gs' || (l.kind === LineKind.zaun && l.a === 160 && l.b === 3 && l.name === 'g');

/** Private Zufahrten zu befahrbaren Parkhäusern [x, z, Umkreis]: Auch dort steht das Tor offen. */
const PARKHAUS = [[-6184, 1478, 30]];

const netz = new Map(), bahn = new Map(), eintragen = (karte, s) => { for (let x = Math.floor((Math.min(s[0], s[2]) - s[4]) / FELD); x <= Math.floor((Math.max(s[0], s[2]) + s[4]) / FELD); x++) for (let z = Math.floor((Math.min(s[1], s[3]) - s[4]) / FELD); z <= Math.floor((Math.max(s[1], s[3]) + s[4]) / FELD); z++) { const k = `${x},${z}`; if (!karte.has(k)) karte.set(k, []); karte.get(k).push(s); } };
for (const w of readMap(offen(ordner + 'karte.bin')).ways) {
  if (w.cls <= Way.wohn && !(w.flags & (WayFlag.bruecke | WayFlag.tunnel))) for (let i = 2; i < w.pts.length; i += 2) eintragen(bahn, [X0 + w.pts[i - 2] / 10, Z0 + w.pts[i - 1] / 10, X0 + w.pts[i] / 10, Z0 + w.pts[i + 1] / 10, w.w / 20 + 0.15]);
  if (w.cls < Way.wohn || w.flags & (WayFlag.bruecke | WayFlag.tunnel)) continue; const privat = (w.flags & WayFlag.privat) !== 0; const halb = Math.max(0.7, Math.min(w.cls <= Way.zufahrt ? 5 : 2.5, w.w / 20)) + 0.35;
  for (let i = 2; i < w.pts.length; i += 2) {
    if (privat && !PARKHAUS.some(([x, z, r]) => { const ax = X0 + w.pts[i - 2] / 10, az = Z0 + w.pts[i - 1] / 10, dx = X0 + w.pts[i] / 10 - ax, dz = Z0 + w.pts[i + 1] / 10 - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * k - x, az + dz * k - z) < r; })) continue;
    const s = [X0 + w.pts[i - 2] / 10, Z0 + w.pts[i - 1] / 10, X0 + w.pts[i] / 10, Z0 + w.pts[i + 1] / 10, halb], x1 = Math.floor(Math.max(s[0], s[2]) / FELD), z1 = Math.floor(Math.max(s[1], s[3]) / FELD);
    for (let x = Math.floor(Math.min(s[0], s[2]) / FELD); x <= x1; x++) for (let z = Math.floor(Math.min(s[1], s[3]) / FELD); z <= z1; z++) { const k = `${x},${z}`; if (!netz.has(k)) netz.set(k, []); netz.get(k).push(s); }
  }
}
for (const f of fs.readdirSync(ordner).filter((n) => /^-?\d+_-?\d+\.bin$/.test(n))) {
  const [cx, cz] = f.slice(0, -4).split('_').map(Number), ox = cx * SIZE, oz = cz * SIZE, roh = offen(ordner + f), t = readTile(roh); let neu = false;
  const boden = (x, z) => { const u = Math.max(0, Math.min(HN - 2.001, ((x - ox) / SIZE) * 64 + 1)), v = Math.max(0, Math.min(HN - 2.001, ((z - oz) / SIZE) * 64 + 1)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * HN + i, h = t.heights; return ((h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + HN] * (1 - a) + h[q + HN + 1] * a) * b) / 100; };
  const fahrbahn = (x, z) => (bahn.get(`${Math.floor(x / FELD)},${Math.floor(z / FELD)}`) ?? []).some((s) => { const dx = s[2] - s[0], dz = s[3] - s[1], k = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(s[0] + dx * k - x, s[1] + dz * k - z) < s[4]; });
  /** Treppe ohne die Enden auf der Fahrbahn und im Ebenen; null, wenn nichts zu kürzen ist. */
  const kuerzen = (l) => {
    const p = [], P = l.pts; for (let i = 0; i < P.length; i += 2) { const x = ox + P[i] / 100, z = oz + P[i + 1] / 100, a = p.at(-1); if (a) { const n = Math.ceil(Math.hypot(x - a[0], z - a[1]) / 0.5); for (let j = 1; j < n; j++) p.push([a[0] + ((x - a[0]) * j) / n, a[1] + ((z - a[1]) * j) / n]); } p.push([x, z, true]); }
    const n = p.length, h = p.map((q) => boden(q[0], q[1])); if (n < 4 || Math.abs(h[0] - h[n - 1]) < 0.25) return null; let a = 0, b = n - 1;
    const eben = (i, d) => fahrbahn(p[i][0], p[i][1]) || (i + 2 * d >= 0 && i + 2 * d < n && Math.abs(h[i] - h[i + 2 * d]) < 0.06); while (a < b && eben(a, 1)) a++; while (b > a && eben(b, -1)) b--; if (a < 2 && b > n - 3) return null; if (b - a < 2) return [];
    return [{ ...l, pts: p.slice(a, b + 1).filter((q, i, o) => q[2] || !i || i === o.length - 1).flatMap((q) => [Math.round((q[0] - ox) * 100), Math.round((q[1] - oz) * 100)]) }];
  };
  t.lines = t.lines.flatMap((l) => {
    if (l.kind === LineKind.treppe) { const k = kuerzen(l); if (!k) return [l]; neu = true; zahl.treppe++; return k; }
    const art = l.kind === LineKind.zaun ? 'zaun' : l.kind === LineKind.mauer ? 'mauer' : l.kind === LineKind.hecke ? 'hecke' : null; if (!art || fremd(l)) return [l];
    const p = l.pts.map((v, i) => v / 100 + (i % 2 ? oz : ox)), weg = []; let s0 = 0;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, L = Math.hypot(dx, dz); if (L < 1e-3) continue; const gesehen = new Set();
      for (let x = Math.floor(Math.min(ax, p[i]) / FELD); x <= Math.floor(Math.max(ax, p[i]) / FELD); x++) for (let z = Math.floor(Math.min(az, p[i + 1]) / FELD); z <= Math.floor(Math.max(az, p[i + 1]) / FELD); z++) for (const q of netz.get(`${x},${z}`) ?? []) {
        if (gesehen.has(q)) continue; gesehen.add(q); const ex = q[2] - q[0], ez = q[3] - q[1], M = Math.hypot(ex, ez), det = dx * ez - dz * ex, sin = Math.abs(det) / (L * M || 1); if (sin < 0.35) continue;
        const k = ((q[0] - ax) * ez - (q[1] - az) * ex) / det, m = ((q[0] - ax) * dz - (q[1] - az) * dx) / det; if (k < 0 || k > 1 || m < 0 || m > 1) continue;
        const X = ax + dx * k, Z = az + dz * k; if (art === 'mauer' && Math.abs(boden(X + (ex / M) * 1.5, Z + (ez / M) * 1.5) - boden(X - (ex / M) * 1.5, Z - (ez / M) * 1.5)) > 0.9) { zahl.stuetz++; continue; }
        const h = q[4] / sin + (art === 'hecke' ? l.b / 200 : 0); weg.push([s0 + k * L - h, s0 + k * L + h]); zahl[art]++;
      }
      s0 += L;
    }
    if (!weg.length) return [l]; neu = true; weg.sort((a, b) => a[0] - b[0]);
    const out = [], stueck = (von, bis) => { // Teil der Linie zwischen zwei Wegmetern
      if (bis - von < 0.5) return; const pts = []; let s = 0;
      for (let i = 2; i < p.length; i += 2) { const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), a = Math.max(von, s), b = Math.min(bis, s + L); if (L > 1e-3 && b > a) { const an = (v) => [Math.round((p[i - 2] + ((p[i] - p[i - 2]) * (v - s)) / L - ox) * 100), Math.round((p[i - 1] + ((p[i + 1] - p[i - 1]) * (v - s)) / L - oz) * 100)]; if (!pts.length) pts.push(...an(a)); pts.push(...an(b)); } s += L; }
      if (pts.length > 3) out.push({ ...l, pts });
    };
    let von = 0; for (const [a, b] of weg) { stueck(von, a); von = Math.max(von, b); } stueck(von, s0); return out;
  });
  if (!neu) continue; zahl.kacheln++; if (nur) continue; const z = zlib.gzipSync(Buffer.from(writeTile(t)), { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(ordner + f, z);
}
console.log(`${nur ? 'Prüfung: ' : ''}${JSON.stringify(zahl)} (stuetz = Mauern am Hang, bleiben stehen)`);
