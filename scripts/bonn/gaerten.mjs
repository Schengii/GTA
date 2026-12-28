/**
 * Höfe und Gärten der Bonner Grundstücke. Gemessen wird, was sich messen lässt: Pflaster und Rasen im Infrarot-Luftbild (`gruen.mjs`), Hecken an den
 * Grundstücksgrenzen des Katasters (`flur.mjs`) im Oberflächenmodell, Schwimmbecken an ihrer Farbe. Zäune sieht man aus der Luft nicht: Ob und welcher an einer
 * Grenze steht, würfelt `zaunart` nach Bauzeit und Nutzung der Nachbarn, fest je Grundstück. Ergebnis sind gewöhnliche Beläge, Linien und Dinge der Kachel.
 */
import * as F from './flaechen.mjs';
import { BIT } from './raster.mjs';
import { E0, N0 } from './geo.mjs';
import { hausKey } from './baujahre.mjs';
import { RANK, isBridge, isTunnel, pathWidth } from './strassen.mjs';
import { GARTENLINIE, Ground as G, LineKind as L, ThingKind as T } from '../../src/bonn/format.ts';
import { GARTENDINGE, dingZahl } from '../../src/bonn/gartendinge.ts';

const SIZE = 248, CELL = 0.5;
/** So weit (m) über die Kachel hinaus reicht das Arbeitsfeld; Grundstücke, die größer sind, bekommen keine Ausstattung (beide Kacheln sähen Verschiedenes). */
const RAND = 64;
const N = (SIZE + 2 * RAND) / CELL;
/** Pflanzenindex: bis hier Pflaster, ab hier sicher Pflanzen; dazwischen Schatten, trockener Rasen und Mischpunkte. */
const HART = 136, GRUEN = 149;
/** Grenze auf Rasenflächen und Höfen öffentlicher Bauten: Belag misst 95 bis 122, trockener Rasen 125 bis 145. Mit `HART` lagen dort graue Flecken im Rasen. */
const TROCKEN = 124;
const bruch = (v) => v - Math.floor(v), wuerfel = (s, k) => bruch(Math.sin(s * 917.31 + k * 78.233) * 43758.5453);
/** Wer an einer gemeinsamen Grenze den Zaun stellt: Wohnen vor öffentlichen Bauten vor Gewerbe, unter Gleichen der feste Zufall. */
const RANG = { W: 3, O: 2, G: 1 };
const turn = (dx, dz) => Math.round((Math.atan2(dx, dz) / (Math.PI * 2)) * 256) & 255;

