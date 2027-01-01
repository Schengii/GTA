/**
 * Brückenenden und Durchfahrtshöhen in den fertigen Kacheln:
 *  - Zwei Platten, die an derselben Stelle verschieden hoch enden, treffen sich in der Mitte.
 *  - Sackt der Boden vor einer Platte ab oder liegt sie höher als die Straße davor, führt ein kurzes Stück ohne Geländer weiter, bis beides glatt anschließt.
 *  - Das Gelände vor einer Straßenbrücke liegt auf ganzer Breite so hoch wie die Platte: Sie ist quer eben, ein Hang daneben ergäbe an den äußeren Spuren eine Stufe.
 *  - Der Boden eines Trogs beginnt so hoch wie die Straße davor.
 *  - Fußgängerbrücken liegen überall, wo es ihre Rampen erlauben, mindestens `LICHT` über der Fahrbahn darunter.
 * Beliebig oft wiederholbar (danach findet der Lauf nichts mehr); nach `bahnbruecken.mjs`, vor `orte.mjs` und `fern.mjs`:
 *   node --no-warnings scripts/bonn/anschluss.mjs [pruefen]   (rund 15 s; `pruefen` zählt nur und nennt die Stellen)
 */
import fs from 'node:fs';
import { HN, LineKind, readTile, writeTile } from '../../src/bonn/format.ts';
import { lies, schreib } from './datei.mjs';

