/**
 * Ausstattung der Tankstellen, Spiel- und Sportplätze, Freibäder, Schulhöfe, Friedhöfe (`friedhof.mjs`) und Parkhäuser (`parkbauten.mjs`) von Bonn als `public/bonn/orte.bin` (gelesen in `src/bonn/freizeit.ts`).
 * Lage und Größe der Plätze, Einzelgeräte, Flutlichtmasten und Luftsäulen stammen aus OpenStreetMap; was die Karte nicht kennt (Aufteilung eines Spielplatzes, Preismast),
 * verteilt das Skript nach Fläche und Umgebung. Es liest dazu die fertigen Kacheln: nach jedem Neubau von Kacheln und nach jeder Änderung der Liste `FREIZEIT` neu laufen lassen.
 *   node --no-warnings scripts/bonn/orte.mjs <Datenordner> (rund eine halbe Minute)
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { Ground, LOW, LineKind, SHOPS, Style, ThingKind, readTile } from '../../src/bonn/format.ts';
import { beckenListe } from './baeder.mjs';
import { FREIZEIT, leer, ort, person, writeOrte } from '../../src/bonn/freizeit.ts';
import { LANDMARKS, frame, toWorld } from '../../src/bonn/landmarks.ts';
import { isRoad, RANK } from './strassen.mjs';
import { parken } from './parkbauten.mjs';
import { friedhoefe } from './friedhof.mjs';
import { einfriedung } from './einfriedung.mjs';
import { strassenbild } from './strassenbild.mjs';
import { lies, schreib } from './datei.mjs';

const dir = process.argv[2]; if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }
const SIZE = 248, D = v8.deserialize(fs.readFileSync(path.join(dir, 'daten.v8'))), aus = new Map(), zahl = {}, G = Ground;
const R = new Map(FREIZEIT.map((f) => [f.name, f.r])), hash = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
const drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
const drinFlach = (rings, x, z) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
const strecke = (ax, az, bx, bz, x, z) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * k - x, az + dz * k - z); };
const amRand = (r, x, z) => { let d = Infinity; for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, strecke(r[j][0], r[j][1], r[i][0], r[i][1], x, z)); return d; };
const flaeche = (r) => { let a = 0; r.forEach(([x, z], i) => { const [q, w] = r[(i + 1) % r.length]; a += x * w - q * z; }); return Math.abs(a / 2); };
const mitte = (r) => { let a = 0, x = 0, z = 0; const [ox, oz] = r[0]; r.forEach(([p, q], i) => { const [u, v] = r[(i + 1) % r.length], k = (p - ox) * (v - oz) - (u - ox) * (q - oz); a += k; x += (p + u - 2 * ox) * k; z += (q + v - 2 * oz) * k; }); return a ? [ox + x / (3 * a), oz + z / (3 * a)] : r[0]; };
/** Kleinstes Rechteck um einen Ring: Mitte, Länge a ≥ Breite b, Längsrichtung (c, s). */
function rechteck(r) {
  let best = null; for (let i = 1; i < r.length; i++) { const dx = r[i][0] - r[i - 1][0], dz = r[i][1] - r[i - 1][1], l = Math.hypot(dx, dz); if (l < 0.5) continue; const c = dx / l, s = dz / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of r) { const u = x * c + z * s, v = z * c - x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A - 0.01) best = { A, a: u1 - u0, b: v1 - v0, x: ((u0 + u1) / 2) * c - ((v0 + v1) / 2) * s, z: ((u0 + u1) / 2) * s + ((v0 + v1) / 2) * c, c, s }; }
  if (!best) return null; if (best.b > best.a) [best.a, best.b, best.c, best.s] = [best.b, best.a, -best.s, best.c]; return best;
}

// ---------------------------------------------------------------- Kacheln: Boden, Hindernisse
const kacheln = new Map(), beule = new Map(); let geladen = 0;
for (const l of LANDMARKS) { // Wahrzeichen bringen ihre Umgebung mit
  const f = frame(l), rund = [...(l.clear ?? []).filter((q) => !q[3] || q[3] === 2).map(([x, z, r]) => [...toWorld(f, x, z), r]), ...(l.solids ?? []).filter((q) => (q.base ?? 0) < 3).map((q) => { const p = []; for (let i = 0; i < q.ring.length; i += 2) p.push(toWorld(f, q.ring[i], q.ring[i + 1])); const m = [p.reduce((a, b) => a + b[0], 0) / p.length, p.reduce((a, b) => a + b[1], 0) / p.length]; return [...m, Math.max(...p.map((b) => Math.hypot(b[0] - m[0], b[1] - m[1]))) + 0.3]; })];
  for (const [x, z, r] of rund) for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++) for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++) { const k = `${i}_${j}`; beule.set(k, [...(beule.get(k) ?? []), [x, z, r]]); }
}
const FEST = new Set([ThingKind.laubbaum, ThingKind.nadelbaum, ThingKind.laterne, ThingKind.bank, ThingKind.papierkorb, ThingKind.hydrant, ThingKind.poller, ThingKind.fahrradstaender, ThingKind.haltestelle, ThingKind.briefkasten, ThingKind.ampel, ThingKind.schild, ThingKind.zeichen, ThingKind.litfass, ThingKind.telefon, ThingKind.container, ThingKind.schaltkasten, ThingKind.mal, ThingKind.automat, ThingKind.fahne, ThingKind.wegweiser, ThingKind.stadtplan, ThingKind.garten]);
const platz = (o) => (o.kind === ThingKind.garten ? 1.6 : o.kind === ThingKind.container ? 1.5 : o.kind === ThingKind.haltestelle ? 2.4 : o.kind === ThingKind.mal ? 1.5 : o.kind === ThingKind.bank || o.kind === ThingKind.fahrradstaender ? 0.9 : 0.35);
/** Kachel in Weltmetern mit Raster (8 m) für Häuser, Linien und Dinge. */
function kachel(cx, cz) {
  const k = `${cx}_${cz}`; if (kacheln.has(k)) return kacheln.get(k); const f = `public/bonn/${k}.bin`; if (!fs.existsSync(f)) { kacheln.set(k, null); return null; }
  const t = readTile(new Uint8Array(lies(f))), ox = cx * SIZE, oz = cz * SIZE, W = (r) => r.map((v, i) => v / 100 + (i % 2 ? oz : ox)); geladen++;
  const areas = t.areas.map((a) => { const rings = a.rings.map(W); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < rings[0].length; i += 2) { x0 = Math.min(x0, rings[0][i]); x1 = Math.max(x1, rings[0][i]); z0 = Math.min(z0, rings[0][i + 1]); z1 = Math.max(z1, rings[0][i + 1]); } return { kind: a.kind, rings, x0, x1, z0, z1 }; });
  const haus = [], dach = []; for (const h of t.houses) for (const s of h.solids) { const p = { ring: W(s.ring), top: s.top / 100, base: h.base / 100, h }; if (h.style === Style.dach) dach.push(p); else if (s.unten === undefined || s.unten - h.base < 250) haus.push(p); }
  const kanten = []; const kante = (p, w, art) => { for (let i = 2; i < p.length; i += 2) kanten.push([p[i - 2], p[i - 1], p[i], p[i + 1], w, art]); };
  for (const h of haus) kante([...h.ring, h.ring[0], h.ring[1]], 0.1, 'haus'); for (const l of t.lines) if (l.kind === LineKind.zaun || l.kind === LineKind.mauer || l.kind === LineKind.treppe || l.kind === LineKind.gelaender) kante(W(l.pts), 0.1, 'zaun'); else if (l.kind === LineKind.hecke) kante(W(l.pts), l.b / 200, 'zaun'); else if (l.kind === LineKind.gleis) kante(W(l.pts), 1.8, 'gleis');
  for (const d of t.decks) { const p = []; for (let i = 0; i < d.pts.length; i += 3) p.push(d.pts[i] / 100 + ox, d.pts[i + 2] / 100 + oz); kante(p, d.w / 200, 'deck'); } for (const c of t.cuts) { const r = W(c.ring); kante([...r, r[0], r[1]], 0.3, 'schnitt'); }
  const v = { cx, cz, ox, oz, t, areas, haus, dach, kanten, wasser: t.water.map((w) => w.rings.map(W)), schnitt: t.cuts.map((c) => [W(c.ring)]), dinge: t.things.filter((o) => FEST.has(o.kind)).map((o) => [ox + o.x / 100, oz + o.z / 100, platz(o), o.kind]), beule: beule.get(k) ?? [], neu: [], achsen: t.lines.filter((l) => l.kind === LineKind.achse).map((l) => ({ p: W(l.pts), w: l.a / 100, rang: l.b, name: l.name })) };
  kacheln.set(k, v); return v;
}
const bei = (x, z) => kachel(Math.floor(x / SIZE), Math.floor(z / SIZE));
/** Kacheln, die ein Kreis berührt. */
const um = (x, z, r) => { const l = []; for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++) for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++) { const t = kachel(i, j); if (t) l.push(t); } return l; };
const belag = (x, z) => { const t = bei(x, z); return t?.areas.find((a) => x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1 && drinFlach(a.rings, x, z))?.kind ?? -1; };
const hoehe = (x, z) => { const t = bei(x, z); if (!t) return 0; const u = (x - t.ox) / 3.875 + 1, v = (z - t.oz) / 3.875 + 1, i = Math.min(65, Math.floor(u)), j = Math.min(65, Math.floor(v)), H = (a, b) => t.t.heights[b * 67 + a] / 100, f = u - i, g = v - j; return (H(i, j) * (1 - f) + H(i + 1, j) * f) * (1 - g) + (H(i, j + 1) * (1 - f) + H(i + 1, j + 1) * f) * g; };
/** Ist ein Kreis frei? `ohne`: Baumarten, die ohnehin entfallen; `eben`: größtes Gefälle über den Kreis (m); `gleich`: Abstand nur zu neuen Geräten. */
function frei(x, z, r, { baum = true, eben = 9, neu = true, zaun = true, belegt = true } = {}) {
  const l = um(x, z, r + 2); if (!l.length) return false;
  for (const t of l) {
    if (belegt) { for (const [a, b, q] of t.beule) if (Math.hypot(a - x, b - z) < q + r) return false; }
    for (const q of t.kanten) if ((zaun || q[5] !== 'zaun') && strecke(q[0], q[1], q[2], q[3], x, z) < r + q[4]) return false;
    for (const h of t.haus) if (drinFlach([h.ring], x, z)) return false; for (const w of [...t.wasser, ...t.schnitt]) if (drinFlach(w, x, z)) return false;
    for (const [a, b, q, k] of t.dinge) if ((baum || (k !== ThingKind.laubbaum && k !== ThingKind.nadelbaum)) && Math.hypot(a - x, b - z) < q + r) return false;
    if (neu) for (const [a, b, q] of t.neu) if (Math.hypot(a - x, b - z) < q + r) return false;
  }
  if (eben < 9 && r > 0.6) { const h = [[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => hoehe(x + a * 0.7, z + b * 0.7)); if (Math.max(...h) - Math.min(...h) > eben) return false; } return true;
}
const strasse = (x, z, m = 0) => (m ? [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]] : [[0, 0]]).some(([a, b]) => LOW.has(belag(x + a, z + b)));

