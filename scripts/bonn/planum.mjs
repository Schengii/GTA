/**
 * Planum: ebnet das Höhenraster der Kacheln unter Straßen und Gleisen. Das Geländemodell ist 1 m fein, das Raster im Spiel 3,9 m weit; seine
 * Punkte neben der Fahrbahn treffen Böschungen, Mauern und Vorgärten, dadurch läge die Straße schief und wellig. Darum bekommt jeder Weg
 * ein geglättetes Längsprofil (über alle Kreuzungen hinweg ein gemeinsames Netz) und eine kleine Querneigung; alle Rasterpunkte, deren
 * Dreiecke die Fahrbahn berühren, liegen genau auf dieser Fläche, dahinter läuft sie auf das gemessene Gelände aus.
 */
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { rheinStrom } from '../../src/bonn/rhein.ts';
import { TREPPEN } from '../../src/bonn/unterwege.ts';
import { RANK, isBridge, isTunnel, pathWidth } from './strassen.mjs';

const SIZE = 248, G = SIZE / 64, X0 = GEBIET.cx0 * 64 - 2, Z0 = GEBIET.cz0 * 64 - 2, NX = (GEBIET.cx1 - GEBIET.cx0 + 1) * 64 + 5, NZ = (GEBIET.cz1 - GEBIET.cz0 + 1) * 64 + 5, hyp = Math.hypot;
/** Je Klasse: Wellen kürzer als `glatt` m verschwinden, `rang` entscheidet an Kreuzungen. Danach Bahn, Straßenbahn und die Wege am Rhein. */
const KLASSE = [[140, 9], [110, 7], [85, 6], [75, 5], [65, 4], [50, 3], [42, 2], [30, 0.7], [150, 12], [70, 5], [26, 0.6]], WEG = 10;
const gleis = (k) => k === 8 || k === 9;
const SCHRITT = 4, SAUM = 1, AUSLAUF = 6, QUER = 0.05;
const pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;

/**
 * Verengt Fahrbahnen, die neben einer höher oder tiefer liegenden Straße oder einem Bahndamm geschätzt breiter wären als der Platz bis zur Mauer
 * dazwischen (Rampen, Stützmauern). `gleise`: oberirdische Gleise, `H`: gemessene Höhe, `tunnel`: Tunnelwege (die Straßen, die in sie
 * hinabführen, liegen in einem eigenen Trog). Rückgabe: [Nummer, alte, neue Breite].
 */
export function verengen(strassen, gleise, H, tunnel) {
  const F = 24, feld = new Map(), out = [], muendung = new Set(tunnel.flatMap((w) => [pk(w.p[0]), pk(w.p.at(-1))])), imTrog = (w) => muendung.has(pk(w.p[0])) || muendung.has(pk(w.p.at(-1))); strassen = strassen.filter((w) => !imTrog(w)); for (const w of [...strassen, ...gleise.filter((w) => !imTrog(w))]) for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], [bx, bz] = w.p[i], e = { w, ax, az, bx, bz }; for (let a = Math.floor(Math.min(ax, bx) / F); a <= Math.floor(Math.max(ax, bx) / F); a++) for (let b = Math.floor(Math.min(az, bz) / F); b <= Math.floor(Math.max(az, bz) / F); b++) { const k = a * 100003 + b; if (!feld.has(k)) feld.set(k, []); feld.get(k).push(e); } }
  for (const w of strassen) {
    const eng = []; let n = 0; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], ex = w.p[i][0] - ax, ez = w.p[i][1] - az, l = hyp(ex, ez) || 1; for (let s = 2; s < l; s += 4) {
      const x = ax + (ex * s) / l, z = az + (ez * s) / l, y = H(x, z); n++; let h = w.w / 2; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of feld.get((Math.floor(x / F) + a) * 100003 + Math.floor(z / F) + b) ?? []) {
        if (q.w === w || q.w.id === w.id) continue; const fx = q.bx - q.ax, fz = q.bz - q.az, m = hyp(fx, fz) || 1; if (Math.abs(fx * ex + fz * ez) < 0.8 * l * m) continue; const u = ((x - q.ax) * fx + (z - q.az) * fz) / (m * m); if (u < 0 || u > 1) continue; const px = q.ax + fx * u, pz = q.az + fz * u, d = hyp(px - x, pz - z), halb = q.w.w ? q.w.w / 2 : 1.7, luft = d - w.w / 2 - halb, dh = Math.abs(H(px, pz) - y); if (d < 2.5 || luft > 4.5 || dh < 1) continue;
        if (dh > 2.5) h = Math.min(h, Math.max(w.w * 0.4, w.w / 2 - (4.5 - luft) / 2)); /* hohe Mauer: Das Raster braucht dafür eine ganze Masche */ if (luft < 0.8) h = Math.min(h, q.w.w ? ((d - 0.8) * w.w) / (w.w + q.w.w) : d - 2.3); }
      if (h < w.w / 2 - 0.1) eng.push(h); } }
    if (eng.length < 3) continue; eng.sort((a, b) => a - b); const neu = Math.max(w.w * 0.62, 2.8, eng[Math.floor(eng.length * 0.2)] * 2); if (neu < w.w - 0.2) out.push([w.id, w.w, Math.round(neu * 10) / 10, w]);
  }
  for (const [, , b, w] of out) w.w = b; return out.map((q) => q.slice(0, 3));
}
/**
 * Wege am Rheinufer: Sie liegen auf Ufermauern und Terrassen zwischen Böschungen, das Raster zöge sie sonst mit in die Schräge (bis 50 Grad). Überall sonst
 * folgen Fußwege dem Gelände. Gehwege neben Fahrbahnen, Treppen, Brücken und Tunnel gehören nicht dazu.
 */
