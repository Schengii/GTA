/**
 * Schritt 2: aus `daten.v8` und `bau_*.v8` (siehe `sammeln.mjs`) die Kacheln in `public/bonn/` bauen, dazu `basis.bin` mit dem groben
 * Höhenraster der ganzen Gegend. Aufruf: `node scripts/bonn/kacheln.mjs <Datenordner> [cx0,cz0,cx1,cz1[;…] | karte | zeichen]` (Ausschnitt nur zum Probieren,
 * `karte`: nur `karte.bin`, `zeichen`: nur die Verkehrszeichen nach `zeichen.json` im Datenordner). Braucht auch `verkehr.json` (`verkehr.mjs`).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { Ground, HN, LineKind as L, ThingKind as T, Writer, writeTile } from '../../src/bonn/format.ts';
import { H0, UMLAND, toUtm } from './geo.mjs';
import { dgmFeld, dgmReader } from './quellen.mjs';
import { kronenSuchen } from './baeume.mjs';
import { BIT, Raster } from './raster.mjs';
import * as F from './flaechen.mjs';
import { gaenge } from './unterwege.mjs';
import { SIZE, baseKind, ground } from './boden.mjs';
import { OFFEN, durchfahrten, house, houseInfo, keinHaus } from './haeuser.mjs';
import { stellplaetze } from './parken.mjs';
import { along, length, lines, part, shift, things, zufall } from './dinge.mjs';
import { verflechter } from './verflechtung.mjs';
import { deckhoehen, istBruecke, querschnitt, verbinden } from './bruecken.mjs';
import { buildMap } from './karte.mjs';
import { HaltKind } from '../../src/bonn/mapFormat.ts';
import { hausabstand } from './hausabstand.mjs';
import { spurfrei } from './spurfrei.mjs';
import { baujahre, hausKey } from './baujahre.mjs';
import { becken, weiter } from './baeder.mjs';
import { stadionBoden } from './stadion.mjs';
import { MODELLSTEGE, einschnitte, fahrbahnmass, hausmass, hoehen, korrektur, pflasterlinien, vorDemUmbau } from './korrektur.mjs';
import { RANK, isBridge, isPath, isRoad, isTunnel, isZahn, landWidth, parkreihen, pathWidth, roadWidth, surface } from './strassen.mjs';
import { bahnsteige, fahrleitung } from './bahnbau.mjs';
import { bahnlinien } from './linien.mjs';
import { deckel, unterfuehrungen } from './tunnel.mjs';
import { planum, uferwege, verengen, versatz } from './planum.mjs';
import { umland } from './umland.mjs';
import { verkehrszeichen } from './zeichen.mjs';
import { bodenzeichen } from './bodenzeichen.mjs';
import { verkehrsinseln } from './inseln.mjs';
import { wegweiser } from './wegweiser.mjs';
import { vorwegweiser } from './vorwegweiser.mjs';
import { gaerten, gartenfeld } from './gaerten.mjs';
import { flurBand, flurstuecke } from './flur.mjs';
import { gruenLeser } from './gruen.mjs';
import { GEBIET, istKachel } from '../../src/bonn/gebiet.ts';
import { schreib } from './datei.mjs';

/** Umfang des Höhenrasters `basis.bin` (31 m): die Stadt und `UMLAND` m ringsum. */
const BASIS = { x0: GEBIET.cx0 * SIZE - UMLAND, z0: GEBIET.cz0 * SIZE - UMLAND, nx: (GEBIET.cx1 - GEBIET.cx0 + 1 + (2 * UMLAND) / SIZE) * 8 + 1, nz: (GEBIET.cz1 - GEBIET.cz0 + 1 + (2 * UMLAND) / SIZE) * 8 + 1 };
/** UTM-Kilometer der Stadt [e0, n0, e1, n1] für das Geländefeld. */
const KM = (() => { const [e0, n1] = toUtm(GEBIET.cx0 * SIZE - 200, GEBIET.cz0 * SIZE - 200), [e1, n0] = toUtm((GEBIET.cx1 + 1) * SIZE + 200, (GEBIET.cz1 + 1) * SIZE + 200); return [Math.floor(e0 / 1000), Math.floor(n0 / 1000), Math.ceil(e1 / 1000), Math.ceil(n1 / 1000)]; })();
const WATER = -1.5;

/** Nachschlagen nach Lage: Einträge mit Hülle x0, z0, x1, z1 in Feldern zu 124 m. */
class Index {
  constructor(list, box) { this.g = new Map(); this.s = 124; list.forEach((o, i) => { const [x0, z0, x1, z1] = box(o); const e = { o, i, x0, z0, x1, z1 }; for (let x = Math.floor(x0 / this.s); x <= Math.floor(x1 / this.s); x++) for (let z = Math.floor(z0 / this.s); z <= Math.floor(z1 / this.s); z++) { const k = x * 100003 + z; if (!this.g.has(k)) this.g.set(k, []); this.g.get(k).push(e); } }); }
  near(x0, z0, x1, z1) { const s = new Set(); for (let x = Math.floor(x0 / this.s); x <= Math.floor(x1 / this.s); x++) for (let z = Math.floor(z0 / this.s); z <= Math.floor(z1 / this.s); z++) for (const e of this.g.get(x * 100003 + z) ?? []) if (e.x1 >= x0 && e.x0 <= x1 && e.z1 >= z0 && e.z0 <= z1) s.add(e); return [...s].sort((a, b) => a.i - b.i).map((e) => e.o); }
}
/** Baumkronen [x, z, Höhe] in geteiltem Speicher: 870 000 Einträge als Objekte brauchten in jedem Rechenprozess rund 250 MB. Felder wie bei `Index`, Reihenfolge der Liste. */
class Kronen {
  constructor(d) { this.d = d; this.v = new Float64Array(d.v); this.ab = new Int32Array(d.ab); this.nr = new Int32Array(d.nr); this.g = { size: this.nr.length }; }
  static ablegen(l) {
    const S = 124; let x0 = 0, z0 = 0, x1 = 0, z1 = 0; for (const [x, z] of l) { x0 = Math.min(x0, Math.floor(x / S)); z0 = Math.min(z0, Math.floor(z / S)); x1 = Math.max(x1, Math.floor(x / S)); z1 = Math.max(z1, Math.floor(z / S)); }
    const w = x1 - x0 + 1, h = z1 - z0 + 1, d = { x0, z0, w, h, v: new SharedArrayBuffer(l.length * 24), ab: new SharedArrayBuffer((w * h + 1) * 4), nr: new SharedArrayBuffer(l.length * 4) }, v = new Float64Array(d.v), ab = new Int32Array(d.ab), nr = new Int32Array(d.nr), feld = (k) => (Math.floor(k[1] / S) - z0) * w + Math.floor(k[0] / S) - x0;
    l.forEach((k, i) => { v.set(k, i * 3); ab[feld(k) + 1]++; }); for (let i = 0; i < w * h; i++) ab[i + 1] += ab[i]; const frei = ab.slice(); l.forEach((k, i) => { nr[frei[feld(k)]++] = i; }); return d;
  }
  near(a, b, c, e) {
    const { x0, z0, w, h } = this.d, out = [], F = (q) => Math.floor(q / 124); for (let j = Math.max(0, F(b) - z0); j <= Math.min(h - 1, F(e) - z0); j++) for (let i = Math.max(0, F(a) - x0); i <= Math.min(w - 1, F(c) - x0); i++) for (let q = this.ab[j * w + i]; q < this.ab[j * w + i + 1]; q++) { const k = this.nr[q], x = this.v[k * 3], z = this.v[k * 3 + 1]; if (x >= a && x <= c && z >= b && z <= e) out.push(k); }
    return out.sort((p, q) => p - q).map((k) => [this.v[k * 3], this.v[k * 3 + 1], this.v[k * 3 + 2]]);
  }
}
/** Speicher wirklich freigeben, bevor die Rechenprozesse ihren brauchen. */
const aufraeumen = () => { v8.setFlagsFromString('--expose-gc'); vm.runInNewContext('gc')(); };
const boxOf = (pts, r = 0) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of pts) { if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } return [a - r, b - r, c + r, d + r]; };
/** Anschluss der Autobahn des Spiels (kommt bei z = 241 von Osten) an die Ungartenstraße bei Hoholz: gerade bis `x1`, dann schmaler bis zur Kreuzung `x0`, `z0`; die Trasse ist quer eben. */
const ANSCHLUSS = { x0: -3296, z0: 250, x1: -3060, z: 241 };
const anschlussAchse = (x) => ANSCHLUSS.z + (ANSCHLUSS.z0 - ANSCHLUSS.z) * Math.max(0, Math.min(1, (ANSCHLUSS.x1 - x) / (ANSCHLUSS.x1 - ANSCHLUSS.x0)));
/** Rote Streifen aus dem Luftbild (`radrot.mjs`) als { b: Breite, p: Mittellinie, bahn }: eingefärbt auf der Fahrbahn oder gepflastert im Straßenland daneben. */
function roteStreifen(R) {
  return JSON.parse(fs.readFileSync(new URL('./radrot.json', import.meta.url), 'utf8')).flatMap(([b, ...f]) => {
    const p = Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2] / 10, f[i * 2 + 1] / 10]), q = []; for (let i = 1; i < p.length; i++) for (let k = 0; k < 4; k++) q.push(R.at(p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * (k + 0.5)) / 4, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (k + 0.5)) / 4)); const teil = (t) => q.filter(t).length / q.length;
    const bahn = teil((v) => v & BIT.fahrbahn) > 0.8; return bahn || (teil((v) => v & BIT.strasse && !(v & (BIT.fahrbahn | BIT.haus | BIT.bahn))) > 0.85 && b < 30) ? [{ b: b / 10, p, bahn }] : [];
  });
}
const ebenesGleis = (w) => (/^(rail|light_rail|tram)$/.test(w.t.railway ?? '') || isZahn(w.t)) && !isTunnel(w.t) && !isBridge(w.t);
const pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
const save = schreib;