// ---------------------------------------------------------------- Ablage
const teil = (x, z) => { const k = `${Math.floor(x / SIZE)}_${Math.floor(z / SIZE)}`; if (!kacheln.has(k)) bei(x, z); if (!kacheln.get(k)) return null; let t = aus.get(k); if (!t) aus.set(k, (t = leer())); return t; };
const lokal = (x, z) => [x - Math.floor(x / SIZE) * SIZE, z - Math.floor(z / SIZE) * SIZE];
function setze(name, x, z, ry, mehr = {}) { const t = teil(x, z); if (!t) return; t.orte.push(ort(name, ...lokal(x, z), ry, mehr)); zahl[name] = (zahl[name] ?? 0) + 1; const r = R.get(name); if (r) for (const k of um(x, z, r)) k.neu.push([x, z, r]); }
function mensch(pose, x, z, ry, spiel = 0, y) { const t = teil(x, z); if (t) { t.leute.push(person(pose, ...lokal(x, z), ry, spiel, y)); zahl.Leute = (zahl.Leute ?? 0) + 1; } }
function ding(kind, x, z, ry, n = 0, text = '') { const t = teil(x, z); if (!t) return; const [a, b] = lokal(x, z); t.things.push({ kind, x: Math.round(a * 100), z: Math.round(b * 100), ry: ((Math.round((ry / (Math.PI * 2)) * 256) % 256) + 256) % 256, n, text }); zahl[`Ding ${kind}`] = (zahl[`Ding ${kind}`] ?? 0) + 1; for (const k of um(x, z, 1)) k.neu.push([x, z, 0.9]); }
/** Linienzug in Weltmetern, an den Kachelgrenzen geteilt. */
function linie(pts, breite = 0.1, kind = LineKind.weiss, b = 0) {
  let cur = null, key = null; const ende = () => { if (cur && cur.length > 2) { const [i, j] = key.split('_').map(Number), t = teil(i * SIZE + 1, j * SIZE + 1); t?.lines.push({ kind, a: Math.round(breite * 100), b, pts: cur.map((v, q) => Math.round((v - (q % 2 ? j : i) * SIZE) * 100)) }); } cur = null; };
  for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], ks = [0, 1]; for (const [a, d] of [[ax, bx - ax], [az, bz - az]]) if (d) for (let g = Math.ceil(Math.min(a, a + d) / SIZE); g * SIZE < Math.max(a, a + d); g++) { const k = (g * SIZE - a) / d; if (k > 0 && k < 1) ks.push(k); } ks.sort((p, q) => p - q);
    for (let q = 1; q < ks.length; q++) { const u = ks[q - 1], v = ks[q], m = (u + v) / 2, k = `${Math.floor((ax + (bx - ax) * m) / SIZE)}_${Math.floor((az + (bz - az) * m) / SIZE)}`; if (k !== key || !cur) { ende(); key = k; cur = [ax + (bx - ax) * u, az + (bz - az) * u]; } cur.push(ax + (bx - ax) * v, az + (bz - az) * v); } } ende();
}
const keinBaum = (x, z, r) => { for (const k of um(x, z, r)) { const t = teil(k.ox + 1, k.oz + 1); t.frei.push([Math.round((x - k.ox) * 100), Math.round((z - k.oz) * 100), Math.round(r * 100)]); } };
/** Örtliches Maß eines Platzes: u längs, v quer; Drehung eines Modells, dessen Vorderseite (+z) nach (du, dv) zeigt. */
const system = (q) => ({ P: (u, v) => [q.x + u * q.c - v * q.s, q.z + u * q.s + v * q.c], dreh: (du, dv) => Math.atan2(du * q.c - dv * q.s, du * q.s + dv * q.c) });
const bogen = (S, u, v, r, a0 = 0, a1 = Math.PI * 2) => { const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 0.9)); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return S.P(u + r * Math.cos(a), v + r * Math.sin(a)); }); };
const kasten = (S, u0, u1, v0, v1) => [S.P(u0, v0), S.P(u1, v0), S.P(u1, v1), S.P(u0, v1), S.P(u0, v0)];

const ringe = [...D.wege.filter((w) => w.zu && w.p.length > 3).map((w) => ({ id: w.id, t: w.t, r: w.p.slice(0, -1), innen: [] })), ...D.flaechen.flatMap((f) => f.aussen.map((r) => ({ id: f.id, t: f.t, r: r.slice(0, -1), innen: f.innen ?? [] })))];
const strassen = D.wege.filter((w) => isRoad(w.t) && !w.t.tunnel);
const netz = new Map(); for (const w of strassen) for (let i = 1; i < w.p.length; i++) { const [a, b] = [w.p[i - 1], w.p[i]]; for (let x = Math.floor(Math.min(a[0], b[0]) / 100); x <= Math.floor(Math.max(a[0], b[0]) / 100); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / 100); z <= Math.floor(Math.max(a[1], b[1]) / 100); z++) { const k = `${x}_${z}`; if (!netz.has(k)) netz.set(k, []); netz.get(k).push([a, b, w]); } }
/** Nächste Straße: Punkt der Achse, Richtung, Abstand. `rang`: höchste zulässige Ordnungszahl. */
function naechste(x, z, weit = 90, rang = 9) { let best = null; const n = Math.ceil(weit / 100), cx = Math.floor(x / 100), cz = Math.floor(z / 100); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const [a, b, w] of netz.get(`${cx + i}_${cz + j}`) ?? []) { if ((RANK[w.t.highway] ?? 9) > rang || w.t.highway === 'service') continue; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l))), px = a[0] + dx * k, pz = a[1] + dz * k, d = Math.hypot(px - x, pz - z); if (d < weit && (!best || d < best.d)) best = { x: px, z: pz, d, dx: dx / l, dz: dz / l, w }; } return best; }
const im = (x, z) => x > D.box[0] && x < D.box[2] && z > D.box[1] && z < D.box[3];

const zaeune = einfriedung({ D, LineKind, um, belag, linie, strecke, drin, drinFlach, zahl });

