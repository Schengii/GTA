/**
 * Liniennetz der Bahnen aus OpenStreetMap (Routen je Richtung mit ihren Haltestellen) als `public/bonn/bahn.bin`: Straßenbahn, Stadtbahn und Regionalzüge mit
 * Verlauf, Höhe der Schiene, Tempo, Tunneln, Brücken und Halten samt Bahnsteigseite, dazu die Bahnübergänge.
 * Läuft am Ende von `kacheln.mjs` mit, weil Brückenhöhen und Tunnel dort gemessen werden.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { istKachel } from '../../src/bonn/gebiet.ts';
import { Writer } from '../../src/bonn/format.ts';
import { readPbf } from './osm.mjs';
import { RANK, isBridge, isPath, isTunnel, pathWidth } from './strassen.mjs';

const hyp = Math.hypot, SIZE = 248;
/** Linien, die durch Bonn fahren: Straßen- und Stadtbahn, Regionalzüge. */
const LINIEN = /^(16|18|61|62|63|65|66|67|68)$/, ZUEGE = /^(ICE ?10|ICE ?19|IC ?32|IC ?37|RE ?5|RB ?26|RB ?48|RB ?30|RE ?8|RB ?27|S ?23)\b/;
/** Fahrzeug je Linie (`bahnen.ts`): 0 Niederflurwagen, 1 Stadtbahnwagen, 2 Rhein-Ruhr-Express, 3 Mittelrheinbahn, 4 Zug nach Wuppertal, 5 Dieselzug der Voreifel und Ahr, 6 S-Bahn-Triebwagen der rechten Rheinstrecke, 7 Hochgeschwindigkeitszug, 8 Intercity mit Lok, 9 Zahnradbahn. */
const WAGEN = { 61: 0, 62: 0, 65: 0, 16: 1, 18: 1, 63: 1, 66: 1, 67: 1, 68: 1, RE5: 2, RB26: 3, RB48: 4, RB30: 5, S23: 5, RE8: 6, RB27: 6, ICE10: 7, ICE19: 7, IC32: 8, IC37: 8, Drachenfelsbahn: 9 };
/** Zahnradbahn: in der Karte ohne eigene Route, deshalb hier Wege und Halte (bergauf durch die östliche Weiche der Ausweiche, bergab durch die westliche). */
const ZAHN = { berg: [[264094635], [264527916], [370566406], [1569208617], [45077940, 1], [45077944], [26378209], [26378210]], tal: [[26378210, 1], [26378209, 1], [45077944, 1], [45077941, 1], [1569208617, 1], [370566406, 1], [264527916, 1], [264094635, 1]], halte: [[[-3288, 6535], 'Talstation'], [[-2652, 7132], 'Schloss Drachenburg'], [[-2437, 7641], 'Drachenfels']] };
const zahnradbahn = () => ['berg', 'tal'].map((r) => { const h = r === 'berg' ? ZAHN.halte : [...ZAHN.halte].reverse(); return { linie: 'Drachenfelsbahn', von: h[0][1], nach: h.at(-1)[1], farbe: 0x1d6b58, wege: ZAHN[r].map(([id, um]) => ({ id, um: !!um })), halte: h.map(([o, name]) => ({ o, name })) }; });
/** Tiefe der Tunnel unter dem Gelände, steilste Rampe hinter den Portalen (wie in `tunnel.mjs`) und größte Steigung im Verlauf. */
const TIEFE = 10.5, GEFAELLE = 0.04, STEIGUNG = 0.055;
/** Seitenbeschleunigung (m/s²) im Bogen, Länge (m), Bremsen vor langsamen Stellen (m/s²) und Tempo ohne Angabe (km/h): Bahnen der Stadt, Züge. */
const ART = [{ quer: 0.95, lang: 30, brems: 0.9, tempo: 50, weit: 14 }, { quer: 0.95, lang: 56, brems: 0.9, tempo: 60, weit: 18 }], ZUG = { quer: 1.5, lang: 90, brems: 0.55, tempo: 100, weit: 60 }, STEIL = { quer: 0.8, lang: 24, brems: 0.5, tempo: 18, weit: 10 };

