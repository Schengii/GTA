/**
 * Bahnanlagen neben den Gleisen: erhöhte Bahnsteige (als Aufschüttung mit senkrechten Seiten, siehe `Cut`), Fahrleitung und ihre Masten. Lage der Steige und
 * Gleise aus OpenStreetMap; die Karte nennt selten eine Höhe und fast nie einen Mast, beides folgt der Bauart der Strecke.
 */
import { EBENE_STEIGE, NIEDRIG, mastplatz, steige as STEIGE } from './korrektur.mjs';
import { spurfrei } from './spurfrei.mjs';
import { isBridge, isRail, isTunnel } from './strassen.mjs';

const hyp = Math.hypot, num = (v) => parseFloat(v) || 0;
/** Steighöhe über der Schiene: Straßenbahn (Niederflur), Stadtbahn (Hochflur), Eisenbahn. */
const HOCH = { tram: 0.22, light_rail: 0.88, rail: 0.76, narrow_gauge: 0.3 };
/** Länge der Rampe an beiden Enden eines Steigs. */
const RAMPE = (h) => Math.max(2.5, h * 9);

/** Segmente aller oberirdischen Gleise in einem Raster zu 20 m. */
function gleisnetz(gleise) {
  const zelle = new Map(), Z = 20, key = (i, j) => i * 65536 + j;
  for (const w of gleise) for (let i = 1; i < w.p.length; i++) { const [a, b] = [w.p[i - 1], w.p[i]], s = { w, i, a, b }, l = Math.max(1, Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / 10)), da = new Set(); for (let k = 0; k <= l; k++) { const q = key(Math.floor((a[0] + ((b[0] - a[0]) * k) / l) / Z), Math.floor((a[1] + ((b[1] - a[1]) * k) / l) / Z)); if (da.has(q)) continue; da.add(q); if (!zelle.has(q)) zelle.set(q, []); zelle.get(q).push(s); } }
  const lot = (s, x, z) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], u = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz || 1))), px = s.a[0] + dx * u, pz = s.a[1] + dz * u; return { d: hyp(px - x, pz - z), x: px, z: pz, u, s }; };
  /** Nächstes Gleis im Umkreis von 20 m, für das `f` gilt. */
  const nah = (x, z, f = () => true) => { let best = null; const i = Math.floor(x / Z), j = Math.floor(z / Z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of zelle.get(key(i + a, j + b)) ?? []) { if (!f(s.w)) continue; const q = lot(s, x, z); if (!best || q.d < best.d) best = q; } return best; };
  return { nah };
}

