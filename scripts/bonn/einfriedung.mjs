/**
 * Einfriedungen für `orte.mjs`: Zaun, Mauer oder Hecke um Friedhöfe und Spielplätze. Aus der Luft sieht man sie nicht und OpenStreetMap kennt nur wenige; was die
 * Kachel an einer Stelle schon hat (Karte, Nachbargarten), bleibt und wird nicht verdoppelt. Wo ein Weg hineinführt oder ein Tor steht, ist eine Lücke; liegt ein Weg
 * auf der Grenze, rückt der Zaun nach innen.
 */
import { LOW, Ground as G } from '../../src/bonn/format.ts';

const SCHRITT = 0.75, RUECKEN = [0.15, 0.7, 1.3, 1.9, 2.6], WEG = new Set([...LOW, G.gehasphalt, G.platten, G.pflaster, G.kleinpflaster, G.kopfstein, G.bogen, G.klinker, G.rotplatten, G.grauplatten, G.radpflaster, G.kies]);
/** Zaunarten der Kachel (`b`, siehe `LineKind` in `format.ts`). */
export const ZAUN = { stab: 1, maschen: 2, matte: 3 }, MAUER = { klinker: 1, bruchstein: 2 };

export function einfriedung({ D, LineKind, um, belag, linie, strecke, drin, drinFlach, zahl }) {
  const wege = D.wege.filter((w) => w.t.highway && !w.t.tunnel && !w.t.bridge).map((w) => ({ w, b: [Math.min(...w.p.map((p) => p[0])), Math.min(...w.p.map((p) => p[1])), Math.max(...w.p.map((p) => p[0])), Math.max(...w.p.map((p) => p[1]))] }));
  const kasten = (r, m) => [Math.min(...r.map((p) => p[0])) - m, Math.min(...r.map((p) => p[1])) - m, Math.max(...r.map((p) => p[0])) + m, Math.max(...r.map((p) => p[1])) + m];
  const breite = (t) => parseFloat(t.width) || (/service|track|living_street|pedestrian/.test(t.highway) ? 3.2 : /residential|unclassified|tertiary/.test(t.highway) ? 6 : 2);
  /** Stellen, an denen ein Weg den Umriss kreuzt: [x, z, halbe Breite, Art]. */
  function kreuzungen(r) {
    const k = kasten(r, 1), out = [];
    for (const { w, b } of wege) { if (b[0] > k[2] || b[2] < k[0] || b[1] > k[3] || b[3] < k[1]) continue; for (let i = 1; i < w.p.length; i++) { const [a, c] = [w.p[i - 1], w.p[i]], ux = c[0] - a[0], uz = c[1] - a[1]; r.forEach((p, n) => { const q = r[(n + 1) % r.length], vx = q[0] - p[0], vz = q[1] - p[1], d = ux * vz - uz * vx; if (Math.abs(d) < 1e-6) return; const s = ((p[0] - a[0]) * vz - (p[1] - a[1]) * vx) / d, t = ((p[0] - a[0]) * uz - (p[1] - a[1]) * ux) / d; if (s >= 0 && s <= 1 && t >= 0 && t < 1) out.push([a[0] + ux * s, a[1] + uz * s, breite(w.t) / 2, w.t.highway]); }); } }
    return out;
  }
  /** Zieht die Einfriedung `art` ({ kind, hoch (m), b }) um den Ring; `luecken`: [x, z, Halbmesser]. Gibt den Anteil des Umrisses zurück, an dem danach etwas steht (auch schon Vorhandenes). */
  function ziehe(r, art, luecken) {
    const k = kasten(r, 4), mx = (k[0] + k[2]) / 2, mz = (k[1] + k[3]) / 2, kacheln = um(mx, mz, Math.max(k[2] - k[0], k[3] - k[1]) / 2 + 4), nah = (q) => Math.min(q[0], q[2]) < k[2] && Math.max(q[0], q[2]) > k[0] && Math.min(q[1], q[3]) < k[3] && Math.max(q[1], q[3]) > k[1], kanten = kacheln.flatMap((t) => t.kanten.filter(nah)), haus = kacheln.flatMap((t) => t.haus).filter((h) => h.ring.some((v, i) => i % 2 === 0 && v > k[0] && v < k[2] && h.ring[i + 1] > k[1] && h.ring[i + 1] < k[3])), nass = kacheln.flatMap((t) => [...t.wasser, ...t.schnitt]);
    const schon = (x, z) => kanten.some((q) => q[5] === 'zaun' && strecke(q[0], q[1], q[2], q[3], x, z) < 1.5 + q[4]);
    const geht = (x, z) => !WEG.has(belag(x, z)) && belag(x, z) !== -1 && !luecken.some(([a, b, q]) => Math.hypot(a - x, b - z) < q) && !kanten.some((q) => q[5] !== 'zaun' && strecke(q[0], q[1], q[2], q[3], x, z) < 0.35 + q[4]) && !haus.some((h) => drinFlach([h.ring], x, z)) && !nass.some((w) => drinFlach(w, x, z));
    const l = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) return; let nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len; if (!drin(r, (a[0] + b[0]) / 2 + nx * 0.2, (a[1] + b[1]) / 2 + nz * 0.2)) { nx = -nx; nz = -nz; } const n = Math.max(1, Math.round(len / SCHRITT)); for (let j = 0; j < n; j++) { const s = (j + 0.5) / n; l.push({ x: a[0] + (b[0] - a[0]) * s, z: a[1] + (b[1] - a[1]) * s, nx, nz }); } });
    for (const p of l) { p.o = -1; if (schon(p.x, p.z)) { p.da = true; continue; } for (const o of RUECKEN) if (geht(p.x + p.nx * o, p.z + p.nz * o)) { p.o = o; break; } }
    const n = l.length, start = l.findIndex((p, i) => p.o < 0 && l[(i + 1) % n].o >= 0), zug = []; let cur = [];
    for (let i = 1; i <= n; i++) { const p = l[(Math.max(start, -1) + i + n) % n], q = l[(Math.max(start, -1) + i + 1 + n) % n]; if (p.o < 0) { if (cur.length) zug.push(cur); cur = []; continue; } // einzelne Ausreißer beim Einrücken glätten
      if (cur.length && q.o >= 0 && p.o < q.o && geht(p.x + p.nx * q.o, p.z + p.nz * q.o) && cur.at(-1)[2] >= p.o) p.o = Math.max(p.o, Math.min(q.o, cur.at(-1)[2])); const u = [p.x + p.nx * p.o, p.z + p.nz * p.o, p.o]; if (cur.length && Math.hypot(u[0] - cur.at(-1)[0], u[1] - cur.at(-1)[1]) > 3.2) { zug.push(cur); cur = []; } cur.push(u); }
    if (cur.length) { if (start < 0 && n > 3 && Math.hypot(cur[0][0] - cur.at(-1)[0], cur[0][1] - cur.at(-1)[1]) < 3) cur.push(cur[0]); zug.push(cur); }
    let summe = 0; for (const z of zug) { const p = gerade(z.map(([x, y]) => [x, y])); let m = 0; for (let i = 1; i < p.length; i++) m += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (m < 1.8) continue; summe += m; linie(p, art.hoch, art.kind, art.b); for (let i = 1; i < p.length; i++) for (const t of kacheln) t.kanten.push([...p[i - 1], ...p[i], 0.08, 'zaun']); }
    zahl['Einfriedung m'] = Math.round((zahl['Einfriedung m'] ?? 0) + summe); return l.filter((p) => p.o >= 0 || p.da).length / n;
  }
  return { kreuzungen, ziehe, art: { matte: (h) => ({ kind: LineKind.zaun, hoch: h, b: ZAUN.matte }), stab: (h) => ({ kind: LineKind.zaun, hoch: h, b: ZAUN.stab }), maschen: (h) => ({ kind: LineKind.zaun, hoch: h, b: ZAUN.maschen }), hecke: (h) => ({ kind: LineKind.hecke, hoch: h, b: 80 }), mauer: (h, b) => ({ kind: LineKind.mauer, hoch: h, b }) } };
}
/** Lässt Zwischenpunkte weg, die weniger als 12 cm abweichen. */
function gerade(p, d = 0.12) { if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let w = 0, m = d; for (let i = 1; i < p.length - 1; i++) { const q = l < 0.1 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((p[i][0] - a[0]) * (b[1] - a[1]) - (p[i][1] - a[1]) * (b[0] - a[0])) / l; if (q > m) { m = q; w = i; } } return w ? [...gerade(p.slice(0, w + 1), d).slice(0, -1), ...gerade(p.slice(w), d)] : [a, b]; }