// ---------------------------------------------------------------- Tankstellen
const MARKEN = { Rheinol: 0x1f4f96, Tankeck: 0xb8241f, Sprint: 0x2f8a4a, Bergoel: 0xe07a1c };
const marke = (n) => (/aral/i.test(n) ? 'Rheinol' : /shell|orlen|star/i.test(n) ? 'Bergoel' : /esso|total|jet|ed\b/i.test(n) ? 'Tankeck' : 'Sprint');
const punkte = (f) => D.punkte.filter((p) => f(p.t)), luft = punkte((t) => t.amenity === 'compressed_air'), sauger = punkte((t) => t.amenity === 'vacuum_cleaner');
function insel(x, z, ry, farbe, zwei = true) { setze('Zapfinsel', x, z, ry, { farbe }); for (const u of zwei ? [-0.95, 0.95] : [0]) setze('Zapfsaeule', x + Math.cos(ry) * u, z - Math.sin(ry) * u, ry, { farbe }); }
for (const q of [...ringe.filter((w) => w.t.amenity === 'fuel').map((w) => ({ t: w.t, r: w.r, m: mitte(w.r) })), ...punkte((t) => t.amenity === 'fuel').map((p) => ({ t: p.t, r: null, m: [p.x, p.z] }))]) {
  const [x, z] = q.m; if (!im(x, z) || !bei(x, z)) continue; const m = marke(q.t.name ?? q.t.brand ?? ''), farbe = MARKEN[m], st = naechste(x, z, 90, 5) ?? naechste(x, z, 90); zahl.Tankstellen = (zahl.Tankstellen ?? 0) + 1;
  const dach = um(x, z, 45).flatMap((t) => t.dach).map((d) => { const p = []; for (let i = 0; i < d.ring.length; i += 2) p.push([d.ring[i], d.ring[i + 1]]); return { ...d, p, R: rechteck(p), A: flaeche(p) }; }).filter((d) => d.R && d.A > 45 && d.top - hoehe(d.R.x, d.R.z) > 3.4 && (q.r ? drin(q.r, d.R.x, d.R.z) || amRand(q.r, d.R.x, d.R.z) < 4 : Math.hypot(d.R.x - x, d.R.z - z) < 34)).sort((a, b) => b.A - a.A).filter((d, i, l) => !l.slice(0, i).some((e) => drin(e.p, d.R.x, d.R.z) || Math.hypot(e.R.x - d.R.x, e.R.z - d.R.z) < 2)), inseln = []; // manche Dächer bestehen aus übereinanderliegenden Körpern
  let K = [x, z];
  if (dach.length) {
    K = [dach[0].R.x, dach[0].R.z];
    for (const d of dach) {
      const { R: B, p } = d; let F = 0; p.forEach(([a, b], i) => { const [u, v] = p[(i + 1) % p.length]; F += a * v - u * b; }); const g = F > 0 ? 1 : -1;
      p.forEach(([ax, az], i) => { const [bx, bz] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, bz - az); if (l < 0.5) return; const nx = ((bz - az) / l) * g, nz = (-(bx - ax) / l) * g; if (dach.some((e) => e !== d && drin(e.p, (ax + bx) / 2 + nx * 0.4, (az + bz) / 2 + nz * 0.4))) return; setze('Tankdach-Band', (ax + bx) / 2, (az + bz) / 2, Math.atan2(nx, nz), { l: l + 0.12, farbe, y: d.top - 0.35 }); });
      const S = system(B), quer = B.b >= 8.5, n = quer ? Math.max(1, Math.floor((B.a - 1) / 7)) : Math.max(1, Math.floor(B.a / 9)), ry = quer ? S.dreh(1, 0) : S.dreh(0, 1);
      for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * B.a, [a, b] = S.P(u, 0); if (drin(p, a, b) && !inseln.some(([o, w]) => Math.hypot(o - a, w - b) < 5) && frei(a, b, 1.2, { neu: false })) inseln.push([a, b]), insel(a, b, ry, farbe, B.b > 6.5 || !quer); }
      for (let u = -B.a / 2 + 2; u < B.a / 2 - 1; u += 4) for (let v = -B.b / 2 + 2; v < B.b / 2 - 1; v += 4) { const [a, b] = S.P(u, v); if (drin(p, a, b)) setze('Tankleuchte', a, b, S.dreh(0, 1), { y: d.top - 0.23 }); }
    }
  } else { // kein Dach im Gebäudemodell: freistehendes neben dem Kassenhaus, längs der Straße
    const ry = st ? Math.atan2(-st.dz, st.dx) : 0; let gut = null; for (let r = 0; r < 22 && !gut; r += 2) for (let k = 0; k < 12 && !gut; k++) { const a = x + r * Math.cos(k * 0.524), b = z + r * Math.sin(k * 0.524); if (q.r && !drin(q.r, a, b)) continue; if ([-4, 0, 4].every((u) => frei(a + u * Math.cos(ry), b - u * Math.sin(ry), 2.9) && !strasse(a + u * Math.cos(ry), b - u * Math.sin(ry), 3))) gut = [a, b]; }
    if (gut) { K = gut; setze('Tankdach-Bonn', ...gut, ry, { farbe }); insel(...gut, ry, farbe); } else console.log('Tankstelle ohne Platz für ein Dach', q.t.name, x | 0, z | 0);
  }
  { const k = Math.floor(K[0] / SIZE), [a, b] = lokal(...K); void k; teil(...K)?.laeden.push([Math.round(a * 100), Math.round(b * 100), SHOPS.indexOf('kiosk')]); }
  if (st) { // Preismast am Fahrbahnrand, von beiden Richtungen zu lesen; der Fuß steht neben der Straße auf dem Gelände der Tankstelle
    const nx = K[0] - st.x, nz = K[1] - st.z, l = Math.hypot(nx, nz) || 1; let gut = null; for (let o = 3; o < l - 2 && !gut; o += 0.5) for (const s of [0, 4, -4, 8, -8, 12, -12, 16, -16]) { const a = st.x + (nx / l) * o + st.dx * s, b = st.z + (nz / l) * o + st.dz * s; if ((!q.r || drin(q.r, a, b)) && !strasse(a, b, 1.1) && frei(a, b, 1.1) && !dach.some((d) => drin(d.p, a, b))) { gut = [a, b]; break; } }
    if (gut) setze(`Preismast-${m}`, ...gut, Math.atan2(st.dx, st.dz)); else console.log('Tankstelle ohne Platz für den Preismast', q.t.name, x | 0, z | 0);
  }
  const rand = (name, k) => { const r = q.r ?? [[x - 15, z - 15], [x + 15, z - 15], [x + 15, z + 15], [x - 15, z + 15]]; let best = null, bw = Infinity; for (let i = 0; i < r.length; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % r.length], len = Math.hypot(c - a, d - b); for (let s = 1.5; s < len - 1; s += 1.5) { const px = a + ((c - a) * s) / len, pz = b + ((d - b) * s) / len, ix = -(d - b) / len, iz = (c - a) / len, g = drin(r, px + ix, pz + iz) ? 1 : -1, u = px + ix * g * 1.1, v = pz + iz * g * 1.1, w = hash(u, v, k) * 14 + Math.abs(Math.hypot(u - K[0], v - K[1]) - 12); if (w < bw && !strasse(u, v, 0.8) && frei(u, v, 0.9) && !dach.some((e) => drin(e.p, u, v))) { bw = w; best = [u, v, Math.atan2(ix * g, iz * g)]; } } } if (best) setze(name, ...best, { farbe }); };
  for (const [name, l, k] of [['Luftsaeule', luft, 1], ['Staubsauger', sauger, 2]]) { const p = l.find((o) => Math.hypot(o.x - x, o.z - z) < 40); if (p && frei(p.x, p.z, 0.5)) setze(name, p.x, p.z, st ? Math.atan2(st.x - p.x, st.z - p.z) : 0, { farbe }); else rand(name, k); }
  // Gasflaschen an der Wand des Kassenhauses
  let g = null, gd = 30; for (const t of um(...K, 30)) for (const h of t.haus) for (let i = 0; i < h.ring.length; i += 2) { const j = (i + 2) % h.ring.length, [ax, az, bx, bz] = [h.ring[i], h.ring[i + 1], h.ring[j], h.ring[j + 1]], l = Math.hypot(bx - ax, bz - az); if (l < 4) continue; for (const f of [0.12, 0.88]) for (const s of [1, -1]) { const a = ax + (bx - ax) * f + ((bz - az) / l) * 0.55 * s, b = az + (bz - az) * f - ((bx - ax) / l) * 0.55 * s, d = Math.hypot(a - K[0], b - K[1]); if (d < gd && !drinFlach([h.ring], a, b) && frei(a, b, 0.36) && !strasse(a, b, 0.4)) { gd = d; g = [a, b, Math.atan2((bz - az) * s, -(bx - ax) * s)]; } } }
  if (g) setze('Gasflaschen', ...g);
}
for (const p of punkte((t) => t.amenity === 'charging_station')) { if (!im(p.x, p.z) || !bei(p.x, p.z)) continue; let gut = null; for (const r of [0, 0.7, 1.4, 2.1, 2.8]) for (let k = 0; k < (r ? 8 : 1) && !gut; k++) { const a = p.x + r * Math.cos(k * 0.785), b = p.z + r * Math.sin(k * 0.785); if (!strasse(a, b, 0.35) && frei(a, b, 0.3)) gut = [a, b]; } if (!gut) continue; let ry = 0, bd = 9; for (let k = 0; k < 16; k++) for (const r of [0.6, 1, 1.6, 2.4]) if (r < bd && strasse(gut[0] + r * Math.sin(k * 0.3927), gut[1] + r * Math.cos(k * 0.3927))) { bd = r; ry = k * 0.3927; } setze('Ladesaeule-Bonn', ...gut, ry, { farbe: [0x2f8a4a, 0x1f4f96, 0x3f9a8a][Math.floor(hash(p.x, p.z) * 3)] }); }