/** Routen aus dem Kartenauszug, einmal gelesen und als `linien2.v8` im Datenordner abgelegt: Wege mit Richtung und Haltepunkte. */
function routen(dir) {
  const datei = path.join(dir, 'linien2.v8'); if (fs.existsSync(datei)) return v8.deserialize(fs.readFileSync(datei));
  const rel = [], wege = new Map(), namen = new Map(), pbf = path.join(dir, 'bonn.osm.pbf'), nichts = () => {};
  readPbf(pbf, { node: nichts, way: nichts, relation(id, m, t) { if (t.type === 'route' && ((/^(tram|light_rail)$/.test(t.route ?? '') && LINIEN.test(t.ref ?? '')) || (t.route === 'train' && ZUEGE.test(t.ref ?? '')))) rel.push({ t, m }); } });
  const brauch = new Set(rel.flatMap((r) => r.m.filter((m) => m.type === 'way').map((m) => m.ref))), halt = new Set(rel.flatMap((r) => r.m.filter((m) => m.type === 'node').map((m) => m.ref)));
  readPbf(pbf, { node(id, lat, lon, t) { if (halt.has(id)) namen.set(id, t?.name ?? ''); }, way(id, refs) { if (brauch.has(id)) wege.set(id, refs); }, relation: nichts });
  const out = rel.map((r) => {
    const l = r.m.filter((m) => m.type === 'way' && !/plat/.test(m.role)).map((m) => ({ id: m.ref, r: wege.get(m.ref) })).filter((w) => w.r); let last = null;
    const w = l.map(({ id, r: q }, i) => { const n = l[i + 1]?.r, um = last !== null && (q[0] === last || q.at(-1) === last) ? q.at(-1) === last : !!n && (q[0] === n[0] || q[0] === n.at(-1)); last = um ? q[0] : q.at(-1); return { id, um }; });
    return { linie: r.t.ref.replace(/\s*\(.*\)$/, '').replace(/ /g, ''), von: r.t.from ?? '', nach: r.t.to ?? '', farbe: parseInt((r.t.colour ?? '#c8202c').slice(1), 16), wege: w, halte: r.m.filter((m) => m.type === 'node' && /stop/.test(m.role)).map((m) => ({ id: m.ref, name: namen.get(m.ref) ?? '' })) };
  });
  fs.writeFileSync(datei, v8.serialize(out)); return out;
}
/** Name ohne „Bonn“ davor, wie er auf den Zielanzeigen steht. */
const kurz = (s) => s.replace(/^Bonn[- ](?=\D)/, '').replace(/\s*\(.*\)$/, '') || s;
/** Kürzester Abstand eines Punkts zu einem Linienzug [[x, z]…]. */
const abstand = (p, x, z) => { let d = Infinity; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], ex = p[i][0] - ax, ez = p[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, hyp(ax + ex * u - x, az + ez * u - z)); } return d; };

/** Glättet Höhen über dem Weg `s`: höchstens `g` Steigung (Mitte aus oberer und unterer Hülle), danach gemittelt über ±`r` m. */
function glatt(y, s, g, r) {
  const n = y.length, o = y.slice(), u = y.slice(); for (let i = 1; i < n; i++) { const d = g * (s[i] - s[i - 1]); o[i] = Math.max(o[i], o[i - 1] - d); u[i] = Math.min(u[i], u[i - 1] + d); } for (let i = n - 2; i >= 0; i--) { const d = g * (s[i + 1] - s[i]); o[i] = Math.max(o[i], o[i + 1] - d); u[i] = Math.min(u[i], u[i + 1] + d); }
  const m = o.map((v, i) => (v + u[i]) / 2); return m.map((_, i) => { let a = 0, w = 0; for (let k = i; k >= 0 && s[i] - s[k] <= r; k--) { const q = 1 - (s[i] - s[k]) / (r + 1); a += m[k] * q; w += q; } for (let k = i + 1; k < n && s[k] - s[i] <= r; k++) { const q = 1 - (s[k] - s[i]) / (r + 1); a += m[k] * q; w += q; } return a / w; });
}
/** Tempo (m/s) an jedem Punkt: erlaubt, im Bogen langsamer, davor rechtzeitig gebremst und so lange gehalten, bis der ganze Zug durch ist. */
function tempo(p, s, a) {
  const n = p.length, v = p.map((q) => q.v), at = (d) => { let i = 1; while (i < n - 1 && s[i] < d) i++; const k = Math.max(0, Math.min(1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1))); return [p[i - 1].x + (p[i].x - p[i - 1].x) * k, p[i - 1].z + (p[i].z - p[i - 1].z) * k]; };
  for (let i = 1; i < n - 1; i++) { if (s[i] < a.weit || s.at(-1) - s[i] < a.weit) continue; const A = at(s[i] - a.weit), B = [p[i].x, p[i].z], C = at(s[i] + a.weit), e = hyp(B[0] - A[0], B[1] - A[1]), f = hyp(C[0] - B[0], C[1] - B[1]), g = hyp(C[0] - A[0], C[1] - A[1]), F = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2; if (F > 0.01) v[i] = Math.min(v[i], Math.max(3, Math.sqrt(a.quer * (e * f * g) / (4 * F)))); }
  const lang = v.map((_, i) => { let m = v[i]; for (let k = i - 1; k >= 0 && s[i] - s[k] <= a.lang; k--) m = Math.min(m, v[k]); return m; });
  for (let i = n - 2; i >= 0; i--) lang[i] = Math.min(lang[i], Math.sqrt(lang[i + 1] ** 2 + 2 * a.brems * (s[i + 1] - s[i]))); return lang;
}

