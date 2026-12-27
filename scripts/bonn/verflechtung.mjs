/**
 * Fahrbahnlinien, wo sich Autobahn und Ausfahrt überdecken: Die Karte führt beide als eigene Wege, die sich auf den ersten Metern dieselbe Fahrbahn teilen. Jeder
 * brächte seine Randlinien mit, die sich dann kreuzen. Die wichtigere Straße behält ihre Linien (die Randlinie wird dort zum breiten, unterbrochenen Strich), die
 * andere verliert, was auf der Fahrbahn der wichtigeren liegt.
 */
import * as F from './flaechen.mjs';
import { RANK, isTunnel } from './strassen.mjs';

/** Rang für den Vortritt: Klasse, dann Fahrstreifen, dann die Nummer (fest). */
const vor = (a, b) => (RANK[a.t.highway] - RANK[b.t.highway] || /_link/.test(a.t.highway) - /_link/.test(b.t.highway) || (parseFloat(b.t.lanes) || 2) - (parseFloat(a.t.lanes) || 2) || a.id - b.id) < 0;
/** Laufen beide Wege irgendwo dicht beieinander in dieselbe Richtung (unter 35°)? */
function begleitet(a, b) {
  const r = (a.w + b.w) / 2;
  for (let i = 1; i < a.p.length; i++) for (let j = 1; j < b.p.length; j++) {
    const [ax, az] = a.p[i - 1], [bx, bz] = a.p[i], [cx, cz] = b.p[j - 1], [dx, dz] = b.p[j], ux = bx - ax, uz = bz - az, vx = dx - cx, vz = dz - cz, k = (Math.hypot(ux, uz) || 1) * (Math.hypot(vx, vz) || 1);
    if (Math.abs(ux * vx + uz * vz) / k < 0.82) continue;
    const nah = (x, z, px, pz, qx, qz) => { const l = qx * qx + qz * qz || 1, t = Math.max(0, Math.min(1, ((x - px) * qx + (z - pz) * qz) / l)); return Math.hypot(px + qx * t - x, pz + qz * t - z) < r; };
    if (nah(ax, az, cx, cz, vx, vz) || nah(bx, bz, cx, cz, vx, vz) || nah(cx, cz, ax, az, ux, uz) || nah(dx, dz, ax, az, ux, uz)) return true;
  }
  return false;
}

/** Liefert eine Funktion, die die Linien eines Wegs der Klassen 0 und 1 gegen die Fahrbahnen seiner Begleiter schneidet. */
export function verflechter(strassen) {
  const l = strassen.filter((w) => RANK[w.t.highway] <= 1 && !isTunnel(w.t)).map((w) => { const x = w.p.map((q) => q[0]), z = w.p.map((q) => q[1]), r = w.w / 2; return { w, b: [Math.min(...x) - r, Math.min(...z) - r, Math.max(...x) + r, Math.max(...z) + r] }; });
  const flaeche = (w) => F.offset([F.path(w.p)], w.w / 2 - 0.05, 'round', 'butt'), meter = (q) => q.map((v) => [v.X / 100, v.Y / 100]), lang = (q) => { let s = 0; for (let i = 1; i < q.length; i++) s += Math.hypot(q[i].X - q[i - 1].X, q[i].Y - q[i - 1].Y); return s; };
  return (w, linien) => {
    const b = l.find((q) => q.w === w)?.b; if (!b) return linien;
    const nachbarn = l.filter((q) => q.w !== w && q.b[0] < b[2] && q.b[2] > b[0] && q.b[1] < b[3] && q.b[3] > b[1] && (q.w.t.layer ?? '0') === (w.t.layer ?? '0') && begleitet(w, q.w)).map((q) => q.w); if (!nachbarn.length) return linien;
    const ueber = F.union(nachbarn.filter((v) => vor(v, w)).flatMap(flaeche)), unter = F.union(nachbarn.filter((v) => vor(w, v)).flatMap(flaeche));
    return linien.flatMap((m) => {
      const rest = F.minusLines([F.path(m.p)], ueber), stueck = (a, was) => a.filter((q) => q.length > 1 && lang(q) > 100).map((q) => ({ ...m, ...was, p: meter(q) }));
      return m.b ? stueck(rest) : [...stueck(F.minusLines(rest, unter)), ...stueck(F.cutLines(rest, unter), { a: 30, b: 300 })];
    });
  };
}
