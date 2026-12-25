/**
 * Fahrbahnzeichen aus den Angaben der Karte: Abbiegepfeile je Fahrstreifen (`turn:lanes`), Radfahrstreifen und Schutzstreifen mit Sinnbild, Busspuren,
 * Zickzack vor Haltestellen. Ergebnis: { zeichen: [{ x, z, dx, dz, n }], linien: [Markierungen wie in `prepare`] }.
 */
import { LineKind as L } from '../../src/bonn/format.ts';
import { bodenNummer } from '../../src/bonn/bodenzeichen.ts';
import { along, length, part, shift } from './dinge.mjs';
import { RANK, isBridge, isTunnel } from './strassen.mjs';

const pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
/** Pfeilform zu einem Eintrag wie `through;right`. */
export function pfeilArt(t) {
  const a = new Set(t.split(';')), h = (k) => a.has(k); const s = h('through') ? 's' : '', l = h('left') || h('sharp_left') ? 'l' : '', r = h('right') || h('sharp_right') ? 'r' : '', art = s + l + r; if (art) return bodenNummer(art) >= 0 ? art : '';
  if (h('slight_left')) return 'h'; if (h('slight_right')) return 'v'; return '';
}
/** Fahrstreifen einer Straße: Zahl, Breite, linker Rand und Zahl der Gegenstreifen (wie die Leitlinien in `kacheln.mjs`). */
export function streifen(w) {
  const k = RANK[w.t.highway], one = w.t.oneway === 'yes', n = Math.max(1, Math.round(parseFloat(w.t.lanes) || (k === 0 ? 2 : one ? 1 : w.w > 5.6 ? 2 : 1))), step = k <= 1 ? 3.6 : Math.min(3.5, w.w / n);
  return { n, step, x0: k <= 1 ? -(w.w / 2 - (k === 0 ? 0.6 : 0.3)) : -(n * step) / 2, back: one ? 0 : Math.floor(n / 2), one };
}
export function bodenzeichen({ strassen, verkehr, quer, kreuz }) {
  const zeichen = [], linien = [], feld = new Map(), key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  const frei = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of feld.get(`${Math.floor(x / 10) + i},${Math.floor(z / 10) + j}`) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < r) return false; return true; };
  const zebra = new Map(); for (const q of quer) { const k = key(q.x, q.z); if (!zebra.has(k)) zebra.set(k, []); zebra.get(k).push(q); }
  const amUeberweg = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of zebra.get(`${Math.floor(x / 10) + i},${Math.floor(z / 10) + j}`) ?? []) if (Math.hypot(q.x - x, q.z - z) < r) return true; return false; };
  const setze = (w, s, dir, quer0, name, r = 3) => { const [x, z, ux, uz] = along(w.p, s), a = x - uz * quer0, b = z + ux * quer0; if (!frei(a, b, r) || amUeberweg(x, z, 5)) return false; zeichen.push({ x: a, z: b, dx: ux * dir, dz: uz * dir, n: bodenNummer(name) }); const k = key(a, b); if (!feld.has(k)) feld.set(k, []); feld.get(k).push([a, b]); return true; };
  /** Stücke einer Linie zwischen Kreuzungen. */
  const stuecke = (w, rand) => { const T = length(w.p), g = []; let s = 0; w.p.forEach((p, i) => { if (i) s += Math.hypot(p[0] - w.p[i - 1][0], p[1] - w.p[i - 1][1]); const l = kreuz(p); if (!l) return; const o = l.filter((q) => q.w !== w && q.w.t.name !== w.t.name && RANK[q.w.t.highway] < 7); if (o.length) { const r = Math.max(...o.map((q) => q.w.w)) / 2 + rand; g.push([s - r, s + r]); } }); const out = []; let at = 0; for (const [a, b] of [...g.sort((p, q) => p[0] - q[0]), [T, T]]) { if (a - at > 3) out.push([at, a]); at = Math.max(at, b); } return out; };

  for (const w of strassen) {
    if (isTunnel(w.t) || w.rest || RANK[w.t.highway] > 5 || w.t.junction === 'roundabout') continue; const T = length(w.p), { n, step, x0, back, one } = streifen(w);
    // Pfeile: drei hintereinander vor der Kreuzung, zu der die Fahrstreifen führen
    for (const [tag, dir] of one ? [[w.t['turn:lanes'] ?? w.t['turn:lanes:forward'] ?? w.t.turn, 1]] : [[w.t['turn:lanes:forward'], 1], [w.t['turn:lanes:backward'], -1]]) {
      if (!tag || T < 9) continue; const l = tag.split('|'), hin = dir > 0 ? n - back : back; if (l.length !== hin && !(l.length === n && one)) continue;
      l.forEach((t, j) => { const art = pfeilArt(t); if (!art) return; const i = dir > 0 ? back + j : back - 1 - j, q = x0 + (i + 0.5) * step; for (const d of [8, 27, 48]) { if (d > T - 3) break; setze(w, dir > 0 ? T - d : d, dir, q, art, 2.4); } });
    }
    // Busspuren
    const bus = (w.t['bus:lanes'] ?? w.t['psv:lanes'] ?? w.t['bus:lanes:forward'] ?? w.t['lanes:psv:forward'] ?? '').split('|'); if (bus.length > 1 && bus.length === n - back) bus.forEach((t, j) => { if (t !== 'designated') return; for (let s = 14; s < T - 6; s += 38) setze(w, s, 1, x0 + (back + j + 0.5) * step, 'BUS', 3); });
    if (isBridge(w.t) && RANK[w.t.highway] < 2) continue;
    // Radstreifen am rechten Rand: durchgezogene Linie (Radfahrstreifen) oder kurze Striche (Schutzstreifen)
    for (const [seite, dir] of [['right', 1], ['left', -1]]) {
      const v = w.t[`cycleway:${seite}`] ?? w.t['cycleway:both'] ?? w.t.cycleway; if (v !== 'lane') continue; if (one && dir < 0 && !/lane/.test(w.t['cycleway:left'] ?? '')) continue;
      const art = w.t[`cycleway:${seite}:lane`] ?? w.t['cycleway:both:lane'] ?? w.t['cycleway:lane'] ?? 'advisory', breit = art === 'exclusive' ? 1.85 : 1.5, e = w.w / 2 - breit; if (e < 2) continue; const gegen = one && dir < 0, lauf = gegen && w.t['oneway:bicycle'] === 'no' ? -1 : dir;
      for (const [a, b] of stuecke(w, 2)) { if (b - a < 5) continue; linien.push({ kind: L.weiss, a: art === 'exclusive' ? 25 : 12, b: art === 'exclusive' ? 0 : 100, p: part(shift(w.p, e * dir), a, b) }); for (let s = lauf > 0 ? a + 5 : b - 5, i = 0; s > a + 2 && s < b - 2 && i < 40; i++, s += lauf * 55) setze(w, s, lauf, dir * (e + breit / 2), 'rad', 4); }
    }
    if (w.t.bicycle_road === 'yes') for (const [a, b] of stuecke(w, 4)) for (const dir of [1, -1]) setze(w, dir > 0 ? a + 3 : b - 3, dir, 0.9 * dir, 'rad', 3);
  }
  // Zickzack: an Bushaltestellen in Straßen, an deren Rand sonst geparkt würde
  for (const h of verkehr.halte) {
    if (!h.linien.some((l) => l[2] === 'bus')) continue; let b = null, d = 7; for (const w of h.nah ?? []) { let s0 = 0; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], dx = w.p[i][0] - ax, dz = w.p[i][1] - az, l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((h.x - ax) * dx + (h.z - az) * dz) / (l * l))), qx = h.x - ax - dx * t, qz = h.z - az - dz * t, e = Math.hypot(qx, qz) - w.w / 2; if (Math.abs(e) < d) { d = Math.abs(e); b = [w, s0 + t * l, -qx * dz + qz * dx > 0 ? 1 : -1]; } s0 += l; } }
    if (!b) continue; const [w, s, seite] = b, T = length(w.p); if (RANK[w.t.highway] < 4 || w.w < 5.5 || s < 9 || s > T - 9 || w.t.busway) continue; setze(w, s, seite, seite * (w.w / 2 - 0.95), 'zickzack', 8);
  }
  return { zeichen, linien };
}
export { pk };