/** Raster der Kachel samt Rand: Grundstück je Feld (`id`, 1 = erstes in `flur`), Pflanzenindex `v`, Bits der Rasterkarte `b`, Wege und vorhandene Zäune `weg`. */
export function gartenfeld(c, cx, cz) {
  const x0 = cx * SIZE - RAND, z0 = cz * SIZE - RAND, x1 = x0 + N * CELL, z1 = z0 + N * CELL, id = new Int32Array(N * N), v = new Uint8Array(N * N), b = new Uint8Array(N * N), weg = new Uint8Array(N * N);
  const flur = c.flurI.near(x0, z0, x1, z1), xs = [];
  flur.forEach((f, nr) => { for (const rings of f.p) for (let j = Math.max(0, Math.floor((f.b[1] - z0) / CELL)); j <= Math.min(N - 1, Math.floor((f.b[3] - z0) / CELL)); j++) {
    const z = z0 + (j + 0.5) * CELL; xs.length = 0; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [ax, az] = r[i], [bx, bz] = r[k]; if ((az > z) !== (bz > z)) xs.push(ax + ((bx - ax) * (z - az)) / (bz - az)); }
    xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) { const i0 = Math.max(0, Math.ceil((xs[i] - x0) / CELL - 0.5)), i1 = Math.min(N - 1, Math.floor((xs[i + 1] - x0) / CELL - 0.5)); if (i1 >= i0) id.fill(nr + 1, j * N + i0, j * N + i1 + 1); }
  } });
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL; b[k] = c.R.at(x, z); v[k] = c.gruen(x, z); }
  const band = (p, r, bit) => { for (let q = 1; q < p.length; q++) { const [ax, az] = p[q - 1], dx = p[q][0] - ax, dz = p[q][1] - az, l = dx * dx + dz * dz || 1; for (let j = Math.max(0, Math.floor((Math.min(az, az + dz) - r - z0) / CELL)); j <= Math.min(N - 1, Math.floor((Math.max(az, az + dz) + r - z0) / CELL)); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, ax + dx) - r - x0) / CELL)); i <= Math.min(N - 1, Math.floor((Math.max(ax, ax + dx) + r - x0) / CELL)); i++) { const px = x0 + (i + 0.5) * CELL - ax, pz = z0 + (j + 0.5) * CELL - az, t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l)); if ((px - dx * t) ** 2 + (pz - dz * t) ** 2 < r * r) weg[j * N + i] |= bit; } } };
  for (const w of c.wegI.near(x0, z0, x1, z1)) if (!isTunnel(w.t) && !isBridge(w.t)) band(w.p, pathWidth(w.t) / 2 + 0.3, 1);
  for (const w of c.strasseI.near(x0, z0, x1, z1)) if (!isTunnel(w.t) && (RANK[w.t.highway] === 7 || isBridge(w.t))) band(w.p, w.w / 2 + 0.3, 1);
  for (const w of c.linieI.near(x0, z0, x1, z1)) if (w.t.barrier && !isTunnel(w.t)) band(w.p, 1.4, 2); else if (w.t.railway && !isTunnel(w.t)) band(w.p, 2.6, 1);
  const f = { c, cx, cz, x0, z0, id, v, b, weg, flur, haus: new Array(flur.length + 1).fill(null) }; f.at = (x, z) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  /** Höhe (m) über dem Gelände im Oberflächenmodell, Raster 1 m. */
  f.hoch = (x, z) => { const e = Math.floor(x + E0), n = Math.floor(N0 - z), h = c.dom.cell(e, n) - c.dgm.cell(e, n); return h === h ? h : 0; };
  // Größtes Haus je Grundstück: sein Baujahr und seine Höhe bestimmen den Stil
  for (const h of c.haeuser) { const t = h.l.reduce((a, q) => (q.foot > a.foot ? q : a)), k = f.at(h.x, h.z); if (k < 0 || !id[k] || t.foot < 38) continue; const alt = f.haus[id[k]]; if (!alt || alt.foot < t.foot) f.haus[id[k]] = { foot: t.foot, x: h.x, z: h.z, hoch: t.traufe - t.y0, jahr: c.jahre.get(hausKey(h))?.[0] ?? 0 }; }
  // Zufahrten: gepflasterte Felder, die durchgehend an der Straße hängen; der Rest sind Terrassen und Innenhöfe
  const zu = new Uint8Array(N * N), offen = []; f.zu = zu; for (let k = 0; k < N * N; k++) if (b[k] & (BIT.strasse | BIT.fahrbahn)) { zu[k] = 1; offen.push(k); }
  while (offen.length) { const k = offen.pop(), i = k % N; for (const q of [i ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < N * N && !zu[q] && hart(f, q)) { zu[q] = 1; offen.push(q); } }
  return f;
}
const HAUS = BIT.haus | BIT.dach, hart = (f, k) => f.v[k] > 0 && f.v[k] <= HART && !(f.b[k] & (HAUS | BIT.wasser));

/** Umrisse (Ringe in cm ab der Kachelecke, gerade-ungerade) aller Felder, für die `an(k)` gilt, geglättet und auf 25 cm vereinfacht. */
function umrisse(f, rand, an, weich = 1) {
  const i0 = (RAND - rand) / CELL, n = (SIZE + 2 * rand) / CELL, roh = new Uint8Array(n * n), g = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) roh[j * n + i] = an((j + i0) * N + i + i0) ? 1 : 0;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; g[k] = (roh[k] * 2 + roh[k - 1] + roh[k + 1] + roh[k - n] + roh[k + n] + (roh[k - n - 1] + roh[k - n + 1] + roh[k + n - 1] + roh[k + n + 1]) * 0.5) / 8; }
  for (let t = 1; t < weich; t++) { const h = g.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; g[k] = (h[k] * 4 + (h[k - 1] + h[k + 1] + h[k - n] + h[k + n]) * 2 + h[k - n - 1] + h[k - n + 1] + h[k + n - 1] + h[k + n + 1]) / 16; } } // ruhige Ränder
  // Höhenlinie 0,5: Kanten zwischen zwei Feldmitten heißen 2k (waagerecht) und 2k + 1 (senkrecht)
  const next = new Map(), punkt = (e) => { const k = e >> 1, i = k % n, j = (k - i) / n, a = g[k], b = e & 1 ? g[k + n] : g[k + 1], t = (0.5 - a) / (b - a); return [(i + 0.5 + (e & 1 ? 0 : t)) * CELL - rand, (j + 0.5 + (e & 1 ? t : 0)) * CELL - rand]; };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const k = j * n + i, a = g[k] > 0.5 ? 1 : 0, b = g[k + 1] > 0.5 ? 1 : 0, c = g[k + n + 1] > 0.5 ? 1 : 0, d = g[k + n] > 0.5 ? 1 : 0, m = a | (b << 1) | (c << 2) | (d << 3); if (m === 0 || m === 15) continue;
    const o = 2 * k, r = 2 * (k + 1) + 1, u = 2 * (k + n), l = 2 * k + 1, seg = (p, q) => { const s = next.get(p); if (s) s.push(q); else next.set(p, [q]); }; // innen liegt rechts der Laufrichtung
    if (m === 1) seg(o, l); else if (m === 2) seg(r, o); else if (m === 3) seg(r, l); else if (m === 4) seg(u, r); else if (m === 5) { seg(o, r); seg(u, l); } else if (m === 6) seg(u, o); else if (m === 7) seg(u, l); else if (m === 8) seg(l, u); else if (m === 9) seg(o, u); else if (m === 10) { seg(l, o); seg(r, u); } else if (m === 11) seg(r, u); else if (m === 12) seg(l, r); else if (m === 13) seg(o, r); else seg(l, o);
  }
  const ringe = []; for (const [start] of next) while (next.get(start)?.length) { const r = []; let e = start; do { r.push(punkt(e)); const l = next.get(e); e = l.pop(); } while (e !== start && next.get(e)?.length); if (r.length > 5) ringe.push(vereinfacht(r, 0.25).map(([x, z]) => ({ X: F.cm(x), Y: F.cm(z) }))); }
  return F.evenOdd(ringe.filter((r) => r.length > 2));
}
/** Douglas-Peucker für einen geschlossenen Ring. */
function vereinfacht(r, tol) {
  let w = 0; for (let i = 1; i < r.length; i++) if (Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]) > Math.hypot(r[w][0] - r[0][0], r[w][1] - r[0][1])) w = i; const k = new Set([0, w]), p = [...r, r[0]], st = [[0, w], [w, r.length]];
  while (st.length) { const [a, b] = st.pop(), dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], l = Math.hypot(dx, dz) || 1; let m = -1, d = tol; for (let i = a + 1; i < b; i++) { const e = Math.abs((p[i][0] - p[a][0]) * dz - (p[i][1] - p[a][1]) * dx) / l; if (e > d) { d = e; m = i; } } if (m >= 0) { k.add(m); st.push([a, m], [m, b]); } }
  return [...k].sort((a, b) => a - b).map((i) => r[i]);
}