/** Kleine Datenmengen, die alle Rechenprozesse brauchen: Straßen mit Breite, Kreuzungen, Brücken, Markierungen, Ampeln. */
function prepare(D, R, H, verkehr, waende) {
  const ziel = D.wege.filter((w) => isRoad(w.t)).flatMap((w) => w.p).reduce((a, p) => (Math.hypot(p[0] - ANSCHLUSS.x0, p[1] - ANSCHLUSS.z0) < Math.hypot(a[0] - ANSCHLUSS.x0, a[1] - ANSCHLUSS.z0) ? p : a)); // Kreuzung mit der Ungartenstraße
  verkehr.zeichen.push({ x: -3000, z: ANSCHLUSS.z, art: 'city_limit', name: 'Bonn', richtung: 'forward' }); // Stadtgrenze an der Autobahn des Spiels
  D.wege.push({ id: 1, t: { highway: 'trunk', lanes: '2', width: '12', name: 'A 1' }, p: [[-12 * SIZE + 40, ANSCHLUSS.z], [ANSCHLUSS.x1, ANSCHLUSS.z]], kn: [], zu: false }, { id: 3, t: { highway: 'secondary', lanes: '2', width: '9', name: 'A 1' }, p: [[ANSCHLUSS.x1, ANSCHLUSS.z], ziel], kn: [], zu: false });
  for (const n of D.nutz) {
    const k = baseKind(n), b = k === -1 || n.art === 'Platz' || n.bez === 'Fußgängerzone' ? BIT.strasse : n.art === 'Wald' || n.art === 'Gehölz' ? BIT.wald : /Gewässer/.test(n.art) || n.art === 'Fließgewässer' ? BIT.wasser : n.art === 'Bahnverkehr' ? BIT.bahn : n.art === 'Wohnbaufläche' || n.art === 'Fläche gemischter Nutzung' ? BIT.gruen : 0;
    if (b) for (const r of n.p) R.fill(r, b);
  }
  const strassen = D.wege.filter((w) => isRoad(w.t) && !(w.t.access === 'private' && w.t.service === 'driveway' && length(w.p) < 8)), wege = D.wege.filter((w) => isPath(w.t));
  for (const w of strassen) w.w = roadWidth(w.t, RANK[w.t.highway] >= 4 ? landWidth(w, R) : 0);
  const eng = verengen(strassen.filter((w) => !isTunnel(w.t) && !isBridge(w.t)), D.wege.filter(ebenesGleis), H, D.wege.filter((w) => isTunnel(w.t) && (isRoad(w.t) || w.t.railway))); console.log(`${eng.length} Fahrbahnen neben Mauern verengt: ${eng.slice(0, 24).map(([id, a, b]) => `${id} ${a.toFixed(1)}→${b}`).join(', ')}`);
  const reihen = parkreihen(strassen); console.log(`${reihen.length} enge Straßen mit Parkreihe auf dem Gehweg: ${reihen.slice(0, 24).map((w) => w.t.name ?? w.id).join(', ')}`); if (process.env.REIHEN) fs.writeFileSync(process.env.REIHEN, JSON.stringify(reihen.map((w) => w.p)));
  const ab = hausabstand(strassen, D.wege, D.punkte, waende); console.log(`${ab.gerueckt} Straßen von Hauswänden abgerückt (höchstens ${ab.schub.toFixed(2)} m), ${ab.enger.length} zwischen Häusern schmaler: ${ab.enger.slice(0, 24).map(([id, a, b]) => `${id} ${a.toFixed(1)}→${b}`).join(', ')}`);
  // Knoten: wie viele Fahrbahnäste treffen sich, und von welcher Klasse sind sie?
  querschnitt([...strassen, ...wege, ...D.wege.filter((w) => w.t.railway)].filter((w) => isBridge(w.t) && !isTunnel(w.t)));
  const knoten = new Map();
  for (const w of strassen) if (!isTunnel(w.t) && RANK[w.t.highway] < 7) w.p.forEach((p, i) => { const k = pk(p); if (!knoten.has(k)) knoten.set(k, []); knoten.get(k).push({ w, n: i === 0 || i === w.p.length - 1 ? 1 : 2, i }); });
  const kreuz = (p) => { const l = knoten.get(pk(p)); return l && l.reduce((s, q) => s + q.n, 0) >= 3 ? l : null; };
  for (const w of strassen) if (RANK[w.t.highway] < 7) w.kreuz = w.p.map((p, i) => (kreuz(p) ? i : -1)).filter((i) => i >= 0);
  for (const w of strassen) { const r = F.offset([F.path(w.p)], w.w / 2, 'butt', 'butt'); if (!isTunnel(w.t) && !isBridge(w.t) && RANK[w.t.highway] < 7) for (const g of F.groups(r)) R.fill(g.map((q) => q.map((p) => [p.X / 100, p.Y / 100])), BIT.fahrbahn); }
  // Brücken: Decks spannen sich zwischen den Höhen ihrer Enden
  const deckWege = [...strassen, ...wege, ...D.wege.filter((w) => /^(rail|light_rail|tram)$/.test(w.t.railway ?? '') || isZahn(w.t))].filter((w) => isBridge(w.t) && !isTunnel(w.t));
  for (const w of deckWege) w.deck = true;
  // Fußgängerbrücken so breit wie ihr Umriss in der Karte, falls sie allein darauf liegen
  const umrisse = [...D.wege.filter((w) => w.t.man_made === 'bridge' && w.p.length > 3).map((w) => w.p), ...D.flaechen.filter((f) => f.t.man_made === 'bridge').flatMap((f) => f.aussen)], mitte = (w) => { let s = length(w.p) / 2; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], [bx, bz] = w.p[i], l = Math.hypot(bx - ax, bz - az); if (s <= l) return [ax + ((bx - ax) * s) / (l || 1), az + ((bz - az) * s) / (l || 1)]; s -= l; } return w.p.at(-1); };
  for (const r of umrisse) { const drauf = deckWege.filter((w) => imRing(r, ...mitte(w))); if (drauf.length !== 1 || !isPath(drauf[0].t)) continue; let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } const b = Math.abs(a) / 2 / length(drauf[0].p); if (b > 1.2 && b < 9) drauf[0].breit = b; }
  // Markierungen
  const mark = [], quer = [], ampeln = [], unter = unterfuehrungen(strassen, D.wege, H);
  for (const { id, p } of unter.reste) for (const l of [strassen, wege]) { const w = l.find((q) => q.id === id); if (!w) continue; const t = { ...w.t }; delete t.tunnel; delete t.layer; const n = { ...w, t, p, kn: [], kreuz: undefined, rest: true }; l.push(n); if (l === strassen) for (const g of F.groups(F.offset([F.path(p)], w.w / 2, 'butt', 'butt'))) R.fill(g.map((q) => q.map((v) => [v.X / 100, v.Y / 100])), BIT.fahrbahn); } // Tunnelwege vor den Portalen sind gewöhnliche Straßen
  const cut = (w, line, a, b, keep = 0) => { // Linie nahe Kreuzungen auslassen, an denen eine gleich wichtige oder wichtigere Straße quert
    const total = length(w.p); let gaps = [], s = 0;
    w.p.forEach((p, i) => { if (i) s += Math.hypot(p[0] - w.p[i - 1][0], p[1] - w.p[i - 1][1]); const l = kreuz(p); if (!l) return; const o = l.filter((q) => q.w !== w && q.w.t.name !== w.t.name); const top = o.filter((q) => RANK[q.w.t.highway] <= RANK[w.t.highway]); if (top.length) { const r = Math.max(...top.map((q) => q.w.w)) / 2 + 3 + keep; gaps.push([s - r, s + r]); } });
    let at = 0; gaps = gaps.sort((p, q) => p[0] - q[0]); const ll = length(line), f = ll / total;
    for (const [g0, g1] of [...gaps, [total, total]]) { if (g0 - at > 2) mark.push({ kind: L.weiss, a, b, p: part(line, at * f, Math.min(g0, total) * f) }); at = Math.max(at, g1); }
  };
  const verflechtung = verflechter(strassen);
  const spuren = (w) => {
    const k = RANK[w.t.highway]; if (k > 5 || w.t.junction === 'roundabout') return;
    const one = w.t.oneway === 'yes', lanes = Math.max(1, Math.round(parseFloat(w.t.lanes) || (k === 0 ? 2 : one ? 1 : w.w > 5.6 ? 2 : 1)));
    if (k === 5 && !(w.t.lanes > 1 && w.w > 6 && w.t.maxspeed !== '30')) return; // Wohnstraßen haben keine Mittellinie
    if (k <= 1) { const e = w.w / 2 - (k === 0 ? 0.6 : 0.3), lw = 3.6, ab = mark.length; cut(w, shift(w.p, -e), 15, 0); cut(w, shift(w.p, k === 0 ? e - 2.2 : e), 15, 0); for (let i = 1; i < lanes; i++) cut(w, shift(w.p, -e + i * lw), 15, 600); if (!isTunnel(w.t)) mark.push(...verflechtung(w, mark.splice(ab))); return; }
    if (lanes < 2) return;
    const back = one ? 0 : Math.floor(lanes / 2), step = Math.min(3.5, w.w / lanes), x0 = -(lanes * step) / 2;
    for (let i = 1; i < lanes; i++) cut(w, shift(w.p, x0 + i * step), 12, !one && i === back && lanes > 2 ? 0 : 300);
  };
  for (const w of strassen) if (unter.ids.has(w.id) && !w.rest) spuren(w); unter.mark = mark.splice(0); for (const w of strassen) if (!isTunnel(w.t)) spuren(w);
  // Halte- und Wartelinien: untergeordnete Straße vor der wichtigeren
  for (const w of strassen) {
    const k = RANK[w.t.highway]; if (isTunnel(w.t) || k > 5 || k < 2 || !w.kreuz) continue; let s = 0; const at = w.p.map((p, i) => (s += i ? Math.hypot(p[0] - w.p[i - 1][0], p[1] - w.p[i - 1][1]) : 0));
    for (const i of w.kreuz) {
      const o = kreuz(w.p[i]).filter((q) => q.w !== w && q.w.t.name !== w.t.name && RANK[q.w.t.highway] < k); if (!o.length || RANK[o[0].w.t.highway] > 4) continue;
      const r = Math.max(...o.map((q) => q.w.w)) / 2 + 1.2;
      for (const dir of [1, -1]) { const q = at[i] - dir * r; if (q < 2 || q > s - 2 || (w.t.oneway === 'yes' && dir < 0)) continue; const [x, z, dx0, dz0] = along(w.p, q), dx = dx0 * dir, dz = dz0 * dir, one = w.t.oneway === 'yes'; const e0 = one ? -w.w / 2 + 0.3 : 0.15, e1 = w.w / 2 - 0.3; mark.push({ kind: L.weiss, a: 40, b: 50, p: [[x - dz * e0, z + dx * e0], [x - dz * e1, z + dx * e1]] }); }
    }
  }
  // Überwege und Ampeln: Punkte auf Fahrbahnen
  const auf = new Map(); for (const w of strassen) if (!isTunnel(w.t)) w.p.forEach((p, i) => { const k = pk(p); if (!auf.has(k) || RANK[auf.get(k).w.t.highway] > RANK[w.t.highway]) auf.set(k, { w, i }); });
  /** Meter von Punkt `i` des Wegs in Richtung `s` bis zur nächsten Kreuzung (auch über das Ende des Wegs hinaus), höchstens `max`. */
  const bisKreuz = (w, i, s, max) => {
    let d = 0; for (let k = 0; k < 40; k++) {
      const j = i + s, n = j < 0 || j >= w.p.length ? knoten.get(pk(w.p[i]))?.find((q) => q.w !== w) : null; if (j < 0 || j >= w.p.length) { if (!n) return Infinity; w = n.w; i = n.i; s = i === 0 ? 1 : -1; continue; }
      d += Math.hypot(w.p[j][0] - w.p[i][0], w.p[j][1] - w.p[i][1]); i = j; if (kreuz(w.p[i])) return d; if (d > max) return Infinity; }
    return Infinity;
  };
  const halte = [];
  for (const p of D.punkte) {
    const h = p.t.highway;
    if (h === 'give_way' || h === 'stop') { // Vorfahrt achten und Halt: gilt in Richtung der nächsten Kreuzung
      const o = auf.get(pk([p.x, p.z])); if (!o || kreuz([p.x, p.z])) continue; const { w, i } = o, d = p.t.direction, s = d === 'forward' || w.t.oneway === 'yes' ? 1 : d === 'backward' ? -1 : bisKreuz(w, i, 1, 80) <= bisKreuz(w, i, -1, 80) ? 1 : -1;
      const a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(w.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; halte.push({ kind: h === 'stop' ? HaltKind.halt : HaltKind.vorfahrt, x: p.x, z: p.z, dx: ((b[0] - a[0]) / l) * s, dz: ((b[1] - a[1]) / l) * s }); continue;
    }
    if (h !== 'crossing' && h !== 'traffic_signals') continue; const o = auf.get(pk([p.x, p.z])); if (!o) continue; const { w, i } = o, a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(w.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, e = w.w / 2;
    if (h === 'crossing') {
      if (RANK[w.t.highway] < 7) quer.push({ x: p.x, z: p.z, w: w.w });
      const m = p.t['crossing:markings'] ?? '', c = p.t.crossing ?? '', across = (d, q0, q1) => [[p.x + dx * d - dz * q0, p.z + dz * d + dx * q0], [p.x + dx * d - dz * q1, p.z + dz * d + dx * q1]];
      if (/zebra/.test(m + c + (p.t.crossing_ref ?? ''))) mark.push({ kind: L.zebra, a: 400, b: 50, p: across(0, -e + 0.1, e - 0.1) });
      else if (c === 'traffic_signals' || p.t['crossing:signals'] === 'yes' || /dashes|dots/.test(m)) for (const d of [-1.6, 1.6]) mark.push({ kind: L.weiss, a: 12, b: 50, p: across(d, -e, e) });
      if (c === 'traffic_signals' || p.t['crossing:signals'] === 'yes') for (const s of w.t.oneway === 'yes' ? [1] : [1, -1]) { if (bisKreuz(w, i, -s, 30) < Math.min(30, bisKreuz(w, i, s, 45))) continue; /* gleich hinter der Kreuzung: Wer sie verlässt, hat keine Ampel mehr */ const q = -3.2 * s, x = p.x + dx * q, z = p.z + dz * q; mark.push({ kind: L.weiss, a: 50, b: 0, p: [[x - dz * s * 0.15, z + dx * s * 0.15], [x - dz * s * (e - 0.2), z + dx * s * (e - 0.2)]].map((v) => (w.t.oneway === 'yes' ? v : v)) }); ampeln.push({ x: x - dz * s * (e + 0.5), z: z + dx * s * (e + 0.5), dx: dx * s, dz: dz * s, arm: w.w > 9, mx: x, mz: z }); }
    } else {
      const d = p.t['traffic_signals:direction'] ?? p.t.direction, both = !d && kreuz([p.x, p.z]); if (both) continue; // Ampel mitten auf der Kreuzung: Masten stehen an den Überwegen
      const s = d === 'backward' ? -1 : d === 'forward' || w.t.oneway === 'yes' || bisKreuz(w, i, 1, 80) <= bisKreuz(w, i, -1, 80) ? 1 : -1, x = p.x, z = p.z; ampeln.push({ x: x - dz * s * (e + 0.5), z: z + dx * s * (e + 0.5), dx: dx * s, dz: dz * s, arm: w.w > 9, mx: x, mz: z });
    }
  }
  const amp = []; for (const a of ampeln) if (!(R.at(a.x, a.z) & (BIT.fahrbahn | BIT.haus)) && !amp.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 6 && a.dx * b.dx + a.dz * b.dz > 0.5)) amp.push(a);
  for (const a of amp) halte.push({ kind: HaltKind.ampel, x: a.mx, z: a.mz, dx: a.dx, dz: a.dz });
  for (const a of ampeln) if (!amp.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 6 && a.dx * b.dx + a.dz * b.dz > 0.5)) halte.push({ kind: HaltKind.ohneMast, x: a.mx, z: a.mz, dx: a.dx, dz: a.dz }); // Mast stünde auf der Fahrbahn: nur die Haltelinie
  // Straßenschilder: Kreuzungen, an denen sich zwei Namen treffen (dichter als 24 m nur eines je Paar)
  const schilder = [], turn = (dx, dz) => Math.round((Math.atan2(dx, dz) / (Math.PI * 2)) * 256) & 255;
  for (const l of knoten.values()) {
    const m = new Map(); for (const q of l) if (q.w.t.name && RANK[q.w.t.highway] > 1 && !isBridge(q.w.t) && !m.has(q.w.t.name)) m.set(q.w.t.name, q); if (m.size < 2) continue;
    const [a, b] = [...m.values()].sort((p, q) => RANK[p.w.t.highway] - RANK[q.w.t.highway]), [x, z] = a.w.p[a.i], pair = [a.w.t.name, b.w.t.name].sort().join('|'); if (schilder.some((s) => s.pair === pair && Math.hypot(s.x - x, s.z - z) < 24)) continue;
    const dir = ({ w, i }) => { const p = w.p[Math.max(0, i - 1)], q = w.p[Math.min(w.p.length - 1, i + 1)]; return turn(q[0] - p[0], q[1] - p[1]); }; schilder.push({ x, z, pair, na: a.w.t.name, nb: b.w.t.name, a: dir(a), b: dir(b) });
  }
  for (const p of pflasterlinien) mark.push({ kind: L.weiss, a: 45, b: 0, p });
  const park = [...D.wege.filter((w) => w.zu).map((w) => ({ t: w.t, r: [w.p] })), ...D.flaechen.map((f) => ({ t: f.t, r: [...f.aussen, ...f.innen] }))].filter((f) => /^parking(_space)?$/.test(f.t.amenity ?? ''));
  const zeichen = verkehrszeichen({ strassen, wege, D, R, ampeln: amp, halte, verkehr }), nahe = new Index(strassen.filter((w) => !isTunnel(w.t)), (w) => boxOf(w.p, 12));
  const gemalt = bodenzeichen({ strassen, verkehr: { halte: verkehr.halte.map((h) => ({ ...h, nah: nahe.near(h.x, h.z, h.x, h.z) })) }, quer, kreuz }); for (const l of gemalt.linien) mark.push(l); const rot = roteStreifen(R); for (const q of rot) if (q.bahn) for (const s of [1, -1]) { const l = shift(q.p, (s * q.b) / 2); if (l.every(([x, z]) => R.at(x, z) & BIT.fahrbahn)) mark.push({ kind: L.weiss, a: 20, b: 50, p: l }); } // Furten sind beidseits kurz gestrichelt
  const inseln = verkehrsinseln(D, auf, pk, strassen); zeichen.push(...inseln.schilder); zeichen.push(...vorwegweiser({ strassen, R }, zeichen));
  return { rot, strassen, wege, deckWege, mark, quer, ampeln: amp, halte, schilder, zeichen, boden: gemalt.zeichen, inseln: inseln.flaechen, weiser: wegweiser(D), linien: verkehr.halte, unter, steige: [], masten: fahrleitung(D, strassen, unter, R, BIT), platz: stellplaetze(strassen, park, quer, D.punkte, R) };
}