// ---------------------------------------------------------------- Sportplätze
const tischPunkte = [...punkte((t) => /table_tennis/.test(t.sport ?? '')).map((p) => [p.x, p.z, null]), ...ringe.filter((w) => w.t.leisure === 'pitch' && w.t.sport === 'table_tennis').map((w) => { const q = rechteck(w.r); return q && [q.x, q.z, q.a < 5 ? Math.atan2(-q.s, q.c) : null]; }).filter(Boolean)];
for (const [x, z, ry] of tischPunkte) if (im(x, z) && bei(x, z) && frei(x, z, 0.9, { baum: false })) setze('Tischtennisplatte', x, z, ry ?? hash(x, z) * 6.28);
const masten = punkte((t) => t.man_made === 'mast' && (t['tower:type'] === 'lighting' || t['mast:type'] === 'lighting')), stadion = (x, z) => Math.hypot(x + 11130, z + 1868) < 110;
/** Rechteck so weit verkleinern, bis seine Ecken im Ring liegen. */
function hinein(r, q) { for (let k = 1; k > 0.55; k -= 0.02) { const S = system(q), a = (q.a / 2) * k, b = (q.b / 2) * k; if ([[a, b], [a, -b], [-a, b], [-a, -b]].every(([u, v]) => { const p = S.P(u * 0.99, v * 0.99); return drin(r, ...p); })) return { ...q, a: q.a * k, b: q.b * k }; } return null; }
const bahnen = ringe.filter((w) => w.t.leisure === 'track');
const HART = /artificial|tartan|asphalt|concrete|rubber|paving|acrylic|plastic|compacted|fine_gravel/;
function fussball(w, q, basket) {
  const S = system(q), A = q.a, B = q.b, sport = w.t.sport ?? '', rasen = !HART.test(w.t.surface ?? ''), gross = A >= 80 && B >= 44, mittel = !gross && A >= 48 && B >= 28, a = Math.min(gross ? 55 : 45, A / 2 - (gross ? 1.2 : 0.7)), b = Math.min(37, B / 2 - (gross ? 1.2 : 0.7)), Z = 0.12, k = gross ? 1 : mittel ? 0.68 : 0.42; keinBaum(q.x, q.z, 0.1);
  for (let u = -A / 2 + B / 4; u <= A / 2 - B / 4 + 0.1; u += Math.max(3, B / 3)) keinBaum(...S.P(u, 0), B / 2 + 1); // Bäume der Karte stehen nie auf dem Platz
  const linien = gross || mittel || !rasen, tor = gross ? 'Fussballtor-Gross' : A > 32 && rasen ? 'Fussballtor-Jugend' : 'Bolztor'; if (B < 7 || A < 11) return;
  if (linien) {
    linie(kasten(S, -a, a, -b, b), Z); linie([S.P(0, -b), S.P(0, b)], Z); linie(bogen(S, 0, 0, Math.min(9.15 * k, b * 0.6)), Z);
    for (const s of [-1, 1]) { const f = Math.min(20.16 * k, b - 0.5), t = 16.5 * k; linie([S.P(s * a, -f), S.P(s * (a - t), -f), S.P(s * (a - t), f), S.P(s * a, f)], Z); if (!gross && !mittel) continue; const g = 9.16 * k, h = 5.5 * k; linie([S.P(s * a, -g), S.P(s * (a - h), -g), S.P(s * (a - h), g), S.P(s * a, g)], Z); const e = Math.acos(5.5 / 9.15), r = 9.15 * k; linie(bogen(S, s * (a - 11 * k), 0, r, s > 0 ? Math.PI - e : -e, s > 0 ? Math.PI + e : e), Z); linie(bogen(S, s * (a - 11 * k), 0, 0.12, 0), 0.14); if (gross) for (const v of [-1, 1]) linie(bogen(S, s * a, v * b, 1, s > 0 ? (v > 0 ? Math.PI : Math.PI / 2) : v > 0 ? -Math.PI / 2 : 0, s > 0 ? (v > 0 ? Math.PI * 1.5 : Math.PI) : v > 0 ? 0 : Math.PI / 2), Z); }
  }
  for (const s of [-1, 1]) { const o = linien ? a : a - 0.5, [x, z] = S.P(s * (o + 0.06), 0), ry = S.dreh(-s, 0); setze(tor, x, z, ry, { farbe: gross || tor !== 'Bolztor' ? 0xe8e8e4 : [0xb8322c, 0x2b5fa8, 0x9aa0a4][Math.floor(hash(q.x, q.z) * 3)] }); if (basket) setze('Basketballkorb-Bonn', ...S.P(s * (o + 0.1), 0), ry); }
  if (gross) {
    for (const s of [-1, 1]) for (const v of [-1, 1]) setze('Eckfahne', ...S.P(s * a, v * b), 0, { farbe: 0xd8c020 });
    for (const v of [1, -1]) { const l = [-9, 9].map((u) => S.P(u, v * (b + 2.6))); if (l.every(([x, z]) => frei(x, z, 2.2, { baum: false, zaun: true }) && !strasse(x, z, 1.5))) { for (const [x, z] of l) { keinBaum(x, z, 3); setze('Spielerbank', x, z, S.dreh(0, -v), { farbe: [0xb8322c, 0x2b5fa8, 0x3f8a4a][Math.floor(hash(q.x, q.z) * 3)] }); } break; } }
    const feld = (u, v, du, dv, name, l) => { const [x, z] = S.P(u, v); if (frei(x, z, name === 'Bandenzaun' ? 0.4 : 0.8, { baum: false }) && !strasse(x, z, 0.6) && !WEG.has(belag(x, z)) && ![-1, 1].some((t) => WEG.has(belag(...S.P(u + dv * t * l * 0.4, v + du * t * l * 0.4))))) setze(name, x, z, S.dreh(du, dv), { l }); };
    const rund = bahnen.some((t) => drin(t.r, q.x, q.z)); if (rund) tafel: for (let o = 8; o < 22; o += 1.5) for (const v of [1, -1]) for (const s of [0.55, -0.55, 0, 0.85, -0.85]) { const [x, z] = S.P(s * a, v * (B / 2 + o)); if (frei(x, z, 1.6, { baum: false }) && !WEG.has(belag(x, z)) && ![G.tartan, G.tartanblau, G.tartangrau].includes(belag(x, z)) && !strasse(x, z, 1)) { keinBaum(...S.P(s * a, v * (B / 2 + o - 6)), 6); setze('Anzeigetafel', x, z, S.dreh(0, -v)); break tafel; } }
    if (!rund) for (let u = -a + 1; u <= a - 1; u += 2.04) for (const v of [-1, 1]) feld(u, v * (B / 2 + 1.6), 0, 1, 'Bandenzaun', 2.04); // Barriere an den Längsseiten
    if (!rund) for (const s of [-1, 1]) for (let v = -10; v <= 10; v += 4) feld(s * (A / 2 + 4.6), v, 1, 0, 'Ballfangnetz', 4);
    if (w.t.lit === 'yes' && !stadion(q.x, q.z) && !masten.some((m) => Math.hypot(m.x - q.x, m.z - q.z) < 75)) for (const v of [-1, 1]) for (const u of [-0.66, 0, 0.66]) for (const o of [3.6, 5, 2.4]) { const [x, z] = S.P(u * a, v * (B / 2 + o)); if (frei(x, z, 0.4, { baum: false }) && !strasse(x, z, 0.5)) { setze('Flutlichtmast-Bonn', x, z, S.dreh(0, -v)); break; } }
  } else if (!gross && !linien) for (const s of [-1, 1]) for (const v of [-2, 2]) { const [x, z] = S.P(s * (A / 2 + 1.2), v); if (frei(x, z, 0.6) && !WEG.has(belag(x, z)) && !strasse(x, z, 1)) setze('Ballfangnetz', x, z, S.dreh(1, 0), { l: 4 }); }
  if (hash(q.x, q.z, 5) < 0.45 || stadion(q.x, q.z)) { const n = gross ? 6 : 4, u = gross ? a - 15 : 0, r = Math.min(6.5, B * 0.28), nr = ++runde; for (let i = 0; i < n; i++) { const g = (i / n) * 6.283 + hash(q.x, i) * 0.4, [x, z] = S.P(u + r * Math.cos(g), r * Math.sin(g)); mensch('play', x, z, S.dreh(-Math.cos(g), -Math.sin(g)), nr); } }
  zahl.Fussballplaetze = (zahl.Fussballplaetze ?? 0) + 1;
}
const WEG = new Set([G.gehasphalt, G.platten, G.pflaster, G.asphalt, G.fahrpflaster, G.kopfstein, G.radpflaster, G.radrot]); let runde = 0;
function basketball(q) {
  const S = system(q), voll = q.a >= 20, a = Math.min(14, q.a / 2 - 0.6), b = Math.min(7.5, q.b / 2 - 0.5), Z = 0.07; if (b < 2.5) return; const f = Math.min(1, b / 7.5);
  linie(kasten(S, -a, a, -b, b), Z); if (voll) { linie([S.P(0, -b), S.P(0, b)], Z); linie(bogen(S, 0, 0, 1.8 * f), Z); }
  for (const s of voll ? [-1, 1] : [1]) { const h = 2.45 * f, t = Math.min(5.8, a - 0.5); linie([S.P(s * a, -h), S.P(s * (a - t), -h), S.P(s * (a - t), h), S.P(s * a, h)], Z); linie(bogen(S, s * (a - t), 0, 1.8 * f, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2), Z); const r = Math.min(6.75, b - 0.4); if (a * (voll ? 1 : 2) > r + 1.6) { const u = a - 1.575, e = Math.asin(Math.min(1, 1.5 / r)); void e; linie([S.P(s * a, -r), S.P(s * u, -r), ...bogen(S, s * u, 0, r, s > 0 ? -Math.PI / 2 : -Math.PI / 2, s > 0 ? -Math.PI * 1.5 : Math.PI / 2), S.P(s * u, r), S.P(s * a, r)], Z); }
    setze('Basketballkorb-Bonn', ...S.P(s * (a - 1.575 + 0.9), 0), S.dreh(-s, 0)); }
  if (hash(q.x, q.z, 6) < 0.4) { const nr = ++runde, u = voll ? a * 0.55 : 0; for (let i = 0; i < 4; i++) { const g = i * 1.571 + 0.6; mensch('play', ...S.P(u + 3.2 * Math.cos(g), Math.min(3.2, b - 1) * Math.sin(g)), S.dreh(-Math.cos(g), -Math.sin(g)), nr); } }
}
/** Felder einer Größe (längs × quer) gleichmäßig in ein Rechteck legen, in der Lage, die mehr Felder aufnimmt. */
function felder(r, q, lang, breit) { const n = (a, b) => [Math.floor(a / lang + 0.12), Math.floor(b / breit + 0.12)], [p1, p2] = n(q.a, q.b), [q1, q2] = n(q.b, q.a), quer = q1 * q2 > p1 * p2, l = [], S = system(q), [i1, i2, A, B] = quer ? [q1, q2, q.b, q.a] : [p1, p2, q.a, q.b]; for (let i = 0; i < i1; i++) for (let j = 0; j < i2; j++) { const u = ((i + 0.5) / i1 - 0.5) * A, v = ((j + 0.5) / i2 - 0.5) * B, [x, z] = quer ? S.P(v, u) : S.P(u, v), f = { x, z, a: lang, b: breit, c: quer ? -q.s : q.c, s: quer ? q.c : q.s }, T = system(f); if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([e, g]) => drin(r, ...T.P(e * lang * 0.36, g * breit * 0.32)))) l.push(f); } return l; }
for (const w of ringe) {
  if (w.t.leisure !== 'pitch' || w.innen.length) continue; const q0 = rechteck(w.r); if (!q0 || !im(q0.x, q0.z) || !bei(q0.x, q0.z)) continue; const sport = w.t.sport ?? '', fuell = flaeche(w.r) / (q0.a * q0.b), q = fuell > 0.93 ? q0 : hinein(w.r, { ...q0 }); if (!q || um(q.x, q.z, 1).some((t) => t.beule.some(([a, b, r]) => Math.hypot(a - q.x, b - q.z) < r))) continue;
  if (/tennis/.test(sport) && !/table/.test(sport)) {
    for (const f of felder(w.r, q0, 33, 15.6)) { const S = system(f), Z = 0.07; keinBaum(f.x, f.z, 13); linie(kasten(S, -11.885, 11.885, -5.485, 5.485), Z); for (const v of [-4.115, 4.115]) linie([S.P(-11.885, v), S.P(11.885, v)], Z); for (const u of [-6.4, 6.4]) linie([S.P(u, -4.115), S.P(u, 4.115)], Z); linie([S.P(-6.4, 0), S.P(6.4, 0)], Z); for (const u of [-1, 1]) linie([S.P(u * 11.885, 0), S.P(u * 11.6, 0)], Z); setze('Tennisnetz', f.x, f.z, S.dreh(1, 0)); zahl.Tennisfelder = (zahl.Tennisfelder ?? 0) + 1; if (hash(f.x, f.z) < 0.22) { const nr = ++runde; for (const s of [-1, 1]) mensch('play', ...S.P(s * 11, s * 2), S.dreh(-s, 0), nr); } }
  } else if (/volleyball/.test(sport)) {
    for (const f of felder(w.r, q0, 18, 10.5).length ? felder(w.r, q0, 18, 10.5) : [q]) { const S = system(f), k = Math.min(8, f.a / 2 - 0.5); keinBaum(f.x, f.z, 9); linie(kasten(S, -k, k, -4, 4), 0.06, LineKind.gelb); setze('Volleyballnetz-Bonn', f.x, f.z, S.dreh(1, 0)); if (hash(f.x, f.z) < 0.5) { const nr = ++runde; for (const [u, v] of [[-3, -1.8], [3, 1.5], [-5, 1.6], [5.4, -1.4]]) mensch('play', ...S.P(u, v), S.dreh(-Math.sign(u), 0), nr); } }
  } else if (/basketball/.test(sport) && !/soccer/.test(sport)) { keinBaum(q.x, q.z, q.b / 2); basketball(q); }
  else if (/skateboard/.test(sport)) { const S = system(q), ok = (x, z, r) => frei(x, z, r, { eben: 0.7 }) && drin(w.r, x, z), l = [['Quarterpipe', -q.a / 2 + 2.6, 0, 1], ['Quarterpipe', q.a / 2 - 2.6, 0, -1], ['Skatebank', 0, 0, 0], ['Skatestange', q.a * 0.2, q.b * 0.25, 0], ['Skatestange', -q.a * 0.2, -q.b * 0.25, 0], ['Skatebank', 0, q.b * 0.3, 0], ['Quarterpipe', -q.a / 2 + 2.6, q.b * 0.3, 1], ['Quarterpipe', q.a / 2 - 2.6, -q.b * 0.3, -1]]; for (const [n, u, v, s] of l) { const p = S.P(u, v); if (ok(...p, n === 'Skatestange' ? 1.6 : 2.2)) setze(n, ...p, s ? S.dreh(s, 0) : S.dreh(0, 1)); } }
  else if (/broad_jump/.test(sport) || (sport === 'athletics' && q0.a >= 5 && q0.a < 16 && q0.b < 10 && /sand|^$/.test(w.t.surface ?? ''))) { const S = system(q0); setze('Weitsprunggrube', q0.x, q0.z, S.dreh(1, 0), { l: q0.b, b: q0.a }); }
  else if (/soccer|multi|futsal|handball|hockey|american_football|rugby/.test(sport) && !/soccer_golf/.test(sport) || (!sport && q.a < 60)) fussball(w, q, /basketball|multi/.test(sport) && q.a < 50 && HART.test(w.t.surface ?? 'tartan'));
}
for (const m of masten) if (im(m.x, m.z) && bei(m.x, m.z) && !stadion(m.x, m.z) && frei(m.x, m.z, 0.3, { baum: false })) { let q = null, d = 70; for (const w of ringe) if (w.t.leisure === 'pitch') { const [x, z] = mitte(w.r), e = Math.hypot(x - m.x, z - m.z); if (e < d) { d = e; q = [x, z]; } } setze('Flutlichtmast-Bonn', m.x, m.z, q ? Math.atan2(q[0] - m.x, q[1] - m.z) : 0); }
// Laufbahnen: Trennlinien im Abstand von 1,22 m
for (const w of bahnen) {
  if (!im(...w.r[0]) || !/running|athletics|^$/.test(w.t.sport ?? '')) continue; const q = rechteck(w.r); if (!q || !bei(q.x, q.z)) continue;
  if (w.innen.length) { // Rundbahn mit Innenring
    const r = w.innen.map((i) => (Math.hypot(i[0][0] - i.at(-1)[0], i[0][1] - i.at(-1)[1]) < 0.01 ? i.slice(0, -1) : i)).sort((a, b) => flaeche(b) - flaeche(a))[0], g = drin(r, ...mitte(r)) ? 1 : 1; void g; let F = 0; r.forEach(([x, z], i) => { const [a, b] = r[(i + 1) % r.length]; F += x * b - a * z; }); const s = F > 0 ? 1 : -1, n = r.length, nor = r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [((b[1] - a[1]) / l) * s, (-(b[0] - a[0]) / l) * s]; });
    for (let k = 0; k < 9; k++) { const o = 0.25 + k * 1.22, p = r.map(([x, z], i) => [x + nor[i][0] * o, z + nor[i][1] * o]), innerhalb = p.filter(([x, z]) => drin(w.r, x, z)).length / n; if (innerhalb < 0.85) break; p.push(p[0]); let cur = []; for (const c of p) if (drin(w.r, ...c)) cur.push(c); else { if (cur.length > 1) linie(cur, 0.06); cur = []; } if (cur.length > 1) linie(cur, 0.06); } zahl.Rundbahnen = (zahl.Rundbahnen ?? 0) + 1;
  } else if (q.b < 14 && q.a > 30 && flaeche(w.r) / (q.a * q.b) > 0.85) { const S = system(q), n = Math.max(1, Math.round((q.b - 0.2) / 1.22)), h = (n * 1.22) / 2; for (let k = 0; k <= n; k++) linie([S.P(-q.a / 2 + 0.3, Math.min(q.b / 2 - 0.05, k * 1.22 - h)), S.P(q.a / 2 - 0.3, Math.min(q.b / 2 - 0.05, k * 1.22 - h))], 0.06); for (const s of [-1, 1]) linie([S.P(s * (q.a / 2 - 5), -h), S.P(s * (q.a / 2 - 5), h)], 0.06); zahl.Geraden = (zahl.Geraden ?? 0) + 1; }
}