/** Pflaster einer Zufahrt und einer Terrasse, je Grundstück fest; Höfe großer Häuser sind schlichter. */
const zufahrt = (p) => { const w = wuerfel(p.s, 1); return p.a > 1300 ? (w < 0.45 ? G.gehasphalt : w < 0.85 ? G.hofgrau : G.pflaster) : w < 0.36 ? G.hofgrau : w < 0.58 ? G.hofrot : w < 0.8 ? G.pflaster : w < 0.88 ? G.platten : w < 0.95 ? G.gehasphalt : G.kies; };
const terrasse = (p) => { const w = wuerfel(p.s, 2); return p.a > 1300 ? (w < 0.6 ? G.hofgrau : G.platten) : w < 0.55 ? G.terrasse : w < 0.75 ? G.platten : w < 0.9 ? G.hofrot : G.hofgrau; };
/**
 * Gemessene Beläge als [Belag, Fläche]: Zufahrten und Terrassen in Gärten (`wohn`), Schulhöfe auf Rasenflächen (`rasen`), Grünstreifen auf Betriebshöfen (`hof`).
 * Streifen unter 1,5 m fallen weg: Den Plattenweg zur Haustür legt der Vorgarten im Spiel (`vorgarten` in `fassaden.ts`).
 */
export function hofbelag(f, P, houses, { wohn, rasen, hof }) {
  const out = [], glatt = (a) => F.offset(F.offset(a, -0.75, 'miter'), 0.75, 'miter'), sauber = (a) => F.groups(a).filter((q) => Math.abs(F.area(q[0])) > 5).flat(); if (!wohn.length && !rasen.length && !hof.length) return out;
  /** Ohne Inseln und Löcher unter 14 m²: Das sind Baumkronen, Autos und Schatten, keine Beete. */
  const ruhig = (a) => F.groups(a).filter((q) => Math.abs(F.area(q[0])) > 14).flatMap((q) => q.filter((r, i) => !i || Math.abs(F.area(r)) > 14)), boden = (gruen) => umrisse(f, 14, (k) => (f.b[k] & HAUS ? !gruen : gruen ? f.v[k] > TROCKEN && f.v[k] < 255 : (f.v[k] > 0 && f.v[k] <= TROCKEN && !(f.b[k] & BIT.wasser)) || (f.b[k] & (BIT.strasse | BIT.fahrbahn)) !== 0), 6);
  const fest = glatt(umrisse(f, 14, (k) => hart(f, k) || (f.b[k] & (HAUS | BIT.strasse | BIT.fahrbahn)) !== 0)), frei = F.minus(fest, houses);
  if (wohn.length) {
    const u = glatt(F.cut(F.union(wohn), frei)), arten = [new Map(), new Map()], teile = [[], []], dran = (x, z) => { for (const [a, b] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { const k = f.at(x + a, z + b); if (k >= 0 && f.zu[k]) return true; } return false; };
    for (const q of F.groups(u)) { if (Math.abs(F.area(q[0])) < 5) continue; let n = 0; for (const p of q[0]) if (dran(p.X / 100 + f.cx * SIZE, p.Y / 100 + f.cz * SIZE)) n++; teile[n > q[0].length * 0.3 ? 0 : 1].push(...q); }
    for (const p of f.flur) if (p.u === 'W' || p.u === 'O' || p.u === 'G') [zufahrt(p), terrasse(p)].forEach((k, i) => { if (!arten[i].has(k)) arten[i].set(k, []); arten[i].get(k).push(...p.p.flatMap((r) => F.evenOdd(r.map(P)))); });
    teile.forEach((a, i) => { if (a.length) for (const [k, g] of [...arten[i]].sort((x, y) => x[0] - y[0])) { const q = sauber(F.cut(a, F.union(g))); if (q.length) out.push([k, q]); } });
  }
  if (rasen.length) { const q = sauber(F.cut(F.union(rasen), F.minus(ruhig(boden(false)), houses))); if (q.length) out.push([G.pflaster, q]); }
  if (hof.length) { const q = sauber(F.cut(F.union(hof), ruhig(boden(true)))); if (q.length) out.push([G.rasen, q]); }
  return out;
}

/** Zaunarten (`b` der Linie, siehe `LineKind.zaun` in `format.ts`). */
const Z = { stab: 1, maschen: 2, matte: 3, sicht: 4, jaeger: 5, streifen: 6, latten: 7 };
const zaun = (b, cm) => ({ kind: L.zaun, a: cm, b }), mauer = (b, cm) => ({ kind: L.mauer, a: cm, b });
/** Was an einer Grenze ohne gemessene Hecke steht; `h`, `i`: größtes Haus beider Seiten, `w`: fester Zufall. */
function zaunart(p, q, h, i, w, w2) {
  const hoch = Math.round(w2 * 40);
  if (p.u === 'G') return q.u === 'S' ? (w < 0.55 ? zaun(Z.matte, 160 + hoch) : w < 0.78 ? zaun(Z.maschen, 160) : null) : w < 0.88 ? zaun(w2 < 0.7 ? Z.matte : Z.maschen, 180 + (hoch >> 1)) : null;
  if (p.u === 'O') return q.u === 'O' ? null : w < (q.u === 'S' ? 0.6 : 0.8) ? zaun(Z.matte, 125 + hoch) : w < 0.74 || (q.u !== 'S' && w < 0.93) ? zaun(Z.maschen, 125) : q.u === 'S' && w < 0.88 ? mauer(3, 45 + hoch) : null;
  if (q.u === 'B') return zaun(w < 0.6 ? Z.matte : Z.maschen, 170);
  if (q.u === 'S') return w < 0.2 ? zaun(Z.matte, 105 + (hoch >> 1)) : w < 0.34 ? zaun(Z.latten, 100) : w < 0.44 ? zaun(Z.jaeger, 90) : w < 0.72 ? mauer(w2 < 0.4 ? 3 : 0, 45 + hoch) : w < 0.94 ? zaun(w2 < 0.6 ? Z.stab : Z.matte, 95 + (hoch >> 1)) : null;
  if (q.u !== 'W') return w < 0.42 ? zaun(Z.maschen, 125 + (hoch >> 1)) : w < 0.7 ? zaun(Z.matte, 125 + hoch) : w < 0.94 ? zaun(Z.latten, 110) : null;
  if (Math.max(h?.hoch ?? 0, i?.hoch ?? 0) > 9 && Math.max(p.a, q.a) > 1100 && (h?.jahr ?? 1960) > 1918) return w < 0.2 ? zaun(Z.matte, 125) : w < 0.45 ? zaun(Z.maschen, 110) : null; // zwischen Mietshäusern bleibt meist offener Rasen
  const jahr = Math.max(h?.jahr || 0, i?.jahr || 0) || 1960;
  if (jahr <= 1918) return w < 0.44 ? mauer(w2 < 0.7 ? 1 : 0, 175 + hoch) : w < 0.62 ? zaun(Z.stab, 120 + hoch) : w < 0.74 ? zaun(Z.maschen, 130) : w < 0.86 ? zaun(Z.sicht, 180) : w < 0.96 ? zaun(Z.latten, 120) : null;
  if (jahr < 1960) return w < 0.36 ? zaun(Z.maschen, 110 + hoch) : w < 0.48 ? zaun(Z.latten, 100 + (hoch >> 1)) : w < 0.59 ? zaun(Z.jaeger, 90) : w < 0.67 ? zaun(Z.matte, 125) : w < 0.76 ? zaun(Z.sicht, 180) : w < 0.95 ? zaun(Z.maschen, 100 + (hoch >> 1)) : null;
  if (jahr < 1995) return w < 0.3 ? zaun(Z.maschen, 110 + hoch) : w < 0.46 ? zaun(Z.matte, 105 + hoch) : w < 0.59 ? zaun(Z.jaeger, 90) : w < 0.71 ? zaun(Z.sicht, 180) : w < 0.84 ? zaun(Z.maschen, 105) : w < 0.95 ? zaun(Z.matte, 100) : null;
  return w < 0.42 ? zaun(Z.matte, 105 + hoch) : w < 0.54 ? zaun(Z.streifen, 180) : w < 0.68 ? zaun(Z.sicht, 180) : w < 0.94 ? zaun(Z.matte, 100 + (hoch >> 1)) : null;
}

const SCHRITT = 0.75;
/**
 * Einfriedungen und Ausstattung der Kachel: `lines` (Linien der Kachel), `things` (Tore, Gartenmöbel, Becken, Autos in Zufahrten), `drops` (abgesenkte Bordsteine,
 * Weltkoordinaten) und `hecken` (Strecken [x, z, x, z] in cm: Dort braucht es keine Sträucher aus der Luftauswertung mehr).
 */
export function gaerten(f, spur) {
  const { c, flur, id, v, b, weg } = f, ox = f.cx * SIZE, oz = f.cz * SIZE, clip = F.rect(0, 0, F.cm(SIZE), F.cm(SIZE)), lines = [], things = [], drops = [], hecken = [];
  const innen = (x, z) => x >= ox && x < ox + SIZE && z >= oz && z < oz + SIZE, ding = (name, x, z, ry, l = 0, w = 0) => { if (innen(x, z)) things.push({ kind: T.garten, x: F.cm(x - ox), z: F.cm(z - oz), ry, n: dingZahl(name, l, w), text: '' }); };
  const linie = (o, pts) => { for (const q of spur.linie(pts, o.kind === L.hecke ? o.b / 200 : 0.12)) for (const r of F.cutLines([F.path(q, ox, oz)], clip)) if (r.length > 1) { const p = r.flatMap((k) => [k.X, k.Y]); lines.push({ kind: o.kind, a: o.a, b: o.b, pts: p, name: GARTENLINIE }); if (o.kind === L.hecke) for (let i = 2; i < p.length; i += 2) hecken.push([p[i - 2], p[i - 1], p[i], p[i + 1]]); } };
  flur.forEach((p, nr) => {
    if (!RANG[p.u] || p.b[2] < ox - 2 || p.b[3] < oz - 2 || p.b[0] > ox + SIZE + 2 || p.b[1] > oz + SIZE + 2) return; const own = nr + 1, h = f.haus[own], proben = []; if (p.a < 60) return; // Garagenparzellen
    for (const rings of p.p) for (const r of rings) {
      const l = []; for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L0 = Math.hypot(bx - ax, bz - az); if (L0 < 0.05) continue; const n = Math.max(1, Math.round(L0 / SCHRITT)), dx = (bx - ax) / L0, dz = (bz - az) / L0;
        for (let k = 0; k < n; k++) { const s = { ax: ax + (dx * L0 * k) / n, az: az + (dz * L0 * k) / n, bx: ax + (dx * L0 * (k + 1)) / n, bz: az + (dz * L0 * (k + 1)) / n, len: L0 / n, q: 0, frei: false, o: null, tor: false }; l.push(probe(f, s, own, -dz, dx)); }
      }
      proben.push(l);
    }
    for (const l of proben) {
      // Abschnitte mit demselben Nachbarn, an denen etwas stehen kann
      for (const lauf of laeufe(l, (s) => (s.frei ? s.q : 0))) {
        const q = flur[lauf[0].q - 1], i = f.haus[lauf[0].q], w = wuerfel(p.s + q.s * 3.7, 3), w2 = wuerfel(p.s + q.s * 3.7, 4), len = lauf.reduce((s, k) => s + k.len, 0); if (len < 1.2) continue;
        const bekannt = lauf.filter((s) => s.h < 3.3), gut = (s) => s.gr && s.h >= 0.75 && s.h < 3.3, anteil = bekannt.length ? bekannt.filter(gut).length / bekannt.length : 0, hoehen = lauf.filter(gut).map((s) => s.h).sort((x, y) => x - y);
        if (hoehen.length * SCHRITT > 2.2) {
          const cm = Math.round(Math.max(0.8, Math.min(2.6, hoehen[hoehen.length >> 1])) * 20) * 5, hecke = { kind: L.hecke, a: cm, b: cm > 190 ? 100 : 80 }; // Über die ganze Länge, wenn sie überwiegt, sonst nur die zusammenhängenden Stücke
          if (anteil > 0.55) for (const s of lauf) s.o = hecke; else for (const st of laeufe(lauf, (s) => (gut(s) ? 1 : 0))) if (st.length * SCHRITT > 2.2) for (const s of st) s.o = hecke;
        }
        const art = zaunart(p, q, h, i, w, w2), sicht = wuerfel(p.s + q.s * 3.7, 5) < 0.7 ? zaun(Z.sicht, 180) : null;
        for (const s of lauf) if (!s.o) { if (s.beide) s.o = s.terrasse ? sicht : null; else if (q.u !== 'S' || !s.vorn) s.o = art; } // Vorgärten friedet das Spiel selbst ein (`vorgarten`), gepflasterte Grenzen bleiben offen
      }
      // Zur Straße: Zufahrten bleiben offen (Bordstein abgesenkt, manchmal ein Tor), sonst eine Pforte an der Stelle, die dem Haus am nächsten liegt
      const strasse = (s) => s.q > 0 && flur[s.q - 1].u === 'S'; let offen = false;
      for (const lauf of laeufe(l, (s) => (strasse(s) && s.hart && !s.haus ? 1 : 0))) {
        const len = lauf.reduce((s, k) => s + k.len, 0); if (len < 1.2) continue; offen = true; for (const s of lauf) s.o = null; if (p.u !== 'W' || len < 2.1) continue;
        const m = lauf[lauf.length >> 1], x = (m.ax + m.bx) / 2, z = (m.az + m.bz) / 2, d = c.R.ray(x, z, m.nx, m.nz, 9, (q) => q & BIT.fahrbahn); if (d < 9) drops.push([x + m.nx * d, z + m.nz * d, Math.min(4, len / 2 + 0.4)]);
        const pv = l.indexOf(lauf[0]), pn = l.indexOf(lauf.at(-1)), zaunDa = l[(pv + l.length - 1) % l.length].o || l[(pn + 1) % l.length].o; if (len < 6.5 && len > 2.6 && zaunDa && wuerfel(p.s, 6) < 0.4) ding('Gartentor', x, z, turn(m.nx, m.nz), len);
        // Stellplatz in der Zufahrt, wo ein Wagen hineinpasst
        const frei = (o, q) => { const k = f.at(x - m.nx * o - m.nz * q, z - m.nz * o + m.nx * q); return k >= 0 && hart(f, k) && id[k] === own; }; let platz = wuerfel(p.s, 7) < 0.6 && len > 2.3; for (let o = 0.6; o < 5.8 && platz; o += 0.6) for (const q of [-0.9, 0, 0.9]) if (!frei(o, q)) platz = false;
        if (platz && innen(x - m.nx * 3.3, z - m.nz * 3.3)) things.push({ kind: T.stellplatz, x: F.cm(x - m.nx * 3.3 - ox), z: F.cm(z - m.nz * 3.3 - oz), ry: wuerfel(p.s, 8) < 0.75 ? turn(-m.nx, -m.nz) : turn(m.nx, m.nz), n: 1, text: '' });
      }
      if (!offen && h && l.some((s) => strasse(s) && s.o)) { let best = null, d = 1e9; for (const s of l) if (strasse(s) && s.o) { const e = Math.hypot(s.ax - h.x, s.az - h.z); if (e < d) { d = e; best = s; } } const k = l.indexOf(best), t = l[(k + 1) % l.length], o = best.o, breit = strasse(t) && t.o === o && Math.abs(t.nx * best.nx + t.nz * best.nz) > 0.95; if (best.len + (breit ? t.len : 0) > 0.95) { best.o = null; if (breit) t.o = null; const e = breit ? t : best; ding(o.kind === L.mauer || o.kind === L.hecke ? 'Gartenpforte-Eisen' : 'Gartenpforte', (best.ax + e.bx) / 2, (best.az + e.bz) / 2, turn(best.nx, best.nz), best.len + (breit ? t.len : 0)); } }
      for (const st of laeufe(l, (s) => s.o)) if (st[0].o && st.reduce((s, k) => s + k.len, 0) > 0.9) linie(st[0].o, gerade([[st[0].ax, st[0].az], ...st.map((s) => [s.bx, s.bz])]));
    }
    if (p.u === 'W') ausstatten(f, p, own, h, ding);
  });
  return { lines, things, drops, hecken };
}
/** Misst an einem Stück Grenze: Nachbar, Haus, Belag beidseits, Höhe und Grün auf der Linie. (`nx`, `nz`) zeigt danach vom Grundstück weg. */
function probe(f, s, own, nx, nz) {
  const x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2, feld = (o) => f.at(x + nx * o, z + nz * o); let a = feld(0.5), i = feld(-0.5); if (a < 0 || i < 0) return s;
  if (f.id[a] === own && f.id[i] !== own) { [a, i] = [i, a]; nx = -nx; nz = -nz; } s.nx = nx; s.nz = nz; s.q = f.id[a]; if (f.id[i] !== own || s.q === own || !s.q) { s.q = 0; return s; }
  const p = f.flur[own - 1], q = f.flur[s.q - 1], k = [-0.5, 0, 0.5].map(feld); s.haus = k.some((n) => n >= 0 && f.b[n] & HAUS); const in1 = feld(-1.25), aus1 = feld(1.25), nah = [-1.4, 1.4].some((o) => { const n = feld(o); return n >= 0 && f.b[n] & HAUS; });
  s.hart = in1 >= 0 && hart(f, in1) && hart(f, i); s.beide = s.hart && aus1 >= 0 && hart(f, aus1) && q.u !== 'S';
  s.gr = k.some((n) => n >= 0 && f.v[n] >= GRUEN && f.v[n] < 255); s.h = nah ? 0 : Math.max(...[-0.5, 0, 0.5].map((o) => f.hoch(x + nx * o, z + nz * o)));
  const stoert = s.haus || k.some((n) => n >= 0 && (f.b[n] & (BIT.fahrbahn | BIT.wasser) || f.weg[n])), rang = (e, n) => (RANG[e.u] ?? 0) * 10 + e.s + n * 1e-9; if (stoert || rang(p, own) < rang(q, s.q)) return s;
  s.frei = !(s.hart && q.u === 'S'); if (q.u === 'S') s.vorn = f.c.R.ray(x, z, -nx, -nz, 9.4, (n) => n & BIT.haus) < 9.4; if (s.beide) s.terrasse = f.haus[own] && [0.5236, 1.5708, 2.618, 3.6652, 4.7124, 5.7596].some((w) => f.c.R.ray(x, z, Math.sin(w), Math.cos(w), 4.5, (n) => n & BIT.haus) < 4.5) && !f.zu[i];
  return s;
}
/** Teilt einen geschlossenen Umlauf in Abschnitte mit gleichem Schlüssel; Schlüssel 0, null und undefined trennen nur. */
function laeufe(l, schluessel) {
  const out = [], n = l.length, k = l.map(schluessel); if (!n) return out; let s = k.findIndex((q, i) => q !== k[(i + n - 1) % n]); if (s < 0) return k[0] ? [l.slice()] : [];
  for (let i = 0; i < n; ) { const a = (s + i) % n; let m = 1; while (i + m < n && k[(a + m) % n] === k[a]) m++; if (k[a]) out.push(Array.from({ length: m }, (_, q) => l[(a + q) % n])); i += m; }
  return out;
}
/** Lässt Zwischenpunkte weg, die (auf 4 cm) auf der Geraden liegen. */
function gerade(p) { const o = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const [ax, az] = o.at(-1), [bx, bz] = p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 1e-6 || Math.abs((p[i][0] - ax) * (bz - az) - (p[i][1] - az) * (bx - ax)) / l > 0.04) o.push(p[i]); } o.push(p.at(-1)); return o; }

