/**
 * Liniennetz der Straßen- und Stadtbahn aus OpenStreetMap (Routen je Richtung mit ihren Haltestellen) als `public/bonn/bahn.bin`: Verlauf mit Höhe der
 * Schiene, Tunnel, Brücken, Halte samt Bahnsteigseite. Läuft am Ende von `kacheln.mjs` mit, weil Brückenhöhen und Tunnel dort gemessen werden.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { istKachel } from '../../src/bonn/gebiet.ts';
import { Writer } from '../../src/bonn/format.ts';
import { readPbf } from './osm.mjs';
import { isBridge, isTunnel } from './strassen.mjs';

const hyp = Math.hypot, SIZE = 248;
/** Linien, die durch Bonn fahren. */
const LINIEN = /^(16|18|61|62|63|65|66|67|68)$/;
/** Tiefe der Tunnel unter dem Gelände und steilste Rampe hinter den Portalen (wie in `tunnel.mjs`). */
const TIEFE = 8.5, GEFAELLE = 0.04;

/** Routen aus dem Kartenauszug, einmal gelesen und als `linien.v8` im Datenordner abgelegt: Wege mit Richtung und Haltepunkte. */
function routen(dir) {
  const datei = path.join(dir, 'linien.v8'); if (fs.existsSync(datei)) return v8.deserialize(fs.readFileSync(datei));
  const rel = [], wege = new Map(), namen = new Map(), pbf = path.join(dir, 'bonn.osm.pbf'), nichts = () => {};
  readPbf(pbf, { node: nichts, way: nichts, relation(id, m, t) { if (t.type === 'route' && /^(tram|light_rail)$/.test(t.route ?? '') && LINIEN.test(t.ref ?? '')) rel.push({ t, m }); } });
  const brauch = new Set(rel.flatMap((r) => r.m.filter((m) => m.type === 'way').map((m) => m.ref))), halt = new Set(rel.flatMap((r) => r.m.filter((m) => m.type === 'node').map((m) => m.ref)));
  readPbf(pbf, { node(id, lat, lon, t) { if (halt.has(id)) namen.set(id, t?.name ?? ''); }, way(id, refs) { if (brauch.has(id)) wege.set(id, refs); }, relation: nichts });
  const out = rel.map((r) => {
    const l = r.m.filter((m) => m.type === 'way' && !/plat/.test(m.role)).map((m) => ({ id: m.ref, r: wege.get(m.ref) })).filter((w) => w.r); let last = null;
    const w = l.map(({ id, r: q }, i) => { const n = l[i + 1]?.r, um = last !== null ? q.at(-1) === last : !!n && (q[0] === n[0] || q[0] === n.at(-1)); last = um ? q[0] : q.at(-1); return { id, um }; });
    return { linie: r.t.ref, von: r.t.from ?? '', nach: r.t.to ?? '', farbe: parseInt((r.t.colour ?? '#c8202c').slice(1), 16), wege: w, halte: r.m.filter((m) => m.type === 'node' && /stop/.test(m.role)).map((m) => ({ id: m.ref, name: namen.get(m.ref) ?? '' })) };
  });
  fs.writeFileSync(datei, v8.serialize(out)); return out;
}
/** Name ohne „Bonn“ davor, wie er auf den Zielanzeigen steht. */
const kurz = (s) => s.replace(/^Bonn[- ]/, '').replace(/\s*\(.*\)$/, '');