// ---------------------------------------------------------------- Spielplätze
const EINZEL = { swing: 'Schaukel-Bonn', basketswing: 'Nestschaukel', baby_swing: 'Schaukel-Bonn', slide: 'Rutsche', climbingframe: 'Klettergeruest', structure: 'Kletterturm', seesaw: 'Wippe-Bonn', springy: 'Federtier-Pferd', roundabout: 'Karussell', zipwire: null, playhouse: 'Spielhaus-Bonn', balancebeam: 'Balancierbalken', horizontal_bar: 'Reckstangen', sandpit: 'Sandkasten-Bonn', climbing_net: 'Seilpyramide', digger: 'Sandbagger', aerialrotator: 'Karussell' };
const geraete = [...D.punkte.filter((p) => p.t.playground).map((p) => ({ x: p.x, z: p.z, a: p.t.playground })), ...ringe.filter((w) => w.t.playground).map((w) => { const [x, z] = mitte(w.r); return { x, z, a: w.t.playground, r: w.r }; })];
/** Verteilt Geräte auf einer Fläche: große zuerst und in die Mitte, kleine in die Lücken. `ok(x, z)`: zulässiger Grund. */
/** Straßen führen auch über Schulgelände (Otto-Kühne-Platz): Abstand zur Achse und kein Asphalt unter dem Rand. */
const aufStrasse = (x, z, r) => { const st = naechste(x, z, r + 2.9, 6); return !!st || Array.from({ length: 8 }, (_, k) => k * 0.785).some((a) => strasse(x + r * 0.9 * Math.cos(a), z + r * 0.9 * Math.sin(a))); };
function verteile(r, liste, ok, { rand = 0.75, naehe = null } = {}) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const raum = (x1 - x0) * (z1 - z0), schritt = Math.max(1.1, Math.sqrt(raum / 700)), orte = []; for (let x = x0 + 0.5; x < x1; x += schritt) for (let z = z0 + 0.5; z < z1; z += schritt) if (drin(r, x, z) && ok(x, z)) orte.push([x, z, amRand(r, x, z)]); let n = 0;
  for (const [name, mehr] of liste) {
    const q = R.get(name) || 3.6; let best = null, bw = -Infinity; for (const [x, z, d] of orte) { if (d < q * rand) continue; const w = Math.min(d, 9) * (q > 3 ? 0.9 : 0.25) + hash(x, z, q + n) * 5 - (naehe ? Math.hypot(x - naehe[0], z - naehe[1]) * 0.25 : 0); if (w > bw && frei(x, z, q * 0.96, { eben: 0.5 + q * 0.12 }) && !aufStrasse(x, z, q)) { bw = w; best = [x, z]; } }
    if (best) { const st = naechste(...best, 60), grund = st ? Math.atan2(st.x - best[0], st.z - best[1]) : 0; setze(name, ...best, grund + (Math.floor(hash(...best) * 4) * Math.PI) / 2, mehr); n++; }
  } return n;
}
const rasenArt = new Set([G.sand, G.rasen, G.wiese, G.garten, G.kies, G.erde, G.wald, G.beet, G.gebuesch, G.schotter, G.grund, G.tartan]);
const schulen = ringe.filter((w) => /^(school|kindergarten)$/.test(w.t.amenity ?? '')), plaetze = ringe.filter((w) => w.t.leisure === 'playground'), FA = [0xb8322c, 0x2b5fa8, 0x3f8a4a, 0xe0a92e, 0xd9702a];
for (const w of plaetze) {
  const [mx, mz] = mitte(w.r); if (!im(mx, mz) || !bei(mx, mz)) continue; const A = flaeche(w.r); if (A < 18) continue; const h = (k) => hash(mx, mz, k), farbe = () => ({ farbe: FA[Math.floor(hash(mx, mz, 90 + (runde++ % 97)) * FA.length)] }), ok = (x, z) => rasenArt.has(belag(x, z)); let da = 0; zahl.Spielplaetze = (zahl.Spielplaetze ?? 0) + 1;
  for (const g of geraete) { if (!drin(w.r, g.x, g.z)) continue; const n = EINZEL[g.a]; if (!n || !frei(g.x, g.z, Math.min(2.4, R.get(n) * 0.8), { baum: false })) continue; keinBaum(g.x, g.z, 1.4); setze(n, g.x, g.z, h(da + 20) * 6.28, farbe()); da++; }
  if (A > 1600) seil: for (let k = 0; k < 160; k++) { // Seilbahn: braucht 26 m freie Bahn
    const g = h(k + 300) * Math.PI, dx = Math.sin(g), dz = Math.cos(g), r = Math.sqrt(A) * 0.45, x = mx + (h(k + 500) - 0.5) * r, z = mz + (h(k + 700) - 0.5) * r; for (let t = -13; t <= 13; t += 2) if (!drin(w.r, x + dx * t, z + dz * t) || !ok(x + dx * t, z + dz * t) || !frei(x + dx * t, z + dz * t, 1.3)) continue seil; if (Math.abs(hoehe(x + dx * 13, z + dz * 13) - hoehe(x - dx * 13, z - dz * 13)) > 1.2) continue;
    setze('Seilbahn', x, z, g, { b: 26, ...farbe() }); for (let t = -12; t <= 12; t += 3) teil(x + dx * t, z + dz * t) && bei(x + dx * t, z + dz * t).neu.push([x + dx * t, z + dz * t, 1.5]); da++; break;
  }
  const l = [], soll = Math.max(1, Math.min(13, Math.round(1.2 + Math.sqrt(A) / 4.4))) - da, turm = h(1) < 0.5 ? 'Kletterturm' : 'Spielburg';
  if (A > 1500) l.push(h(2) < 0.6 ? 'Seilpyramide' : 'Spielburg'); if (A > 420) l.push(turm); else if (A > 130) l.push(h(3) < 0.6 ? 'Kletterturm' : 'Rutsche'); if (A > 100) l.push(h(4) < 0.5 ? 'Schaukel-Bonn' : 'Nestschaukel');
  l.push(...['Sandkasten-Bonn', 'Federtier-Pferd', 'Wippe-Bonn', 'Schaukel-Bonn', 'Rutsche', 'Klettergeruest', 'Spielhaus-Bonn', 'Karussell', 'Federtier-Ente', 'Reckstangen', 'Balancierbalken', 'Sandtisch', 'Sandbagger', 'Nestschaukel'].sort((a, b) => hash(mx, mz, a.length * 7 + a.charCodeAt(0)) - hash(mx, mz, b.length * 7 + b.charCodeAt(0))));
  if (soll > 0) verteile(w.r, l.filter((n) => n !== 'Sandkasten-Bonn' || belag(mx, mz) !== G.sand).slice(0, soll).map((n) => [n, { ...farbe(), ...(n === 'Sandkasten-Bonn' && { l: 3 + h(8), b: 3 + h(9) }) }]), ok);
  // Rand: Schild am Eingang, Bänke mit Blick zur Mitte, Papierkorb
  let ein = null, ed = 1e9; const n = w.r.length, st = naechste(mx, mz, 120), umfang = []; for (let i = 0; i < n; i++) { const [a, b] = w.r[i], [c, d] = w.r[(i + 1) % n], len = Math.hypot(c - a, d - b); for (let s = 0.5; s < len; s += 1.2) { const x = a + ((c - a) * s) / len, z = b + ((d - b) * s) / len, ix = -(d - b) / len, iz = (c - a) / len, g = drin(w.r, x + ix * 0.4, z + iz * 0.4) ? 1 : -1; umfang.push([x, z, ix * g, iz * g]); } }
  for (const [x, z, ix, iz] of umfang) { const e = (WEG.has(belag(x - ix * 1.5, z - iz * 1.5)) ? 0 : 12) + (st ? Math.hypot(x - st.x, z - st.z) * 0.2 : 0); if (e < ed && frei(x + ix * 0.5, z + iz * 0.5, 0.35) && !strasse(x + ix * 0.5, z + iz * 0.5, 0.5)) { ed = e; ein = [x + ix * 0.5, z + iz * 0.5, Math.atan2(-ix, -iz)]; } }
  if (ein) setze('Spielplatzschild', ...ein); // Zaun, wo eine Straße nah ist oder der Platz klein; auf Schul- und Kitagelände steht er am Grundstück, große Plätze mitten im Park bleiben offen
  if (!schulen.some((s) => drin(s.r, mx, mz)) && (A < 900 || naechste(mx, mz, 45 + Math.sqrt(A) / 2))) zaeune.ziehe(w.r, h(12) < 0.72 ? zaeune.art.matte(1.05) : h(12) < 0.88 ? zaeune.art.hecke(1.1) : zaeune.art.maschen(1.1), [...zaeune.kreuzungen(w.r).map(([x, z, b]) => [x, z, b + 0.4]), ...(ein ? [[ein[0], ein[1], 1.3]] : [])]); const bank = um(mx, mz, Math.sqrt(A)).flatMap((t) => t.dinge).filter((o) => o[3] === ThingKind.bank && (drin(w.r, o[0], o[1]) || amRand(w.r, o[0], o[1]) < 4)).length; let fehlt = Math.min(4, Math.ceil(A / 260)) - bank; const erst = fehlt;
  for (let k = 0; fehlt > 0 && k < umfang.length; k++) { const [x, z, ix, iz] = umfang[Math.floor(hash(mx, mz, k + 40) * umfang.length)], u = x + ix * 0.9, v = z + iz * 0.9; if (frei(u, v, 0.95, { eben: 0.35 }) && !strasse(u, v, 0.8)) { ding(ThingKind.bank, u, v, Math.atan2(ix, iz)); if (fehlt-- === erst) { const p = u + iz * 1.5, q = v - ix * 1.5; if (frei(p, q, 0.3) && !strasse(p, q, 0.5)) ding(ThingKind.papierkorb, p, q, 0); } } }
}

