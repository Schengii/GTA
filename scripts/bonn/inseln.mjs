/** Verkehrsinseln an Überwegen, die die Karte nur als Angabe am Überweg führt (`crossing:island`): zwei Köpfe in Fahrbahnmitte, davor je Richtung „Rechts vorbei“ über einer Leitbake. */
import { randspuren } from './hausabstand.mjs';
import { RANK, isBridge, isTunnel, parkWidth } from './strassen.mjs';

/** Trennlinie der Richtungen neben der Wegachse (m nach rechts in Wegrichtung) und Breite eines Fahrstreifens, wie `laneOffsets` in `trafficNet.ts`. */
function trennung(w) { const n = Math.max(2, Math.round(parseFloat(w.t.lanes) || 0)), [l, r] = w.w > 5 ? parkWidth(w.t) : [0, 0], breit = Math.min(3.5, (w.w - l - r) / n); return { v0: (l - r) / 2 + (Math.floor(n / 2) - n / 2) * breit, breit }; }

/** Punkt und Richtung `u` Meter hinter dem Wegpunkt `i`, `s` = 1 in Wegrichtung, -1 dagegen; hinter dem Wegende geradeaus weiter. */
function entlang(p, i, s, u) {
  for (let k = i; ; k += s) { const a = p[k], b = p[k + s], l = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0; if (b && p[k + 2 * s] && u > l) { u -= l; continue; } const [c, d] = b ? [a, b] : [p[k - s], a], n = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, dx = (d[0] - c[0]) / n, dz = (d[1] - c[1]) / n; return [a[0] + dx * u, a[1] + dz * u, dx * s, dz * s]; }
}

/** `auf`: Punkt → { w, i } wie in `prepare`; Ergebnis: Flächen wie `traffic_island` und Schilder wie in `zeichen.mjs`. */
export function verkehrsinseln(D, auf, pk, strassen) {
  /** Fährt hier ein Wagen? Hinter dem Wegende kann die Straße schmaler werden oder abbiegen. */
  const spur = (x, z) => strassen.some((w) => { if (RANK[w.t.highway] > 6 || isBridge(w.t) || isTunnel(w.t)) return false; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], ex = w.p[i][0] - ax, ez = w.p[i][1] - az, l = Math.hypot(ex, ez) || 1, u = ((x - ax) * ex + (z - az) * ez) / l; if (u < -1 || u > l + 1) continue; const v = ((z - az) * ex - (x - ax) * ez) / l; if (Math.abs(v) > 15) continue; const o = randspuren(w); for (let k = 0; k < o.n; k++) if (Math.abs(o.links + (o.n > 1 ? ((o.rechts - o.links) * k) / (o.n - 1) : 0) - v) < 1.12) return true; } return false; });
  const da = [...D.wege.filter((w) => w.t['area:highway'] === 'traffic_island').map((w) => w.p), ...D.flaechen.filter((f) => f.t['area:highway'] === 'traffic_island').map((f) => f.aussen[0])], flaechen = [], schilder = [];
  for (const p of D.punkte) {
    if (p.t['crossing:island'] !== 'yes' && !/island/.test(p.t.traffic_calming ?? '')) continue; const o = auf.get(pk([p.x, p.z])); if (!o) continue; const { w, i } = o, k = RANK[w.t.highway];
    if (k < 2 || k > 5 || w.t.oneway === 'yes' || w.w < 7 || isBridge(w.t) || isTunnel(w.t)) continue; if (da.some((r) => r.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 9))) continue;
    const { v0, breit } = trennung(w), h = Math.min(w.w < 8 ? 0.6 : w.w < 9.5 ? 0.8 : 1, breit / 2 - 0.72); if (h < 0.4) continue; // zwischen parkenden Autos käme niemand vorbei
    for (const s of [1, -1]) { if (spur(...entlang(w.p, i, s, 4.55).slice(0, 2).map((q, k) => { const [, , dx, dz] = entlang(w.p, i, s, 4.55); return q + (k ? dx : -dz) * v0 * 1; }))) continue; // Kopf hinter dem Überweg in Richtung s, außen rund
      const at = (u, v) => { const [x, z, dx, dz] = entlang(w.p, i, s, u); return [x - dz * (v + v0), z + dx * (v + v0)]; }, r = [at(1.9, -h), at(4.4, -h), at(4.9, -h * 0.7), at(5.15, 0), at(4.9, h * 0.7), at(4.4, h), at(1.9, h)]; flaechen.push({ id: p.x * 1000 + s, t: { 'area:highway': 'traffic_island' }, r: [r] });
      const [x, z] = at(4.55, 0), [, , dx, dz] = entlang(w.p, i, s, 4.55); schilder.push({ x, z, dx: -dx * s, dz: -dz * s, t: 'keepright|bake:r', insel: true });
    }
  }
  return { flaechen, schilder };
}