const SIZE = 248, nur = process.argv[2] === 'pruefen', ordner = 'public/bonn/', LICHT = 4.5, zahl = { kacheln: 0, stoss: 0, anschluss: 0, offen: 0, licht: 0, eng: 0, quer: 0, trog: 0 }, orte = { trog: [], stoss: [], anschluss: [], offen: [], licht: [], eng: [] };
const KEILBREIT = 340, kacheln = new Map();
for (const f of fs.readdirSync(ordner).filter((n) => /^-?\d+_-?\d+\.bin$/.test(n))) { const [cx, cz] = f.slice(0, -4).split('_').map(Number), roh = lies(ordner + f); kacheln.set(`${cx},${cz}`, { f, t: readTile(new Uint8Array(roh)), ox: cx * SIZE, oz: cz * SIZE, roh }); }
const zelle = (x, z) => kacheln.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
const boden = (x, z) => { const k = zelle(x, z); if (!k) return null; const u = ((x - k.ox) / SIZE) * 64 + 1, v = ((z - k.oz) / SIZE) * 64 + 1, i = Math.min(HN - 2, Math.floor(u)), j = Math.min(HN - 2, Math.floor(v)), h = k.t.heights, a = u - i, b = v - j, q = j * HN + i; return ((h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + HN] * (1 - a) + h[q + HN + 1] * a) * b) / 100; };
const imEinschnitt = (x, z) => { const k = zelle(x, z); return !!k && k.t.cuts.some((c) => { const r = c.ring, X = (x - k.ox) * 100, Z = (z - k.oz) * 100; let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > Z !== r[j + 1] > Z && X < ((r[j] - r[i]) * (Z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; }); };

/** Platten mit Punkten in Metern; nur Straßen und Wege, keine Bahnbrücken und Zwischenstreifen. */
const platten = []; for (const k of kacheln.values()) for (const d of k.t.decks) { const p = []; for (let i = 0; i < d.pts.length; i += 3) p.push([k.ox + d.pts[i] / 100, d.pts[i + 1] / 100, k.oz + d.pts[i + 2] / 100]); platten.push({ k, d, p, art: d.kind & 15, trag: (d.kind & 64) !== 0, neu: false }); }
/** Stege, deren Höhe das Geländemodell nicht hergibt, nach dem Verlauf in OpenStreetMap. Burgstraße: eben vom Burghang über die Fahrbahn, dahinter zwei Treppen hinunter. */
const STEGE = [{ bei: [-6572.5, 5339.1], hoch: 27.5, p: [[-6581.7, 28.4, 5327.3], [-6574, 28.25, 5337], [-6565.9, 28, 5346.9], [-6563, 25.7, 5350], [-6562, 25.6, 5351], [-6558, 23.35, 5352.2]] }];
for (const g of STEGE) {
  const nah = platten.filter((q) => q.art === 1 && q.p.every((v) => g.p.some((o, i) => i && Math.abs((v[0] - o[0]) * (g.p[i - 1][2] - o[2]) - (v[2] - o[2]) * (g.p[i - 1][0] - o[0])) / Math.hypot(o[0] - g.p[i - 1][0], o[2] - g.p[i - 1][2]) < 1.5 && Math.hypot(v[0] - g.bei[0], v[2] - g.bei[1]) < 24))), tief = nah.find((q) => q.p.some((v) => Math.hypot(v[0] - g.bei[0], v[2] - g.bei[1]) < 4 && v[1] < g.hoch)); if (!tief) continue;
  for (const q of nah) { platten.splice(platten.indexOf(q), 1); q.k.t.decks.splice(q.k.t.decks.indexOf(q.d), 1); } const d = { ...tief.d, kind: 1 }; tief.k.t.decks.push(d); platten.push({ k: tief.k, d, p: g.p.map((v) => [...v]), art: 1, trag: false, neu: true });
}
/** Buckel in einer Straßenplatte, die sich nicht aus den Daten ergeben: Plattenpunkt (x, z) und richtige Höhe. A 59 bei Vilich-Müldorf: kleine Unterführung, die Fahrbahn darüber ist eben. */
const EBEN = [[-7248.4, -2835.6, 11.72], [-7247.9, -2833.7, 11.7], [-7247.3, -2831.8, 11.62], [-7246.6, -2828.9, 11.45]];
for (const [x, z, y] of EBEN) for (const q of platten) if (q.art === 0) for (const v of q.p) if (Math.hypot(v[0] - x, v[2] - z) < 0.3 && Math.abs(v[1] - y) > 0.02) { v[1] = y; q.neu = true; }
/** Brücken, deren Platten nicht zusammenpassen oder zu steil fallen: gemeinsames Längsprofil [x oder z, Höhe] für alle Fahrbahnplatten im Umkreis `um` [x, z, r]. */
const PROFIL = [
  { achse: 2, um: [-7310, -3139, 46], y: [[-3178, 15.94], [-3160, 15.95], [-3140, 15.86], [-3125, 15.74], [-3100, 15.54]] }, // A 59 über der Stadtbahn bei Vilich-Müldorf
  { achse: 0, um: [-7669, -2264, 22], y: [[-7688.3, 8.98], [-7685.4, 9.25], [-7679.4, 10.2], [-7667.6, 12.4], [-7659.6, 13.85], [-7656.9, 14.2], [-7653, 13.95], [-7649, 13.72]] }, // Schultheißstraße, fiel mit 40 %
];
for (const { achse, um: [x, z, r], y } of PROFIL) for (const q of platten) if (q.art === 0 && q.p.every((v) => Math.hypot(v[0] - x, v[2] - z) < r)) for (const v of q.p) { const s = v[achse], i = s <= y[0][0] ? 1 : Math.max(1, y.findIndex((o) => o[0] >= s)), o = y[s > y.at(-1)[0] ? y.length - 1 : i], a = y[y.indexOf(o) - 1], k = Math.max(0, Math.min(1, (s - a[0]) / (o[0] - a[0]))), h = a[1] + (o[1] - a[1]) * k; if (Math.abs(v[1] - h) > 0.015) { v[1] = h; q.neu = true; } }
/** Derselbe Keil mehrfach (frühere Läufe erkannten einen verbreiterten nicht wieder): nur der breiteste bleibt. */
for (const q of platten.filter((o) => (o.d.kind & 48) === 48)) { const o = platten.find((o) => o !== q && o.k === q.k && o.d.kind === q.d.kind && o.p.length === q.p.length && o.p.every((v, i) => Math.hypot(v[0] - q.p[i][0], v[1] - q.p[i][1], v[2] - q.p[i][2]) < 0.03)); if (!o || o.d.w < q.d.w) continue; platten.splice(platten.indexOf(q), 1); q.k.t.decks.splice(q.k.t.decks.indexOf(q.d), 1); zahl.doppelt = (zahl.doppelt ?? 0) + 1; }
const enden = platten.filter((q) => q.p.length > 1 && [0, 1, 3, 4].includes(q.art)).flatMap((q) => [{ q, vorn: true }, { q, vorn: false }]), punkt = (e) => (e.vorn ? e.q.p[0] : e.q.p.at(-1));
const gitter = new Map(), feld = (p) => `${Math.round(p[0] / 4)},${Math.round(p[2] / 4)}`; for (const e of enden) { const k = feld(punkt(e)); if (!gitter.has(k)) gitter.set(k, []); gitter.get(k).push(e); }
const nahe = (p, r) => { const l = [], a = Math.round(p[0] / 4), b = Math.round(p[2] / 4); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of gitter.get(`${a + i},${b + j}`) ?? []) if (Math.hypot(punkt(e)[0] - p[0], punkt(e)[2] - p[2]) < r) l.push(e); return l; };
/** Verschiebt ein Ende um `dy`; die Änderung läuft über höchstens 15 m aus, das andere Ende bleibt. */
function heben(e, dy) {
  const p = e.vorn ? e.q.p : [...e.q.p].reverse(); let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); const aus = Math.min(15, L); let s = 0;
  for (let i = 0; i < p.length; i++) { if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); p[i][1] += dy * Math.max(0, 1 - s / aus); } e.q.neu = true;
}
// --- Stöße zwischen zwei Platten
const erledigt = new Set(); for (const e of enden) {
  if (erledigt.has(e)) continue; if (e.q.trag) continue; const p = punkt(e), l = nahe(p, 0.8).filter((o) => o.q !== e.q && !o.q.trag && (o.q.art === 0) === (e.q.art === 0) && Math.abs(punkt(o)[1] - p[1]) < 1.2 && !erledigt.has(o)); if (!l.length) continue;
  const g = [e, ...l], y = g.map((o) => punkt(o)[1]), m = y.reduce((a, b) => a + b, 0) / y.length; g.forEach((o) => erledigt.add(o)); if (Math.max(...y) - Math.min(...y) < 0.08) continue; zahl.stoss++; orte.stoss.push([p[0], p[2], Math.max(...y) - Math.min(...y)]); g.forEach((o, i) => heben(o, m - y[i]));
}
// --- Fahrbahnen nach den Achsen der Karte
const achsen = new Map(); for (const k of kacheln.values()) for (const l of k.t.lines) if (l.kind === LineKind.achse) for (let i = 2; i < l.pts.length; i += 2) {
  const s = [k.ox + l.pts[i - 2] / 100, k.oz + l.pts[i - 1] / 100, k.ox + l.pts[i] / 100, k.oz + l.pts[i + 1] / 100, l.a / 200]; for (let x = Math.floor((Math.min(s[0], s[2]) - s[4]) / 20); x <= Math.floor((Math.max(s[0], s[2]) + s[4]) / 20); x++) for (let z = Math.floor((Math.min(s[1], s[3]) - s[4]) / 20); z <= Math.floor((Math.max(s[1], s[3]) + s[4]) / 20); z++) { const c = `${x},${z}`; if (!achsen.has(c)) achsen.set(c, []); achsen.get(c).push(s); }
}
const strasse = (x, z) => (achsen.get(`${Math.floor(x / 20)},${Math.floor(z / 20)}`) ?? []).some((s) => { const dx = s[2] - s[0], dz = s[3] - s[1], k = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(s[0] + dx * k - x, s[1] + dz * k - z) < s[4]; });
// --- Tröge: Der erste Punkt traf im Höhenraster oft schon die Böschung daneben
const aufPlatte = (x, z, y) => platten.some((q) => q.art === 0 && q.p.some((v, i) => { if (!i) return false; const a = q.p[i - 1], dx = v[0] - a[0], dz = v[2] - a[2], k = ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1); return k > 0 && k < 1 && Math.hypot(a[0] + dx * k - x, a[2] + dz * k - z) < q.d.w / 200 && Math.abs(a[1] + (v[1] - a[1]) * k - y) < 1.5; }));
for (const k of kacheln.values()) for (const c of k.t.cuts) if (c.art !== 2 && c.line.length >= 6) for (const vorn of [true, false]) {
  const p = []; for (let i = 0; i < c.line.length; i += 3) p.push([k.ox + c.line[i] / 100, c.line[i + 1] / 100, k.oz + c.line[i + 2] / 100]); if (!vorn) p.reverse(); const weg = [0]; for (let i = 1; i < p.length; i++) weg.push(weg[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
  const L = weg.at(-1), M = Math.hypot(p[1][0] - p[0][0], p[1][2] - p[0][2]); if (L < 6 || M < 0.05) continue; const ux = (p[0][0] - p[1][0]) / M, uz = (p[0][2] - p[1][2]) / M; let d = 0.3; while (d < 6 && imEinschnitt(p[0][0] + ux * d, p[0][2] + uz * d)) d += 0.3; if (d >= 6) continue; // geht in der Nachbarkachel oder im Tunnel weiter
  const x = p[0][0] + ux * (d + 0.3), z = p[0][2] + uz * (d + 0.3), g = boden(x, z), fern = boden(x + ux * 4, z + uz * 4); if (g === null || fern === null || !strasse(x, z) || !strasse(p[0][0] - ux * 2, p[0][2] - uz * 2) || Math.abs(fern - g) > 0.6 || aufPlatte(x, z, g)) continue; const dy = p[0][1] - g; if (Math.abs(dy) < 0.15 || Math.abs(dy) > 1.5) continue;
  const D = Math.min(12, L * 0.8), j = weg.findIndex((s) => s >= D), q = (D - weg[j - 1]) / (weg[j] - weg[j - 1] || 1), ziel = p[j - 1][1] + (p[j][1] - p[j - 1][1]) * q; if (Math.abs(ziel - g) / D > 0.12) continue; zahl.trog++; orte.trog.push([p[0][0], p[0][2], dy, D]);
  const neu = [[p[0][0], g, p[0][2]], ...p.slice(1, j).map((v, i) => [v[0], g + ((ziel - g) * weg[i + 1]) / D, v[2]]), [p[j - 1][0] + (p[j][0] - p[j - 1][0]) * q, ziel, p[j - 1][2] + (p[j][2] - p[j - 1][2]) * q], ...p.slice(q > 0.99 ? j + 1 : j)]; if (!vorn) neu.reverse(); c.line = neu.flatMap(([a, y, b]) => [Math.round((a - k.ox) * 100), Math.round(y * 100), Math.round((b - k.oz) * 100)]);
}
// --- Fußgängerbrücken anheben
/** Gehweg einer Straßenbrücke: Daneben liegt ihre Fahrbahn auf gleicher Höhe, er bleibt an ihr. */
const nebenbahn = platten.filter((q) => q.art === 0), anBruecke = ([x, y, z]) => nebenbahn.some((q) => q.p.some((v, i) => { if (!i) return false; const a = q.p[i - 1], dx = v[0] - a[0], dz = v[2] - a[2]; if (Math.abs(a[0] - x) > 40 || Math.abs(a[2] - z) > 40) return false; const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * k - x, a[2] + dz * k - z) < q.d.w / 200 + 4 && Math.abs(a[1] + (v[1] - a[1]) * k - y) < 1; }));
const gesehen = new Set(); for (const q0 of platten) {
  if (gesehen.has(q0) || ![1, 3, 4].includes(q0.art) || q0.trag || q0.d.w > 600 || q0.p.length < 2) continue; // Kette aller Stücke derselben Brücke
  const kette = [{ q: q0, um: false }]; gesehen.add(q0); for (const hinten of [true, false]) for (;;) { const e = hinten ? kette.at(-1) : kette[0], p = hinten !== e.um ? e.q.p.at(-1) : e.q.p[0], n = nahe(p, 0.3).find((o) => !gesehen.has(o.q) && o.q.art !== 0 && Math.abs(punkt(o)[1] - p[1]) < 0.3); if (!n) break; gesehen.add(n.q); const v = { q: n.q, um: hinten ? !n.vorn : n.vorn }; if (hinten) kette.push(v); else kette.unshift(v); }
  const fein = []; let s = 0; for (const { q, um } of kette) { const p = um ? [...q.p].reverse() : q.p; for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]), n = Math.max(1, Math.ceil(L / 1.5)); for (let j = i === 1 ? 0 : 1; j <= n; j++) fein.push({ q, s: s + (L * j) / n, p: [0, 1, 2].map((m) => p[i - 1][m] + ((p[i][m] - p[i - 1][m]) * j) / n) }); s += L; } }
  const soll = fein.map((o) => { if (!strasse(o.p[0], o.p[2]) || imEinschnitt(o.p[0], o.p[2]) || anBruecke(o.p)) return null; const g = boden(o.p[0], o.p[2]); return g === null || o.p[1] - g < 1 ? null : g + LICHT; }), knapp = fein.filter((o, i) => soll[i] !== null && o.p[1] < soll[i] - 0.4); if (!knapp.length) continue;
  const y0 = fein[0].p[1], y1 = fein.at(-1).p[1], STEIL = 0.3, neu = fein.map((o, i) => { let y = o.p[1]; fein.forEach((r, j) => { if (soll[j] !== null) y = Math.max(y, soll[j] - STEIL * Math.max(0, Math.abs(r.s - o.s) - 1)); }); return Math.max(o.p[1], Math.min(y, y0 + STEIL * o.s, y1 + STEIL * (s - o.s))); });
  const rest = Math.max(...fein.map((o, i) => (soll[i] !== null ? soll[i] - neu[i] : 0))), wo = [knapp[0].p[0], knapp[0].p[2], Math.max(...fein.map((o, i) => neu[i] - o.p[1])), rest]; if (rest > 1) { zahl.eng++; orte.eng.push(wo); } if (wo[2] < 0.1) continue; zahl.licht++; orte.licht.push(wo);
  for (const { q, um } of kette) { const l = fein.map((o, i) => ({ ...o, y: neu[i] })).filter((o) => o.q === q); if (um) l.reverse(); q.p = l.map((o) => [o.p[0], o.y, o.p[2]]); q.neu = true; }
}
// --- Anschluss an den Boden
/** Halbe Breite der Straße, die an diesem Ende weitergeht, mindestens die der Platte. */
const breite = (p, ux, uz, halb) => { const x = p[0] + ux * 2, z = p[2] + uz * 2; for (const s of achsen.get(`${Math.floor(x / 20)},${Math.floor(z / 20)}`) ?? []) { const dx = s[2] - s[0], dz = s[3] - s[1], L = Math.hypot(dx, dz) || 1, k = ((x - s[0]) * dx + (z - s[1]) * dz) / (L * L); if (k < -0.2 || k > 1.2 || Math.abs((dx * ux + dz * uz) / L) < 0.95 || Math.abs((x - s[0]) * dz - (z - s[1]) * dx) / L > 1) continue; halb = Math.max(halb, s[4]); } return halb; };
// Eine Fortsetzung zählt nur, wenn die andere Platte nach außen weiterführt; oft beginnen zwei am selben Punkt.
const strassen = [], dazu = []; for (const e of enden) { if (e.q.art === 3) continue; // Holzstege: In der Rheinaue ersetzen Modelle das Deck samt Anschluss
  const p = punkt(e), i1 = e.vorn ? e.q.p[1] : e.q.p.at(-2), L = Math.hypot(p[0] - i1[0], p[2] - i1[2]); if (L < 0.05 || nahe(p, 1).some((o) => { if (o.q === e.q || Math.abs(punkt(o)[1] - p[1]) >= 1.5) return false; const v = o.vorn ? o.q.p[1] : o.q.p.at(-2), a = punkt(o), M = Math.hypot(v[0] - a[0], v[2] - a[2]) || 1; return ((v[0] - a[0]) * (p[0] - i1[0]) + (v[2] - a[2]) * (p[2] - i1[2])) / (M * L) > 0; })) continue; const ux = (p[0] - i1[0]) / L, uz = (p[2] - i1[2]) / L, g = (d) => { const x = p[0] + ux * d, z = p[2] + uz * d; return imEinschnitt(x, z) ? null : boden(x, z); };
  if (platten.some((o) => o !== e.q && o.k === e.q.k && o.p.some((v, i) => { if (!i) return false; const a = o.p[i - 1], dx = v[0] - a[0], dz = v[2] - a[2], k = ((p[0] + ux - a[0]) * dx + (p[2] + uz - a[2]) * dz) / (dx * dx + dz * dz || 1); return k > 0 && k < 1 && Math.hypot(a[0] + dx * k - p[0] - ux, a[2] + dz * k - p[2] - uz) < o.d.w / 200 && Math.abs(a[1] + (v[1] - a[1]) * k - p[1]) < 1.2; }))) continue; // dort liegt schon eine andere Platte
  if (e.q.art === 0) strassen.push({ p, ux, uz, halb: breite(p, ux, uz, e.q.d.w / 200) }); const nah = g(0.4); if (nah === null) continue; const fehlt = p[1] - nah; if (Math.abs(fehlt) < 0.12 || fehlt < -0.6) continue; let best = null;
  for (let d = 1; d <= 12; d += 0.5) { const y = g(d), w = g(d + 1.5); if (y === null || w === null) break; const m = (y - p[1]) / d, n = (w - y) / 1.5; if (Math.abs(m) > 0.12 || Math.abs(n - m) > 0.12) continue; let frei = true; for (let c = 0.5; c < d; c += 0.5) { const b = g(c); if (b === null || b > p[1] + m * c + 0.06) { frei = false; break; } } if (frei) { best = [d, y]; break; } }
  if (!best) { zahl.offen++; orte.offen.push([p[0], p[2], fehlt, e.q.art]); continue; } zahl.anschluss++; orte.anschluss.push([p[0], p[2], fehlt, best[0]]);
  dazu.push({ k: e.q.k, kind: e.q.art | 48, w: e.q.art === 0 ? Math.round(breite(p, ux, uz, e.q.d.w / 200) * 200) : e.q.d.w, p: [p, [p[0] + ux * best[0], best[1] + 0.02, p[2] + uz * best[0]]] });
}
// --- Gelände vor Straßenbrücken quer eben
const ZELLE = SIZE / 64, holeH = (gx, gz) => { const k = kacheln.get(`${Math.floor(gx / 64)},${Math.floor(gz / 64)}`); return k ? k.t.heights[(gz - Math.floor(gz / 64) * 64 + 1) * HN + gx - Math.floor(gx / 64) * 64 + 1] / 100 : null; };
const setzeH = (gx, gz, y) => { for (let cx = Math.floor((gx - 1) / 64) - 1; cx <= Math.floor((gx + 1) / 64) + 1; cx++) for (let cz = Math.floor((gz - 1) / 64) - 1; cz <= Math.floor((gz + 1) / 64) + 1; cz++) { const i = gx - cx * 64 + 1, j = gz - cz * 64 + 1, k = kacheln.get(`${cx},${cz}`); if (k && i >= 0 && j >= 0 && i < HN && j < HN) k.t.heights[j * HN + i] = Math.round(y * 100); } };
for (let runde = 0; runde < 5; runde++) for (const { p, ux, uz, halb } of strassen) {
  const schief = [-0.85, -0.45, 0, 0.45, 0.85].map((q) => boden(p[0] + ux * 0.3 - uz * halb * q, p[2] + uz * 0.3 + ux * halb * q)); if (schief.includes(null) || !schief.some((y) => Math.abs(y - p[1]) > 0.15) || schief.some((y) => Math.abs(y - p[1]) > 1.6)) continue;
  const y8 = boden(p[0] + ux * 9, p[2] + uz * 9); if (y8 === null || Math.abs(y8 - p[1]) > 1.2) continue; if (!runde) zahl.quer++; const R = halb + 10;
  for (let gx = Math.floor((p[0] - R) / ZELLE); gx <= Math.ceil((p[0] + R) / ZELLE); gx++) for (let gz = Math.floor((p[2] - R) / ZELLE); gz <= Math.ceil((p[2] + R) / ZELLE); gz++) {
    const x = gx * ZELLE - p[0], z = gz * ZELLE - p[2], d = x * ux + z * uz, s = Math.abs(-x * uz + z * ux); if (d < -4 || d > 9 || s > halb + 4) continue; const h = holeH(gx, gz); if (h === null) continue;
    const ziel = d < 0 ? p[1] - 0.12 : p[1] + ((y8 - p[1]) * d) / 9, k = (d < 4 ? 1 : (9 - d) / 5) * (s < halb + 1 ? 1 : (halb + 4 - s) / 3), v = (ziel - h) * k; if (Math.abs(v) > (k === 1 ? 0.04 : 0.15) && Math.abs(v) < 2) setzeH(gx, gz, h + v);
  }
}
/** Gelände an Brücken auf eine Höhe zwischen `von` und `bis` begrenzen [x, z, Umkreis, von, bis]: Es ragt durch die Platte oder lässt daneben ein Loch. */
const GELAENDE = [[-7304.4, -3157.5, 6.5, 0, 15.3], [-7308.3, -3115.5, 1.5, 15.62, 99], [-7308.3, -3119.4, 1.5, 15.62, 99]]; // A 59: Insel zwischen den Auffahrten, Mittelstreifen am Brückenkopf
for (const [x, z, r, von, bis] of GELAENDE) for (let gx = Math.floor((x - r) / ZELLE); gx <= Math.ceil((x + r) / ZELLE); gx++) for (let gz = Math.floor((z - r) / ZELLE); gz <= Math.ceil((z + r) / ZELLE); gz++) if (Math.hypot(gx * ZELLE - x, gz * ZELLE - z) < r) { const h = holeH(gx, gz); if (h !== null && (h > bis + 0.005 || h < von - 0.005)) setzeH(gx, gz, Math.max(von, Math.min(bis, h))); }
/** Reststufen auf einzelnen Spuren (Messung entlang aller Brückenauffahrten): flacher Keil von der oberen Kante [x, y, z] hinunter bis zum Anschluss [x, y, z]. Ändern sich Brückenhöhen, neu messen. */
const KEILE = [
  [-7297.2, 15.85, -3138.2, -7295.4, 15.76, -3125.2], [-7295.4, 15.76, -3125.2, -7294.2, 15.48, -3115], [-7298.7, 15.75, -3124.8, -7297.6, 15.57, -3116], [-7302, 15.75, -3124.8, -7301.1, 15.64, -3118], // A 59, Ostrand der Brücke
  [-11063.7, 15.95, 812.7, -11075.5, 14.28, 823.6], [-11062.1, 15.97, 814.4, -11073.9, 14.28, 825.3], [-11065.3, 15.93, 811, -11077.1, 14.28, 821.9], // Carl-Troll-Straße
  [-13498.9, 11.6, -670.5, -13498.7, 10.42, -680], [-13496.7, 11.58, -670.5, -13496.5, 10.42, -680], [-13494.6, 11.56, -670.5, -13494.4, 10.42, -680], // An der Dransdorfer Burg
  [-3545.2, 26.8, 6033.46, -3543.55, 26.32, 6036.88], // cls1
  [-3714.36, 13.3, 6153.22, -3718.07, 12.74, 6155.4], // Ferdinand-Mülhens-Straße
  [-2456.98, 218.37, 7475.26, -2453.35, 217.93, 7476.4], // Drachenfelsstraße
  [-5928.44, 28.2, 1034.36, -5926.15, 28.11, 1034.19], // cls1
  [-5928.19, 28.2, 1037.95, -5925.89, 27.97, 1037.78], // cls1
  [-3349.74, 38.12, 5975.13, -3347.51, 37.87, 5974.59], // Ferdinand-Mülhens-Straße
  [-4253.43, 15.66, 8162.92, -4250.37, 15.13, 8165.94], // Kunigundenstraße
  [-4681.11, 17.74, 3063.19, -4675.31, 17.74, 3063.03], // B 42
  [-3533.91, 26.18, 6055.69, -3532.6, 25.87, 6058.17], // Winzerstraße
  [-2436.13, 237.58, 7597.7, -2436.42, 237.36, 7599.99], // Drachenfelsstraße
  [-2436.93, 233.77, 7557.23, -2437.11, 233.16, 7552.44], // Drachenfelsstraße
  [-3543.64, 25.83, 6061.16, -3546.88, 25.42, 6060.53], // cls4
  [-3543.74, 26.03, 6049.21, -3546.64, 25.61, 6050.77], // Ferdinand-Mülhens-Straße
  [-3351.52, 37.98, 5973.82, -3354.21, 37.67, 5974.58], // Ferdinand-Mülhens-Straße
  [-3530.37, 26.05, 6062.42, -3531.44, 25.81, 6060.39], // Winzerstraße
  [-2457.15, 218.35, 7473.11, -2454, 217.95, 7474.1], // Drachenfelsstraße
  [-6761.66, 17.4, 1198.57, -6759.7, 17.16, 1197.37], // cls1
  [-6762.77, 17.4, 1196.77, -6760.83, 17.16, 1195.55], // A 562
  [-3526.38, 27.48, 6039.77, -3528.84, 27.15, 6041.1], // Ferdinand-Mülhens-Straße
  [-7308.47, 16.15, -3211.09, -7308.63, 15.95, -3213.39], // cls1
  [-7305.98, 16.15, -3211.26, -7306.13, 15.95, -3213.56], // cls1
  [-6763.91, 17.4, 1195.13, -6761.96, 17.16, 1193.9], // A 562
  [-7261.37, 12.25, -2864.4, -7260.8, 12.02, -2862.17], // A 59
  [-6382.44, 17.97, 1316.47, -6380.16, 17.73, 1316.24], // Landgrabenweg
  [-12925.81, 123.24, 6161.57, -12926.38, 123.02, 6159.35], // A 565
  [-10981.67, 12.94, -2299.76, -10983.78, 12.79, -2298.85], // cls1
  [-3842.07, 16.41, 5153.3, -3841.43, 16.26, 5155.51], // B 42
  [-3541.27, 26, 6051.62, -3543.3, 25.73, 6052.72], // Ferdinand-Mülhens-Straße
  [-6794.71, 17.69, 1183.55, -6796.65, 17.45, 1184.8], // A 562
  [-3525.77, 26.83, 6052.97, -3526.52, 26.55, 6055.14], // cls4
  [-10993.01, 12.73, -2343.3, -10995.04, 12.61, -2342.21], // cls1
];
for (const [x, y, z, a, b, c] of KEILE) {
  const mx = (x + a) / 2, mz = (z + c) / 2, k = zelle(mx, mz); if (!k) continue; const da = platten.some((q) => (q.d.kind & 48) === 48 && /* `bahnbruecken.mjs` verbreitert Keile */ q.d.w >= KEILBREIT && Math.hypot(q.p[0][0] - x, q.p[0][2] - z) < 0.05 && Math.hypot(q.p.at(-1)[0] - a, q.p.at(-1)[2] - c) < 0.05); if (da) continue;
  zahl.keil = (zahl.keil ?? 0) + 1; dazu.push({ k, kind: 48, w: KEILBREIT, p: [[x, y, z], [a, b, c]] });
}
const cm = (k, p) => p.flatMap(([x, y, z]) => [Math.round((x - k.ox) * 100), Math.round(y * 100), Math.round((z - k.oz) * 100)]);
for (const q of platten) if (q.neu) q.d.pts = cm(q.k, q.p); for (const d of dazu) d.k.t.decks.push({ kind: d.kind, w: d.w, pts: cm(d.k, d.p) });
for (const k of kacheln.values()) { const b = Buffer.from(writeTile(k.t)); if (b.equals(k.roh)) continue; zahl.kacheln++; if (nur) continue; schreib(ordner + k.f, b); }
if (nur) for (const [n, l] of Object.entries(orte)) console.log(n, l.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).slice(0, 14).map((q) => q.map((v) => +v.toFixed(1)).join('/')).join('  '));
console.log(`${nur ? 'Prüfung: ' : ''}${JSON.stringify(zahl)}`);
