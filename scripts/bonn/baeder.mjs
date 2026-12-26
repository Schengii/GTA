/**
 * Freibecken aus OpenStreetMap für die Kacheln (`kacheln.mjs`) und ihre Ausstattung (`orte.mjs`): Umriss, Längsachse, Wasserspiegel und Tiefe.
 * Ein Becken ist ein Einschnitt (`Cut`, Art 0) mit dem Belag `becken`; ringsum liegt das Gelände auf Höhe des Beckenrands.
 */
import * as F from './flaechen.mjs';

/** Wassertiefe (m) nach `swimming_pool`; die Karte nennt sie nur beim Ennertbad und beim Sprungbecken des Römerbads. */
const TIEFE = { kids: 0.35, wading: 1.1, wave_pool: 1.5, plunge: 3.8 };
const drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
const flaeche = (r) => { let a = 0; r.forEach(([x, z], i) => { const [q, w] = r[(i + 1) % r.length]; a += x * w - q * z; }); return Math.abs(a / 2); };
/** Umriss um `d` Meter erweitert. */
export const weiter = (ring, d) => F.offset([F.path(ring)], d, 'miter')[0].map((q) => [q.X / 100, q.Y / 100]);

/** Öffentliche Becken im Freien ab 120 m²: { ring, achse: [[x, z], [x, z]] (Mittellinie längs), b: Breite, tief, art, bahnen }. */
export function beckenListe(D) {
  const out = [];
  for (const w of D.wege) {
    if (!w.zu || w.t.leisure !== 'swimming_pool' || w.t.access === 'private') continue; const ring = w.p.slice(0, -1); if (ring.length < 3 || flaeche(ring) < 120) continue;
    let best = null; for (let i = 0; i < ring.length; i++) { const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], l = Math.hypot(bx - ax, bz - az); if (l < 2) continue; const c = (bx - ax) / l, s = (bz - az) / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of ring) { const u = x * c + z * s, v = z * c - x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, c, s, u0, u1, v0, v1 }; }
    let { c, s, u0, u1, v0, v1 } = best; if (v1 - v0 > u1 - u0) [c, s, u0, u1, v0, v1] = [-s, c, v0, v1, -u1, -u0]; const v = (v0 + v1) / 2, P = (u) => [u * c - v * s, u * s + v * c], art = w.t.swimming_pool ?? (/Nichtschwimmer/.test(w.t.description ?? '') ? 'wading' : 'swimming'), L = u1 - u0;
    out.push({ id: w.id, ring, achse: [P(u0), P(u1)], l: L, b: v1 - v0, art, tief: TIEFE[art] ?? 1.8, bahnen: !TIEFE[art] && L > 24 && flaeche(ring) / (L * (v1 - v0)) > 0.9, voll: flaeche(ring) / (L * (v1 - v0)) });
  }
  return out;
}
/** Abstand (m) zum Umriss, innerhalb 0. */
function abstand(r, x, z) { if (drin(r, x, z)) return 0; let d = Infinity; r.forEach(([ax, az], i) => { const [bx, bz] = r[(i + 1) % r.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z)); }); return d; }
/** Höhe des Beckenrands (mittleres Gelände am Umriss) und die Angaben für den Kachelbau. */
export function becken(D, hoehe) {
  const l = beckenListe(D).map((b) => { const h = b.ring.map(([x, z]) => hoehe(x, z)).sort((p, q) => p - q); return { ...b, y: h[h.length >> 1] }; });
  for (const b of l) for (const q of l) if (q !== b && q.y !== b.y && Math.abs(q.y - b.y) < 0.6 && b.ring.some(([x, z]) => drin(weiter(q.ring, 14), x, z))) b.y = q.y = (b.y + q.y) / 2; // Nachbarbecken teilen sich die Liegefläche
  // Liegt ein Becken höher als sein Nachbar, fällt der Umgang dazwischen gleichmäßig ab
  const ebene = (x, z) => { let s = 0, g = 0; for (const b of l) { if (Math.hypot(b.ring[0][0] - x, b.ring[0][1] - z) > 90) continue; const d = Math.max(0, abstand(b.ring, x, z) - 1.2); if (d === 0) return b.y; if (d < 14) { const w = 1 / (d * d); s += b.y * w; g += w; } } return s / g; };
  // Geländer, die in der Karte genau auf der Beckenkante liegen, stehen auf dem Umgang
  for (const w of D.wege) if (w.t.barrier) for (const b of l) if (w.p.every(([x, z]) => b.ring.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.05))) { const r = weiter(b.ring, 0.7); w.p = w.p.map(([x, z]) => r.reduce((a, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? q : a))); }
  return {
    hoehen: l.map((b) => ({ y: b.y, ebene, ring: weiter(b.ring, 6.5), fest: true })), flaechen: l.map((b) => ({ id: -5000 - b.id, t: { belag: 'platten' }, r: [weiter(b.ring, 3.4)] })),
    /** Dritter Punkt in der Mitte: Der Boden trägt Bahnlinien (`buildParts.ts`). Boden so tief, dass der Spiegel (= Gelände, 10 cm unter dem Rand) `tief` Meter darüber liegt */
    cuts: l.map((b) => ({ becken: true, spiegel: b.y, ring: b.ring, line: (b.bahnen ? [b.achse[0], [(b.achse[0][0] + b.achse[1][0]) / 2, (b.achse[0][1] + b.achse[1][1]) / 2], b.achse[1]] : b.achse).map(([x, z]) => [x, b.y - b.tief, z]), belag: [{ kind: 39, ring: weiter(b.ring, 1) }] })),
    imBecken: (x, z) => l.some((b) => Math.hypot(b.ring[0][0] - x, b.ring[0][1] - z) < 120 && drin(weiter(b.ring, 2.4), x, z)),
  };
}
