/**
 * Baujahr je Haus: bekannt aus der Karte (`start_date`) und den Denkmallisten der Stadt (Wikipedia), sonst geschätzt aus dem Zensus 2022
 * (Gebäude nach Baujahrzehnt je 100 m, Destatis, dl-de/by-2-0). Der Zensus sagt, wie viele Häuser eines Jahrzehnts in der Zelle stehen; welche das sind,
 * entscheiden Geschosshöhe, Dachform, Reihe und Nachbarn. Dazu die an Fotos gemessenen Wandfarben (`wandfarben.json`, siehe docs/BONN-VORLAGEN.md).
 */
import fs from 'node:fs';
import path from 'node:path';
import { E0, N0, lonLatToUtm } from './geo.mjs';
import { houseInfo } from './haeuser.mjs';
import { WANDFARBEN } from './korrektur.mjs';

/** Mitte der Baujahrklassen des Zensus. */
const KLASSE = [1892, 1932, 1955, 1965, 1975, 1985, 1995, 2005, 2012, 2019], GRENZE = [1919, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2016, 3000];
export const hausKey = (h) => `${Math.round(h.x * 10)},${Math.round(h.z * 10)}`;

// ---------------------------------------------------------------- europäisches Gitter (LAEA, EPSG:3035)
const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EX = Math.sqrt(E2), q = (s) => (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - EX * s) / (1 + EX * s)) / (2 * EX));
const QP = q(1), P0 = (52 * Math.PI) / 180, B0 = Math.asin(q(Math.sin(P0)) / QP), RQ = A * Math.sqrt(QP / 2), D0 = (A * Math.cos(P0)) / (Math.sqrt(1 - E2 * Math.sin(P0) ** 2) * RQ * Math.cos(B0));
export function lonLatToLaea(lon, lat) {
  const b = Math.asin(q(Math.sin((lat * Math.PI) / 180)) / QP), l = ((lon - 10) * Math.PI) / 180, B = RQ * Math.sqrt(2 / (1 + Math.sin(B0) * Math.sin(b) + Math.cos(B0) * Math.cos(b) * Math.cos(l)));
  return [4321000 + B * D0 * Math.cos(b) * Math.sin(l), 3210000 + (B / D0) * (Math.cos(B0) * Math.sin(b) - Math.sin(B0) * Math.cos(b) * Math.cos(l))];
}
/** Spielmeter → Länge/Breite (Newton über die Hinrechnung). */
export function toLonLat(x, z) {
  let lon = 7.1, lat = 50.73; const e = x + E0, n = N0 - z;
  for (let i = 0; i < 6; i++) { const [a, b] = lonLatToUtm(lon, lat), [a1, b1] = lonLatToUtm(lon + 1e-4, lat), [a2, b2] = lonLatToUtm(lon, lat + 1e-4), m = (a1 - a) / 1e-4, o = (a2 - a) / 1e-4, p = (b1 - b) / 1e-4, r = (b2 - b) / 1e-4, t = m * r - o * p; lon += ((e - a) * r - o * (n - b)) / t; lat += (m * (n - b) - p * (e - a)) / t; }
  return [lon, lat];
}
const zelle = (x, z) => { const [e, n] = lonLatToLaea(...toLonLat(x, z)); return [Math.floor(e / 100), Math.floor(n / 100)]; };

// ---------------------------------------------------------------- Denkmallisten
const strasse = (s) => s.toLowerCase().replace(/straße|strasse|str\.?(?=\s|$)/g, 'str').replace(/[^a-zäöüß0-9]/g, '');
/** „Lennéstraße 39–41“, „Adenauerallee 13/15“, „Adolfstraße 45 / Am Frankenbad 2“ → einzelne Adressen. */
export function adressen(s) {
  const out = []; let name = '';
  for (const teil of (s ?? '').split(/\s*[;,/]\s*|\s+und\s+/)) {
    const m = /^(.*?)\s*(\d+)\s*([a-z])?(?:\s*[–-]\s*(\d+)\s*([a-z])?)?$/i.exec(teil.trim()); if (!m) continue; if (m[1].trim()) name = strasse(m[1]); if (!name) continue;
    const a = +m[2], b = m[4] ? +m[4] : a; if (b < a || b - a > 60) { out.push(`${name} ${a}${(m[3] ?? '').toLowerCase()}`); continue; }
    for (let k = a; k <= b; k += b > a ? 2 : 1) out.push(`${name} ${k}${k === a ? (m[3] ?? '').toLowerCase() : k === b ? (m[5] ?? '').toLowerCase() : ''}`); if (b > a && (b - a) % 2) out.push(`${name} ${b}`);
  }
  return out;
}
/** Baujahr aus einer Angabe wie „1896/97“, „Ende 19. Jh.“; `sort` = Sortierwert der Liste. 0 = unbekannt. */
export function baujahr(t, sort) {
  let m = /(1[0-9]{3}|20[0-2][0-9])/.exec(t); if (m) return +m[1];
  m = /(\d{2})\.?\s*(?:Jh|Jahrh)/.exec(t); if (m) return (+m[1] - 1) * 100 + (/Ende|2\. H|letzt|spät/i.test(t) ? 80 : /Anfang|1\. H|früh/i.test(t) ? 15 : 50);
  m = /(\d{4})/.exec(sort ?? ''); return m ? +m[1] : 0;
}
const KEINHAUS = /kreuz|stein\b|brunnen|bildstock|grab|mauer|torbogen|plastik|skulptur|treppen|pavillon|park|garten|friedhof|säule|denkmal|brücke|tor\b/i;
const innen = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };

/** Farbe der Gefache: Bei dichtem Gebälk misst `wandfarben.mjs` die Balken, dann zählt der hellere Wert, sonst Kalkweiß. */
const gefach = (wand, stuck) => { const hell = (c) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.6 + (c & 255) * 0.1, bunt = (c) => ((c >> 16) & 255) - (c & 255); return hell(wand) > 190 || (hell(wand) > 110 && bunt(wand) > 55) ? wand : hell(stuck) > 190 ? stuck : 0; };
/** Alle Häuser (`h.l` Bauteile, `h.t` Merkmale) → Map Schlüssel → [Baujahr, bekannt?, Wandfarbe, Stuckfarbe, Fachwerk?]. */
export function baujahre(dir, haeuser, log = () => {}) {
  const fachwerk = new Set(JSON.parse(fs.readFileSync(new URL('./fachwerk.json', import.meta.url), 'utf8'))), farben = JSON.parse(fs.readFileSync(new URL('./wandfarben.json', import.meta.url), 'utf8')), liste = JSON.parse(fs.readFileSync(path.join(dir, 'denkmale.json'), 'utf8'));
  const H = haeuser.map((h) => { const i = houseInfo(h.l, h.t); return { h, x: h.x, z: h.z, eave: i.eave, foot: i.foot, flat: i.flat, levels: +(h.t['building:levels'] ?? 0) || 0, adr: i.adr, fn: i.fn, wohnen: /_1\d{3}$/.test(i.fn) || /Wohn/.test(i.art ?? ''), jahr: 0, fest: false, farbe: 0, stuck: 0, fach: false }; });
  const nachAdr = new Map(), feld = new Map(), fk = (x, z) => `${Math.floor(x / 25)},${Math.floor(z / 25)}`;
  for (const i of H) { for (const a of i.adr.split(';').flatMap((s) => adressen(s))) { if (!nachAdr.has(a)) nachAdr.set(a, []); nachAdr.get(a).push(i); } const k = fk(i.x, i.z); if (!feld.has(k)) feld.set(k, []); feld.get(k).push(i); const y = /(\d{4})/.exec(h0(i).start_date ?? '')?.[1]; if (y) { i.jahr = +y; i.fest = true; } }
  const um = (x, z, r) => { const out = []; for (let a = Math.floor((x - r) / 25); a <= Math.floor((x + r) / 25); a++) for (let b = Math.floor((z - r) / 25); b <= Math.floor((z + r) / 25); b++) out.push(...(feld.get(`${a},${b}`) ?? [])); return out; };
  let treffer = 0, gefaerbt = 0;
  for (const d of liste) {
    const l = new Set(adressen(d.adr).flatMap((a) => nachAdr.get(a) ?? []).filter((i) => d.x === undefined || Math.hypot(i.x - d.x, i.z - d.z) < 60));
    if (d.x !== undefined && !KEINHAUS.test(d.was + ' ' + d.text.slice(0, 40))) for (const i of um(d.x, d.z, 40)) if (i.foot > 30 && i.h.l.some((p) => p.umriss.some((r) => innen(r, d.x, d.z)))) l.add(i);
    if (KEINHAUS.test(d.was) && d.x === undefined) continue; const f = d.bild && farben[d.bild], fach = fachwerk.has(d.bild) || /fachwerk(haus|bau|hof|geb)/i.test(d.text + ' ' + d.was);
    for (const i of l) { if (i.foot < 30) continue; if (!i.fest) { treffer++; i.jahr = d.jahr || (fach ? 1790 : 1895); i.fest = true; } if (fach && i.eave < 9) i.fach = true; if (f && !i.farbe) { i.farbe = f[0]; i.stuck = f[1] ?? 0; gefaerbt++; } }
  }
  for (const w of WANDFARBEN) for (const i of um(...w.um, 40)) if (i.h.l.some((p) => p.umriss.some((r) => innen(r, ...w.um)))) i.farbe = w.farbe; // vor Ort anders als vermutet
  // Zensus: Zählung je Zelle
  const zensus = new Map(JSON.parse(fs.readFileSync(path.join(dir, 'zensus.json'), 'utf8')).map((c) => [`${c[0]},${c[1]}`, c.slice(2)])), zellen = new Map(), ecken = new Map();
  for (const i of H) { if (i.foot < 40 || i.eave < 2.3 || (!i.wohnen && !i.fest)) continue; const [a, b] = zelle(i.x, i.z), k = `${a},${b}`; if (!zellen.has(k)) zellen.set(k, { a, b, l: [] }); zellen.get(k).l.push(i); for (const p of i.h.l) for (const r of p.umriss) for (const [x, z] of r) { const e = `${Math.round(x * 4)},${Math.round(z * 4)}`; if (!ecken.has(e)) ecken.set(e, new Set()); ecken.get(e).add(i); } }
  const nachbarn = (i) => { const s = new Set(); for (const p of i.h.l) for (const r of p.umriss) for (const [x, z] of r) for (const n of ecken.get(`${Math.round(x * 4)},${Math.round(z * 4)}`) ?? []) if (n !== i) s.add(n); return [...s]; };
  for (const c of zellen.values()) {
    let q = zensus.get(`${c.a},${c.b}`); if (!q || q.reduce((s, v) => s + v, 0) < 2) { q = Array(KLASSE.length).fill(0); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) (zensus.get(`${c.a + u},${c.b + v}`) ?? []).forEach((n, k) => { q[k] += n; }); }
    const summe = q.reduce((s, v) => s + v, 0), offen = c.l.filter((i) => !i.fest); if (!summe || !offen.length) continue;
    const rest = q.map((v) => (v / summe) * c.l.length); for (const i of c.l) if (i.fest) rest[GRENZE.findIndex((g) => i.jahr < g)]--; for (let k = 0; k < rest.length; k++) rest[k] = Math.max(0, rest[k]);
    for (const i of offen) {
      const n = nachbarn(i); i.zahl = i.levels ? Math.max(-2.5, Math.min(2.5, ((i.eave - 0.3) / i.levels - 3.15) * 3.5)) : 0; if (i.flat) i.zahl -= 1.6; if (i.eave > 20) i.zahl -= 3; if (i.foot > 380) i.zahl -= 0.9; if (n.length > 1 && i.eave > 9.5 && i.foot < 260) i.zahl += 0.6;
      for (const m of n) if (m.fest) i.zahl += m.jahr < 1919 ? 0.6 : -0.4; i.zahl += Math.sin(i.x * 12.9898 + i.z * 78.233) * 0.3;
    }
    offen.sort((a, b) => b.zahl - a.zahl); const s = rest.reduce((a, v) => a + v, 0) || 1; let k = 0, bis = (rest[0] / s) * offen.length;
    offen.forEach((i, n) => { while (n + 0.5 > bis && k < rest.length - 1) bis += (rest[++k] / s) * offen.length; i.jahr = KLASSE[k] + ((n * 7) % 9) - 4; });
  }
  // Ohne Wohnraum und ohne Zählung: wie die nächsten Nachbarn
  for (const i of H) { if (i.jahr || i.foot < 40) continue; let b = null, d = 45; for (const n of um(i.x, i.z, 45)) if (n.jahr && n.foot >= 40) { const e = Math.hypot(n.x - i.x, n.z - i.z); if (e < d) { d = e; b = n; } } if (b) i.jahr = -b.jahr; }
  const out = new Map(); for (const i of H) if (i.jahr || i.farbe) out.set(hausKey(i.h), [Math.abs(i.jahr), i.fest ? 1 : 0, i.fach ? gefach(i.farbe, i.stuck) : i.farbe, i.stuck, i.fach ? 1 : 0]);
  const je = Array(KLASSE.length).fill(0); for (const i of H) if (i.jahr > 0) je[GRENZE.findIndex((g) => i.jahr < g)]++; log(`Baujahre: ${out.size} Häuser, ${treffer} aus Denkmallisten, ${gefaerbt} mit gemessener Farbe, ${H.filter((i) => i.fach).length} mit Fachwerk; je Klasse ${je.join(' ')}`);
  return out;
}
const h0 = (i) => i.h.t ?? {};