/** Womit ein Garten bestückt wird: [Ding, Anteil der Gärten, Ort (R Rasen, T Terrasse, G an der Grenze, H an der Hauswand), nur ab dieser Gartengröße in m²]. */
const PLAN = [
  ['Gartensitzgruppe', 0.62, 'T', 0], ['Sonnenschirm-Garten', 0.3, 'T', 0], ['Gartengrill', 0.34, 'T', 0], ['Pflanzkuebel', 0.5, 'T', 0], ['Sonnenliege', 0.22, 'T', 0], ['Trampolin', 0.1, 'R', 130], ['Gartenschaukel', 0.1, 'R', 130], ['Kinderturm', 0.05, 'R', 180], ['Sandkiste', 0.1, 'R', 70],
  ['Waeschespinne', 0.2, 'R', 60], ['Blumenbeet', 0.55, 'R', 50], ['Blumenbeet', 0.3, 'R', 160], ['Gemuesebeet', 0.14, 'R', 140], ['Hochbeet', 0.16, 'R', 70], ['Gewaechshaus-Garten', 0.05, 'R', 160], ['Fussballtor', 0.05, 'R', 160], ['Planschbecken', 0.05, 'R', 90], ['Feuerschale', 0.07, 'R', 80],
  ['Vogelhaus', 0.1, 'R', 40], ['Kompost', 0.2, 'G', 90], ['Holzstapel', 0.12, 'G', 70], ['Regentonne', 0.2, 'H', 30], ['Sonnenliege', 0.08, 'R', 90],
];
const KREIS = Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236), Math.sin(i * 0.5236)]);
function ausstatten(f, p, own, h, ding) {
  const { c, id, v, b } = f; if (p.b[2] - p.b[0] > RAND || p.b[3] - p.b[1] > RAND) return; const rasen = [], platte = [], becken = [];
  for (let j = Math.floor((p.b[1] - f.z0) / CELL); j <= (p.b[3] - f.z0) / CELL; j++) for (let i = Math.floor((p.b[0] - f.x0) / CELL); i <= (p.b[2] - f.x0) / CELL; i++) { if (i < 0 || j < 0 || i >= N || j >= N) return; const k = j * N + i; if (id[k] !== own || b[k] & (HAUS | BIT.fahrbahn)) continue; if (v[k] === 255) becken.push(k); else if (hart(f, k)) platte.push(k); else if (v[k] >= GRUEN) rasen.push(k); }
  const ort = (k) => [f.x0 + ((k % N) + 0.5) * CELL, f.z0 + (Math.floor(k / N) + 0.5) * CELL], da = [];
  // Schwimmbecken: Schwerpunkt, Richtung und Größe der blauen Felder
  if (becken.length >= 28) {
    const rest = new Set(becken); let fleck = []; while (rest.size) { const st = [rest.values().next().value], fl = []; rest.delete(st[0]); while (st.length) { const k = st.pop(); fl.push(k); for (const n of [k - 1, k + 1, k - N, k + N]) if (rest.delete(n)) st.push(n); } if (fl.length > fleck.length) fleck = fl; }
    const q = fleck.map(ort), mx = q.reduce((s, e) => s + e[0], 0) / q.length, mz = q.reduce((s, e) => s + e[1], 0) / q.length; let xx = 0, zz = 0, xz = 0; for (const [x, z] of q) { xx += (x - mx) ** 2; zz += (z - mz) ** 2; xz += (x - mx) * (z - mz); } const w = 0.5 * Math.atan2(2 * xz, xx - zz), m = (xx + zz) / 2 / q.length, d = Math.hypot((xx - zz) / 2, xz) / q.length, l = Math.sqrt(12 * (m + d)), br = Math.sqrt(12 * Math.max(0.1, m - d)), mitte = f.at(mx, mz), rund = l < br * 1.2 && l < 6.5;
    // Glasdächer und Folien liegen höher, Autos in der Zufahrt sind kleiner und hängen an der Straße
    if (q.length >= 28 && q.length < 420 && l < 13 && br > 1.8 && l * br < q.length * CELL * CELL * 1.35 && f.hoch(mx, mz) < 1.7 && !(l < 5.3 && KREIS.some(([a, e]) => { const k = f.at(mx + a * (l / 2 + 0.8), mz + e * (l / 2 + 0.8)); return k >= 0 && f.zu[k]; }))) {
      if (rund) ding('Rundbecken', mx, mz, 0, (l + br) / 2, (l + br) / 2); else ding('Schwimmbecken', mx, mz, turn(-Math.sin(w), Math.cos(w)), l, br); if (mitte >= 0) da.push([mx, mz, l / 2 + 0.6]);
    }
  }
  if (!h || h.hoch > 11 || p.a > 2600) return; let nr = 10;
  for (const [name, anteil, wo, ab] of PLAN) {
    const w = wuerfel(p.s, nr++), g = GARTENDINGE.find((q) => q.name === name), liste = wo === 'T' ? platte : rasen; if (w > anteil || rasen.length * CELL * CELL < ab || !liste.length) continue;
    for (let t = 0; t < 26; t++) {
      const [x, z] = ort(liste[Math.floor(wuerfel(p.s + t * 0.173, nr + 40) * liste.length)]); if (da.some(([a, e, r]) => Math.hypot(a - x, e - z) < r + g.r + 0.25)) continue; const frei = (r, ok) => KREIS.every(([a, e]) => { const k = f.at(x + a * r, z + e * r); return k >= 0 && ok(k); });
      if (!frei(g.r, (k) => id[k] === own && !(b[k] & HAUS) && !f.weg[k] && (wo === 'T' ? hart(f, k) : v[k] > HART))) continue; if (wo !== 'T' && f.hoch(x, z) > 0.7) continue; const ab = wo === 'T' && f.zu[f.at(x, z)] ? 11 : 6.5; if (KREIS.some(([a, e], i) => i % 2 === 0 && c.R.ray(x, z, a, e, ab, (q) => q & BIT.strasse) < ab)) continue; // nur hinter dem Haus, nicht unter Büschen
      if (wo === 'T' && KREIS.every(([a, e], i) => i % 2 || c.R.ray(x, z, a, e, 5, (q) => q & BIT.haus) >= 5)) continue; // Terrasse: Pflaster am Haus
      const rand = KREIS.findIndex(([a, e]) => { const k = f.at(x + a * (g.r + 0.9), z + e * (g.r + 0.9)); return k >= 0 && id[k] !== own; }), wand = KREIS.findIndex(([a, e]) => { const k = f.at(x + a * (g.r + 0.6), z + e * (g.r + 0.6)); return k >= 0 && b[k] & BIT.haus; }); if ((wo === 'G' && rand < 0) || (wo === 'H' && wand < 0) || (wo === 'R' && rand >= 0 && g.r > 1)) continue;
      const richtung = wo === 'G' ? KREIS[rand] : wo === 'H' ? KREIS[wand] : [Math.sin(w * 63), Math.cos(w * 63)]; ding(name, x, z, turn(-richtung[0], -richtung[1])); da.push([x, z, g.r]); break;
    }
  }
}