export function uferwege(wege, H) {
  return wege.filter((w) => w.p.length > 1 && w.t.highway !== 'steps' && w.t.highway !== 'corridor' && w.t.highway !== 'platform' && w.t.area !== 'yes' && !/^(sidewalk|crossing)$/.test(w.t.footway ?? '') && w.t.path !== 'crossing' && !isTunnel(w.t) && !isBridge(w.t) && w.p.some(([x, z]) => rheinStrom(x, z) && H(x, z) < UFERHOCH))
    .flatMap((w) => abseits(w.p).map((p) => ({ id: w.id, p, halb: Math.max(1, pathWidth(w.t) / 2), k: WEG })));
}
/** Zerlegt einen Weg in die Stücke, die Abstand zu den Treppen und Rampen der Unterführungen halten: Deren Höhe ist fest (`unterwege.ts`). */
function abseits(p) {
  const nah = (a, b) => TREPPEN.some((t) => [t.zu, [t.zu[0] - t.u[0] * t.l, t.zu[1] - t.u[1] * t.l]].some(([x, z]) => { const dx = b[0] - a[0], dz = b[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * q - x, a[1] + dz * q - z) < TREPPENFREI; })), aus = []; let teil = [];
  for (let i = 1; i < p.length; i++) { if (nah(p[i - 1], p[i])) { if (teil.length) aus.push(teil); teil = []; } else { if (!teil.length) teil.push(p[i - 1]); teil.push(p[i]); } }
  if (teil.length) aus.push(teil); return aus;
}
const TREPPENFREI = 20;
/** Bis zu dieser Höhe (m über y = 0) gehört ein Weg zum Ufer. */
const UFERHOCH = 12;
/**
 * `strassen`: Fahrbahnen mit Breite `w`, `gleise`: oberirdische Gleise, `deckWege`: Brücken mit Höhen `d`, `cuts`: Einschnitte mit eigener Fahrbahn,
 * `roh`: gemessene Höhe, `ufer`: Wege aus `uferwege`. Rückgabe: Versatz (cm) je Rasterpunkt als geteilter Speicher, zu lesen mit `versatz`.
 */
