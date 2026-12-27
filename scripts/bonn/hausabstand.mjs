/**
 * Straßen und Hauswände: Die Häuser kommen aus dem amtlichen Kataster, die Straßenachsen sind in OpenStreetMap von Hand gezeichnet und liegen bis zu einem Meter
 * daneben, die Breiten sind oft geschätzt. In engen Gassen führe der Verkehr deshalb an der Wand entlang. Hier rückt die Achse von der näheren Wand ab, und wo
 * zwischen zwei Häusern weniger Platz ist als angenommen, wird die Fahrbahn schmaler.
 */
import { RANK, isBridge, isPassage, isTunnel, parkWidth } from './strassen.mjs';

/** Platz (m) zwischen Spurmitte und Wand, größte Verschiebung (m), Auslauf (m Weg je Meter Verschiebung) und Runden. */
const PLATZ = 1.25, WEIT = 1.6, AUS = 11, RUNDEN = 5, F = 16;
const hyp = Math.hypot, pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`, key = (i, j) => i * 100003 + j;

/** Mitte der Fahrstreifen neben der Wegachse (m, nach rechts in Wegrichtung), äußerster links und rechts, wie `laneOffsets` in `trafficNet.ts`. */
export function randspuren(w) {
  const one = w.t.oneway === 'yes' || w.t.oneway === '-1' || w.t.junction === 'roundabout', n = Math.max(one ? 1 : 2, Math.round(parseFloat(w.t.lanes) || 0)), [l, r] = w.w > 5 ? parkWidth(w.t) : [0, 0], breit = Math.min(3.5, (w.w - l - r) / n), a = ((n - 1) * breit) / 2, m = (l - r) / 2;
  return { links: m - a, rechts: m + a, n, park: l + r };
}
/** Straßen, um die es geht: am Boden, von der Landstraße bis zur Spielstraße. */
const gemeint = (w) => RANK[w.t.highway] >= 2 && RANK[w.t.highway] <= 6 && !isTunnel(w.t) && !isBridge(w.t) && !isPassage(w.t);

/** `strassen`: Wege mit Breite `w`; `alle`: alle Wege und `punkte` der Karte (gemeinsame Punkte wandern mit); `waende`: Umrisse der Häuser. */
export function hausabstand(strassen, alle, punkte, waende) {
  const kanten = new Map(), nah = strassen.filter(gemeint), felder = new Set(); for (const w of nah) for (let i = 1; i < w.p.length; i++) { const [a, b] = [w.p[i - 1], w.p[i]], n = Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / 8) || 1; for (let k = 0; k <= n; k++) { const x = Math.floor((a[0] + ((b[0] - a[0]) * k) / n) / F), z = Math.floor((a[1] + ((b[1] - a[1]) * k) / n) / F); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) felder.add(key(x + p, z + q)); } }
  for (const r of waende) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[j], [bx, bz] = r[i]; for (let x = Math.floor(Math.min(ax, bx) / F); x <= Math.floor(Math.max(ax, bx) / F); x++) for (let z = Math.floor(Math.min(az, bz) / F); z <= Math.floor(Math.max(az, bz) / F); z++) { const k = key(x, z); if (!felder.has(k)) continue; const l = kanten.get(k); if (l) l.push([ax, az, bx, bz]); else kanten.set(k, [[ax, az, bx, bz]]); }
  }
  /** Abstand der nächsten Wand links und rechts der Fahrtrichtung (dx, dz), höchstens 8 m. */
  const luft = (x, z, dx, dz) => {
    let l = 8, r = 8; const i = Math.floor(x / F), j = Math.floor(z / F); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const [ax, az, bx, bz] of kanten.get(key(i + p, j + q)) ?? []) {
      const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), vx = ax + ex * u - x, vz = az + ez * u - z, d = hyp(vx, vz); if (d >= 8 || d < 0.01) continue;
      const quer = -vx * dz + vz * dx; if (Math.abs(quer) < d * 0.5) continue; /* steht vor oder hinter der Stelle */ if (quer > 0) r = Math.min(r, d); else l = Math.min(l, d);
    }
    return [l, r];
  };
  /** Stellen je Meter: Ort, Richtung und Abstände. */
  const stellen = function* (w) { for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], ex = w.p[i][0] - ax, ez = w.p[i][1] - az, L = hyp(ex, ez); if (L < 0.05) continue; const n = Math.max(1, Math.round(L)); for (let k = 0; k < n; k++) { const s = (k + 0.5) / n, x = ax + ex * s, z = az + ez * s, [l, r] = luft(x, z, ex / L, ez / L); if (l < 8 || r < 8) yield { x, z, dx: ex / L, dz: ez / L, l, r }; } } };
  const fest = new Set(); for (const w of strassen) if (isBridge(w.t) || isTunnel(w.t) || isPassage(w.t)) for (const p of w.p) fest.add(pk(p));
  const start = new Map(), dabei = new Set(); let schub = 0;
  for (let runde = 0; runde < RUNDEN; runde++) {
    const feld = new Map(); let n = 0; for (const w of nah) { const { links, rechts } = randspuren(w); for (const s of stellen(w)) {
      const vl = PLATZ - links - s.l, vr = rechts + PLATZ - s.r; if (vl <= 0.03 && vr <= 0.03) continue; const v = vl > 0 && vr > 0 ? (vl - vr) / 2 : vl > 0 ? Math.min(vl, Math.max(0, (vl - vr) / 2)) : -Math.min(vr, Math.max(0, (vr - vl) / 2)); if (Math.abs(v) < 0.03) continue;
      const e = { x: s.x, z: s.z, vx: -s.dz * v, vz: s.dx * v, r: 3 + Math.abs(v) * AUS }; n++; for (let a = Math.floor((s.x - e.r) / F); a <= Math.floor((s.x + e.r) / F); a++) for (let b = Math.floor((s.z - e.r) / F); b <= Math.floor((s.z + e.r) / F); b++) { const k = key(a, b), l = feld.get(k); if (l) l.push(e); else feld.set(k, [e]); } } }
    if (!n) break;
    const hin = (p) => { let x0 = 0, x1 = 0, z0 = 0, z1 = 0; for (const e of feld.get(key(Math.floor(p[0] / F), Math.floor(p[1] / F))) ?? []) { const d = hyp(e.x - p[0], e.z - p[1]); if (d >= e.r) continue; const k = Math.min(1, (e.r - d) / (e.r - 2.5)), x = e.vx * k, z = e.vz * k; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0 + x1, z0 + z1]; };
    for (const w of nah) {
      if (!w.p.some((p, i) => { if (!i) return false; const q = w.p[i - 1], m = Math.ceil(hyp(p[0] - q[0], p[1] - q[1]) / 8) || 1; for (let k = 0; k <= m; k++) if (feld.has(key(Math.floor((q[0] + ((p[0] - q[0]) * k) / m) / F), Math.floor((q[1] + ((p[1] - q[1]) * k) / m) / F)))) return true; return false; })) continue;
      if (!dabei.has(w)) { dabei.add(w); w.ur = new Map(); const q = []; w.p.forEach((p, i) => { if (i) { const a = w.p[i - 1], m = Math.ceil(hyp(p[0] - a[0], p[1] - a[1]) / 3); for (let k = 1; k < m; k++) q.push([a[0] + ((p[0] - a[0]) * k) / m, a[1] + ((p[1] - a[1]) * k) / m]); } const c = [p[0], p[1]]; w.ur.set(c, pk(p)); q.push(c); }); w.p = q; for (const c of q) start.set(c, [c[0], c[1]]); }
      for (const p of w.p) { const o = w.ur.get(p); if (o && fest.has(o)) continue; const [vx, vz] = hin(p), s = start.get(p), x = p[0] + vx - s[0], z = p[1] + vz - s[1], d = hyp(x, z), k = d > WEIT ? WEIT / d : 1; p.neu = [s[0] + x * k, s[1] + z * k]; }
    }
    for (const w of dabei) for (const p of w.p) if (p.neu) { [p[0], p[1]] = p.neu; delete p.neu; }
  }
  // gemeinsame Punkte: Alle Wege, die sich hier treffen, bekommen dieselbe Lage (Mittel der Straßen, die gerückt sind)
  const neu = new Map(); for (const w of dabei) for (const [p, o] of w.ur) { const e = neu.get(o) ?? [0, 0, 0]; e[0] += p[0]; e[1] += p[1]; e[2]++; neu.set(o, e); } for (const [k, e] of neu) neu.set(k, [e[0] / e[2], e[1] / e[2]]);
  for (const w of dabei) { // überflüssige Zwischenpunkte wieder heraus
    const q = [w.p[0]]; let von = 0; for (const [p, o] of w.ur) { const m = neu.get(o), s = start.get(p); schub = Math.max(schub, hyp(m[0] - s[0], m[1] - s[1])); p[0] = m[0]; p[1] = m[1]; }
    for (let i = 1; i < w.p.length; i++) { const c = w.p[i + 1], a = w.p[von]; if (c && !w.ur.has(w.p[i])) { const ex = c[0] - a[0], ez = c[1] - a[1], l = hyp(ex, ez) || 1; let g = 0; for (let k = von + 1; k <= i; k++) g = Math.max(g, Math.abs((w.p[k][0] - a[0]) * ez - (w.p[k][1] - a[1]) * ex) / l); if (g < 0.04) continue; } q.push(w.p[i]); von = i; }
    w.p = q; delete w.ur;
  }
  for (const w of alle) if (!dabei.has(w)) w.p.forEach((p, i) => { const m = neu.get(pk(p)); if (m) w.p[i] = [m[0], m[1]]; }); for (const p of punkte) { const m = neu.get(pk([p.x, p.z])); if (m) [p.x, p.z] = m; }
  // reicht es dann noch nicht, ist die Fahrbahn schmaler als angenommen
  const enger = []; for (const w of nah) {
    const o = randspuren(w); let h = Infinity, frei = Infinity; for (const s of stellen(w)) { const m = Math.min(s.l, s.r); if (m > 4) continue; h = Math.min(h, m - PLATZ + 0.2); frei = Math.min(frei, s.l + s.r); }
    if (h === Infinity) continue; let b = w.w; if (o.n > 1 && h < o.rechts) b = Math.min(b, Math.max(0.2, h) * 2 * (o.n / (o.n - 1)) + o.park); b = Math.max(2.8, Math.min(b, frei - 0.3)); if (b < w.w - 0.15) { enger.push([w.id, w.w, Math.round(b * 10) / 10]); w.w = Math.round(b * 10) / 10; }
  }
  return { gerueckt: dabei.size, schub, enger };
}