if (isMainThread) {
  const [, , dir, only] = process.argv, t0 = Date.now(), log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${s}`), out = fileURLToPath(new URL('../../public/bonn/', import.meta.url));
  const D = v8.deserialize(fs.readFileSync(path.join(dir, 'daten.v8'))), R = new Raster(D.box); vorDemUmbau(D.wege); fahrbahnmass(D.wege); fs.mkdirSync(out, { recursive: true });
  const bau = fs.readdirSync(dir).filter((f) => /^bau_.*\.v8$/.test(f)), bekannt = [], koerper = [], haeuser = [], waende = [];
  for (const f of bau) for (const h of v8.deserialize(fs.readFileSync(path.join(dir, f))).map(hausmass)) {
    if (istBruecke(h.l[0])) { koerper.push(...h.l); continue; } if (keinHaus(h.l[0])) continue;
    for (const p of h.l) R.fill(p.umriss, /1610|Überdachung/.test(p.fn + (p.art ?? '')) ? BIT.dach : BIT.haus);
    for (const p of h.l) if (!/1610|Überdachung/.test(p.fn + (p.art ?? ''))) waende.push(...p.umriss);
    haeuser.push(h); const y = /(\d{4})/.exec(h.t.start_date ?? '')?.[1]; if (y || h.t.heritage) bekannt.push([h.x, h.z, y ? (+y < 1919 ? 1 : 0) : 1]);
  }
  let baeume; log('Raster'); if (!/^(karte|zeichen|planum)$/.test(only ?? '')) { const l = await kronenSuchen(dir, R); baeume = Kronen.ablegen(l); log(`${l.length} Baumkronen`); }
  const g = dgmFeld(dir, KM); log('Gelände'); const V = prepare(D, R, heightFn(g, R), JSON.parse(fs.readFileSync(path.join(dir, 'verkehr.json'), 'utf8')), waende); if (only === 'zeichen') { fs.writeFileSync(path.join(dir, 'zeichen.json'), JSON.stringify([V.zeichen, V.boden, V.weiser])); log(`${V.zeichen.length} Verkehrszeichen, ${V.boden.length} Fahrbahnzeichen, ${V.rot.filter((q) => q.bahn).length} rote Furten, ${V.rot.filter((q) => !q.bahn).length} rote Radwegstücke, ${V.inseln.length / 2} Inseln, ${V.weiser.length} Wegweiser`); process.exit(0); } log(`Straßen, ${V.zeichen.length} Verkehrszeichen, ${V.platz.length} Stellplätze, ${V.masten.length} Fahrleitungsmasten`); const speicher = path.join(dir, 'deck.v8'), FELDER = ['d', 'w', 'art', 'halb', 'frei', 'fuell', 'neben'], alt = only && fs.existsSync(speicher) ? v8.deserialize(fs.readFileSync(speicher)) : null; // Ausschnitte nehmen die Brückenhöhen des letzten vollen Laufs
  if (alt?.length === V.deckWege.length && alt.every((q, i) => q.id === V.deckWege[i].id)) { V.deckWege.forEach((w, i) => { for (const k of FELDER) if (alt[i][k] !== undefined) w[k] = alt[i][k]; }); log('Brückenhöhen aus dem Zwischenspeicher (deck.v8)'); }
  else {
  const b = deckhoehen(V.deckWege, [...V.strassen, ...V.wege, ...D.wege.filter((w) => w.t.railway)], koerper, g, dgmReader(path.join(dir, 'dom'), 40), R); verbinden(V.deckWege);
  log(`Brückenhöhen: ${b.amtlich} amtlich, ${b.luft} aus dem Oberflächenmodell, ${b.verlauf} mit freiem Verlauf, ${b.geschaetzt} geschätzt; Enden ohne Anschluss: ${b.haengend.join('; ')}`);
  fs.writeFileSync(speicher, v8.serialize(V.deckWege.map((w) => Object.fromEntries([['id', w.id], ...FELDER.map((k) => [k, w[k]])]))));
  }
  // Straßen und Gleise ebnen, erst danach enden die Tröge der Unterführungen und stehen die Bahnsteige auf der endgültigen Höhe
  const H = heightFn(g, R), rohe = { hoehe: H, unter: V.unter }, eben = planum({ strassen: V.strassen.filter((w) => !isTunnel(w.t) && !isBridge(w.t)), gleise: D.wege.filter(ebenesGleis), deckWege: V.deckWege, cuts: [...einschnitte.filter((e) => !e.unterBruecke), ...V.unter.cuts], roh: (x, z) => rohHoehe(rohe, x, z), ufer: uferwege(V.wege, H) }); V.planum = eben.feld; log(`Planum: ${JSON.stringify(eben.info)}; zu dicht für ihren Höhenunterschied: ${eben.streit.slice(0, 12).map(([k, v]) => `${k} (${v[2]}/${v[3]}: ${v[0]} Punkte, ${v[1].toFixed(1)} m)`).join(', ')}`);
  const boden = bodenFn(H, V.unter, V.planum); unterfuehrungen(V.strassen, D.wege, H, boden).cuts.forEach((q, i) => { V.unter.cuts[i].line = q.line; }); V.steige = bahnsteige(D, boden); log('Tröge und Bahnsteige angeschlossen');
  if (only === 'planum') { fs.writeFileSync(path.join(dir, 'planum.v8'), v8.serialize({ breiten: new Map(V.strassen.map((w) => [w.id, w.w])), feld: new Int16Array(V.planum), cuts: V.unter.cuts.map((q) => ({ ring: q.ring, line: q.line, art: q.art, name: q.name, dach: q.dach, tore: q.tore })) })); process.exit(0); }
  log(`${V.strassen.length} Straßen, ${V.deckWege.length} Brückenstücke, ${V.mark.length} Markierungen, ${V.ampeln.length} Ampeln, ${bekannt.length} Häuser mit Baujahr`);
  const jahre = only === 'karte' ? null : baujahre(dir, haeuser, log); haeuser.length = 0;
  const karte = () => { const q = buildMap(D, V.strassen, V.wege, V.halte, dir); log(`karte.bin ${save(path.join(out, 'karte.bin'), q.map)} Bytes: ${q.info}`); const l = bahnlinien(dir, D, boden, V.deckWege, V.strassen, V.wege, [...einschnitte.filter((e) => !e.unterBruecke), ...V.unter.cuts]); log(`bahn.bin ${save(path.join(out, 'bahn.bin'), l.bytes)} Bytes: ${l.info}`); }; if (only === 'karte') { karte(); process.exit(0); }
  flurstuecke(dir, log); koerper.length = waende.length = 0; aufraeumen();
  const jobs = (only ? only.split(';').map((q) => q.split(',').map(Number)) : [[GEBIET.cx0, GEBIET.cz0, GEBIET.cx1, GEBIET.cz1]]).flatMap(([a, z0, b, z1]) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, z0, z1])); // Spalten: [cx, cz von, bis]
  if (!only) for (const f of fs.readdirSync(out)) if (/^-?\d+_-?\d+\.bin$/.test(f)) fs.rmSync(path.join(out, f));
  const total = { n: 0, bytes: 0, areas: 0, houses: 0, things: 0, facades: 0, zaun: 0, tGarten: 0, tBoden: 0, tHoehe: 0, tHaus: 0, tDinge: 0 }, zaehler = new SharedArrayBuffer(4), n = Math.min(+process.env.BONN_PROZESSE || 9, jobs.length, Math.max(2, Math.floor(os.freemem() / 0.85e9))); log(`${n} Prozesse, ${(os.freemem() / 1e9).toFixed(1)} GB frei`); // jeder Prozess lädt die Kartendaten selbst
  const fertig = Promise.all(Array.from({ length: n }, () => new Promise((ok, bad) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { dir, out, shared: R.shared, gelaende: g.shared, box: D.box, V, bekannt, jahre, jobs, zaehler, baeume }, resourceLimits: { maxOldGenerationSizeMb: 3000 } }); // jeder holt sich die nächste Spalte selbst: Solange die Karte entsteht, antwortet dieser Prozess nicht
    w.on('message', (m) => { for (const k in total) total[k] += m[k] ?? 0; }); w.on('error', bad); w.on('exit', ok);
  }))); if (!only) karte(); await fertig;
  log(JSON.stringify(total));
  if (!only) { // grobes Höhenraster: jede 8. Höhe der Kacheln (31 m)
    const w = new Writer(), q = basisHoehen({ R, hoehe: heightFn(g, R), unter: V.unter, planum: V.planum }, g, D); let last = 0;
    w.u8(1); w.i(GEBIET.cx0); w.i(GEBIET.cz0); w.i(GEBIET.cx1); w.i(GEBIET.cz1);
    for (const v of q) { const h = Math.round(v * 100); w.i(h - last); last = h; }
    save(path.join(out, 'basis.bin'), w.done()); log(`basis.bin ${umland(dir, path.join(out, 'basis.bin')).bytes} Bytes`);
  }
} else {
  const { dir, out, shared, gelaende, box, V, bekannt, jahre, baeume } = workerData, D = v8.deserialize(fs.readFileSync(path.join(dir, 'daten.v8'))), R = new Raster(box, shared), g = dgmFeld(dir, KM, gelaende);
  const c = { R, dom: dgmReader(path.join(dir, 'dom'), 9), dgm: g, gruen: gruenLeser(dir, 12), jahre, hoehe: heightFn(g, R), boden: bodenFn(heightFn(g, R), V.unter, V.planum), unter: V.unter, planum: V.planum, steige: V.steige, mastI: new Index(V.masten, (m) => [m[0], m[1], m[0], m[1]]) }, spalten = new Map();
  const flaechen = [...D.wege.filter((w) => (w.zu || w.t.area === 'yes') && w.p.length > 3 && !isTunnel(w.t)).map((w) => ({ id: w.id, t: w.t, r: [w.p] })), ...D.flaechen.map((f) => ({ id: f.id, t: f.t.highway ? { ...f.t, area: 'yes' } : f.t, r: [...f.aussen, ...f.innen] })), ...korrektur, ...V.inseln];
  c.becken = becken(D, c.hoehe); hoehen.push(...c.becken.hoehen); flaechen.push(...c.becken.flaechen, ...stadionBoden(D));
  c.nutzI = new Index(D.nutz, (n) => boxOf(n.p.flat(2))); c.flaecheI = new Index(flaechen, (f) => boxOf(f.r.flat())); c.tramUnten = D.wege.filter((w) => w.t.railway === 'tram' && isTunnel(w.t)); c.linieI = new Index(D.wege.filter((w) => w.t.barrier || w.t.railway || w.t.natural === 'tree_row'), (w) => boxOf(w.p));
  const kasten = (t) => [t.x0, t.z0, t.x1, t.z1], offen = D.teile.filter((t) => OFFEN[t.art]).map((t) => { const [x0, z0, x1, z1] = boxOf(t.p.flat(2)); return { ...t, x0, z0, x1, z1 }; }), offenI = new Index(offen, kasten);
  c.platzI = new Index(V.platz, (p) => [p[0], p[1], p[0], p[1]]);
  c.kroneI = new Kronen(baeume);
  c.punktI = new Index(D.punkte, (p) => [p.x, p.z, p.x, p.z]); c.strasseI = new Index(V.strassen, (w) => boxOf(w.p, w.w / 2)); c.wegI = new Index(V.wege, (w) => boxOf(w.p, 3));
  c.rotI = new Index(V.rot, (q) => boxOf(q.p, q.b)); c.markI = new Index(V.mark, (m) => boxOf(m.p, 1)); c.querI = new Index(V.quer, (p) => [p.x, p.z, p.x, p.z]); c.schildI = new Index(V.schilder, (p) => [p.x, p.z, p.x, p.z]); c.ampelI = new Index(V.ampeln, (p) => [p.x, p.z, p.x, p.z]); c.zeichenI = new Index(V.zeichen, (p) => [p.x, p.z, p.x, p.z]); c.bodenI = new Index(V.boden, (p) => [p.x, p.z, p.x, p.z]); c.weiserI = new Index(V.weiser, (p) => [p.x, p.z, p.x, p.z]); c.halteI = new Index(V.linien, (p) => [p.x, p.z, p.x, p.z]); c.deckI = new Index(V.deckWege, (w) => boxOf(w.d.map((q) => [q[0], q[2]]), 8));
  const alt = new Index(bekannt, (b) => [b[0], b[1], b[0], b[1]]);
  /** Stimmen der Nachbarn mit bekanntem Baujahr: überwiegend vor 1919? */
  c.alt = (h) => { const l = alt.near(h.x - 130, h.z - 130, h.x + 130, h.z + 130).map((b) => [Math.hypot(b[0] - h.x, b[1] - h.z), b[2]]).sort((a, b) => a[0] - b[0]).slice(0, 8); if (l.length < 2) return false; let s = 0, w = 0; for (const [d, v] of l) { const k = 1 / (15 + d); s += v * k; w += k; } return s / w > 0.55; };
  const load = (k) => { if (!spalten.has(k)) { const f = path.join(dir, `bau_${k}.v8`); spalten.set(k, fs.existsSync(f) ? v8.deserialize(fs.readFileSync(f)).map(hausmass) : []); } return spalten.get(k); };
  const { jobs } = workerData, zaehler = new Int32Array(workerData.zaehler);
  setImmediate(() => { for (let nr; (nr = Atomics.add(zaehler, 0, 1)) < jobs.length; ) { // erst, wenn das ganze Modul steht
    const [cx, z0, z1] = jobs[nr];
    // Häuser dieser Spalte samt Nachbarn
    const k0 = Math.floor((cx * SIZE - 60) / 1000), k1 = Math.floor(((cx + 1) * SIZE + 60) / 1000); for (const k of [...spalten.keys()]) if (k < k0 || k > k1) spalten.delete(k);
    const alle = []; for (let k = k0; k <= k1; k++) for (const h of load(k)) if (!istBruecke(h.l[0]) && !keinHaus(h.l[0]) && h.x > cx * SIZE - 60 && h.x < (cx + 1) * SIZE + 60) alle.push(h);
    c.teilI = new Index(alle.flatMap((h) => h.l), (p) => [p.x0, p.z0, p.x1, p.z1]);
    c.hausI = new Index(alle.flatMap((h) => h.l).filter((p) => !/1610|Überdachung/.test(p.fn + (p.art ?? ''))), (p) => [p.x0, p.z0, p.x1, p.z1]);
    c.offenI = offenI; c.offenI = new Index([...offen, ...durchfahrten([...c.strasseI.near(cx * SIZE - 60, -1e5, (cx + 1) * SIZE + 60, 1e5), ...c.wegI.near(cx * SIZE - 60, -1e5, (cx + 1) * SIZE + 60, 1e5)], c)], kasten);
    c.haeuser = alle; c.flurI = new Index(flurBand(dir, cx * SIZE - 70, (cx + 1) * SIZE + 70), (q) => q.b);
    const sum = { n: 0, bytes: 0, areas: 0, houses: 0, things: 0, facades: 0, tGarten: 0, zaun: 0, tBoden: 0, tHoehe: 0, tHaus: 0, tDinge: 0 }; let t = performance.now(); const lap = (k) => { const n = performance.now(); sum[k] += n - t; t = n; };
    for (let cz = z0; cz <= z1; cz++) {
      if (!istKachel(cx, cz)) continue;
      t = performance.now(); const spur = spurfrei(c.strasseI.near(cx * SIZE - 30, cz * SIZE - 30, (cx + 1) * SIZE + 30, (cz + 1) * SIZE + 30)); c.garten = gartenfeld(c, cx, cz); const hof = gaerten(c.garten, spur); lap('tGarten'); const b = ground(c, cx, cz); b.wasser = []; b.drops.push(...hof.drops); const cuts = einschneiden(b, cx, cz, c); lap('tBoden'); const heights = new Int16Array(HN * HN), ox = cx * SIZE, oz = cz * SIZE;
      for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) heights[j * HN + i] = Math.round(tileHeight(c, ox + ((i - 1) * SIZE) / 64, oz + ((j - 1) * SIZE) / 64) * 100);
      lap('tHoehe'); const houses = alle.filter((h) => h.x >= ox && h.x < ox + SIZE && h.z >= oz && h.z < oz + SIZE).map((h) => {
        const i = houseInfo(h.l, h.t); Object.assign(i, { x: h.x, z: h.z, laeden: h.laeden, jahr: jahre.get(hausKey(h)), seed: Math.floor(zufall(h.x, h.z) * 256), x0: Math.min(...h.l.map((p) => p.x0)), x1: Math.max(...h.l.map((p) => p.x1)), z0: Math.min(...h.l.map((p) => p.z0)), z1: Math.max(...h.l.map((p) => p.z1)) });
        return ueberDemTunnel(house(i, c, cx, cz), [...c.unter.cuts, ...gaenge], ox, oz);
      });
      lap('tHaus'); const tile = { heights, areas: b.areas, water: [...water(c, cx, cz), ...b.wasser], lines: ohneTrograender([...b.lines, ...lines(c, cx, cz), ...hof.lines], cuts), decks: deckTiles(c, cx, cz), cuts, things: ausDemTrog(things(c, cx, cz, b.drops, b.areas, hof), cuts, spurfrei(c.strasseI.near(ox - 5, oz - 5, ox + SIZE + 5, oz + SIZE + 5)), ox, oz), houses };
      if (b.wasser.length) tile.things = tile.things.filter((o) => !c.becken.imBecken(ox + o.x / 100, oz + o.z / 100));
      lap('tDinge'); sum.n++; sum.zaun += hof.lines.length; sum.areas += b.areas.length; sum.houses += houses.length; sum.things += tile.things.length; sum.facades += houses.reduce((s, h) => s + h.facades.length, 0); sum.bytes += save(path.join(out, `${cx}_${cz}.bin`), writeTile(tile));
    }
    parentPort.postMessage(sum);
  } });
}

/** Geländehöhe in Spielmetern; Rhein und Bäche haben ein Bett. */
function heightFn(g, R) {
  return (x, z) => { const [e, n] = toUtm(x, z), h = g.at(e, n); return (h === h ? h : 60) - H0; };
}
/** Höhen für `basis.bin`; wo Daten fehlen (Rheinland-Pfalz), gleicht das Gelände sich an die nächsten bekannten Höhen an. */
function basisHoehen(c, g, D) {
  const { x0, z0, nx, nz } = BASIS, h = new Float64Array(nx * nz), fehlt = [], strom = D.nutz.filter((n) => n.bez === 'Fluss').flatMap((n) => n.p.map((p) => ({ r: p[0], b: boxOf(p[0]) }))), imStrom = (x, z) => strom.some(({ r, b }) => x > b[0] && z > b[1] && x < b[2] && z < b[3] && imRing(r, x, z));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * 31, z = z0 + j * 31, [e, n] = toUtm(x, z), da = g.at(e, n) === g.at(e, n); if (da) h[j * nx + i] = !istKachel(Math.floor(x / SIZE), Math.floor(z / SIZE)) && imStrom(x, z) ? -4.5 : tileHeight(c, x, z); /* der Rhein fließt auch jenseits der Stadtgrenze weiter */ else fehlt.push(j * nx + i); }
  const leer = new Set(fehlt); let rand = fehlt; // von den bekannten Rändern her auffüllen, danach glätten
  while (rand.length) { const neu = []; for (const k of rand) { const i = k % nx, l = [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx].filter((q) => q >= 0 && q < h.length && !leer.has(q)); if (l.length) neu.push([k, l.reduce((s, q) => s + h[q], 0) / l.length]); } if (!neu.length) break; for (const [k, v] of neu) { h[k] = v; leer.delete(k); } rand = rand.filter((k) => leer.has(k)); }
  for (let t = 0; t < 40; t++) for (const k of fehlt) { const i = k % nx, l = [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx].filter((q) => q >= 0 && q < h.length); h[k] = l.reduce((s, q) => s + h[q], 0) / l.length; }
  return h;
}
/** Gemessenes Gelände samt den Berichtigungen, noch ohne geebnete Straßen. */
function rohHoehe(c, x, z) {
  let h = deckel(c.unter.hoehen, c.hoehe, x, z) ?? c.hoehe(x, z);
  for (const q of hoehen) if (imRing(q.ring, x, z)) h = q.ebene?.(x, z) ?? q.y;
  else if (q.rand) { let d = Infinity; for (let i = 0, j = q.ring.length - 1; i < q.ring.length; j = i++) { const [ax, az] = q.ring[j], [bx, bz] = q.ring[i], t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1))); d = Math.min(d, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z)); } if (d < q.rand) h += (q.ebene(x, z) - h) * (1 - d / q.rand); }
  if (x > ANSCHLUSS.x0 && x < -11 * SIZE && Math.abs(z - anschlussAchse(x)) < 50) { const t = Math.max(0, Math.min(1, (Math.abs(z - anschlussAchse(x)) - 14) / 36)), e = Math.min(1, (x - ANSCHLUSS.x0) / 40), k = 1 - (1 - t * t * (3 - 2 * t)) * e; let y = 0; for (let i = -2; i <= 2; i++) y += c.hoehe(x + i * 15, anschlussAchse(x + i * 15)) / 5; h = y * (1 - k) + h * k; }
  return h;
}
/** Geländehöhe mit geebneten Straßen (außerhalb des Wassers dieselbe wie im Spiel). */
function bodenFn(H, unter, feld) { const c = { hoehe: H, unter }; return (x, z) => rohHoehe(c, x, z) + ebnung(feld, x, z); }
/** Versatz durch geebnete Straßen und Gleise, außer wo die Höhe von Hand festliegt. */
function ebnung(feld, x, z) { return hoehen.some((q) => q.fest && imRing(q.ring, x, z)) ? 0 : versatz(feld, x, z); }
/** Vermessenes Schiff oder Ponton: in einem Ring von 6 bis 27 m liegt ringsum nur Wasser. Buhnen und Ufer kreuzen jeden Ring. */
function schwimmt(c, x, z, flut) {
  return [6, 9, 12, 15, 18, 22, 27].some((r) => { const n = Math.ceil(r * 2.1); for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n; if (c.hoehe(x + r * Math.sin(a), z + r * Math.cos(a)) > flut + 0.05) return false; } return true; });
}
function tileHeight(c, x, z) {
  let h = rohHoehe(c, x, z) + ebnung(c.planum, x, z);
  if (c.R.at(x, z) & BIT.wasser) { // im Wasser: Tiefe nach Abstand zum Ufer
    let d = 60; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; d = Math.min(d, c.R.ray(x, z, Math.sin(a), Math.cos(a), 60, (b) => !(b & BIT.wasser))); }
    if (h < 5 && fluss(c, x, z)) { // Rhein: Die Böschung bleibt, wie sie vermessen ist; wo das Geländemodell den Wasserspiegel zeigt, fällt das Bett stetig ab
      const p = z < NORD ? pegel(c, x, z) : null, sieg = p === null && istSieg(x, z, h), flut = p ?? (sieg ? siegLinie(x) : flutlinie(x, z)); if (h > flut && !schwimmt(c, x, z, flut)) return h; let w = 24; for (let i = 0; i < 8; i++) for (const r of [1.5, 3, 5, 8, 12, 17, 24]) if (r >= w) break; else { const a = x + r * Math.sin(i * 0.785), b = z + r * Math.cos(i * 0.785); if (c.hoehe(a, b) > flut && !schwimmt(c, a, b, flut)) { w = r; break; } }
      return flut - (sieg ? Math.min(4.6 + flut, w * 0.55) : Math.min(5.4, w * 0.3));
    }
    const y = h < 0.5 ? null : teich(c, x, z); // Teichgrund auch dort unter dem Spiegel, wo das Geländemodell am Ufer schon ansteigt
    h = h < 0.5 ? WATER - 0.4 - Math.min(5.5, d * 0.16) : y === null ? h - Math.min(1.4, 0.3 + d * 0.12) : Math.min(h, y) - Math.min(1.4, 0.25 + d * 0.14);
  }
  // am Rand des Gebiets auf das grobe Raster (31 m) übergehen, das an die Wildnis anschließt
  const bei = (v) => Math.abs(v / SIZE - Math.round(v / SIZE)) < 1e-4, ex = bei(x), ez = bei(z), drin = (a, b) => istKachel(Math.floor(a / SIZE), Math.floor(b / SIZE)), rx = ex && !ez && drin(x - 1, z) !== drin(x + 1, z), rz = ez && !ex && drin(x, z - 1) !== drin(x, z + 1);
  if (rx || rz) { const s = 31, along = rx ? z : x, a = Math.floor(along / s + 1e-6) * s, u = (along - a) / s; if (u > 1e-3 && u < 0.999) { const q = (v) => (rx ? tileHeight(c, x, v) : tileHeight(c, v, z)); return q(a) * (1 - u) + q(a + s) * u; } }
  return h;
}
/** Nimmt die Beläge unter den Einschnitten dieser Kachel aus dem Gelände heraus und gibt die Einschnitte mit ihnen zurück. */
const GRUEN = new Set([Ground.rasen, Ground.wiese, Ground.garten, Ground.wald, Ground.gebuesch, Ground.acker, Ground.erde, Ground.efeu]);
function einschneiden(b, cx, cz, c) {
  const ox = cx * SIZE, oz = cz * SIZE, kachel = F.rect(0, 0, F.cm(SIZE), F.cm(SIZE)), out = [], flach = (r) => r.flatMap((q) => [q.X, q.Y]), area = (r) => { const p = []; for (let i = 0; i < r.length; i += 2) p.push({ X: r[i], Y: r[i + 1] }); return p; };
  for (const e of [...einschnitte, ...gaenge, ...c.unter.cuts, ...c.steige, ...c.becken.cuts]) {
    const x = e.ring.map((q) => q[0]), z = e.ring.map((q) => q[1]); if (Math.max(...x) < ox || Math.min(...x) > ox + SIZE || Math.max(...z) < oz || Math.min(...z) > oz + SIZE) continue;
    const da = e.line.map(([px, , pz], i, l) => [i - 1, i, i + 1].some((j) => l[j] && l[j][0] > ox - 30 && l[j][0] < ox + SIZE + 30 && l[j][2] > oz - 30 && l[j][2] < oz + SIZE + 30)), linie0 = e.tief && da.some(Boolean) ? e.line.slice(da.indexOf(true), da.lastIndexOf(true) + 1) : e.line; // lange Tunnel: nur das Stück dieser Kachel
    for (const [rand] of F.groups(F.cut(e.ohne ? F.minus(F.evenOdd([F.path(e.ring, ox, oz)]), e.ohne.map((r) => F.path(r, ox, oz))) : F.evenOdd([F.path(e.ring, ox, oz)]), kachel))) {
      if (e.ohne && Math.abs(F.area(rand)) < 0.3) continue; const kopf = { ring: flach(rand), line: linie0.flatMap(([px, y, pz]) => [F.cm(px - ox), F.cm(y), F.cm(pz - oz)]), art: e.art ?? 0, dach: F.cm(e.dach ?? 0), halb: F.cm(Math.max(0, ...(e.halbe ?? []).filter((q) => q[0] > ox - 20 && q[0] < ox + SIZE + 20 && q[1] > oz - 20 && q[1] < oz + SIZE + 20).map((q) => q[2])) || (e.halb ?? 0)), tore: (e.tore ?? []).map((t) => t.map((v, i) => F.cm(v - (i % 2 ? oz : ox)))), lines: [] };
      if (e.art === 2) { // eigener Boden unter dem Gelände: Fahrbahnen, daneben Gehweg, Bordsteine, Markierungen, Gleise
        const bahn = F.cut(F.offset(F.offset(F.union(e.streifen.flatMap((s) => F.offset([F.path(s.p, ox, oz)], s.w / 2, 'round', 'butt'))), 0.1, 'miter'), -0.1, 'miter'), [rand]), // Haarfugen zwischen stumpf gestoßenen Stücken schließen, sonst liegt dort ein Bordstein quer
          rest = F.minus([rand], bahn), linie = (kind, a, b, p) => { for (const q of p) if (q.length > 1) kopf.lines.push({ kind, a, b, pts: flach(q), name: '' }); };
        for (const [kind, a] of [[e.gleis ? Ground.schotter : surface(e.weg, Ground), e.streifen.length ? bahn : rest], [Ground.platten, e.streifen.length ? rest : []]]) for (const g of F.groups(a)) if (Math.abs(F.area(g[0])) > 0.08) (kopf.areas ??= []).push({ kind, rings: g.map(flach) });
        if (e.streifen.length) linie(L.bord, 0, 0, F.cutLines(F.union(bahn).map((r) => [...r, r[0]]), F.offset([rand], -0.06, 'miter')));
        for (const m of c.unter.mark) linie(m.kind, m.a, m.b, F.cutLines([F.path(m.p, ox, oz)], [rand]));
        if (e.gleis) { for (const k of [L.gleis, L.draht]) linie(k, 0, 0, F.cutLines(e.gleis.map((p) => F.path(p, ox, oz)), [rand])); out.push({ areas: [], ...kopf, gleis: true }); continue; }
        if (!e.tief) for (const w of c.tramUnten) linie(L.gleis, 0, 1, F.cutLines([F.path(w.p, ox, oz)], [rand])); out.push({ areas: [], ...kopf }); continue;
      }
      const clip = [rand], drin = new Map(), rest = [], put = (k, a) => { if (a.length) drin.set(k, [...(drin.get(k) ?? []), ...a]); };
      for (const a of b.areas) { const p = F.evenOdd(a.rings.map(area)); let i = F.cut(p, clip); if (!i.length) { rest.push(a); continue; } for (const g of F.groups(F.minus(p, clip))) if (Math.abs(F.area(g[0])) > 0.08) rest.push({ kind: a.kind, rings: g.map(flach) }); for (const q of e.belag) { const r = F.evenOdd([F.path(q.ring, ox, oz)]); put(q.kind, F.cut(i, r)); i = F.minus(i, r); } put(e.steig ? Ground.platten : e.gleis ? Ground.schotter : e.art && GRUEN.has(a.kind) ? Ground.platten : a.kind, i); }
      if (e.gleis) for (const q of F.cutLines(e.gleis.map((p) => F.path(p, ox, oz)), clip)) if (q.length > 1) for (const kind of [L.gleis, L.draht]) kopf.lines.push({ kind, a: 0, b: 0, pts: flach(q), name: '' });
      b.areas = rest; if (!e.art && !e.bett) b.lines = b.lines.flatMap((l) => F.minusLines([area(l.pts)], clip).map((p) => ({ ...l, pts: flach(p) })));
      if (e.steig) for (const p of F.cutLines(e.kanten.map((p) => F.path(p, ox, oz)), clip)) if (p.length > 1) b.lines.push({ kind: L.weiss, a: e.breit, b: 0, pts: flach(p), name: '' });
      if (e.becken) { b.wasser.push({ y: F.cm(e.spiegel), rings: [kopf.ring] }); b.lines.push(...F.cutLines([[...F.path(weiter(e.ring, 0.2), ox, oz), F.path(weiter(e.ring, 0.2), ox, oz)[0]]], kachel).filter((p) => p.length > 1).map((p) => ({ kind: L.weiss, a: 34, b: 0, pts: flach(p), name: '' }))); } // heller Beckenkopf
      out.push({ ...kopf, gleis: !!e.gleis, areas: [...drin].flatMap(([kind, a]) => F.groups(F.union(a)).filter((g) => Math.abs(F.area(g[0])) > 0.08).map((g) => ({ kind, rings: g.map(flach) }))) });
    }
  }
  return out;
}
/** Zäune und Mauern der Karte weglassen, wo der Trog einer Unterführung schon Wand und Geländer hat; alles andere am Rand trennen, sonst liefe es die Wand hinauf. */
function ohneTrograender(lines, cuts) {
  const p = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push({ X: r[i], Y: r[i + 1] }); return o; };
  // Gleise in einem Bahntrog und unter seinem Portal gehören zum Einschnitt, sonst sprängen sie dort hinauf auf das Gelände; über der Röhre bleiben sie
  for (const c of cuts) if (c.gleis) { const nah = c.art === 1 ? F.offset([p(c.ring)], 0.04) : F.cut([p(c.ring)], F.union(c.tore.flatMap((t) => F.offset([[{ X: t[0], Y: t[1] }, { X: t[2], Y: t[3] }]], 16, 'butt', 'butt')))); if (nah.length) lines = lines.flatMap((l) => (l.kind === L.gleis || l.kind === L.draht ? F.minusLines([p(l.pts)], nah).filter((q) => q.length > 1).map((q) => ({ ...l, pts: q.flatMap((v) => [v.X, v.Y]) })) : [l])); }
  const band = F.union(cuts.filter((c) => c.art === 1).flatMap((c) => F.minus(F.offset([p(c.ring)], 1.6), F.offset([p(c.ring)], -1.2)))); if (!band.length) return lines; const troege = F.union(cuts.filter((c) => c.art === 1).map((c) => p(c.ring))), rand = F.union(cuts.filter((c) => c.art === 1).flatMap((c) => F.minus(F.offset([p(c.ring)], 0.4), F.offset([p(c.ring)], -0.08))));
  // Ein Zaun, der quer über den Trog führt, gehört auf das Portal: im Trog weg damit; Mittelmauern zwischen den Fahrbahnen bleiben
  const quer = (q) => cuts.some((c) => { if (c.art !== 1 || q.length < 2) return false; const a = q[0], b = q.at(-1), mx = (a.X + b.X) / 2, mz = (a.Y + b.Y) / 2; if (!imRing(p(c.ring).map((v) => [v.X, v.Y]), mx, mz)) return false; let d = Infinity, cos = 1; const m = c.line; for (let i = 3; i < m.length; i += 3) { const ex = m[i] - m[i - 3], ez = m[i + 2] - m[i - 1], e = Math.hypot((m[i] + m[i - 3]) / 2 - mx, (m[i + 2] + m[i - 1]) / 2 - mz); if (e < d) { d = e; cos = Math.abs(ex * (b.X - a.X) + ez * (b.Y - a.Y)) / ((Math.hypot(ex, ez) || 1) * (Math.hypot(b.X - a.X, b.Y - a.Y) || 1)); } } return cos < 0.6; });
  return lines.flatMap((l) => (l.kind === L.zaun || l.kind === L.mauer ? F.minusLines([p(l.pts)], F.union(band, troege)).concat(F.cutLines([p(l.pts)], F.minus(troege, band)).filter((q) => !quer(q))).filter((q) => q.length > 1).map((q) => ({ ...l, pts: q.flatMap((v) => [v.X, v.Y]) })) : l.kind === L.achse || l.kind === L.gasse ? [l] : F.minusLines([p(l.pts)], rand).filter((q) => q.length > 1).map((q) => ({ ...l, pts: q.flatMap((v) => [v.X, v.Y]) }))));
}
/** Häuser über einer Unterführung enden auf der Decke, statt mit ihren Mauern in den Tunnel zu reichen. */
function ueberDemTunnel(h, cuts, ox, oz) {
  const frei = new Set(), ueberGang = (e) => { // Fußgängerunterführung: Decke an der überbauten Stelle; darunter läuft man hindurch
    let hoch = -Infinity; const r = F.evenOdd([F.path(e.ring, ox, oz)]); h.solids.forEach((s, k) => { const p = []; for (let i = 0; i < s.ring.length; i += 2) p.push({ X: s.ring[i], Y: s.ring[i + 1] }); const teile = F.cut(F.evenOdd([p]), r); if (teile.reduce((a, q) => a + Math.abs(F.area(q)), 0) < 0.05) return; frei.add(k);
      for (const q of teile.flat()) { let d = Infinity, v = 0; for (let i = 1; i < e.line.length; i++) { const a = e.line[i - 1], b = e.line[i]; if (a[1] < -900 || b[1] < -900) continue; const x = q.X / 100 + ox, z = q.Y / 100 + oz, dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1))), l = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z); if (l < d) { d = l; v = a[1] + (b[1] - a[1]) * t; } } hoch = Math.max(hoch, F.cm(v + e.dach + 0.3)); } }); return hoch;
  };
  let y = -Infinity; for (const e of cuts) { if (e.art === 2 && e.halb >= 97 && gaenge.includes(e)) { if (e.ring.some(([x, z]) => x > ox - 60 && x < ox + SIZE + 60 && z > oz - 60 && z < oz + SIZE + 60)) y = Math.max(y, ueberGang(e)); continue; } if (e.art !== 2 || !e.ring.some(([x, z]) => x > ox - 60 && x < ox + SIZE + 60 && z > oz - 60 && z < oz + SIZE + 60)) continue; const r = [F.path(e.ring, ox, oz)]; if (h.solids.some((s) => { const p = []; for (let i = 0; i < s.ring.length; i += 2) p.push({ X: s.ring[i], Y: s.ring[i + 1] }); return F.cut(F.evenOdd([p]), F.evenOdd(r)).reduce((a, q) => a + Math.abs(F.area(q)), 0) > 1; })) { const [hx, hz] = [0, 1].map((k) => { const r0 = h.solids[0].ring; let s = 0; for (let i = k; i < r0.length; i += 2) s += r0[i]; return s / (r0.length / 2) / 100 + (k ? oz : ox); }), nah = e.tief ? e.line.filter((q) => Math.hypot(q[0] - hx, q[2] - hz) < 40) : e.line; y = Math.max(y, F.cm(Math.max(...nah.map((q) => q[1])) + e.dach + 0.45)); } }
  if (frei.size) h = { ...h, solids: h.solids.map((s, k) => (frei.has(k) && s.unten === undefined ? { ...s, unten: Math.max(y, h.base) } : s)) };
  if (y <= h.base) return h; const auf = (v) => Math.max(v, y);
  return { ...h, base: auf(h.base), eave: auf(h.eave), facades: h.facades.map((f) => ({ ...f, polys: f.polys.map((p) => p.map((v, i) => (i % 2 ? auf(v) : v))).filter((p) => p.some((v, i) => i % 2 && v > y)) })).filter((f) => f.polys.length) };
}
/** Laternen und Möbel stehen oben neben dem Trog, nicht auf der Fahrbahn darin; Bäume, Büsche und Straßenschilder dort entfallen. */
function ausDemTrog(things, cuts, spur, ox, oz) {
  const troege = cuts.filter((c) => c.art === 1); if (!troege.length) return things;
  return things.flatMap((o) => {
    if (o.kind === T.senke) return [o]; for (const { ring: r, tore } of troege) {
      let d = Infinity, x = 0, z = 0, on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = dx * dx + dz * dz || 1, quer = tore.some((t) => { const L = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1; return [j, i].every((e) => Math.abs((r[e] - t[0]) * (t[3] - t[1]) - (r[e + 1] - t[1]) * (t[2] - t[0])) / L < 12); }), /* Portal oder Ende: nicht dorthin schieben */ k = Math.max(0, Math.min(1, ((o.x - r[j]) * dx + (o.z - r[j + 1]) * dz) / l)), q = Math.hypot(r[j] + dx * k - o.x, r[j + 1] + dz * k - o.z); if (q < d && !quer) { d = q; x = r[j] + dx * k; z = r[j + 1] + dz * k; } if (r[i + 1] > o.z !== r[j + 1] > o.z && o.x < (dx * (o.z - r[j + 1])) / dz + r[j]) on = !on; }
      if (!on && d > 90) continue; if (o.kind === T.schild || o.kind === T.ampel || (on && (o.kind === T.laubbaum || o.kind === T.nadelbaum || o.kind === T.busch))) return []; const l = (on ? -1 : 1) / (d || 1), nx = Math.round(x + (o.x - x) * l * 110), nz = Math.round(z + (o.z - z) * l * 110); if (troege.some(({ ring: q }) => { let on2 = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if (q[i + 1] > nz !== q[j + 1] > nz && nx < ((q[j] - q[i]) * (nz - q[i + 1])) / (q[j + 1] - q[i + 1]) + q[i]) on2 = !on2; return on2; })) return []; /* über die Mitte in den Nachbartrog geschoben */ if (spur.tief(ox + nx / 100, oz + nz / 100, 0.4)) return []; /* oder auf die Straße daneben */ return [{ ...o, x: nx, z: nz }];
    } return [o];
  });
}
/** Spiegel eines Teichs aus den Höhen seines Ufers. */
function spiegel(c, n, p) { const hs = p[0].filter((_, i) => i % Math.ceil(p[0].length / 40) === 0).map(([x, z]) => c.hoehe(x, z)).sort((a, b) => a - b); return n.bez === 'Fluss' && hs[hs.length >> 1] < 3 ? WATER : hs[Math.floor(hs.length * 0.1)] - 0.15; }
function imRing(r, x, z) { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; }
/** Höhe (m), bis zu der das Geländemodell die Wasserfläche des Rheins zeigt: Der Spiegel steigt flussaufwärts von −2,4 auf −1,1 (gemessen je 250 m). */
const flutlinie = (x, z) => -2.05 + 0.000225 * ((x + 9350) * 0.749 + (z + 700) * 0.663);
/** Nördlich davon stammt das Geländemodell aus Befliegungen mit bis zu 2 m höherem Rhein, von Blatt zu Blatt verschieden: Dort gilt der Pegel, den es ringsum in der Flussmitte zeigt. */
const NORD = -1480;
function pegel(c, x, z) {
  if (!c.pegel) { c.pegel = new Map(); for (const n of c.nutzI.near(-15000, -6000, -8000, NORD)) if (n.bez === 'Fluss') for (const p of n.p) { if (spiegel(c, n, p) !== WATER) continue; const [x0, z0, x1, z1] = boxOf(p[0]); for (let a = Math.ceil(x0 / 40) * 40; a < x1; a += 40) for (let b = Math.ceil(z0 / 40) * 40; b < Math.min(z1, NORD); b += 40) { if (!imRing(p[0], a, b) || p[0].some((q, i) => { const o = p[0][(i || p[0].length) - 1], ex = q[0] - o[0], ez = q[1] - o[1], k = Math.max(0, Math.min(1, ((a - o[0]) * ex + (b - o[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(o[0] + ex * k - a, o[1] + ez * k - b) < 25; })) continue; const k = `${Math.floor(a / 120)}_${Math.floor(b / 120)}`; if (!c.pegel.has(k)) c.pegel.set(k, []); c.pegel.get(k).push([a, b, c.hoehe(a, b)]); } } }
  const l = [], i = Math.floor(x / 120), j = Math.floor(z / 120); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of c.pegel.get(`${i + a}_${j + b}`) ?? []) l.push([Math.hypot(q[0] - x, q[1] - z), q[2]]);
  const nah = l.filter((q) => q[0] < 150).sort((a, b) => a[0] - b[0]).slice(0, 7).map((q) => q[1]).sort((a, b) => a - b); return nah.length ? nah[nah.length >> 1] + 0.13 : null;
}
/** Sieg: ihr Spiegel liegt höher als der Rhein und fällt zur Mündung (gemessen, x in Spielmetern → Höhe); im Spiel liegt ihr Wasser wie das des Rheins. */
const SIEG = [[-11600, -0.75], [-10100, -0.55], [-9500, -0.35], [-9250, -0.1], [-8900, 0.15], [-8500, 0.45], [-8100, 1.05], [-7900, 1.3]];
const siegLinie = (x) => { for (let i = 1; i < SIEG.length; i++) if (x < SIEG[i][0]) { const [a, p] = SIEG[i - 1], [b, q] = SIEG[i]; return p + ((q - p) * Math.max(0, x - a)) / (b - a); } return SIEG.at(-1)[1]; };
const istSieg = (x, z, h) => z < -3290 && x > -11650 && h > -1.6;
/** Liegt die Stelle im Rhein oder in der Siegmündung? */
function fluss(c, x, z) { if (c.nutzI) for (const n of c.nutzI.near(x, z, x, z)) if (n.bez === 'Fluss') for (const p of n.p) if (imRing(p[0], x, z)) return spiegel(c, n, p) === WATER; return false; }
/** Spiegel des stehenden Gewässers an dieser Stelle, sonst null. */
function teich(c, x, z) { if (c.nutzI) for (const n of c.nutzI.near(x, z, x, z)) if (n.art === 'Stehendes Gewässer') for (const p of n.p) if (imRing(p[0], x, z)) return spiegel(c, n, p); return null; }
/** Teiche und Bäche über dem Rhein: eigene Wasserfläche in Höhe des Geländes. */
function water(c, cx, cz) {
  const ox = cx * SIZE, oz = cz * SIZE, clip = F.rect(0, 0, F.cm(SIZE), F.cm(SIZE)), out = [];
  for (const n of c.nutzI.near(ox, oz, ox + SIZE, oz + SIZE)) {
    if (n.art !== 'Stehendes Gewässer' && n.art !== 'Fließgewässer') continue;
    for (const p of n.p) { const y = spiegel(c, n, p); if (n.bez === 'Bach' || n.bez === 'Graben') continue; for (const g of F.groups(F.cut(F.evenOdd(p.map((r) => F.path(r, ox, oz))), clip))) out.push({ y: F.cm(y), rings: g.map((r) => r.flatMap((q) => [q.X, q.Y])) }); }
  }
  return out;
}
/** Brückendecks: Stücke, deren Mitte in der Kachel liegt. */
function deckTiles(c, cx, cz) {
  const ox = cx * SIZE, oz = cz * SIZE, out = [];
  for (const w of c.deckI.near(ox - 20, oz - 20, ox + SIZE + 20, oz + SIZE + 20)) {
    if (MODELLSTEGE.has(w.id)) continue;
    const fine = w.d, drin = (a, b) => { const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2; return x >= ox && x < ox + SIZE && z >= oz && z < oz + SIZE; }, pt = (a) => [F.cm(a[0] - ox), F.cm(a[1]), F.cm(a[2] - oz)];
    for (const f of w.fuell) if (drin(...f.pts)) out.push({ kind: 6 | (f.trag << 4), w: F.cm(f.w), pts: f.pts.flatMap(pt) });
    let cur = null, frei = 0; const flush = () => { if (cur) out.push({ kind: w.art | (frei << 4), w: F.cm(w.halb * 2), pts: gerade(cur) }); cur = null; };
    for (let i = 1; i < fine.length; i++) { const a = fine[i - 1], b = fine[i]; if (cur && frei !== w.frei[i - 1]) flush(); if (!drin(a, b)) { flush(); continue; } frei = w.frei[i - 1]; cur ??= pt(a); cur.push(...pt(b)); }
    flush();
  }
  return out;
}
/** Punkte eines Decks (cm, je drei Zahlen) weglassen, die auf einer Geraden liegen. */
function gerade(p) {
  const n = p.length / 3, out = [0]; let v = 0;
  for (let i = 2; i < n; i++) for (let k = v + 1; k < i; k++) { const [ax, ay, az, bx, by, bz, x, y, z] = [...p.slice(v * 3, v * 3 + 3), ...p.slice(i * 3, i * 3 + 3), ...p.slice(k * 3, k * 3 + 3)], l = Math.hypot(bx - ax, bz - az) || 1, f = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l); if (l > 2400 || Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l > 3 || Math.abs(ay + (by - ay) * f - y) > 3) { out.push(i - 1); v = i - 1; break; } }
  if (n > 1) out.push(n - 1); return out.flatMap((i) => p.slice(i * 3, i * 3 + 3));
}