// ---------------------------------------------------------------- Schulen und Kindergärten
const anlage = ringe.filter((w) => /^(track|pitch)$/.test(w.t.leisure ?? '')).map((w) => w.r); // Laufbahnen und Spielfelder bleiben frei von Möbeln
const HOF = new Set([G.pflaster, G.gehasphalt, G.platten, G.hofgrau, G.hofrot, G.terrasse, G.beton, G.asphalt, G.kopfstein, G.schotter, G.kies, G.tartan]);
const schulart = (n) => (/grundschule|\bGGS\b|\bKGS\b/i.test(n) ? 'Grundschule' : /gymnasium/i.test(n) ? 'Gymnasium' : /gesamtschule|sekundarschule/i.test(n) ? 'Gesamtschule' : /realschule/i.test(n) ? 'Realschule' : /berufskolleg|berufsbildend|kolleg/i.test(n) ? 'Berufskolleg' : 'Schule');
for (const w of schulen) {
  const [mx, mz] = mitte(w.r), kita = w.t.amenity === 'kindergarten', art = kita ? 'Kita' : schulart(w.t.name ?? ''); if (!im(mx, mz) || !bei(mx, mz)) continue; const A = flaeche(w.r), h = (k) => hash(mx, mz, k); if (A < 120) continue; zahl[kita ? 'Kitas' : 'Schulen'] = (zahl[kita ? 'Kitas' : 'Schulen'] ?? 0) + 1;
  // Schild am Rand des Grundstücks, wo die Straße am nächsten ist
  let best = null, bw = 1e9; const n = w.r.length; for (let i = 0; i < n; i++) { const [a, b] = w.r[i], [c, d] = w.r[(i + 1) % n], len = Math.hypot(c - a, d - b); for (let s = 0.8; s < len; s += 2) { const x = a + ((c - a) * s) / len, z = b + ((d - b) * s) / len, st = naechste(x, z, 40); if (!st) continue; const l = st.d || 1, ix = (x - st.x) / l, iz = (z - st.z) / l; for (const o of [0, 1, 2]) { const u = x + ix * o, v = z + iz * o, e = st.d + o * 2 + hash(u, v) * 3 + Math.hypot(u - mx, v - mz) * 0.06; if (e < bw && !strasse(u, v, 1.1) && frei(u, v, 0.95)) { bw = e; best = [u, v, Math.atan2(-ix, -iz)]; } } } }
  if (best) setze(`Schulschild-${art}`, ...best);
  const sport = anlage.filter((p) => p.some((q) => drin(w.r, ...q))), pflaster = (x, z) => HOF.has(belag(x, z)) && !sport.some((p) => drin(p, x, z)), gruen = (x, z) => rasenArt.has(belag(x, z)), platzda = plaetze.some((p) => drin(w.r, ...mitte(p.r))), tisch = tischPunkte.filter(([x, z]) => drin(w.r, x, z)).length, f = (k) => ({ farbe: FA[Math.floor(h(k) * FA.length)] });
  if (kita) { if (!platzda) verteile(w.r, [['Sandkasten-Bonn', { l: 3.5, b: 3 }], [h(1) < 0.5 ? 'Nestschaukel' : 'Schaukel-Bonn', f(1)], ['Rutsche', f(2)], ['Spielhaus-Bonn', f(3)], ['Federtier-Ente', f(4)], ...(A > 1800 ? [['Kletterturm', f(5)], ['Sandtisch', {}], ['Balancierbalken', {}]] : [])], (x, z) => gruen(x, z) || pflaster(x, z)); continue; }
  const grund = art === 'Grundschule', eingang = best ? [best[0], best[1]] : null; verteile(w.r, [['Fahrraddach', f(6)], ...(A > 14000 ? [['Fahrraddach', f(6)]] : [])], pflaster, { rand: 0.5, naehe: eingang });
  verteile(w.r, [...(A > 9000 ? [['Pausendach', f(7)]] : []), ...(tisch < 2 ? Array(Math.min(3, 1 + Math.floor(A / 7000))).fill(['Tischtennisplatte', {}]) : []), ['Rundbank', {}], ...(A > 6000 ? [['Sitzstufen', {}], ['Rundbank', {}]] : []), ...(A > 15000 ? [['Rundbank', {}], ['Sitzstufen', {}]] : [])], pflaster, { rand: 0.6 });
  if (grund && !platzda) verteile(w.r, [['Klettergeruest', f(8)], ['Reckstangen', {}], ['Balancierbalken', {}], ['Schaukel-Bonn', f(9)], ...(A > 6000 ? [['Seilpyramide', f(10)]] : [])], (x, z) => gruen(x, z) || pflaster(x, z)); else if (!grund && !platzda) verteile(w.r, [['Reckstangen', {}], ...(A > 9000 ? [['Klettergeruest', f(8)]] : [])], (x, z) => gruen(x, z) || pflaster(x, z));
  if (A > 5000 && h(12) < 0.5) for (let k = 0; k < 3; k++) { /* wartende Schülerinnen und Schüler neben dem Schild */ if (best) { const u = best[0] + Math.cos(best[2]) * (1.8 + k * 0.9), v = best[1] - Math.sin(best[2]) * (1.8 + k * 0.9); if (!strasse(u, v, 0.4) && frei(u, v, 0.35, { neu: false })) mensch('stand', u, v, best[2] + (k - 1) * 0.8); } }
}

