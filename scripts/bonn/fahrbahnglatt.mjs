/**
 * Dellen und Buckel in Fahrbahnen: Das Höhenraster (3,9 m) trifft neben Brücken, Rampen und Mauern manchmal Punkte, die nicht zur Straße gehören, dann springt sie auf
 * wenigen Metern auf und ab. Wo das Längsprofil einer Straße der Stadtkarte so knickt, wird es über `WEIT` Meter geradegezogen, seitlich läuft die Änderung aus.
 * Brücken, Tunnel, der Boden von Einschnitten und die Enden von Straßenplatten bleiben, wie sie sind. Nach dem Bau der Kacheln als Erstes, wiederholbar:
 *   node --no-warnings scripts/bonn/fahrbahnglatt.mjs [pruefen]   (rund 15 s; `pruefen` zählt nur und nennt die Stellen)
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { HN, readTile, writeTile } from '../../src/bonn/format.ts';
import { Way, WayFlag, readMap } from '../../src/bonn/mapFormat.ts';

const SIZE = 248, ZELLE = SIZE / 64, KNICK = 0.2, WEIT = 9, HOCH = 4, nur = process.argv[2] === 'pruefen', ordner = 'public/bonn/', X0 = GEBIET.cx0 * SIZE, Z0 = GEBIET.cz0 * SIZE, stellen = [];
const kacheln = new Map(), offen = (f) => { const b = fs.readFileSync(f); return b[0] === 0x1f ? zlib.gunzipSync(b) : b; };
for (const f of fs.readdirSync(ordner).filter((n) => /^-?\d+_-?\d+\.bin$/.test(n))) { const [cx, cz] = f.slice(0, -4).split('_').map(Number), roh = offen(ordner + f); kacheln.set(`${cx},${cz}`, { f, cx, cz, t: readTile(new Uint8Array(roh)), roh }); }
const zelle = (x, z) => kacheln.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
const boden = (x, z) => { const k = zelle(x, z); if (!k) return null; const u = (x - k.cx * SIZE) / ZELLE + 1, v = (z - k.cz * SIZE) / ZELLE + 1, i = Math.min(HN - 2, Math.floor(u)), j = Math.min(HN - 2, Math.floor(v)), h = k.t.heights, a = u - i, b = v - j, q = j * HN + i; return ((h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + HN] * (1 - a) + h[q + HN + 1] * a) * b) / 100; };
const strecke = (ax, az, bx, bz, x, z) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * k - x, az + dz * k - z); };
/** Höhe einer Straßenplatte, die hier (Umkreis `r`) weniger als 3 m über oder unter `y` liegt, sonst null. Bahnbrücken und Stege zählen nicht: Unter ihnen gehört der Boden der Straße. */
function platte(x, z, r, y) {
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const k = kacheln.get(`${Math.floor(x / SIZE) + i},${Math.floor(z / SIZE) + j}`); if (!k || (i && Math.abs(x - (k.cx + (i < 0 ? 1 : 0)) * SIZE) > 25) || (j && Math.abs(z - (k.cz + (j < 0 ? 1 : 0)) * SIZE) > 25)) continue; const X = (x - k.cx * SIZE) * 100, Z = (z - k.cz * SIZE) * 100;
    for (const d of k.t.decks) if ((d.kind & 15) === 0 || (d.kind & 15) === 6) for (let a = 3; a < d.pts.length; a += 3) if (Math.abs((d.pts[a - 2] + d.pts[a + 1]) / 200 - y) < 3 && strecke(d.pts[a - 3], d.pts[a - 1], d.pts[a], d.pts[a + 2], X, Z) < d.w / 2 + r * 100) return Math.min(d.pts[a - 2], d.pts[a + 1]) / 100;
  } return null;
}
/** Liegt die Stelle unter einer Brücke, die mindestens 3 m über `y` hängt, und nicht an deren Enden? Dort zeigt das Geländemodell oft noch den Bahndamm. */
function unterBruecke(x, z, y) {
  const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE); for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const k = kacheln.get(`${cx + i},${cz + j}`); if (!k) continue; const X = (x - k.cx * SIZE) * 100, Z = (z - k.cz * SIZE) * 100;
    for (const d of k.t.decks) if ((d.kind & 15) !== 6) { let s = 0, nah = d.w / 2 + 250, bei = -1, h = 0; for (let a = 3; a < d.pts.length; a += 3) { const ax = d.pts[a - 3], az = d.pts[a - 1], dx = d.pts[a] - ax, dz = d.pts[a + 2] - az, l = Math.hypot(dx, dz) || 1, m = Math.max(0, Math.min(1, ((X - ax) * dx + (Z - az) * dz) / (l * l))), q = Math.hypot(ax + dx * m - X, az + dz * m - Z); if (q < nah) { nah = q; bei = s + l * m; h = d.pts[a - 2] / 100; } s += l; } if (bei > 150 && bei < s - 150 && h > y + 3) return true; }
  } return false;
}
/** Boden eines offenen Einschnitts (Trog, Rampe zum Tunnel) an dieser Stelle; dort gilt er statt des Rasters. */
function trog(x, z) {
  const k = zelle(x, z); if (!k) return null; const X = (x - k.cx * SIZE) * 100, Z = (z - k.cz * SIZE) * 100;
  for (const c of k.t.cuts) {
    if (c.art === 2) continue; const q = c.ring; let on = false; for (let a = 0, b = q.length - 2; a < q.length; b = a, a += 2) if (q[a + 1] > Z !== q[b + 1] > Z && X < ((q[b] - q[a]) * (Z - q[a + 1])) / (q[b + 1] - q[a + 1]) + q[a]) on = !on; if (!on) continue;
    let best = Infinity, y = null; const l = c.line; for (let a = 3; a < l.length; a += 3) { const dx = l[a] - l[a - 3], dz = l[a + 2] - l[a - 1], m = Math.max(0, Math.min(1, ((X - l[a - 3]) * dx + (Z - l[a - 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(l[a - 3] + dx * m - X, l[a - 1] + dz * m - Z); if (d < best) { best = d; y = (l[a - 2] + (l[a + 1] - l[a - 2]) * m) / 100; } } return y;
  } return null;
}
const hier = (x, z) => trog(x, z) ?? boden(x, z);
/** Höhe eines Rasterpunkts in allen Kacheln, die ihn enthalten (Rand und Nachbarn). */
function setze(gx, gz, y) { for (let cx = Math.floor((gx - 1) / 64) - 1; cx <= Math.floor((gx + 1) / 64) + 1; cx++) for (let cz = Math.floor((gz - 1) / 64) - 1; cz <= Math.floor((gz + 1) / 64) + 1; cz++) { const i = gx - cx * 64 + 1, j = gz - cz * 64 + 1, k = kacheln.get(`${cx},${cz}`); if (k && i >= 0 && j >= 0 && i < HN && j < HN) k.t.heights[j * HN + i] = Math.round(y * 100); } }
const hoehe = (gx, gz) => { const cx = Math.floor(gx / 64), cz = Math.floor(gz / 64), k = kacheln.get(`${cx},${cz}`); return k ? k.t.heights[(gz - cz * 64 + 1) * HN + gx - cx * 64 + 1] / 100 : null; };

const wege = readMap(new Uint8Array(offen(ordner + 'karte.bin'))).ways.filter((w) => w.cls <= Way.spiel && !(w.flags & (WayFlag.bruecke | WayFlag.tunnel))), netz = new Map(), oft = new Map(); let bewegt = 1;
for (const w of wege) for (let i = 2; i < w.pts.length; i += 2) { const s = { w, a: [X0 + w.pts[i - 2] / 10, Z0 + w.pts[i - 1] / 10, X0 + w.pts[i] / 10, Z0 + w.pts[i + 1] / 10] }; for (let x = Math.floor((Math.min(s.a[0], s.a[2]) - 12) / 24); x <= Math.floor((Math.max(s.a[0], s.a[2]) + 12) / 24); x++) for (let z = Math.floor((Math.min(s.a[1], s.a[3]) - 12) / 24); z <= Math.floor((Math.max(s.a[1], s.a[3]) + 12) / 24); z++) { const k = `${x},${z}`; if (!netz.has(k)) netz.set(k, []); netz.get(k).push(s); } }
/** Gehört der Rasterpunkt eher zu einer anderen Straße? Sonst ziehen zwei Fahrbahnen auf verschiedener Höhe ihn hin und her. */
const fremd = (x, z, w, d) => (netz.get(`${Math.floor(x / 24)},${Math.floor(z / 24)}`) ?? []).some((s) => s.w !== w && strecke(...s.a, x, z) - s.w.w / 20 < d - 0.05);
for (let runde = 0; runde < 8 && bewegt; runde++) { bewegt = 0; stellen.length = 0; const fertig = new Set(); for (const w of wege) {
  const P = [], halb = w.w / 20; let s = 0, rest = 0;
  for (let i = 2; i < w.pts.length; i += 2) { const ax = X0 + w.pts[i - 2] / 10, az = Z0 + w.pts[i - 1] / 10, dx = X0 + w.pts[i] / 10 - ax, dz = Z0 + w.pts[i + 1] / 10 - az, L = Math.hypot(dx, dz); while (rest <= L) { P.push({ x: ax + (dx * rest) / (L || 1), z: az + (dz * rest) / (L || 1), nx: -dz / (L || 1), nz: dx / (L || 1), s: s + rest }); rest += 1; } rest -= L; s += L; }
  if (P.length < 8) continue; const n = P.length;
  for (const quer of [0, 0.6, -0.6]) {
    const y = P.map((p) => hier(p.x + p.nx * halb * quer, p.z + p.nz * halb * quer)); if (y.includes(null)) continue;
    for (let i = 2; i < n - 2; i++) {
      const kn = Math.abs(y[i + 2] - 2 * y[i] + y[i - 2]); if (kn < KNICK) continue; const q = P[i], feld = `${Math.round(q.x / 6)},${Math.round(q.z / 6)}`; if (fertig.has(feld) || trog(q.x + q.nx * halb * quer, q.z + q.nz * halb * quer) !== null || platte(q.x, q.z, 0.3, y[i]) !== null) continue; fertig.add(feld);
      let a = i, b = i; const geht = (m) => m >= 0 && m < n && Math.abs(m - i) <= WEIT && platte(P[m].x, P[m].z, 0.3, y[m]) === null; while (geht(a - 1)) a--; while (geht(b + 1)) b++; if (b - a < 6) continue; const glatt = (m) => y[a] + ((y[b] - y[a]) * (m - a)) / (b - a), weg = Math.max(...Array.from({ length: b - a + 1 }, (_, m) => Math.abs(glatt(a + m) - y[a + m]))); if (weg < 0.15 || weg > HOCH || Math.abs(y[b] - y[a]) / (b - a) > 0.2) continue; stellen.push([q.x, q.z, weg, w.name]);
      const punkte = new Set(), R = halb + 4; for (let m = a; m <= b; m++) for (let gx = Math.floor((P[m].x - R) / ZELLE); gx <= Math.ceil((P[m].x + R) / ZELLE); gx++) for (let gz = Math.floor((P[m].z - R) / ZELLE); gz <= Math.ceil((P[m].z + R) / ZELLE); gz++) punkte.add(gx * 1e5 + gz + 5e4);
      for (const k of punkte) { const gz = (((k % 1e5) + 1e5) % 1e5) - 5e4, gx = Math.round((k - gz - 5e4) / 1e5), x = gx * ZELLE, z = gz * ZELLE; let best = 1e9, bm = a; for (let m = a; m <= b; m++) { const d = Math.hypot(P[m].x - x, P[m].z - z); if (d < best) { best = d; bm = m; } } if (best > R || bm === a || bm === b ) continue; const h = hoehe(gx, gz); if (h === null || fremd(x, z, w, best - halb) || (oft.get(k) ?? 0) > 3) continue; const k1 = best < halb + 1 ? 1 : (R - best) / 3; let d = (glatt(bm) - h) * k1; const pl = platte(x, z, 0.5, h); if (pl !== null) d = Math.max(0, Math.min(d, pl - 0.15 - h)); if (Math.abs(d) > 0.03 && Math.abs(d) < (k1 === 1 ? 5.5 : d < 0 && unterBruecke(x, z, glatt(bm)) ? 7 : 2.8)) { setze(gx, gz, h + d); bewegt++; oft.set(k, (oft.get(k) ?? 0) + 1); } }
      for (let m = a; m <= b; m++) y[m] = hier(P[m].x + P[m].nx * halb * quer, P[m].z + P[m].nz * halb * quer) ?? y[m];
    }
  }
} }
let zahl = 0; for (const k of kacheln.values()) { const b = Buffer.from(writeTile(k.t)); if (b.equals(k.roh)) continue; zahl++; if (nur) continue; const z = zlib.gzipSync(b, { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(ordner + k.f, z); }
if (nur) for (const q of stellen.sort((a, b) => b[2] - a[2]).slice(0, 25)) console.log(q[2].toFixed(2), `${q[0].toFixed(1)},${q[1].toFixed(1)}`, q[3]);
console.log(bewegt, `${nur ? 'Prüfung: ' : ''}${stellen.length} Stellen, ${zahl} Kacheln`);
