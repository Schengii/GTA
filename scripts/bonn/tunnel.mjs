/**
 * Unterführungen: Tröge, Portale und Decke aus dem Geländemodell (1 m). Das Höhenraster der Kacheln (3,9 m) kann senkrechte Wände nicht abbilden, deshalb
 * wird jeder Trog zu einem Einschnitt (`Cut`) mit gemessenem Umriss und jede Überdeckung zu einem zweiten Boden unter dem Gelände. Achse ist der Weg der
 * Karte samt seiner Fortsetzung an beiden Enden: s = Meter längs (0 am Anfang des Tunnels), v = Meter quer (rechts positiv).
 */
import { isPath, isRoad, isTunnel } from './strassen.mjs';

/** Nummern der Wege in OpenStreetMap. `offen`: Das Geländemodell zeigt den Weg offen, weil die Brücke darüber herausgerechnet ist; die Überdeckung wird ergänzt. */
export const TUNNEL = [
  { name: 'Poppelsdorfer Allee', weg: 4372666 }, { name: 'Marie-Kahle-Allee', weg: 4871030 }, { name: 'Bundeskanzlerplatz', weg: 4997206 }, { name: 'Martin-Luther-Allee', weg: 4997748 },
  { name: 'Endenicher Ei', weg: 23298452, mit: [23298454], paar: true }, { name: 'Herwarthstraße', weg: 23439935, mit: [169962329] },
  { name: 'Bröltalbahnweg West', weg: 19545354, offen: true },
  { name: 'Bröltalbahnweg Mitte', weg: 19545357, offen: true }, { name: 'Bröltalbahnweg Ost', weg: 19545359, offen: true }, { name: 'Belderberg', weg: 4887405, offen: true }, { name: 'Kaiserplatz', weg: 146372195, offen: true },
  { name: 'Lengsdorf', weg: 23245791 }, { name: 'Weberstraße', weg: 23376807 },
];
const LANG = 170, VORFELD = 12, RAND = 1.6, HAUPT = 5.6;
const hyp = Math.hypot, mitte = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
/** Gleitender Median, dann Mittel; Lücken (NaN) bleiben außen vor. */
function glatt(a, m, n) { const med = a.map((_, i) => { const q = a.slice(Math.max(0, i - m), i + m + 1).filter((v) => v === v); return q.length ? mitte(q) : NaN; }); return med.map((_, i) => { const q = med.slice(Math.max(0, i - n), i + n + 1).filter((v) => v === v); return q.reduce((s, v) => s + v, 0) / q.length; }); }
/** Lücken (NaN) mit dem nächsten bekannten Wert füllen. */
const fuellen = (a) => a.map((v, i) => { if (v === v) return v; for (let d = 1; d < a.length; d++) { if (a[i - d] === a[i - d] && i >= d) return a[i - d]; if (a[i + d] === a[i + d] && i + d < a.length) return a[i + d]; } return 4; });
const lang = (p) => p.reduce((s, q, i) => s + (i ? hyp(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

/** Fortsetzung eines Wegs hinter seinem Ende `p` (Richtung `dx, dz`), so gerade wie möglich. */
function weiter(wege, start, p, dx, dz) {
  const out = [p], da = new Set([start.id]); let l = 0;
  while (l < LANG) {
    let best = null; const [x, z] = out.at(-1);
    for (const w of wege) if (!da.has(w.id) && isRoad(w.t) === isRoad(start.t)) w.p.forEach((q, i) => { if (hyp(q[0] - x, q[1] - z) > 0.6) return; for (const r of [1, -1]) { const n = w.p[i + r]; if (!n) continue; const m = hyp(n[0] - x, n[1] - z) || 1, c = ((n[0] - x) * dx + (n[1] - z) * dz) / m; if (!best || c > best.c) best = { c, w, i, r }; } });
    if (!best || best.c < 0.3) { const r = LANG - l; out.push([x + dx * r, z + dz * r]); break; } da.add(best.w.id);
    for (let i = best.i + best.r; best.w.p[i] && l < LANG; i += best.r) { const q = best.w.p[i], a = out.at(-1), m = hyp(q[0] - a[0], q[1] - a[1]); if (m < 0.05) continue; dx = (q[0] - a[0]) / m; dz = (q[1] - a[1]) / m; l += m; out.push(q); }
  }
  return out;
}

/** Misst eine Unterführung aus. `H(x, z)` = Geländehöhe in Spielmetern. */
export function messen(T, wege, H, kreuzend) {
  const W = wege.find((w) => w.id === T.weg); if (!W) throw new Error(`Tunnel ${T.name}: Weg ${T.weg} fehlt`);
  const mit = (T.mit ?? []).map((id) => wege.find((w) => w.id === id)).filter(Boolean), rtg = (a, b) => { const l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const fort = (p, [dx, dz]) => (T.offen ? [p, [p[0] + dx * LANG, p[1] + dz * LANG]] : weiter(wege, W, p, dx, dz)), vor = fort(W.p[0], rtg(W.p[1], W.p[0])).slice(1).reverse(), nach = fort(W.p.at(-1), rtg(W.p.at(-2), W.p.at(-1))).slice(1), roh = [...vor, ...W.p, ...nach], anfang = lang([...vor, W.p[0]]), L = Math.round(lang(W.p));
  // Achse in Schritten von 1 m, Ecken gerundet
  const at = (s) => { for (let i = 1; i < roh.length; i++) { const l = hyp(roh[i][0] - roh[i - 1][0], roh[i][1] - roh[i - 1][1]); if (s <= l || i === roh.length - 1) { const k = Math.min(1, s / (l || 1)); return [roh[i - 1][0] + (roh[i][0] - roh[i - 1][0]) * k, roh[i - 1][1] + (roh[i][1] - roh[i - 1][1]) * k]; } s -= l; } };
  const n = LANG * 2 + L, A = Array.from({ length: n + 1 }, (_, i) => { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const q = at(Math.max(0, Math.min(anfang + L + LANG, anfang - LANG + i + k))); x += q[0] / 5; z += q[1] / 5; } return [x, z]; }), i0 = LANG, i1 = LANG + L;
  const N = A.map((_, i) => { const [dx, dz] = rtg(A[Math.max(0, i - 1)], A[Math.min(n, i + 1)]); return [-dz, dx]; }), P = (i, v) => [A[i][0] + N[i][0] * v, A[i][1] + N[i][1] * v], h = (i, v) => H(...P(i, v));
  if (T.paar) { const M = A[(i0 + i1) >> 1], k = N[(i0 + i1) >> 1], q = mit[0].p.reduce((b, p) => (hyp(p[0] - M[0], p[1] - M[1]) < hyp(b[0] - M[0], b[1] - M[1]) ? p : b)), e = mit[0].p.find((p) => p !== q), l = rtg(q, e), t = (M[0] - q[0]) * l[0] + (M[1] - q[1]) * l[1], v = ((q[0] + l[0] * t - M[0]) * k[0] + (q[1] + l[1] * t - M[1]) * k[1]) / 2; A.forEach((p, i) => { p[0] += N[i][0] * v; p[1] += N[i][1] * v; }); } // zwei Richtungsfahrbahnen: Achse in die Mitte
  const boden = A.map((_, i) => Math.min(...[-1.5, -0.5, 0.5, 1.5].map((v) => h(i, v))));
  // Wände: erste Stelle quer zur Achse, an der das Gelände auf 1,5 m um mehr als 0,6 m steigt
  const wand = (i, r) => { let best = NaN, st = 0; for (let v = 1.25; v < 13; v += 0.25) { const d = h(i, r * (v + 0.75)) - h(i, r * (v - 0.75)); if (d > 0.6 && d > st) { st = d; best = v; } else if (st && d < st * 0.8) break; } return [best, st]; };
  const w = [-1, 1].map((r) => A.map((_, i) => ((i > i0 && i < i1) && !T.offen ? [NaN, 0] : wand(i, r))));
  let von, bis; const tor = [];
  if (T.offen) { // Weite am Fuß der Böschung, Portale neben den Verkehrswegen darüber
    von = i0; bis = i1; for (const r of [0, 1]) { const q = []; for (let i = i0; i <= i1; i++) { let v = 0.75; while (v < 12 && h(i, (r ? 1 : -1) * v) < boden[i] + 0.45) v += 0.25; q.push(v); } const m = Math.max(1.6, mitte(q)); w[r] = A.map(() => [m, 0]); }
    const quer = []; for (const k of kreuzend) if (![W.p[0], W.p.at(-1)].some((e) => [k.p[0], k.p.at(-1)].some((q) => hyp(q[0] - e[0], q[1] - e[1]) < 0.5))) for (let j = 1; j < k.p.length; j++) for (let i = i0; i < i1; i++) { const [ax, az] = A[i], [bx, bz] = A[i + 1], [cx, cz] = k.p[j - 1], [ex, ez] = k.p[j], d = (bx - ax) * (ez - cz) - (bz - az) * (ex - cx); if (Math.abs(d) < 1e-6) continue; const t = ((cx - ax) * (ez - cz) - (cz - az) * (ex - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const f = rtg(k.p[j - 1], k.p[j]), sn = f[0] * N[i][0] + f[1] * N[i][1], la = f[0] * (bx - ax) + f[1] * (bz - az); quer.push({ i: i + t, schraeg: Math.abs(sn) > 0.35 ? la / sn : 0, halb: k.halb / Math.max(0.35, Math.abs(sn)) }); }
    quer.sort((a, b) => a.i - b.i); const e = quer[0], f = quer.at(-1); tor.push(e ? { a: e.i - e.halb - 1, b: e.schraeg } : { a: i0, b: 0 }, f ? { a: f.i + f.halb + 1, b: f.schraeg } : { a: i1, b: 0 });
    von = Math.round(tor[0].a) - VORFELD; bis = Math.round(tor[1].a) + VORFELD;
  } else { // Portal: Stelle, an der das Gelände längs der Achse springt, je Spur; Ausgleichsgerade s = a + b · v
    for (const [m, r] of [[i0, 1], [i1, -1]]) {
      const q = []; for (let v = -9; v <= 9; v += 0.5) { let best = 0, s0 = 0; for (let s = m - 14; s <= m + 14; s += 0.5) { const f = (s) => { const i = Math.max(1, Math.min(n - 1, Math.round(s))), k = s - i; return H(A[i][0] + N[i][0] * v + (A[i + 1][0] - A[i][0]) * k, A[i][1] + N[i][1] * v + (A[i + 1][1] - A[i][1]) * k); }, d = (f(s + r * 0.75) - f(s - r * 0.75)); if (d > best) { best = d; s0 = s; } } if (best > 2) q.push([v, s0]); }
      let g = { a: m, b: 0 }, l = q; for (let k = 0; k < 4 && l.length > 3; k++) { const mv = l.reduce((s, p) => s + p[0], 0) / l.length, ms = l.reduce((s, p) => s + p[1], 0) / l.length, b = l.reduce((s, p) => s + (p[0] - mv) * (p[1] - ms), 0) / (l.reduce((s, p) => s + (p[0] - mv) ** 2, 0) || 1); g = { a: ms - b * mv, b, n: l.length }; const err = mitte(l.map((p) => Math.abs(p[1] - g.a - b * p[0]))); l = l.filter((p) => Math.abs(p[1] - g.a - b * p[0]) <= Math.max(0.6, err * 2)); } tor.push(g);
    }
    tor.forEach((g, k) => { if (!(g.n > 7) || Math.abs(g.b) > 1.5) Object.assign(g, { a: k ? i1 : i0, b: Math.abs(tor[1 - k].b) < 1.5 ? tor[1 - k].b : 0, unklar: true }); }); // Portal im Gelände nicht zu erkennen: Ende laut Karte
    const ende = (i, d) => { let leer = 0; while (i > 1 && i < n - 1 && leer < 5) { i += d; leer = w[0][i][1] < 0.8 && w[1][i][1] < 0.8 ? leer + 1 : 0; } return i - d * leer; };
    von = ende(Math.round(tor[0].a) - 1, -1); bis = ende(Math.round(tor[1].a) + 1, 1);
  }
  const t0 = tor[0].a, t1 = tor[1].a, offen = (i) => i >= von && i <= bis && (i < t0 - 1.5 || i > t1 + 1.5);
  const breit = w.map((l) => { const roh2 = l.map((q, i) => (offen(i) ? q[0] : NaN)), m = (a, b) => fuellen(glatt(roh2.slice(a, b), 6, 3)), k0 = Math.floor(t0), k1 = Math.ceil(t1), a = m(von, k0 - 1), b = m(k1 + 2, bis + 1), o = A.map(() => NaN); a.forEach((v, i) => (o[von + i] = v)); b.forEach((v, i) => (o[k1 + 2 + i] = v)); // zwischen den Portalen stetig von einer Weite zur anderen
    const v0 = a.at(-1), v1 = b[0]; for (let i = k0 - 1; i < k1 + 2; i++) o[i] = v0 + ((v1 - v0) * (i - k0 + 1)) / (k1 - k0 + 3); return o; });
  // Oberkanten beidseits, 1,6 m hinter der Wand; bei `offen` auf der Schulter der Böschung
  const oben = [0, 1].map((r) => A.map((_, i) => { if (i < von || i > bis) return NaN; let v = breit[r][i] + RAND; const s = r ? 1 : -1; if (T.offen && i > t0 - 1 && i < t1 + 1) { while (v < 24 && (h(i, s * (v + 2)) - h(i, s * v) > 0.35 || h(i, s * v) < boden[i] + 2.4)) v += 0.5; } return h(i, s * v); }));
  const schulter = T.offen ? [0, 1].map((r) => A.map((_, i) => { if (i < von || i > bis) return 0; let v = breit[r][i] + RAND; const s = r ? 1 : -1; while (v < 24 && (h(i, s * (v + 2)) - h(i, s * v) > 0.35 || h(i, s * v) < boden[i] + 2.4)) v += 0.5; return v; })) : null;
  // Fahrbahnhöhe: im Trog gemessen, unter der Decke geradlinig von Portal zu Portal
  const y = boden.map((v, i) => (offen(i) || T.offen ? v : NaN)), y0 = mitte([2, 3, 4].map((k) => boden[Math.floor(t0) - k])), y1 = mitte([2, 3, 4].map((k) => boden[Math.ceil(t1) + k])); for (let i = von; i <= bis; i++) if (y[i] !== y[i]) y[i] = y0 + ((y1 - y0) * (i - t0)) / (t1 - t0); const yy = glatt(y.slice(von, bis + 1), 2, 4); yy.forEach((v, i) => (y[von + i] = v));
  // Oberes Ende: auf die Höhe des Höhenrasters (3,875 m) auslaufen, sonst bleibt dort eine Stufe
  const R = 3.875, raster = ([x, z]) => { const i = Math.floor(x / R), j = Math.floor(z / R), u = x / R - i, v = z / R - j, q = (a, b) => H((i + a) * R, (j + b) * R); return u + v <= 1 ? q(0, 0) + u * (q(1, 0) - q(0, 0)) + v * (q(0, 1) - q(0, 0)) : q(1, 1) + (1 - u) * (q(0, 1) - q(1, 1)) + (1 - v) * (q(1, 0) - q(1, 1)); };
  for (const [e, d] of [[von, 1], [bis, -1]]) { const f = raster(A[e]) - y[e]; for (let k = 0; k < 6; k++) y[e + d * k] += f * (1 - k / 6); }
  return { name: T.name, art: isRoad(W.t) ? 1 : 2, wege: [W, ...mit].map((q) => q.id), offen: !!T.offen, A, N, von, bis, tor, breit, oben, schulter, y };
}
/** Punkt der Achse bei `s` (auch zwischen den Schritten), `v` Meter daneben. */
export function punkt(m, s, v) { const i = Math.max(0, Math.min(m.A.length - 2, Math.floor(s))), k = s - i, a = m.A[i], b = m.A[i + 1], n = m.N[i], o = m.N[i + 1]; return [a[0] + (b[0] - a[0]) * k + (n[0] + (o[0] - n[0]) * k) * v, a[1] + (b[1] - a[1]) * k + (n[1] + (o[1] - n[1]) * k) * v]; }
/** Portal als Strecke [links, rechts] von Wand zu Wand. */
export const portal = (m, k) => { const g = m.tor[k], i = Math.round(g.a); return [-m.breit[0][i], m.breit[1][i]].map((v) => punkt(m, g.a + g.b * v, v)); };

/** Kante des Trogs auf einer Seite (0 links, 1 rechts) von Meter `a` bis `b`, alle 2 m ein Punkt, gerade Stücke zusammengefasst. */
function kante(m, r, a, b) {
  const p = []; for (let s = a; ; s = Math.min(b, s + 2)) { const i = Math.max(m.von, Math.min(m.bis, Math.round(s))); p.push(punkt(m, s, (r ? 1 : -1) * m.breit[r][i])); if (s >= b) break; }
  const out = [p[0]]; for (let i = 1, v = 0; i < p.length - 1; i++) { const q = p[v], e = p[i + 1], l = hyp(e[0] - q[0], e[1] - q[1]) || 1; for (let k = v + 1; k <= i; k++) if (Math.abs((p[k][0] - q[0]) * (e[1] - q[1]) - (p[k][1] - q[1]) * (e[0] - q[0])) / l > 0.04 || l > 26) { out.push(p[i]); v = i; break; } }
  if (p.length > 1) out.push(p.at(-1)); return out;
}
/**
 * Einschnitte (`art` 1: offener Trog, 2: überdeckt) und Angaben für das Höhenraster, reine Daten für die Rechenprozesse.
 * `strassen`: Fahrbahnen mit Breite `w`, `alle`: alle Straßen, Wege und Gleise der Karte.
 */
export function unterfuehrungen(strassen, alle, H) {
  const wege = alle.filter((w) => isRoad(w.t) || isPath(w.t)), kreuzend = alle.filter((w) => !isTunnel(w.t) && !(w.t.bridge && w.t.bridge !== 'no') && (isRoad(w.t) || isPath(w.t) || /^(rail|light_rail|tram)$/.test(w.t.railway ?? ''))).map((w) => ({ p: w.p, halb: w.t.railway ? 2.2 : isRoad(w.t) ? (w.w ?? 6) / 2 + 1 : 1.2 }));
  const cuts = [], hoehen = [], ids = new Set();
  for (const T of TUNNEL) {
    const W = wege.find((w) => w.id === T.weg), m = messen(T, wege, H, kreuzend.filter((k) => k.p.some(([x, z]) => hyp(x - W.p[0][0], z - W.p[0][1]) < 400))), P = [portal(m, 0), portal(m, 1)], tore = P.map(([a, b]) => [...a, ...b]), seite = (k, r) => m.tor[k].a + m.tor[k].b * (r ? 1 : -1) * m.breit[r][Math.round(m.tor[k].a)];
    const linie = (a, b) => { const o = []; for (let s = a; ; s = Math.min(b, s + 4)) { const [x, z] = punkt(m, s, 0), i = Math.floor(s), k = s - i; o.push([x, m.y[i] + ((m.y[i + 1] ?? m.y[i]) - m.y[i]) * k, z]); if (s >= b) return o; } };
    const t0 = Math.floor(m.tor[0].a), t1 = Math.ceil(m.tor[1].a), quer = 9;
    // Decke: lichte Höhe, so viel das Gelände darüber hergibt
    let frei = 9; for (let i = t0 + Math.ceil(saum(m, 0)) + 2; i <= t1 - Math.ceil(saum(m, 1)) - 2; i++) frei = Math.min(frei, (T.offen ? Math.min(m.oben[0][i], m.oben[1][i]) : Math.min(...[-3, 0, 3].map((v) => H(...punkt(m, i, v))))) - m.y[i]);
    const dach = Math.min(m.art === 1 ? 4.7 : 2.8, frei - 0.55), bahn = m.art === 1 ? [{ v: 0, w: W.w }] : [];
    for (const id of T.mit ?? []) { const q = strassen.find((s) => s.id === id); if (!q) continue; const M = punkt(m, (m.tor[0].a + m.tor[1].a) / 2, 0), i = Math.round((m.tor[0].a + m.tor[1].a) / 2), v = Math.min(...q.p.map((p) => Math.abs((p[0] - M[0]) * m.N[i][0] + (p[1] - M[1]) * m.N[i][1]))); bahn[0].v = -v; bahn.push({ v, w: q.w }); }
    const halb = Math.max(0, ...bahn.map((b) => Math.abs(b.v) + b.w / 2)), streifen = (a, b) => bahn.map((q) => { const p = []; for (let s = a; s <= b; s += 2) p.push(punkt(m, s, q.v)); return { p, w: q.w }; });
    const ende = (s) => [0, 1].flatMap((r) => punkt(m, s, (r ? 1 : -1) * m.breit[r][s])), offen = (a, b, k) => ({ art: 1, dach: 0, halb: 0, tore: [tore[k], ende(k ? m.bis : m.von)], ring: [...(k ? [P[1][0]] : []), ...kante(m, 0, a[0], b[0]), ...(k ? [] : [P[0][0], P[0][1]]), ...kante(m, 1, a[1], b[1]).reverse(), ...(k ? [P[1][1]] : [])], line: linie(k ? Math.max(m.von, t1 - quer) : m.von, k ? m.bis : Math.min(m.bis, t0 + quer)), belag: [] });
    cuts.push(offen([m.von, m.von], [0, 1].map((r) => seite(0, r) - 0.4), 0), offen([0, 1].map((r) => seite(1, r) + 0.4), [m.bis, m.bis], 1));
    cuts.push({ art: 2, dach, halb: bahn.length ? halb : 99, tore, ring: [P[0][0], ...kante(m, 0, seite(0, 0) + 0.4, seite(1, 0) - 0.4), P[1][0], P[1][1], ...kante(m, 1, seite(0, 1) + 0.4, seite(1, 1) - 0.4).reverse(), P[0][1]], line: linie(t0 - quer, t1 + quer), streifen: streifen(t0 - 4, t1 + 4), wege: m.wege, weg: W.t, name: T.name });
    m.wege.forEach((id) => ids.add(id)); const x = m.A.slice(m.von, m.bis + 1).map((q) => q[0]), z = m.A.slice(m.von, m.bis + 1).map((q) => q[1]); hoehen.push({ ...m, box: [Math.min(...x) - 30, Math.min(...z) - 30, Math.max(...x) + 30, Math.max(...z) + 30] });
  }
  hoehen.sort((a, b) => b.offen - a.offen); return { cuts, hoehen, ids }; // ergänzte Überdeckungen zuerst
}
/** So weit (m) hinter dem Portal stimmt die Höhe des Geländemodells wieder; wo es das Portal nicht scharf zeigt, erst nach 16 m. */
const saum = (m, k) => (m.tor[k].unklar ? 16 : 2.5);
/** Höhe des Geländes an und über einer Unterführung (Punkte im Trog bekommen die Höhe der Oberkante daneben), sonst null. */
export function deckel(hoehen, H, x, z) {
  for (const m of hoehen) {
    if (x < m.box[0] || z < m.box[1] || x > m.box[2] || z > m.box[3]) continue; let i = m.von, d = Infinity; for (let k = m.von; k <= m.bis; k++) { const q = (m.A[k][0] - x) ** 2 + (m.A[k][1] - z) ** 2; if (q < d) { d = q; i = k; } }
    const e = [x - m.A[i][0], z - m.A[i][1]], v = e[0] * m.N[i][0] + e[1] * m.N[i][1], s = i + e[0] * m.N[i][1] - e[1] * m.N[i][0], wl = m.breit[0][i], wr = m.breit[1][i], p0 = m.tor[0].a + m.tor[0].b * v, p1 = m.tor[1].a + m.tor[1].b * v; if (s < m.von - 0.5 || s > m.bis + 0.5) continue;
    const ueber = s > p0 - HAUPT && s < p1 + HAUPT, s0 = saum(m, 0), s1 = saum(m, 1), innen = (q) => Math.max(p0 + s0, Math.min(p1 - s1, q));
    if (m.schulter && ueber) { // Überdeckung ergänzen: von Schulter zu Schulter, schräg wie der Verkehrsweg darüber
      const j = Math.round(innen(s)), sl = m.schulter[0][j], sr = m.schulter[1][j]; if (v < -sl - 1 || v > sr + 1) continue; if ((s < p0 || s > p1) && (v < -wl - RAND || v > wr + RAND)) continue;
      const b = m.tor[0].b + (m.tor[1].b - m.tor[0].b) * Math.max(0, Math.min(1, (s - p0) / (p1 - p0))), f = (r, u) => { const k = Math.max(Math.ceil(m.tor[0].a), Math.min(Math.floor(m.tor[1].a), Math.round(innen(s) + b * u))); return m.oben[r][k]; }; return f(0, -v - sl) + (f(1, sr - v) - f(0, -v - sl)) * Math.max(0, Math.min(1, (v + sl) / (sl + sr)));
    }
    if (v < -wl - RAND || v > wr + RAND || m.schulter) continue;
    if (ueber) { if (s > p0 + s0 && s < p1 - s1) continue; return H(...punkt(m, innen(s), v)); }
    const l = H(...punkt(m, s, -wl - RAND)), r = H(...punkt(m, s, wr + RAND)); return l + (r - l) * Math.max(0, Math.min(1, (v + wl + RAND) / (wl + wr + 2 * RAND)));
  }
  return null;
}