export function planum({ strassen, gleise, deckWege, cuts, roh, ufer = [] }) {
  const wege = [...strassen.map((w) => ({ id: w.id, p: w.p, halb: w.w / 2, k: RANK[w.t.highway] })), ...gleise.map((w) => ({ id: w.id, p: w.p, halb: 1.7, k: w.t.railway === 'tram' ? 9 : 8 })), ...ufer].filter((w) => w.p.length > 1);
  // Netz: Kreuzungen und Enden sind gemeinsame Punkte, dazwischen alle 4 m einer
  const zahl = new Map(); for (const w of wege) w.p.forEach((p, i) => { const k = pk(p); zahl.set(k, (zahl.get(k) ?? 0) + (i && i < w.p.length - 1 ? 1 : 2)); });
  const X = [], Z = [], knoten = new Map(), enden = new Map(), neu = (x, z) => { X.push(x); Z.push(z); return X.length - 1; }, fest = (p) => { const k = pk(p); if (!knoten.has(k)) knoten.set(k, neu(p[0], p[1])); return knoten.get(k); };
  const glieder = []; // [vorher, Mitte, nachher, Länge davor, danach, Steifigkeit]
  const steif = (k) => (KLASSE[k][0] / (2 * Math.PI)) ** 4;
  for (const w of wege) {
    const s = [fest(w.p[0])]; let lauf = [w.p[0]], l = 0;
    for (let i = 1; i < w.p.length; i++) {
      l += hyp(w.p[i][0] - w.p[i - 1][0], w.p[i][1] - w.p[i - 1][1]); lauf.push(w.p[i]); if (i < w.p.length - 1 && zahl.get(pk(w.p[i])) < 2) continue;
      const n = Math.max(1, Math.round(l / SCHRITT)); let j = 1, d = 0; for (let k = 1; k < n; k++) { const t = (l * k) / n; let e = hyp(lauf[j][0] - lauf[j - 1][0], lauf[j][1] - lauf[j - 1][1]); while (d + e < t && j < lauf.length - 1) { d += e; j++; e = hyp(lauf[j][0] - lauf[j - 1][0], lauf[j][1] - lauf[j - 1][1]); } const u = (t - d) / (e || 1); s.push(neu(lauf[j - 1][0] + (lauf[j][0] - lauf[j - 1][0]) * u, lauf[j - 1][1] + (lauf[j][1] - lauf[j - 1][1]) * u)); }
      s.push(fest(w.p[i])); lauf = [w.p[i]]; l = 0;
    }
    w.s = s.filter((v, i) => !i || v !== s[i - 1]); const L = (a, b) => Math.max(1.5, hyp(X[a] - X[b], Z[a] - Z[b]));
    for (let i = 1; i < w.s.length - 1; i++) glieder.push([w.s[i - 1], w.s[i], w.s[i + 1], L(w.s[i - 1], w.s[i]), L(w.s[i], w.s[i + 1]), steif(w.k)]);
    if (w.s.length > 1) for (const [a, b] of [[w.s[0], w.s[1]], [w.s.at(-1), w.s.at(-2)]]) { if (!enden.has(a)) enden.set(a, []); enden.get(a).push([b, w.k]); }
  }
  for (const [m, l] of enden) for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) { // Wege, die geradeaus ineinander übergehen
    const [a, ka] = l[i], [b, kb] = l[j]; if (gleis(ka) !== gleis(kb)) continue; const ax = X[a] - X[m], az = Z[a] - Z[m], bx = X[b] - X[m], bz = Z[b] - Z[m], la = hyp(ax, az) || 1, lb = hyp(bx, bz) || 1; if ((ax * bx + az * bz) / (la * lb) < -0.8) glieder.push([a, m, b, Math.max(1.5, la), Math.max(1.5, lb), Math.min(steif(ka), steif(kb))]);
  }
  const n = X.length, y = new Float64Array(n), soll = new Float64Array(n), q = new Float32Array(n), halb = new Float32Array(n).fill(1.5), rx = new Float32Array(n), rz = new Float32Array(n), laenge = new Float32Array(n), starr = new Uint8Array(n), rang = new Float32Array(n);
  for (const w of wege) for (let i = 0; i < w.s.length; i++) { const a = w.s[Math.max(0, i - 1)], b = w.s[Math.min(w.s.length - 1, i + 1)], m = w.s[i], l = hyp(X[b] - X[a], Z[b] - Z[a]) || 1; laenge[m] += Math.min(6, l / 2); if (KLASSE[w.k][1] <= rang[m]) continue; rang[m] = KLASSE[w.k][1]; halb[m] = w.halb; rx[m] = -(Z[b] - Z[a]) / l; rz[m] = (X[b] - X[a]) / l; }
  // Brückendecks samt ihren Rampen: Dort gilt die Höhe des Decks, das Gelände darunter bleibt
  const F = 32, feld = new Map(), an = (x, z) => feld.get(Math.floor(x / F) * 100003 + Math.floor(z / F)) ?? [];
  for (const w of deckWege) if (w.d) for (let i = 1; i < w.d.length; i++) { const [ax, , az] = w.d[i - 1], [bx, , bz] = w.d[i]; for (let a = Math.floor((Math.min(ax, bx) - 2) / F); a <= Math.floor((Math.max(ax, bx) + 2) / F); a++) for (let b = Math.floor((Math.min(az, bz) - 2) / F); b <= Math.floor((Math.max(az, bz) + 2) / F); b++) { const k = a * 100003 + b; if (!feld.has(k)) feld.set(k, []); feld.get(k).push([w.d[i - 1], w.d[i]]); } }
  const troege = cuts.filter((c) => c.art !== 2).map((c) => { const x = c.ring.map((p) => p[0]), z = c.ring.map((p) => p[1]); return { r: c.ring, l: c.line, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }; });
  const imTrog = (x, z) => { for (const c of troege) { if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue; let on = false; const r = c.r; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; if (!on) continue; let best = Infinity, h = null; for (let i = 1; i < c.l.length; i++) { const [ax, ay, az] = c.l[i - 1]; if (!(ay > -900 && c.l[i][1] > -900)) continue; const ex = c.l[i][0] - ax, ez = c.l[i][2] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = hyp(ax + ex * u - x, az + ez * u - z); if (d < best) { best = d; h = ay + (c.l[i][1] - ay) * u; } } return h; } return null; };
  for (let i = 0; i < n; i++) {
    const t = imTrog(X[i], Z[i]); if (t !== null) { soll[i] = t; starr[i] = 1; continue; }
    // Ausgleichsgerade quer zur Fahrbahn, gegen Ausreißer (Mauern, Gräben) unempfindlich
    const v = [-0.9, -0.45, 0, 0.45, 0.9].map((k) => k * halb[i]), h = v.map((d) => roh(X[i] + rx[i] * d, Z[i] + rz[i] * d)), m = []; for (let a = 0; a < 5; a++) for (let b = 0; b < a; b++) m.push((h[a] - h[b]) / (v[a] - v[b])); m.sort((a, b) => a - b); q[i] = (m[4] + m[5]) / 2; const c = h.map((d, k) => d - q[i] * v[k]).sort((a, b) => a - b); soll[i] = c[2];
    let best = 0.7; for (const [a, b] of an(X[i], Z[i])) { const ex = b[0] - a[0], ez = b[2] - a[2], l = hyp(ex, ez) || 1, u = ((X[i] - a[0]) * ex + (Z[i] - a[2]) * ez) / (l * l); if (u < 0 || u > 1 || Math.abs(ex * rx[i] + ez * rz[i]) / l > 0.3) continue; const d = hyp(a[0] + ex * u - X[i], a[2] + ez * u - Z[i]), hd = a[1] + (b[1] - a[1]) * u; if (d < best && Math.abs(hd - soll[i]) < 5) { best = d; starr[i] = 2; q[i] = 0; y[i] = hd; } }
    if (starr[i]) soll[i] = y[i];
  }
  // Längsprofile: kleinste Quadrate aus Abweichung vom Gelände und Krümmung, Ausreißer verlieren an Gewicht
  y.set(soll); const g = new Float64Array(n), m = glieder.length, ia = new Int32Array(m), ib = new Int32Array(m), ic = new Int32Array(m), ka = new Float64Array(m), kc = new Float64Array(m); glieder.forEach(([a, b, c, la, lc, s], i) => { const f = Math.sqrt(s / ((la + lc) / 2)); ia[i] = a; ib[i] = b; ic[i] = c; ka[i] = f / la; kc[i] = f / lc; });
  const mal = (x, o) => { for (let i = 0; i < n; i++) o[i] = g[i] * x[i]; for (let i = 0; i < m; i++) { const a = ia[i], b = ib[i], c = ic[i], e = ka[i] * (x[a] - x[b]) + kc[i] * (x[c] - x[b]); o[a] += ka[i] * e; o[c] += kc[i] * e; o[b] -= (ka[i] + kc[i]) * e; } }, diag = new Float64Array(n), r = new Float64Array(n), p = new Float64Array(n), ap = new Float64Array(n); let runden = 0;
  for (let t = 0; t < 4; t++) {
    for (let i = 0; i < n; i++) { const e = y[i] - soll[i]; g[i] = starr[i] ? 200 : Math.max(0.4, laenge[i]) * (t ? 1 / (1 + (e / 0.3) ** 2) : 1); diag[i] = g[i]; } for (let i = 0; i < m; i++) { diag[ia[i]] += ka[i] ** 2; diag[ic[i]] += kc[i] ** 2; diag[ib[i]] += (ka[i] + kc[i]) ** 2; }
    mal(y, ap); let rz0 = 0; for (let i = 0; i < n; i++) { r[i] = g[i] * soll[i] - ap[i]; p[i] = r[i] / diag[i]; rz0 += r[i] * p[i]; } const ziel = rz0 * 1e-8;
    for (let k = 0; k < 900 && rz0 > ziel && rz0 > 1e-7; k++) { runden++; mal(p, ap); let pa = 0; for (let i = 0; i < n; i++) pa += p[i] * ap[i]; const a = rz0 / pa; let s = 0; for (let i = 0; i < n; i++) { y[i] += a * p[i]; r[i] -= a * ap[i]; s += (r[i] * r[i]) / diag[i]; } const b = s / rz0; rz0 = s; for (let i = 0; i < n; i++) p[i] = r[i] / diag[i] + b * p[i]; }
  }
  // Rasterpunkte der Dreiecke, die eine Fahrbahn berühren, müssen genau stimmen
  const muss = new Uint8Array(NX * NZ), eck = (x, z) => { const a = x / G - X0, b = z / G - Z0, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return; const k = j * NX + i; if (a - i + b - j <= 1) muss[k] = 1; else muss[k + NX + 1] = 1; muss[k + 1] = muss[k + NX] = 1; };
  const sw = new Float32Array(NX * NZ), st = new Float32Array(NX * NZ), sf = new Float32Array(NX * NZ), vorn = new Float32Array(NX * NZ).fill(1e6), vorh = new Float32Array(NX * NZ), wem = new Int32Array(NX * NZ), streit = new Map(), alle = []; // `streit`: Wege verschiedener Höhe, die sich im Raster einen Punkt teilen
  for (const w of wege) {
    const s = w.s, best = new Map(), Q = s.map((v, i) => { if (gleis(w.k)) return 0; let a = 0, c = 0; for (let k = -4; k <= 4; k++) { const o = s[i + k]; if (o === undefined || starr[o]) continue; const f = 5 - Math.abs(k); let e = q[o]; if (rx[o] * rx[v] + rz[o] * rz[v] < 0) e = -e; a += Math.max(-0.08, Math.min(0.08, e)) * f; c += f; } return c ? Math.max(-QUER, Math.min(QUER, a / c)) : 0; });
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i]; if (starr[a] && starr[b]) continue; const ex = X[b] - X[a], ez = Z[b] - Z[a], l = hyp(ex, ez) || 1, nx = -ez / l, nz = ex / l, reich = w.halb + SAUM + AUSLAUF;
      const qa = Q[i - 1] * Math.sign(rx[a] * nx + rz[a] * nz || 1), qb = Q[i] * Math.sign(rx[b] * nx + rz[b] * nz || 1), quer = Math.max(2, Math.ceil(w.halb / 1.2)); for (let t = 0; t < l; t += 1) for (let v = -quer; v <= quer; v++) { const d = (v / quer) * w.halb; eck(X[a] + (ex * t) / l + nx * d, Z[a] + (ez * t) / l + nz * d); }
      for (let gi = Math.ceil((Math.min(X[a], X[b]) - reich) / G); gi * G <= Math.max(X[a], X[b]) + reich; gi++) for (let gj = Math.ceil((Math.min(Z[a], Z[b]) - reich) / G); gj * G <= Math.max(Z[a], Z[b]) + reich; gj++) {
        const x = gi * G - X[a], z = gj * G - Z[a], t = (x * ex + z * ez) / l, u = Math.max(0, Math.min(1, t / l)), d = hyp(x - ex * u, z - ez * u); if (d > reich) continue; const gx = gi - X0, gz = gj - Z0; if (gx < 0 || gz < 0 || gx >= NX || gz >= NZ) continue; const k = gz * NX + gx, o = best.get(k); if (o && o[0] <= d) continue;
        const v = Math.max(-w.halb - 1, Math.min(w.halb + 1, x * nx + z * nz)), ueber = t - u * l; best.set(k, [d, y[a] + (y[b] - y[a]) * u + (qa + (qb - qa) * u) * v + ((y[b] - y[a]) / l) * Math.max(-4, Math.min(4, ueber)), Math.abs(ueber)]);
      }
    }
    // Wer einem Punkt am nächsten liegt, bestimmt seine Höhe; Gleise und Wege treten hinter Straßen zurück
    alle.push(best); for (const [k, [d, h, ueber]] of best) { const e = d - w.halb + (gleis(w.k) ? 1.5 : w.k === WEG ? 0.9 : 0) + (ueber > 0.5 ? 3 : 0); if (e < vorn[k]) { vorn[k] = e; vorh[k] = h; wem[k] = w.id; } }
  }
  wege.forEach((w, i) => { const rg = KLASSE[w.k][1];
    for (const [k, [d, h, ueber]] of alle[i] ?? []) { const dh = Math.abs(h - vorh[k]); if (d < w.halb + 3 && ueber < 0.5) { if (dh > 1) { const n = [wem[k], w.id].sort((a, b) => a - b).join('/'), v = streit.get(n) ?? [0, 0, 0, 0]; v[0]++; v[1] = Math.max(v[1], dh); v[2] = Math.round((X0 + (k % NX)) * G); v[3] = Math.round((Z0 + Math.floor(k / NX)) * G); streit.set(n, v); } } const e = Math.max(0, d - w.halb), f = (rg / (0.3 + e) ** 2) * (ueber > 0.5 ? 0.1 : 1) * Math.max(0, Math.min(1, 1.5 - dh)); if (!f) continue; sw[k] += f; st[k] += f * h; const t = Math.max(0, Math.min(1, (e - SAUM) / AUSLAUF)); sf[k] = Math.max(sf[k], 1 - t * t * (3 - 2 * t)); }
  });
  const out = new Int16Array(new SharedArrayBuffer(NX * NZ * 2)), info = { punkte: n, glieder: m, runden, raster: 0, hoch: 0, tief: 0, gross: 0 };
  for (let k = 0; k < out.length; k++) if (sw[k]) { const h = roh((X0 + (k % NX)) * G, (Z0 + Math.floor(k / NX)) * G), d = (st[k] / sw[k] - h) * (muss[k] ? 1 : sf[k]); out[k] = Math.round(Math.max(-300, Math.min(300, d * 100))); info.raster++; info.hoch = Math.max(info.hoch, d); info.tief = Math.min(info.tief, d); if (Math.abs(d) > 1) info.gross++; }
  return { feld: out, info, streit: [...streit].sort((a, b) => b[1][0] * b[1][1] - a[1][0] * a[1][1]) };
}
/** Versatz (m) an einer Stelle, zwischen den Rasterpunkten so gemittelt wie im Spiel. */
export function versatz(feld, x, z) {
  const a = x / G - X0, b = z / G - Z0, i = Math.floor(a + 1e-6), j = Math.floor(b + 1e-6); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return 0; const u = Math.max(0, a - i), v = Math.max(0, b - j), k = j * NX + i;
  return (u + v <= 1 ? feld[k] * (1 - u - v) + feld[k + 1] * u + feld[k + NX] * v : feld[k + NX + 1] * (u + v - 1) + feld[k + NX] * (1 - u) + feld[k + 1] * (1 - v)) / 100;
}