/** Bahnsteige als Aufschüttungen: Umriss, Höhenprofil längs des Gleises, dazu die Kante mit ihrem weißen Streifen. */
export function bahnsteige(D, H) {
  const gleise = D.wege.filter((w) => isRail(w.t) && !isTunnel(w.t) && !isBridge(w.t)), netz = gleisnetz(gleise), out = [];
  const flaechen = [...D.wege.filter((w) => w.zu && w.p.length > 3).map((w) => ({ id: w.id, t: w.t, r: STEIGE.get(w.id)?.ring ?? w.p })), ...D.flaechen.map((f) => ({ id: f.id, t: f.t, r: f.aussen[0] }))].filter((f) => f.t.railway === 'platform' && !isTunnel(f.t) && !isBridge(f.t) && !(num(f.t.layer) > 0) && !(num(f.t.level) < 0));
  for (const { id, t, r: ring } of flaechen) {
    const eigen = STEIGE.get(id);
    const r = ring.slice(0, hyp(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) < 0.05 ? -1 : undefined), lote = r.map(([x, z]) => netz.nah(x, z)).filter(Boolean).sort((a, b) => a.d - b.d); if (lote.length < 3 || lote[0].d > 4) continue;
    const art = lote[0].s.w.t.railway, hoch = NIEDRIG.get(id) || num(t.height) || HOCH[art === 'subway' ? 'light_rail' : art]; if (hoch < 0.12) continue; const flach = art === 'tram' || NIEDRIG.has(id);
    // Längsachse: Hauptrichtung des Umrisses, Mitte je Schnitt
    const n = r.length, mx = r.reduce((s, p) => s + p[0], 0) / n, mz = r.reduce((s, p) => s + p[1], 0) / n; let xx = 0, xz = 0, zz = 0; for (let i = 0; i < n; i++) { const [a, b] = [r[i], r[(i + 1) % n]], l = hyp(b[0] - a[0], b[1] - a[1]), dx = b[0] - a[0], dz = b[1] - a[1]; xx += l * dx * dx; xz += l * dx * dz; zz += l * dz * dz; }
    const w = Math.atan2(2 * xz, xx - zz) / 2, dreh = eigen && Math.cos(w) * eigen.u[0] + Math.sin(w) * eigen.u[1] < 0 ? -1 : 1, ux = Math.cos(w) * dreh, uz = Math.sin(w) * dreh, st = r.map(([x, z]) => (x - mx) * ux + (z - mz) * uz), s0 = Math.min(...st), s1 = Math.max(...st); if (s1 - s0 < 8) continue;
    const mitte = (s) => { const v = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = st[i], b = st[j]; if (a > s === b > s) continue; const k = (s - a) / (b - a), x = r[i][0] + (r[j][0] - r[i][0]) * k, z = r[i][1] + (r[j][1] - r[i][1]) * k; v.push(-(x - mx) * uz + (z - mz) * ux); } if (!v.length) return null; const q = (Math.min(...v) + Math.max(...v)) / 2; return [mx + ux * s - uz * q, mz + uz * s + ux * q]; };
    const ramp = Math.min(RAMPE(hoch), (s1 - s0) / 4), eben = EBENE_STEIGE.get(id), [r0, r1] = eigen?.rampe ?? (eben ? [4, 4] : [ramp, ramp]), stellen = [s0 + 0.05, ...(r0 ? [s0 + r0] : []), ...(r1 ? [s1 - r1] : []), s1 - 0.05]; for (let s = s0 + r0 + 8; s < s1 - r1 - 3; s += 8) stellen.push(s); if (eigen) for (let s = s0 + 4; s < s1 - 2; s += 4) stellen.push(s + 0.013); stellen.sort((a, b) => a - b);
    const schiene = (x, z) => { const q = netz.nah(x, z); return q ? H(q.x, q.z) + (q.s.w.t.railway === 'tram' ? 0.02 : 0.2) : H(x, z); };
    const line = stellen.map((s, i) => { const m = mitte(s); return m && [m[0], eigen ? eigen.hoehe(...m) : i === 0 || i === stellen.length - 1 ? H(...m) + 0.1 : eben ?? schiene(...m) + hoch, m[1]]; }).filter(Boolean); if (line.length < 4) continue;
    // Kante: Seiten des Umrisses dicht am Gleis, der Streifen liegt 40 cm dahinter
    const kanten = []; let f = 0; for (let i = 0; i < n; i++) { const [a, b] = [r[i], r[(i + 1) % n]]; f += a[0] * b[1] - b[0] * a[1]; }
    for (let i = 0; i < n && !eigen; i++) { const [a, b] = [r[i], r[(i + 1) % n]], l = hyp(b[0] - a[0], b[1] - a[1]), q = netz.nah((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (l < 1.5 || !q || q.d > 3.2) continue; const nx = (-(b[1] - a[1]) / l) * Math.sign(f), nz = ((b[0] - a[0]) / l) * Math.sign(f), v = flach ? 0.35 : 0.75; kanten.push([a, b].map((p) => [p[0] + nx * v, p[1] + nz * v])); }
    out.push({ ring: r, line, belag: [], steig: true, kanten, breit: flach ? 20 : 12 });
  }
  return out;
}

/** Abstand der Masten längs des Gleises, kleinster Abstand zweier Masten, Schrittweite der Suche quer. */
const FELD = 34, MIN = 13;
/** Masten der Fahrleitung: [Mast x, z, Gleis x, z, Bauart 0 Straßen- und Stadtbahn, 1 Eisenbahn]. Ein Mast steht außen neben seinem Gleis, nie auf einer Fahrbahn, einem Gleis oder in einem Haus. */
export function fahrleitung(D, strassen, unter, R, BIT) {
  const gleise = D.wege.filter((w) => isRail(w.t) && !isTunnel(w.t)), netz = gleisnetz(gleise), spur = spurfrei(strassen), out = [], zelle = new Map(), key = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
  const troege = unter.cuts.filter((c) => c.art === 1).map((c) => ({ r: c.ring, x0: Math.min(...c.ring.map((p) => p[0])), x1: Math.max(...c.ring.map((p) => p[0])), z0: Math.min(...c.ring.map((p) => p[1])), z1: Math.max(...c.ring.map((p) => p[1])) }));
  const imTrog = (x, z) => troege.some((t) => { if (x < t.x0 - 0.5 || x > t.x1 + 0.5 || z < t.z0 - 0.5 || z > t.z1 + 0.5) return false; let on = false; const r = t.r; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; });
  const eng = (x, z) => { const i = Math.floor(x / 20), j = Math.floor(z / 20); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of zelle.get(`${i + a},${j + b}`) ?? []) if (hyp(m[0] - x, m[1] - z) < MIN) return true; return false; };
  for (const w of gleise) {
    if (w.t.electrified !== 'contact_line' || isBridge(w.t)) continue; const s = [0]; for (let i = 1; i < w.p.length; i++) s.push(s[i - 1] + hyp(w.p[i][0] - w.p[i - 1][0], w.p[i][1] - w.p[i - 1][1])); const L = s.at(-1), bahn = w.t.railway === 'rail' ? 1 : 0, weit = bahn ? 3.1 : 2.3; if (L < 12) continue;
    const zahl = Math.max(1, Math.round(L / FELD));
    for (let k = 0; k < zahl; k++) {
      const m = ((k + 0.5) * L) / zahl, i = Math.max(1, s.findIndex((v) => v >= m)), u = (m - s[i - 1]) / (s[i] - s[i - 1] || 1), [a, b] = [w.p[i - 1], w.p[i]], x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, l = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (imTrog(x, z)) continue;
      let best = null; for (const v of [-1, 1]) for (let d = weit; d < 7; d += 0.7) { const px = x + nx * v * d, pz = z + nz * v * d, n = netz.nah(px, pz, (q) => q !== w); if (n && n.d < weit - 0.15) break; /* dahinter liegt schon das nächste Gleis */ if (spur.tief(px, pz, 0.35) || R.at(px, pz) & BIT.haus || imTrog(px, pz)) continue; const wert = d + (n && n.d < 6 ? 2 : 0); if (!best || wert < best.wert) best = { wert, x: px, z: pz }; break; }
      if (!best || eng(best.x, best.z)) continue; const platz = mastplatz(best.x, best.z); if (!platz) continue; const q = platz.length > 2 ? [...platz, bahn] : [...platz, x, z, bahn]; out.push(q); const e = key(best.x, best.z); if (!zelle.has(e)) zelle.set(e, []); zelle.get(e).push(q);
    }
  }
  return out;
}