// ---------------------------------------------------------------- Freibäder (Becken aus `baeder.mjs`)
/** Belegte Ausstattung je Sprung- oder Nichtschwimmerbecken: [Modell, Lage entlang der gewählten Kante in m, Punkt nahe der Kante]. */
const AM_BECKEN = { 31812564: [['Sprungturm', 0, [-10200, -2521]]], 31786074: [['Sprungbrett-3m', 2.2], ['Sprungbrett-1m', -2.2]], 31812485: [['Sprungbrett-3m', 2.4], ['Sprungbrett-1m', -2.4]], 146735381: [['Sprungbrett-3m', 0, [-8477, 3858]], ['Sprungbrett-1m', 4, [-8477, 3858]]], 31786081: [['Breitrutsche', 0]], 109560428: [['Wasserrutsche', 0, [-4722, 5817]]] };
const bad = beckenListe(D).filter((b) => bei(...b.ring[0])), ZU = 'Melbbad', anlagen = ringe.filter((w) => w.t.leisure === 'water_park' || w.t.amenity === 'public_bath' || (w.t.leisure === 'sports_centre' && w.t.sport === 'swimming')), imBad = (x, z, r) => bad.some((b) => drin(b.ring, x, z) || amRand(b.ring, x, z) < r);
{ const ohne = bad.filter((b) => !anlagen.some((w) => drin(w.r, ...mitte(b.ring)))).map((b) => mitte(b.ring)); if (ohne.length) { const x = ohne.reduce((s, p) => s + p[0], 0) / ohne.length, z = ohne.reduce((s, p) => s + p[1], 0) / ohne.length; console.log('Becken ohne Anlage in der Karte:', ohne.map((p) => p.map(Math.round).join(',')).join(' ')); anlagen.push({ t: { name: 'Ennertbad' }, r: Array.from({ length: 24 }, (_, i) => [x + 75 * Math.cos(i * Math.PI / 12), z + 75 * Math.sin(i * Math.PI / 12)]) }); } }
/** Kanten eines Beckens mit Richtung und Normale zum Wasser. */
const kanten = (r) => r.map(([ax, az], i) => { const [bx, bz] = r[(i + 1) % r.length], l = Math.hypot(bx - ax, bz - az) || 1e-6, dx = (bx - ax) / l, dz = (bz - az) / l, g = drin(r, (ax + bx) / 2 - dz * 0.3, (az + bz) / 2 + dx * 0.3) ? 1 : -1; return { ax, az, l, dx, dz, nx: -dz * g, nz: dx * g }; });
for (const b of bad) {
  const [x, z] = mitte(b.ring), y = hoehe(b.ring[0][0], b.ring[0][1]), K = kanten(b.ring), anlage = anlagen.find((w) => drin(w.r, x, z)), zu = anlage?.t.name === ZU, [[px, pz], [qx, qz]] = b.achse, ux = (qx - px) / b.l, uz = (qz - pz) / b.l, P = (u, v) => [px + ux * u - uz * v, pz + uz * u + ux * v]; zahl.Freibecken = (zahl.Freibecken ?? 0) + 1;
  const amWasser = (name, k, s, o, mehr) => { const a = k.ax + k.dx * s - k.nx * o, c = k.az + k.dz * s - k.nz * o; setze(name, a, c, Math.atan2(k.nx, k.nz), { y, ...mehr }); keinBaum(a - k.nx * 2, c - k.nz * 2, R.get(name) + 1); };
  const belegt = []; for (const [name, s, nah] of AM_BECKEN[b.id] ?? []) { const k = [...K].filter((e) => e.l > 4).sort((e, f) => (nah ? Math.hypot(e.ax + e.dx * e.l / 2 - nah[0], e.az + e.dz * e.l / 2 - nah[1]) - Math.hypot(f.ax + f.dx * f.l / 2 - nah[0], f.az + f.dz * f.l / 2 - nah[1]) : f.l - e.l))[0], t = nah ? Math.max(1.5, Math.min(k.l - 1.5, (nah[0] - k.ax) * k.dx + (nah[1] - k.az) * k.dz)) : k.l / 2; amWasser(name, k, t + s, 0.1, { farbe: 0x2b7fa8 }); belegt.push(k); }
  if (b.bahnen) { // Startblöcke an der Stirnseite, Leinen über die halbe Breite
    const n = Math.floor(b.b / 2.5); for (let k = 0; k < n; k++) { const v = (k - (n - 1) / 2) * 2.5; if (b.id !== 146735381) { const [a, c] = P(-0.5, v); setze('Startblock', a, c, Math.atan2(ux, uz), { y }); } if (k && k <= n / 2) for (let u = 0; u + 5 <= b.l + 0.3; u += 5) { const [a, c] = P(u + 2.5, v - 1.25); setze('Schwimmleine', a, c, Math.atan2(-uz, ux), { y: y - 0.02, l: Math.min(5, b.l / Math.max(1, Math.round(b.l / 5))) }); } }
  }
  if (b.tief > 1) for (const k of K) if (k.l > 8 && !belegt.includes(k) && !(b.bahnen && k.l < b.b + 1)) for (const s of k.l > 16 ? [2.5, k.l - 2.5] : [k.l / 2]) amWasser('Beckenleiter', k, s, 0.05);
  if (zu) continue; // das Melbbad ist wegen Sanierung geschlossen: keine Gäste
  const gaeste = Math.min(22, Math.round((b.l * b.b * b.voll) / (b.tief < 1.2 ? 34 : 52))); for (let k = 0, n = 0; k < 90 && n < gaeste; k++) { const [a, c] = P(hash(x, z, k) * b.l, (hash(x, z, k + 200) - 0.5) * b.b); if (!drin(b.ring, a, c) || amRand(b.ring, a, c) < 0.9) continue; n++; mensch(b.tief > 1.2 ? 'swim' : 'stand', a, c, b.bahnen ? Math.atan2(ux, uz) + (k % 2) * Math.PI : hash(a, c, 3) * 6.28, 0, b.tief > 1.2 ? y - 0.7 : y - b.tief); }
}
for (const w of anlagen) {
  const hier = bad.filter((b) => drin(w.r, ...mitte(b.ring))); if (!hier.length) continue; const [mx, mz] = mitte(hier.sort((a, b) => b.l * b.b - a.l * a.b)[0].ring), wiese = new Set([G.rasen, G.wiese]), zu = w.t.name === ZU, h = (k) => hash(mx, mz, k); zahl.Freibaeder = (zahl.Freibaeder ?? 0) + 1;
  const nahe = (x, z) => Math.min(...hier.map((b) => amRand(b.ring, x, z)));
  for (const p of punkte((t) => t.amenity === 'shower')) if (drin(w.r, p.x, p.z) && frei(p.x, p.z, 0.5)) setze('Freibaddusche', p.x, p.z, hash(p.x, p.z) * 6.28);
  // Aufsicht: laut Karte oder am größten Becken, mit Blick zum Wasser
  { const t = D.punkte.find((p) => p.t.description === 'Aufsichtsturm' && drin(w.r, p.x, p.z)); let o = t && !imBad(t.x, t.z, 0.9) ? [t.x, t.z] : null; for (const k of o ? [] : kanten(hier[0].ring).sort((a, b) => b.l - a.l)) { const a = k.ax + k.dx * k.l * 0.5 - k.nx * 2.4, c = k.az + k.dz * k.l * 0.5 - k.nz * 2.4; if (frei(a, c, 1.2) && !imBad(a, c, 1.5)) { o = [a, c]; break; } } if (o) setze('Aufsichtsturm', ...o, Math.atan2(mx - o[0], mz - o[1])); }
  const auf = (x, z) => wiese.has(belag(x, z)) && !imBad(x, z, 4) && nahe(x, z) < 45;
  verteile(w.r, Array(3).fill(['Umkleide', { farbe: 0x2b7fa8 }]), (x, z) => auf(x, z) && nahe(x, z) > 9, { rand: 0.8 });
  // Eingang: wo ein Weg die Grenze der Anlage am nächsten zur Straße kreuzt
  { let e = null, ed = 1e9; for (const k of kanten(w.r)) for (let s = 0.5; s < k.l; s += 1) { const x = k.ax + k.dx * s, z = k.az + k.dz * s, st = naechste(x, z, 90); if (st && st.d < ed && WEG.has(belag(x, z)) && !strasse(x, z, 1.4) && frei(x, z, 1.15, { zaun: false })) { ed = st.d; e = [x, z, Math.atan2(-k.nx, -k.nz)]; } } if (e) setze('Drehkreuz', ...e, { farbe: 0x2b7fa8 }); }
  if (zu) continue; // Liegewiese
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of w.r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let k = 0, n = 0; k < 1500 && n < 46; k++) {
    const x = x0 + h(k) * (x1 - x0), z = z0 + h(k + 3000) * (z1 - z0); if (!drin(w.r, x, z) || !auf(x, z) || !frei(x, z, 1.5, { eben: 0.9 })) continue; n++; const ry = h(k + 6000) * 6.28, art = h(k + 9000), c = Math.cos(ry), s = Math.sin(ry), f = { farbe: [0x2f80c8, 0xd0443a, 0xe2a93a, 0x3f8a52, 0xf0ede2][n % 5] };
    if (art < 0.5) { setze('Badeliege', x, z, ry, f); if (art < 0.36) mensch('lie', x, z, ry, 0, hoehe(x, z) + 0.33); } else if (art < 0.85) mensch(art < 0.7 ? 'lie' : 'sit', x, z, ry); else mensch('stand', x, z, ry);
    if (art < 0.2) { setze('Badeliege', x + c * 1.1, z - s * 1.1, ry, f); mensch(art < 0.1 ? 'lie' : 'sit', x + c * 1.1, z - s * 1.1, ry, 0, hoehe(x, z) + 0.33); } if (h(k + 12000) < 0.4) setze('Badeschirm', x - c * 0.85, z + s * 0.85, ry, f);
  }
}

parken({ D, dir, ringe, belag, hoehe, frei, strasse, setze, naechste, hash, zahl, teil, lokal, um, drin, strecke });
friedhoefe({ zaeune, D, ringe, belag, hoehe, frei, strasse, setze, ding, keinBaum, drin, amRand, rechteck, hash, zahl });
strassenbild({ D, LineKind, belag, hoehe, frei, strasse, setze, ding, linie, um, drinFlach, strecke, hash, zahl });

const bytes = writeOrte(aus); schreib('public/bonn/orte.bin', bytes);
console.log(Object.entries(zahl).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')); console.log(`orte.bin: ${aus.size} Kacheln (${geladen} gelesen), ${bytes.length} Bytes`);