/**
 * Bahnübergänge der befahrenen Gleise: je Straße oder Weg einer, über alle Gleise. Auf eigenem Bahnkörper zählt jede Stelle, an der sich Weg und Gleis in der Karte einen Punkt
 * teilen, auch ohne Angabe zur Sicherung: Straßen bekommen dann Halbschranken (Lichtzeichen, wo die Karte ausdrücklich keine Schranke nennt), Wege an der Eisenbahn eine Schranke,
 * Wege an der Stadtbahn eine Umlaufsperre (`art` 5). An Ampelkreuzungen halten die Ampeln, im Straßenpflaster gibt es nichts.
 * `kurse`: Verläufe, `strassen`/`fuss`: Wege mit Breite `w`. */
function uebergaenge(D, kurse, strassen, fuss) {
  const key = (p) => `${p[0]},${p[1]}`, punkte = new Map(), breit = new Map(), nah = new Map(), Z = 40, feld = (x, z) => `${Math.floor(x / Z)},${Math.floor(z / Z)}`; for (const q of D.punkte) if (/^(level_crossing|crossing)$/.test(q.t.railway ?? '')) punkte.set(key([q.x, q.z]), q.t);
  for (const w of [...strassen, ...fuss]) breit.set(w.id, w.w ?? pathWidth(w.t)); const spur = kurse.map((k) => k.p.map((q) => [q.x, q.z])); spur.forEach((p, n) => p.forEach(([x, z], i) => { if (i) for (const f of new Set([feld(x, z), feld(p[i - 1][0], p[i - 1][1])])) (nah.get(f) ?? nah.set(f, []).get(f)).push([n, i]); }));
  const befahren = (x, z) => { let da = false; for (let a = -1; a <= 1 && !da; a++) for (let b = -1; b <= 1 && !da; b++) for (const [n, i] of nah.get(`${Math.floor(x / Z) + a},${Math.floor(z / Z) + b}`) ?? []) if (abstand([spur[n][i - 1], spur[n][i]], x, z) < 1.2) { da = true; break; } return da; };
  const schiene = new Map(); for (const w of D.wege) if (/^(rail|light_rail|tram)$/.test(w.t.railway ?? '') && !isTunnel(w.t)) w.p.forEach((p, i) => { const pflaster = w.t.railway === 'tram' || w.t.embedded === 'yes' || !!w.t.embedded_rails; if (punkte.has(key(p)) || !pflaster) { const a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(w.p.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; schiene.set(key(p), { art: w.t.railway, pflaster, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }); } });
  const liste = []; for (const w of D.wege) { const h = w.t.highway; if (!h || isTunnel(w.t) || isBridge(w.t) || /^(construction|proposed|platform|corridor|steps)$/.test(h)) continue; w.p.forEach((p, i) => { const g = schiene.get(key(p)), t = punkte.get(key(p)) ?? {}; if (!g || !befahren(p[0], p[1])) return; const a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(w.p.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; if (Math.abs((b[0] - a[0]) * g.dx + (b[1] - a[1]) * g.dz) / l > 0.94) return; /* läuft auf den Schienen entlang */ liste.push({ x: p[0], z: p[1], t, g, w, weg: RANK[h] === undefined, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }); }); }
  const gruppen = []; for (const q of liste) { const g = gruppen.find((l) => l.some((o) => o.weg === q.weg && Math.abs(o.dx * q.dx + o.dz * q.dz) > 0.75 && (() => { const ex = q.x - o.x, ez = q.z - o.z, d = hyp(ex, ez); return d < 0.1 || (d < 15 && Math.abs(ex * o.dx + ez * o.dz) / d > 0.8); })())); if (g) g.push(q); else gruppen.push([q]); }
  const lichter = D.punkte.filter((q) => q.t.highway === 'traffic_signals' || q.t.crossing === 'traffic_signals'), ampel = (q) => q.t.crossing === 'traffic_signals' || lichter.some((l) => hyp(l.x - q.x, l.z - q.z) < 28);
  const out = []; for (const g of gruppen) {
    const f = g[0], barr = g.map((q) => q.t['crossing:barrier'] ?? ''), art = barr.some((b) => /^double_half$/.test(b)) ? 2 : barr.some((b) => /^(full|yes|gate|gates)$/.test(b)) ? 3 : barr.some((b) => /^half$/.test(b)) ? 1 : g.some((q) => q.t['crossing:light'] === 'yes' && (q.weg || q.t['crossing:saltire'] !== 'no')) ? 4 : g.some((q) => q.g.pflaster) || (f.g.art !== 'rail' && g.some(ampel)) ? 0 : f.weg ? (f.g.art === 'rail' ? 3 : 5) : f.g.art !== 'rail' && barr.includes('no') ? 4 : 1; if (!art) continue;
    const s = g.map((q) => (q.x - f.x) * f.dx + (q.z - f.z) * f.dz), a = Math.min(...s), b = Math.max(...s), m = (a + b) / 2, quer = Math.max(0.35, Math.abs(f.dx * f.g.dz - f.dz * f.g.dx)); // Sinus des Winkels zwischen Straße und Gleis
    out.push({ x: f.x + f.dx * m, z: f.z + f.dz * m, dx: f.dx, dz: f.dz, gx: f.g.dx, gz: f.g.dz, halb: (b - a) / 2, quer, w: Math.max(...g.map((q) => breit.get(q.w.id) ?? pathWidth(q.w.t))), art, weg: f.weg, bahn: f.g.art !== 'rail', kreuz: !g.some((q) => q.t['crossing:saltire'] === 'no'), name: f.w.t.name ?? '' });
  }
  return out;
}

/** Boden der Einschnitte (Tröge, Röhren, Gleisbetten) an einer Stelle, null außerhalb: Dort liegt die Schiene, nicht auf dem Gelände darüber. */
function bodenDer(cuts) {
  const l = cuts.filter((c) => c.line?.length > 1).map((c) => ({ c, x0: Math.min(...c.ring.map((p) => p[0])), x1: Math.max(...c.ring.map((p) => p[0])), z0: Math.min(...c.ring.map((p) => p[1])), z1: Math.max(...c.ring.map((p) => p[1])) }));
  const drin = (r, x, z) => { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) o = !o; return o; };
  return (x, z, tunnel) => {
    let y = null, best = Infinity; for (const { c, x0, x1, z0, z1 } of l) {
      if (x < x0 || x > x1 || z < z0 || z > z1 || (c.art === 2 && !tunnel && !(c.tore ?? []).some(([ax, az, bx, bz]) => abstand([[ax, az], [bx, bz]], x, z) < 12)) || !drin(c.ring, x, z)) continue; // über der Decke fährt die Straße, darunter die Bahn; schräge Portale beginnen früher als der Tunnel in der Karte
      for (let i = 1; i < c.line.length; i++) { const [ax, ay, az] = c.line[i - 1]; if (ay < -900 || c.line[i][1] < -900) continue; const ex = c.line[i][0] - ax, ez = c.line[i][2] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = hyp(ax + ex * u - x, az + ez * u - z); if (d < best) { best = d; y = ay + (c.line[i][1] - ay) * u; } }
    } return best < 6 ? y : null;
  };
}

/** Baut die Datei. `H`: Geländehöhe, `cuts`: Einschnitte ins Gelände, `deckWege`: Brücken mit gemessenen Punkten `d`, `D`: Wege und Punkte der Karte, `strassen`/`fuss`: Wege mit Breiten. */
export function bahnlinien(dir, D, H, deckWege, strassen, fuss, cuts = []) {
  const unten = bodenDer(cuts);
  const wege = new Map(D.wege.map((w) => [w.id, w])), decks = new Map(deckWege.map((w) => [w.id, w])), knoten = new Map(), drin = (p) => istKachel(Math.floor(p[0] / SIZE), Math.floor(p[1] / SIZE));
  for (const w of D.wege) if (w.t.railway) w.kn?.forEach((k, i) => knoten.set(k, w.p[i] ?? w.p.at(-1)));
  const steige = [...D.wege.filter((w) => w.p.length > 1).map((w) => ({ t: w.t, r: w.p })), ...D.flaechen.map((f) => ({ t: f.t, r: f.aussen[0] }))].filter((f) => f.t.railway === 'platform' || (f.t.public_transport === 'platform' && !f.t.bus));
  const kurse = [];
  for (const r of [...routen(dir), ...zahnradbahn()]) {
    const wagen = WAGEN[r.linie], a = wagen === 9 ? STEIL : wagen > 1 ? ZUG : ART[wagen], p = []; // Verlauf aus den Wegen der Karte (Brückengleise liegen dort schon an ihrem gemessenen Platz)
    for (const { id, um } of r.wege.flatMap((q) => { const v = wege.get(q.id)?.vorn; return !v ? [q] : q.um ? [q, { id: v, um: true }] : [{ id: v, um: false }, q]; })) { // `vorn`: abgetrenntes Stück am Anfang des Wegs (`korrektur.mjs`)
      const w = wege.get(id); if (!w) { p.push(null); continue; } const d = decks.get(id)?.d, art = (isTunnel(w.t) ? 1 : 0) | (isBridge(w.t) && d ? 2 : 0) | (w.t.embedded === 'yes' || w.t.railway === 'tram' ? 4 : 0), q = um ? w.p.slice().reverse() : w.p, v = Math.min(160, parseFloat(w.t.maxspeed) || a.tempo) / 3.6;
      const hoch = (x, z) => { let b = Infinity, y = 0; for (let i = 1; i < d.length; i++) { const [ax, ay, az] = d[i - 1], ex = d[i][0] - ax, ez = d[i][2] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), e = hyp(ax + ex * u - x, az + ez * u - z); if (e < b) { b = e; y = ay + (d[i][1] - ay) * u; } } return y; };
      for (let i = 0; i < q.length; i++) { // alle 20 m ein Punkt
        const o = q[i - 1], [x, z] = q[i], n = o ? Math.max(1, Math.ceil(hyp(x - o[0], z - o[1]) / 20)) : 1; for (let k = o ? 1 : n; k <= n; k++) { const X = o ? o[0] + ((x - o[0]) * k) / n : x, Z = o ? o[1] + ((z - o[1]) * k) / n : z, l = p.at(-1); if (l && hyp(l.x - X, l.z - Z) < 0.3) { if (art & 2 && !(l.art & 2)) l.y = hoch(X, Z); /* Kopf der Brücke, das Gelände fällt dort oft schon ab */ l.art |= art & 2; l.v = Math.min(l.v, v); continue; } const tief = art & 2 ? null : unten(X, Z, art & 1); p.push({ x: X, z: Z, art, v, fest: tief !== null, y: art & 2 ? hoch(X, Z) : tief ?? H(X, Z), oben: H(X, Z) }); }
      }
    }
    // längstes zusammenhängendes Stück in Bonn
    let best = [], on = []; for (const q of [...p, null]) { if (q && drin([q.x, q.z]) && (!on.length || hyp(q.x - on.at(-1).x, q.z - on.at(-1).z) < 60)) { on.push(q); continue; } if (on.length > best.length) best = on; on = q && drin([q.x, q.z]) ? [q] : []; } if (best.length < 20) continue; const s = [0]; for (let i = 1; i < best.length; i++) s.push(s[i - 1] + hyp(best[i].x - best[i - 1].x, best[i].z - best[i - 1].z));
    // Eine Unterführung quer unter dem Gleis ist kein Einschnitt für die Bahn: höchstens zwei Punkte darin, davor und dahinter liegt Gelände
    for (let i = 1; i < best.length - 1; i++) { if (!best[i].fest || best[i].art & 3 || best[i - 1].fest || best[i - 1].art & 1) continue; let j = i; while (best[j + 1]?.fest) j++; if (j - i < 2 && best[j + 1] && !(best[j + 1].art & 1)) for (let k = i; k <= j; k++) if (best[k].oben - best[k].y > 1.5) { best[k].y = best[k].oben; best[k].fest = false; } i = j; }
    // Kurze Stücke zwischen zwei Brücken liegen auf Höhe der Brücken, das Gelände darunter gehört oft schon der Straße
    for (let i = 1; i < best.length; i++) { if (best[i].art & 3 || !(best[i - 1].art & 2)) continue; let j = i; while (best[j] && !(best[j].art & 3)) j++; const v = best[i - 1], b = best[j]; if (b?.art & 2 && s[j] - s[i - 1] < 80) for (let k = i; k < j; k++) { const y = v.y + ((b.y - v.y) * (s[k] - s[i - 1])) / (s[j] - s[i - 1]); if (best[k].y < y - 0.6) best[k].y = y; } i = j; }
    // Tunnel: hinter dem Portal mit 4 % hinab, dann in gleichbleibender Tiefe unter dem Gelände
    for (let i = 0; i < best.length; ) {
      if (!(best[i].art & 1) || best[i].fest) { i++; continue; } let j = i; while (best[j + 1]?.art & 1 && !best[j + 1].fest) j++; /* gebaute Stücke hinter den Portalen haben ihre Höhe schon */ const v = best[i - 1], b = best[j + 1], L = s[j] - s[i];
      if (L < 60 && v && b) { for (let k = i; k <= j; k++) best[k].y = v.y + ((b.y - v.y) * (s[k] - s[i - 1])) / (s[j + 1] - s[i - 1]); i = j + 1; continue; }
      const tief = best.slice(i, j + 1).map((q) => q.oben - TIEFE), weich = tief.map((_, k) => { const l = tief.slice(Math.max(0, k - 6), k + 7); return l.reduce((c, w) => c + w, 0) / l.length; });
      for (let k = i; k <= j; k++) best[k].y = Math.max(weich[k - i], v ? v.y - GEFAELLE * (s[k] - s[i - 1]) : -99, b ? b.y - GEFAELLE * (s[j + 1] - s[k]) : -99); i = j + 1;
    }
    const roh = best.map((q) => q.y); glatt(roh, s, wagen === 9 ? 0.24 : wagen > 1 ? 0.025 : STEIGUNG, wagen === 9 ? 14 : wagen > 1 ? 60 : 25).forEach((y, i) => { best[i].y = y; }); tempo(best, s, a).forEach((v, i) => { best[i].v = v; });
    // Halte: nächste Stelle des Verlaufs hinter dem vorigen Halt, Seite des nächstgelegenen Bahnsteigs
    const halte = []; let ab = 0;
    for (const h of r.halte) {
      const o = h.o ?? knoten.get(h.id); if (!o || !drin(o)) continue; let d = Infinity, at = 0, vx = 0, vz = 0; for (let i = 1; i < best.length; i++) { if (s[i] < ab) continue; const v = best[i - 1], b = best[i], ex = b.x - v.x, ez = b.z - v.z, u = Math.max(0, Math.min(1, ((o[0] - v.x) * ex + (o[1] - v.z) * ez) / (ex * ex + ez * ez || 1))), e = hyp(v.x + ex * u - o[0], v.z + ez * u - o[1]); if (e < d - 0.01) { d = e; at = s[i - 1] + (s[i] - s[i - 1]) * u; vx = ex; vz = ez; } } if (d > 12) continue;
      let sd = Infinity, seite = 1; const l = hyp(vx, vz) || 1; for (const f of steige) for (let i = 1; i < f.r.length; i++) { const [ax, az] = f.r[i - 1], ex = f.r[i][0] - ax, ez = f.r[i][1] - az, u = Math.max(0, Math.min(1, ((o[0] - ax) * ex + (o[1] - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + ex * u - o[0], qz = az + ez * u - o[1], e = hyp(qx, qz); if (e < sd && e > 0.8 && e < 7) { sd = e; seite = (-vz / l) * qx + (vx / l) * qz > 0 ? 1 : 0; } } // 1 rechts, 0 links in Fahrtrichtung
      { // Der Haltepunkt kann am Ende eines Mittelbahnsteigs liegen: Es zählt, auf welcher Seite der Steig entlang des Zugs liegt
        let zahl = 0; for (let a = -24; a <= 24; a += 4) {
          const i = s.findIndex((v) => v >= at + a); if (i < 1) continue; const v = best[i - 1], b = best[i], m = hyp(b.x - v.x, b.z - v.z) || 1, tx = (b.x - v.x) / m, tz = (b.z - v.z) / m, u = at + a - s[i - 1], x = v.x + tx * u, z = v.z + tz * u; let nah = 4.5, da = 0;
          for (const f of steige) { if (isTunnel(f.t) !== !!(b.art & 1)) continue; for (let j = 1; j < f.r.length; j++) { const [ax, az] = f.r[j - 1], ex = f.r[j][0] - ax, ez = f.r[j][1] - az, w = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + ex * w - x, qz = az + ez * w - z, e = hyp(qx, qz); if (e < nah && e > 0.3 && Math.abs(qx * tx + qz * tz) < 1.5) { nah = e; da = tx * qz - tz * qx > 0 ? 1 : -1; } } }
          zahl += da;
        } if (Math.abs(zahl) > 1) seite = zahl > 0 ? 1 : 0;
      }
      halte.push({ s: at, name: kurz(h.name), seite }); ab = at + 30;
    }
    kurse.push({ linie: r.linie, nach: kurz(r.nach), von: kurz(r.von), farbe: r.farbe, wagen, p: best, s, halte, roh });
  }
  const zahl = (k) => (k.wagen > 1 ? 1000 + k.wagen : 0) + (parseInt(k.linie.replace(/\D/g, ''), 10) || 0); kurse.sort((a, b) => zahl(a) - zahl(b) || (a.von < b.von ? -1 : 1)); const ueb = uebergaenge(D, kurse, strassen, fuss);
  const w = new Writer(), laeufe = (l, f) => { const r = []; for (const q of l) { const v = f(q); if (r.at(-1)?.[0] === v) r.at(-1)[1]++; else r.push([v, 1]); } w.u(r.length); for (const [v, n] of r) { w.u(v); w.u(n); } }; w.u8(2); w.u(kurse.length);
  for (const k of kurse) { w.text(k.linie); w.text(k.von); w.text(k.nach); w.u(k.farbe); w.u8(k.wagen); w.ring(k.p.flatMap((q) => [q.x * 100, q.y * 100, q.z * 100]), 3); laeufe(k.p, (q) => q.art); laeufe(k.p, (q) => Math.max(3, Math.round(q.v * 2))); w.u(k.halte.length); for (const h of k.halte) { w.u(h.s * 10); w.u8(h.seite); w.text(h.name); } }
  const winkel = (x, z) => Math.round((Math.atan2(x, z) / (Math.PI * 2)) * 4096) & 4095; w.u(ueb.length); for (const u of ueb) { w.i(Math.round(u.x * 100)); w.i(Math.round(u.z * 100)); w.u(winkel(u.dx, u.dz)); w.u(winkel(u.gx, u.gz)); w.u(Math.round(u.halb * 100)); w.u(Math.round(u.w * 10)); w.u8(u.art | (u.weg ? 8 : 0) | (u.bahn ? 16 : 0) | (u.kreuz ? 32 : 0)); w.text(u.name); }
  return { bytes: w.done(), kurse, ueb, info: `${ueb.length} Bahnübergänge; ` + kurse.map((k) => `${k.linie} ${k.von}–${k.nach} (${k.halte.length} Halte)`).join(', ') };
}
