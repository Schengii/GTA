/** Verkehrsinseln an Überwegen, die die Karte nur als Angabe am Überweg führt (`crossing:island`): zwei Köpfe in Fahrbahnmitte, davor je Richtung „Rechts vorbei“ über einer Leitbake. */
import { RANK, isBridge, isTunnel } from './strassen.mjs';

/** `auf`: Punkt → { w, i } wie in `prepare`; Ergebnis: Flächen wie `traffic_island` und Schilder wie in `zeichen.mjs`. */
export function verkehrsinseln(D, auf, pk) {
  const da = [...D.wege.filter((w) => w.t['area:highway'] === 'traffic_island').map((w) => w.p), ...D.flaechen.filter((f) => f.t['area:highway'] === 'traffic_island').map((f) => f.aussen[0])], flaechen = [], schilder = [];
  for (const p of D.punkte) {
    if (p.t['crossing:island'] !== 'yes' && !/island/.test(p.t.traffic_calming ?? '')) continue; const o = auf.get(pk([p.x, p.z])); if (!o) continue; const { w, i } = o, k = RANK[w.t.highway];
    if (k < 2 || k > 5 || w.t.oneway === 'yes' || w.w < 7 || isBridge(w.t) || isTunnel(w.t)) continue; if (da.some((r) => r.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 9))) continue;
    const a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(w.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, h = w.w < 8 ? 0.6 : w.w < 9.5 ? 0.8 : 1;
    for (const s of [1, -1]) { // Kopf hinter dem Überweg in Richtung s, außen rund
      const at = (u, v) => [p.x + dx * u * s - dz * v, p.z + dz * u * s + dx * v], r = [at(1.9, -h), at(4.4, -h), at(4.9, -h * 0.7), at(5.15, 0), at(4.9, h * 0.7), at(4.4, h), at(1.9, h)]; flaechen.push({ id: p.x * 1000 + s, t: { 'area:highway': 'traffic_island' }, r: [r] });
      const [x, z] = at(4.55, 0); schilder.push({ x, z, dx: -dx * s, dz: -dz * s, t: 'keepright|bake:r', insel: true });
    }
  }
  return { flaechen, schilder };
}