/** Baut die Datei. `H`: Geländehöhe, `deckWege`: Brücken mit gemessenen Punkten `d`, `D`: Wege und Punkte der Karte. */
export function bahnlinien(dir, D, H, deckWege) {
  const wege = new Map(D.wege.map((w) => [w.id, w])), decks = new Map(deckWege.map((w) => [w.id, w])), knoten = new Map(), drin = (p) => istKachel(Math.floor(p[0] / SIZE), Math.floor(p[1] / SIZE));
  for (const w of D.wege) if (w.t.railway) w.kn?.forEach((k, i) => knoten.set(k, w.p[i] ?? w.p.at(-1)));
  const steige = [...D.wege.filter((w) => w.p.length > 1).map((w) => ({ t: w.t, r: w.p })), ...D.flaechen.map((f) => ({ t: f.t, r: f.aussen[0] }))].filter((f) => f.t.railway === 'platform' || (f.t.public_transport === 'platform' && !f.t.bus));
  const kurse = [];
  for (const r of routen(dir)) {
    // Verlauf aus den Wegen der Karte (Brückengleise liegen dort schon an ihrem gemessenen Platz)
    const p = []; for (const { id, um } of r.wege) {
      const w = wege.get(id); if (!w) { p.push(null); continue; } const d = decks.get(id)?.d, art = (isTunnel(w.t) ? 1 : 0) | (isBridge(w.t) && d ? 2 : 0) | (w.t.embedded === 'yes' || w.t.railway === 'tram' ? 4 : 0), q = um ? w.p.slice().reverse() : w.p;
      const hoch = (x, z) => { let b = Infinity, y = 0; for (let i = 1; i < d.length; i++) { const [ax, ay, az] = d[i - 1], ex = d[i][0] - ax, ez = d[i][2] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), e = hyp(ax + ex * u - x, az + ez * u - z); if (e < b) { b = e; y = ay + (d[i][1] - ay) * u; } } return y; };
      for (let i = 0; i < q.length; i++) { // alle 20 m ein Punkt
        const a = q[i - 1], [x, z] = q[i], n = a ? Math.max(1, Math.ceil(hyp(x - a[0], z - a[1]) / 20)) : 1; for (let k = a ? 1 : n; k <= n; k++) { const X = a ? a[0] + ((x - a[0]) * k) / n : x, Z = a ? a[1] + ((z - a[1]) * k) / n : z, v = p.at(-1); if (v && hyp(v.x - X, v.z - Z) < 0.3) { v.art |= art & 2; continue; } p.push({ x: X, z: Z, art, y: art & 2 ? hoch(X, Z) : H(X, Z) }); }
      }
    }
    // längstes zusammenhängendes Stück in Bonn
    let best = [], on = []; for (const q of [...p, null]) { if (q && drin([q.x, q.z]) && (!on.length || hyp(q.x - on.at(-1).x, q.z - on.at(-1).z) < 60)) { on.push(q); continue; } if (on.length > best.length) best = on; on = q && drin([q.x, q.z]) ? [q] : []; } if (best.length < 20) continue; const s = [0]; for (let i = 1; i < best.length; i++) s.push(s[i - 1] + hyp(best[i].x - best[i - 1].x, best[i].z - best[i - 1].z));
    // Tunnel: hinter dem Portal mit 4 % hinab, dann in gleichbleibender Tiefe unter dem Gelände
    for (let i = 0; i < best.length; ) {
      if (!(best[i].art & 1)) { i++; continue; } let j = i; while (best[j + 1]?.art & 1) j++; const a = best[i - 1], b = best[j + 1], L = s[j] - s[i];
      if (L < 60 && a && b) { for (let k = i; k <= j; k++) best[k].y = a.y + ((b.y - a.y) * (s[k] - s[i - 1])) / (s[j + 1] - s[i - 1]); i = j + 1; continue; }
      const tief = best.slice(i, j + 1).map((q) => q.y - TIEFE), weich = tief.map((_, k) => { const l = tief.slice(Math.max(0, k - 6), k + 7); return l.reduce((c, v) => c + v, 0) / l.length; });
      for (let k = i; k <= j; k++) best[k].y = Math.max(weich[k - i], a ? a.y - GEFAELLE * (s[k] - s[i - 1]) : -99, b ? b.y - GEFAELLE * (s[j + 1] - s[k]) : -99); i = j + 1;
    }
    // Halte: nächste Stelle des Verlaufs hinter dem vorigen Halt, Seite des nächstgelegenen Bahnsteigs
    const halte = []; let ab = 0;
    for (const h of r.halte) {
      const o = knoten.get(h.id); if (!o || !drin(o)) continue; let d = Infinity, at = 0, vx = 0, vz = 0; for (let i = 1; i < best.length; i++) { if (s[i] < ab) continue; const a = best[i - 1], b = best[i], ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((o[0] - a.x) * ex + (o[1] - a.z) * ez) / (ex * ex + ez * ez || 1))), e = hyp(a.x + ex * u - o[0], a.z + ez * u - o[1]); if (e < d - 0.01) { d = e; at = s[i - 1] + (s[i] - s[i - 1]) * u; vx = ex; vz = ez; } } if (d > 12) continue;
      let sd = Infinity, seite = 1; const l = hyp(vx, vz) || 1; for (const f of steige) for (let i = 1; i < f.r.length; i++) { const [ax, az] = f.r[i - 1], ex = f.r[i][0] - ax, ez = f.r[i][1] - az, u = Math.max(0, Math.min(1, ((o[0] - ax) * ex + (o[1] - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + ex * u - o[0], qz = az + ez * u - o[1], e = hyp(qx, qz); if (e < sd && e > 0.8 && e < 7) { sd = e; seite = (-vz / l) * qx + (vx / l) * qz > 0 ? 1 : 0; } } // 1 rechts, 0 links in Fahrtrichtung
      halte.push({ s: at, name: kurz(h.name), seite }); ab = at + 30;
    }
    kurse.push({ linie: r.linie, nach: kurz(r.nach), von: kurz(r.von), farbe: r.farbe, p: best, halte });
  }
  kurse.sort((a, b) => a.linie - b.linie || (a.von < b.von ? -1 : 1));
  const w = new Writer(); w.u8(1); w.u(kurse.length);
  for (const k of kurse) { w.text(k.linie); w.text(k.von); w.text(k.nach); w.u(k.farbe); w.ring(k.p.flatMap((q) => [q.x * 100, q.y * 100, q.z * 100]), 3); for (let i = 0; i < k.p.length; ) { let j = i; while (k.p[j + 1]?.art === k.p[i].art) j++; w.u8(k.p[i].art); w.u(j - i + 1); i = j + 1; } w.u(k.halte.length); for (const h of k.halte) { w.u(h.s * 10); w.u8(h.seite); w.text(h.name); } }
  return { bytes: w.done(), info: kurse.map((k) => `${k.linie} ${k.von}–${k.nach} (${k.halte.length} Halte)`).join(', ') };
}
