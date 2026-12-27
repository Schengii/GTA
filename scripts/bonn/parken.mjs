/**
 * Stellplätze aus der Karte: Parkstreifen am Fahrbahnrand (`parking:left` …), Parkbuchten neben der Straße, einzeln eingetragene Plätze und
 * Parkplätze (Reihen entlang der Fahrgassen). Das Spiel stellt dort abgestellte Autos hin. Straßen ohne Angabe bleiben leer.
 */
import { BIT } from './raster.mjs';
import { RANK, isBridge, isTunnel } from './strassen.mjs';

/** Art eines Platzes: längs, quer oder schräg zur Straße; Raum je Wagen (m) und halbe Maße des Wagens beim Prüfen. */
const LAENGS = 0, QUER = 1, SCHRAEG = 2, SCHRITT = [5.9, 2.6, 3], HL = 2.25, HB = 0.95;
const imRing = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
const zufall = (x, z, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
const laenge = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
/** Punkt und Richtung nach `s` Metern. */
const auf = (p, s) => { for (let i = 1; ; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dz) || 1e-6; if (s <= l || i === p.length - 1) return [p[i - 1][0] + (dx / l) * s, p[i - 1][1] + (dz / l) * s, dx / l, dz / l]; s -= l; } };

/** `flaechen`: Parkflächen `{ t, r: Ringe }`, `quer`: Überwege `{ x, z, w }`. Ergebnis: `[x, z, Drehung 0–255, Art]`. */
export function stellplaetze(strassen, flaechen, quer, punkte, R) {
  const out = [], Z = 8, feld = new Map(), key = (x, z) => Math.floor(x / Z) * 100003 + Math.floor(z / Z);
  const G = 40, netz = new Map(), gk = (i, j) => i * 100003 + j; // Straßenstücke in Feldern zu 40 m
  const wege = strassen.filter((w) => !isTunnel(w.t) && !isBridge(w.t)); for (const w of wege) { let s = 0; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], [bx, bz] = w.p[i], l = Math.hypot(bx - ax, bz - az); if (l < 0.01) continue; const q = { w, ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, s, k: RANK[w.t.highway] }; s += l; for (let a = Math.floor((Math.min(ax, bx) - 9) / G); a <= Math.floor((Math.max(ax, bx) + 9) / G); a++) for (let b = Math.floor((Math.min(az, bz) - 9) / G); b <= Math.floor((Math.max(az, bz) + 9) / G); b++) { const e = netz.get(gk(a, b)); if (e) e.push(q); else netz.set(gk(a, b), [q]); } } }
  const nah = (x, z) => netz.get(gk(Math.floor(x / G), Math.floor(z / G))) ?? [], abst = (q, x, z) => { const u = Math.max(0, Math.min(q.l, (x - q.ax) * q.dx + (z - q.az) * q.dz)); return Math.hypot(q.ax + q.dx * u - x, q.az + q.dz * u - z); };
  /** Stellt einen Platz auf, wenn dort Raum ist; `rand`: so weit darf der Wagen auf die Fahrbahn ragen (m), `selbst`: Straße, an der er steht. */
  const setzen = (x, z, dx, dz, art, rand = 0, selbst = null) => {
    for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 0, 1]) { const px = x + dx * HL * a - dz * HB * b, pz = z + dz * HL * a + dx * HB * b; if (R.at(px, pz) & (BIT.haus | BIT.wasser | BIT.bahn)) return false; for (const q of nah(px, pz)) if (q.w !== selbst && abst(q, px, pz) < q.w.w / 2 - (q.k === 7 ? 0.3 : 0.1) - rand) return false; }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of feld.get(key(x + i * Z, z + j * Z)) ?? []) { // Rechtecke zweier Wagen
      const ex = o[0] - x, ez = o[1] - z; if (ex * ex + ez * ez > 26) continue; const sep = (ux, uz) => { const c = Math.abs(ux * dx + uz * dz), s = Math.abs(-ux * dz + uz * dx), c2 = Math.abs(ux * o[2] + uz * o[3]), s2 = Math.abs(-ux * o[3] + uz * o[2]); return Math.abs(ex * ux + ez * uz) > c * HL + s * HB + c2 * HL + s2 * HB + 0.12; }; if (!(sep(dx, dz) || sep(-dz, dx) || sep(o[2], o[3]) || sep(-o[3], o[2]))) return false; }
    const k = key(x, z), v = [x, z, dx, dz]; if (feld.has(k)) feld.get(k).push(v); else feld.set(k, [v]); out.push([x, z, Math.round((Math.atan2(dx, dz) / (2 * Math.PI)) * 256) & 255, art]); return true;
  };
  /** Wagen quer oder schräg: meist mit der Nase zum Rand. */
  const richtung = (art, tx, tz, seite, x, z) => { if (art === LAENGS) return seite > 0 ? [tx, tz] : [-tx, -tz]; const nx = -tz * seite, nz = tx * seite, f = zufall(x, z, 5) < 0.72 ? 1 : -1; if (art === QUER) return [nx * f, nz * f]; const g = seite > 0 ? 1 : -1, sx = (tx * g + nx) * Math.SQRT1_2, sz = (tz * g + nz) * Math.SQRT1_2; return [sx, sz]; };
  const artVon = (t, breit) => (/perpendicular/.test(t) ? QUER : /diagonal/.test(t) ? SCHRAEG : /parallel/.test(t) ? LAENGS : breit > 4.1 ? QUER : LAENGS);

  // Einzeln eingetragene Plätze
  const rechteck = (r) => { let best = null; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const dx = r[i][0] - r[j][0], dz = r[i][1] - r[j][1], l = Math.hypot(dx, dz); if (l < 1) continue; const c = dx / l, s = dz / l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, z] of r) { const a = x * c + z * s, b = -x * s + z * c; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } const F = (a1 - a0) * (b1 - b0); if (!best || F < best.F) best = { F, c, s, L: a1 - a0, B: b1 - b0, x: ((a0 + a1) / 2) * c - ((b0 + b1) / 2) * s, z: ((a0 + a1) / 2) * s + ((b0 + b1) / 2) * c }; } if (best && best.B > best.L) { [best.L, best.B] = [best.B, best.L]; [best.c, best.s] = [-best.s, best.c]; } return best; };
  for (const f of flaechen) if (f.t.amenity === 'parking_space' && f.t.parking !== 'underground') { const q = rechteck(f.r[0]); if (!q || q.L < 3.8 || q.L > 9 || q.B > 4.5) continue; const v = zufall(q.x, q.z, 5) < 0.5 ? 1 : -1; setzen(q.x, q.z, q.c * v, q.s * v, QUER, 0.4); }
  // Parkbuchten neben der Straße: der Reihe nach entlang der nächsten Straße
  const bucht = (f) => {
    const r = f.r[0], cx = r.reduce((s, p) => s + p[0], 0) / r.length, cz = r.reduce((s, p) => s + p[1], 0) / r.length, w = f.t.orientation ?? ''; let nahe = null, d0 = 16;
    for (const q of nah(cx, cz)) { const d = abst(q, cx, cz) + (q.k === 7 ? 1.5 : 0); if (d < d0) { d0 = d; nahe = q.w; } } if (!nahe) return 0;
    let s0 = 1e9, s1 = -1e9, seite = 0; const p = nahe.p, dicht = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let k = 0; k < n; k++) dicht.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    for (const [x, z] of dicht) { let s = 0, best = 1e9, at = 0, v = 0; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dz) || 1e-6, u = Math.max(0, Math.min(l, ((x - p[i - 1][0]) * dx + (z - p[i - 1][1]) * dz) / l)), d = Math.hypot(p[i - 1][0] + (dx / l) * u - x, p[i - 1][1] + (dz / l) * u - z); if (d < best) { best = d; at = s + u; v = (-dz * (x - p[i - 1][0]) + dx * (z - p[i - 1][1])) / l; } s += l; } s0 = Math.min(s0, at); s1 = Math.max(s1, at); seite += Math.sign(v); }
    seite = Math.sign(seite) || 1; const schnitt = (s) => { const [x, z, tx, tz] = auf(p, s); let a = null, b = null; for (let d = 0.5; d < 14; d += 0.25) if (imRing(r, x - tz * d * seite, z + tx * d * seite)) { a ??= d; b = d; } else if (a !== null) break; return a === null ? null : { x, z, tx, tz, m: (a + b) / 2, breit: b - a + 0.25 }; };
    const proben = []; for (let s = s0 + 0.5; s < s1; s += Math.max(1, (s1 - s0) / 9)) { const q = schnitt(s); if (q) proben.push(q.breit); } if (!proben.length) return 0; proben.sort((a, b) => a - b); const breit = proben[proben.length >> 1], art = artVon(w, breit), l = s1 - s0, viel = +f.t.capacity || Infinity, n = Math.min(viel, Math.max(1, Math.floor((l + 0.5) / SCHRITT[art]))), step = l / n; let da = 0;
    for (let i = 0; i < n; i++) { const q = schnitt(s0 + (i + 0.5) * step); if (!q || q.breit < (art === LAENGS ? 1.5 : 3)) continue; const d = art === LAENGS ? q.m : Math.max(q.m, q.m - q.breit / 2 + 2.45), x = q.x - q.tz * d * seite, z = q.z + q.tx * d * seite, [hx, hz] = richtung(art, q.tx, q.tz, seite, x, z); if (setzen(x, z, hx, hz, art, 0.35)) da++; }
    return da;
  };
  for (const f of flaechen) if (f.t.amenity === 'parking' && /^(street_side|lane|on_kerb|half_on_kerb)$/.test(f.t.parking ?? '')) bucht(f);
  // Parkplätze: beidseits der Fahrgassen, ohne Gassen in Reihen entlang der langen Seite
  for (const f of flaechen) {
    if (f.t.amenity !== 'parking' || !/^(surface|carports|sheds|)$/.test(f.t.parking ?? '') || f.t.access === 'no') continue; const r = f.r[0], loch = f.r.slice(1), drin = (x, z) => imRing(r, x, z) && !loch.some((q) => imRing(q, x, z)), xs = r.map((p) => p[0]), zs = r.map((p) => p[1]), art = artVon(f.t.orientation ?? 'perpendicular', 5);
    const passt = (x, z, dx, dz) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => drin(x + dx * 2 * a - dz * 0.7 * b, z + dz * 2 * a + dx * 0.7 * b)), n0 = out.length, gassen = new Set(); for (let x = Math.min(...xs); x < Math.max(...xs) + G; x += G) for (let z = Math.min(...zs); z < Math.max(...zs) + G; z += G) for (const q of nah(x, z)) if (q.k === 7) gassen.add(q.w);
    for (const w of gassen) for (const seite of [1, -1]) { const L = laenge(w.p), halb = Math.max(2.6, Math.min(3.2, w.w / 2)); for (let s = 1.5; s < L - 0.5; s += SCHRITT[art]) { const [x, z, tx, tz] = auf(w.p, s), d = halb + (art === LAENGS ? 1.05 : art === QUER ? 2.4 : 2.2), px = x - tz * d * seite, pz = z + tx * d * seite, [hx, hz] = richtung(art, tx, tz, seite, px, pz); if (passt(px, pz, hx, hz)) setzen(px, pz, hx, hz, art, 0.1, null); } }
    if (out.length > n0) continue; const q = rechteck(r); if (!q || q.B < 2.2) continue; // Bucht ohne eigene Gasse
    const reihen = q.B < 4.2 ? [[0, LAENGS]] : q.B < 13.5 ? [[-q.B / 2 + 2.5, QUER]] : Array.from({ length: Math.floor(q.B / 16) + 1 }, (_, i) => [[-q.B / 2 + 2.5 + i * 16, QUER], [-q.B / 2 + 13.6 + i * 16, QUER]]).flat().filter(([v]) => v < q.B / 2 - 2);
    for (const [v, a] of reihen) for (let u = -q.L / 2 + SCHRITT[a] / 2; u < q.L / 2 - SCHRITT[a] / 2 + 0.1; u += SCHRITT[a]) { const x = q.x + q.c * u - q.s * v, z = q.z + q.s * u + q.c * v, g = zufall(x, z, 5) < 0.5 ? 1 : -1, [dx, dz] = a === LAENGS ? [q.c, q.s] : [-q.s * g, q.c * g]; if (passt(x, z, dx, dz)) setzen(x, z, dx, dz, a, 0.1); }
  }
  // Streifen am Fahrbahnrand; Abstand zu Kreuzungen, Überwegen, Haltestellen und Einfahrten
  const halt = [...quer.map((q) => [q.x, q.z, 7]), ...punkte.filter((p) => p.t.highway === 'bus_stop' || p.t.railway === 'tram_stop').map((p) => [p.x, p.z, 16])], hf = new Map(); for (const h of halt) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = gk(Math.floor(h[0] / 20) + i, Math.floor(h[1] / 20) + j); if (hf.has(k)) hf.get(k).push(h); else hf.set(k, [h]); }
  for (const w of wege) {
    const t = w.t, k = RANK[t.highway]; if (k > 6 || k < 2) continue; const L = laenge(w.p), ecken = []; { let s = 0; w.p.forEach((p, i) => { if (i) s += Math.hypot(p[0] - w.p[i - 1][0], p[1] - w.p[i - 1][1]); if (w.kreuz?.includes(i)) ecken.push(s); }); }
    for (const [name, seite] of [['right', 1], ['left', -1]]) {
      const v = t[`parking:${name}`] ?? t['parking:both']; if (!/^(lane|yes|on_kerb|half_on_kerb|shoulder|parallel)$/.test(v ?? '') || /no_(parking|stopping)/.test(t[`parking:${name}:restriction`] ?? t['parking:both:restriction'] ?? '')) continue;
      const art = artVon(t[`parking:${name}:orientation`] ?? t['parking:both:orientation'] ?? 'parallel', 0), tief = art === LAENGS ? 1 : 2.35, d = v === 'on_kerb' || v === 'shoulder' ? w.w / 2 + tief + 0.1 : v === 'half_on_kerb' ? w.w / 2 + tief - 0.45 : w.w / 2 - tief;
      for (let s = 4; s < L - 4; s += SCHRITT[art]) { if (ecken.some((e) => Math.abs(e - s) < 9)) continue; const [x, z, tx, tz] = auf(w.p, s), [, , vx, vz] = auf(w.p, Math.max(0, s - 7)), [, , nx, nz] = auf(w.p, Math.min(L, s + 7)); if (vx * nx + vz * nz < 0.96) continue; // in engen Kurven parkt niemand
        const px = x - tz * d * seite, pz = z + tx * d * seite; if ((hf.get(gk(Math.floor(px / 20), Math.floor(pz / 20))) ?? []).some((h) => Math.hypot(h[0] - px, h[1] - pz) < h[2])) continue; const [hx, hz] = richtung(art, tx, tz, seite, px, pz); setzen(px, pz, hx, hz, art, 0, w); }
    }
  }
  return out;
}
