/**
 * Unterführungen freilegen: Das Geländemodell schließt kleine Durchlässe mit dem Damm, der über sie führt; Straße, Weg oder Gleis stiege dort bis an die Brücke
 * hinauf. Wo eine Brücke weniger Luft lässt, als der Weg darunter braucht, und er beiderseits tiefer liegt, wird er zwischen diesen Stellen gerade durchgezogen.
 * Kreuzungen, andere Fahrbahnen, Tröge und der Damm neben der Brücke bleiben. Nach `fahrbahnglatt.mjs`, vor `anschluss.mjs`, wiederholbar:
 *   node --no-warnings scripts/bonn/durchlass.mjs [pruefen]   (rund 10 s; `pruefen` nennt nur die Stellen)
 */
import fs from 'node:fs';
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { HN, readTile, writeTile } from '../../src/bonn/format.ts';
import { Way, WayFlag, readMap } from '../../src/bonn/mapFormat.ts';
import { lies, schreib } from './datei.mjs';

/** Nötige Luft (m), Luft, die mindestens entstehen muss, und größte Neigung: Straße, Weg, Gleis. */
const ART = { strasse: [4.4, 3, 0.09], weg: [2.8, 2.1, 0.14], gleis: [5.4, 4.2, 0.03] }, WEIT = 45;
const SIZE = 248, ZELLE = SIZE / 64, nur = process.argv[2] === 'pruefen', ordner = 'public/bonn/', X0 = GEBIET.cx0 * SIZE, Z0 = GEBIET.cz0 * SIZE, stellen = [];
const kacheln = new Map();
for (const f of fs.readdirSync(ordner).filter((n) => /^-?\d+_-?\d+\.bin$/.test(n))) { const [cx, cz] = f.slice(0, -4).split('_').map(Number), roh = lies(ordner + f); kacheln.set(`${cx},${cz}`, { f, cx, cz, t: readTile(new Uint8Array(roh)), roh }); }
const zelle = (x, z) => kacheln.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
const boden = (x, z) => { const k = zelle(x, z); if (!k) return null; const u = (x - k.cx * SIZE) / ZELLE + 1, v = (z - k.cz * SIZE) / ZELLE + 1, i = Math.min(HN - 2, Math.floor(u)), j = Math.min(HN - 2, Math.floor(v)), h = k.t.heights, a = u - i, b = v - j, q = j * HN + i; return ((h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + HN] * (1 - a) + h[q + HN + 1] * a) * b) / 100; };
const strecke = (ax, az, bx, bz, x, z) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * k - x, az + dz * k - z); };
/** Boden eines offenen Einschnitts (Trog, Rampe zum Tunnel) an dieser Stelle; dort gilt er statt des Rasters. */
function trog(x, z) {
  const k = zelle(x, z); if (!k) return null; const X = (x - k.cx * SIZE) * 100, Z = (z - k.cz * SIZE) * 100;
  for (const c of k.t.cuts) {
    if (c.art === 2) continue; const q = c.ring; let on = false; for (let a = 0, b = q.length - 2; a < q.length; b = a, a += 2) if (q[a + 1] > Z !== q[b + 1] > Z && X < ((q[b] - q[a]) * (Z - q[a + 1])) / (q[b + 1] - q[a + 1]) + q[a]) on = !on; if (!on) continue;
    let best = Infinity, y = null; const l = c.line; for (let a = 3; a < l.length; a += 3) { const dx = l[a] - l[a - 3], dz = l[a + 2] - l[a - 1], m = Math.max(0, Math.min(1, ((X - l[a - 3]) * dx + (Z - l[a - 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(l[a - 3] + dx * m - X, l[a - 1] + dz * m - Z); if (d < best) { best = d; y = (l[a - 2] + (l[a + 1] - l[a - 2]) * m) / 100; } } return y;
  } return null;
}
/** Höhe eines Rasterpunkts in allen Kacheln, die ihn enthalten (Rand und Nachbarn). */
function setze(gx, gz, y) { for (let cx = Math.floor((gx - 1) / 64) - 1; cx <= Math.floor((gx + 1) / 64) + 1; cx++) for (let cz = Math.floor((gz - 1) / 64) - 1; cz <= Math.floor((gz + 1) / 64) + 1; cz++) { const i = gx - cx * 64 + 1, j = gz - cz * 64 + 1, k = kacheln.get(`${cx},${cz}`); if (k && i >= 0 && j >= 0 && i < HN && j < HN) k.t.heights[j * HN + i] = Math.round(y * 100); } }
const hoehe = (gx, gz) => { const cx = Math.floor(gx / 64), cz = Math.floor(gz / 64), k = kacheln.get(`${cx},${cz}`); return k ? k.t.heights[(gz - cz * 64 + 1) * HN + gx - cx * 64 + 1] / 100 : null; };

const karte = readMap(new Uint8Array(lies(ordner + 'karte.bin'))), wege = [...karte.ways.filter((w) => !(w.flags & (WayFlag.bruecke | WayFlag.tunnel)) && w.cls !== Way.treppe).map((w) => ({ halb: Math.max(1.2, w.w / 20), name: w.name, art: w.cls <= Way.zufahrt ? 'strasse' : 'weg', pts: w.pts })), ...karte.rails.map((r) => ({ halb: 2, name: 'Gleis', art: 'gleis', pts: r.pts }))];
for (const w of wege) { w.p = []; for (let i = 0; i < w.pts.length; i += 2) w.p.push([X0 + w.pts[i] / 10, Z0 + w.pts[i + 1] / 10]); }
const F = 24, netz = new Map(), anzahl = new Map(), enden = new Map(), nr = (b) => `${b.map((v) => v.toFixed(1))}`; for (const w of wege) { const n = w.p.length - 1; for (const [j, r] of [[0, 1], [n, -1]]) { const k = nr(w.p[j]); if (!enden.has(k)) enden.set(k, []); enden.get(k).push({ w, j, r }); } }
for (const w of wege) w.p.forEach((b, i) => { const n = nr(b); if (w.art !== 'gleis') anzahl.set(n, (anzahl.get(n) ?? 0) + (i && i < w.p.length - 1 ? 2 : 1)); if (!i) return; const a = w.p[i - 1]; for (let x = Math.floor((Math.min(a[0], b[0]) - 8) / F); x <= Math.floor((Math.max(a[0], b[0]) + 8) / F); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - 8) / F); z <= Math.floor((Math.max(a[1], b[1]) + 8) / F); z++) { const k = `${x},${z}`; if (!netz.has(k)) netz.set(k, []); netz.get(k).push({ w, a, b, i }); } });
const bei = (x, z) => netz.get(`${Math.floor(x / F)},${Math.floor(z / F)}`) ?? [];
/** Gehört der Rasterpunkt eher zu einer anderen Fahrbahn (auch zu der auf dem Damm)? */
const fremd = (x, z, w, d) => bei(x, z).some((s) => s.w !== w && !(s.w.art === 'weg' && w.art !== 'weg') && strecke(...s.a, ...s.b, x, z) - s.w.halb < Math.min(d - 0.05, 1.5));
/** Decks aller Kacheln in Metern. */
const decks = [...kacheln.values()].flatMap((k) => k.t.decks.filter((d) => (d.kind & 15) !== 6 && !(d.kind & 16)).map((d) => { const p = []; for (let i = 0; i < d.pts.length; i += 3) p.push([k.cx * SIZE + d.pts[i] / 100, d.pts[i + 1] / 100, k.cz * SIZE + d.pts[i + 2] / 100]); return { p, halb: d.w / 200 }; }));
/** Liegt der Rasterpunkt unter dem Deck selbst, nicht an seinen Enden? Dort trägt die Brücke die obere Fahrbahn. */
const unterDeck = (d, x, z) => { for (let i = 1, s = 0; i < d.p.length; i++) { const a = d.p[i - 1], b = d.p[i], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, t = ((x - a[0]) * dx + (z - a[2]) * dz) / l; if (t >= 0 && t <= l && Math.abs((x - a[0]) * dz - (z - a[2]) * dx) / l < d.halb + 1) return s + t > 0.6 && s + t < d.lang - 0.6; s += l; } return false; };
for (const d of decks) d.lang = d.p.reduce((s, b, i) => (i ? s + Math.hypot(b[0] - d.p[i - 1][0], b[2] - d.p[i - 1][2]) : 0), 0);
const erledigt = new Set();
for (const d of decks) for (let i = 1; i < d.p.length; i++) {
  const [ax, ay, az] = d.p[i - 1], [bx, by, bz] = d.p[i], rx = bx - ax, rz = bz - az, l = Math.hypot(rx, rz); if (l < 0.05) continue; const seen = new Set();
  for (let t = 0; t <= l + 8; t += 8) for (const s of bei(ax + (rx * Math.min(t, l)) / l, az + (rz * Math.min(t, l)) / l)) {
    if (seen.has(s)) continue; seen.add(s); const ux = s.b[0] - s.a[0], uz = s.b[1] - s.a[1], q = rx * uz - rz * ux, m = Math.hypot(ux, uz); if (Math.abs(q) < 0.35 * l * m) continue; // läuft die Brücke entlang
    const u = ((s.a[0] - ax) * uz - (s.a[1] - az) * ux) / q, v = ((s.a[0] - ax) * rz - (s.a[1] - az) * rx) / q; if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const x = ax + rx * u, z = az + rz * u, y = ay + (by - ay) * u, [luft, mind, steil] = ART[s.w.art], m0 = boden(x, z); if (m0 === null) continue; let g = m0; for (let o = 2; o < Math.min(d.halb, 8) && o < m / 2; o += 2) for (const r of [o, -o]) { const px = x + (ux * r) / m, pz = z + (uz * r) / m; if (trog(px, pz) === null) g = Math.max(g, boden(px, pz) ?? g); } // ein Buckel am Brückenrand zählt auch
    if (g === null || y - g >= luft || trog(x, z) !== null) continue; const wo = `${wege.indexOf(s.w)},${Math.round(x / 3)},${Math.round(z / 3)}`; if (erledigt.has(wo)) continue; erledigt.add(wo);
    // Weg nach beiden Seiten, bis zur nächsten Kreuzung; das Ziel ist die tiefste Stelle, die ohne steile Rampe zu erreichen ist
    const seite = (r) => {
      const out = []; let w = s.w, p = [x, z], j = r > 0 ? s.i : s.i - 1, weg = 0, dx = (r * ux) / m, dz = (r * uz) / m; while (weg <= WEIT) {
        const b = w.p[j]; if (!b) break; const L = Math.hypot(b[0] - p[0], b[1] - p[1]); if (L > 0.01) { dx = (b[0] - p[0]) / L; dz = (b[1] - p[1]) / L; } for (let k = 1; k <= L; k++) out.push([p[0] + dx * k, p[1] + dz * k, weg + k]); weg += L; p = b; j += r; const n = nr(b); if (anzahl.get(n) > 2 && weg > d.halb + 8) break; if (w.p[j]) continue;
        let geradeaus = null; for (const o of enden.get(n) ?? []) { if (o.w === w || o.w.art === 'gleis' !== (w.art === 'gleis')) continue; const c = o.w.p[o.j + o.r], M = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, cos = ((c[0] - b[0]) * dx + (c[1] - b[1]) * dz) / M; if (cos > (geradeaus?.cos ?? 0.6)) geradeaus = { ...o, cos }; } if (!geradeaus) break; w = geradeaus.w; j = geradeaus.j + geradeaus.r; r = geradeaus.r;
      }
      return out.filter((o) => o[2] > d.halb + 1 && o[2] <= WEIT).map((o) => [...o, boden(o[0], o[1])]).filter((o) => o[3] !== null && trog(o[0], o[1]) === null);
    };
    const best = (o) => o.reduce((a, b) => (!a || b[3] + b[2] * steil * 0.5 < a[3] + a[2] * steil * 0.5 ? b : a), null), A = best(seite(-1)), B = best(seite(1)); if (!A || !B) continue;
    const auf = (o) => A[3] + ((B[3] - A[3]) * (o + A[2])) / (A[2] + B[2]), neu = auf(0); if (g - neu < 0.4 || y - neu < mind) continue; stellen.push([g - neu, x, z, y - g, y - neu, s.w.name || s.w.art, y]);
    const pfad = [...seite(-1).filter((o) => o[2] <= A[2]).map((o) => [o[0], o[1], -o[2]]), [x, z, 0], ...seite(1).filter((o) => o[2] <= B[2])]; for (let o = -Math.floor(d.halb + 1); o <= d.halb + 1; o++) pfad.push([x + (ux * o) / m, z + (uz * o) / m, o]);
    const R = s.w.halb + 5, punkte = new Map(); for (const [px, pz, o] of pfad) for (let gx = Math.ceil((px - R) / ZELLE); gx * ZELLE <= px + R; gx++) for (let gz = Math.ceil((pz - R) / ZELLE); gz * ZELLE <= pz + R; gz++) { const e = Math.hypot(gx * ZELLE - px, gz * ZELLE - pz), k = `${gx},${gz}`, w = punkte.get(k); if (e <= R && (!w || e < w[0])) punkte.set(k, [e, o, gx, gz]); }
    for (const [e, o, gx, gz] of punkte.values()) { const px = gx * ZELLE, pz = gz * ZELLE, h = hoehe(gx, gz); if (h === null || (!unterDeck(d, px, pz) && fremd(px, pz, s.w, e - s.w.halb))) continue; const k = e < s.w.halb + 2.8 ? 1 : (R - e) / 2.2, dy = (auf(o) - h) * k; if (dy < -0.03) setze(gx, gz, h + dy); }
  }
}
let zahl = 0; for (const k of kacheln.values()) { const b = Buffer.from(writeTile(k.t)); if (b.equals(k.roh)) continue; zahl++; if (!nur) schreib(ordner + k.f, b); }
if (nur) for (const [t, x, z, vor, nach, name, y] of stellen.sort((a, b) => b[0] - a[0])) console.log(`${t.toFixed(2)} m tiefer bei ${x.toFixed(0)},${z.toFixed(0)}: ${name}, Luft ${vor.toFixed(1)} → ${nach.toFixed(1)} m (Brücke ${y.toFixed(1)})`);
console.log(`${nur ? 'Prüfung: ' : ''}${stellen.length} Durchlässe, ${zahl} Kacheln`);
