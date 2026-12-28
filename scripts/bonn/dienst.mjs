/**
 * Standplätze der Dienstwagen in Bonn als `src/bonn/dienstOrte.ts`: Taxis an ihren Halteplätzen, Streifenwagen vor Polizeiwachen, Lösch- und Rettungswagen an
 * Feuer- und Rettungswachen, Rettungswagen vor Krankenhäusern, Müllwagen auf Betriebshöfen. Orte aus OpenStreetMap; der Platz davor wird aus den fertigen
 * Kacheln gesucht (Hof oder Parkfläche, frei von Häusern, Zäunen, Bäumen, Straßen und Stellplätzen). Nach jedem Neubau von Kacheln und nach `orte.mjs` neu laufen lassen:
 *   node --no-warnings scripts/bonn/dienst.mjs <Datenordner> (rund zehn Sekunden)
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import zlib from 'node:zlib';
import { runnerImport } from 'vite';
import { Ground as G, LOW, LineKind, Style, ThingKind as T, readTile } from '../../src/bonn/format.ts';
import { FREIZEIT, readOrte } from '../../src/bonn/freizeit.ts';
import { LANDMARKS, frame, toWorld } from '../../src/bonn/landmarks.ts';
import { isRoad } from './strassen.mjs';

const dir = process.argv[2]; if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }
const SIZE = 248, D = v8.deserialize(fs.readFileSync(path.join(dir, 'daten.v8'))), kacheln = new Map(), HOF = new Set([...LOW, G.beton, G.hofgrau, G.pflaster, G.gehasphalt, G.schotter]);
/** Länge und Breite je Wagen (wie `src/bonn/einsatz.ts`). */
const MASS = { Funkstreifenwagen: [5.05, 2], Streifenkombi: [4.8, 1.85], 'Polizei-Gruppenwagen': [6, 2.04], Rettungswagen: [6.8, 2.24], Krankentransportwagen: [5.9, 2.04], Notarztwagen: [5.14, 1.96], 'Hilfeleistungslöschfahrzeug': [8.4, 2.5], 'Drehleiter-Bonn': [10.4, 2.5], Kommandowagen: [5.9, 2.04], Taxikombi: [4.9, 1.88], 'Großraumtaxi': [5.2, 1.96], 'Müllsammelfahrzeug': [9.6, 2.5], Kehrmaschine: [4.4, 1.5] };
const KENNUNG = Object.keys(MASS);
const FLOTTE = {
  polizei: ['Funkstreifenwagen', 'Funkstreifenwagen', 'Streifenkombi', 'Polizei-Gruppenwagen', 'Funkstreifenwagen'],
  feuerwehr: ['Hilfeleistungslöschfahrzeug', 'Kommandowagen', 'Hilfeleistungslöschfahrzeug'], hauptwache: ['Hilfeleistungslöschfahrzeug', 'Drehleiter-Bonn', 'Rettungswagen', 'Notarztwagen', 'Kommandowagen', 'Rettungswagen'],
  rettung: ['Rettungswagen', 'Krankentransportwagen', 'Notarztwagen'], klinik: ['Rettungswagen', 'Krankentransportwagen', 'Rettungswagen'], hof: ['Müllsammelfahrzeug', 'Kehrmaschine', 'Müllsammelfahrzeug', 'Kehrmaschine', 'Müllsammelfahrzeug'],
};
const drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
const drinFlach = (ringe, x, z) => ringe.reduce((n, r) => n ^ drin(r, x, z), false);
const strecke = (ax, az, bx, bz, x, z) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * k - x, az + dz * k - z); };
const mitte = (r) => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];

const beulen = []; for (const l of LANDMARKS) { const f = frame(l); for (const q of l.solids ?? []) { const r = []; for (let i = 0; i < q.ring.length; i += 2) r.push(...toWorld(f, q.ring[i], q.ring[i + 1])); beulen.push(r); } }
/** Platz vor Garagen- und Parkhauseinfahrten bleibt frei: Kreise je Kachel. */
const zufahrt = new Map([...readOrte(new Uint8Array(((b) => (b[0] === 0x1f ? zlib.gunzipSync(b) : b))(fs.readFileSync('public/bonn/orte.bin'))))].map(([k, o]) => { const [cx, cz] = k.split('_').map(Number); return [k, o.orte.filter((q) => /^(Parkhauseinfahrt|Tiefgaragen(einfahrt|tor|gitter|rampe.*))$/.test(FREIZEIT[q.n].name)).map((q) => { const a = (q.ry / 128) * Math.PI; return [cx * SIZE + q.x / 100 + Math.sin(a) * 3.5, cz * SIZE + q.z / 100 + Math.cos(a) * 3.5, 3]; })]; }));
function kachel(cx, cz) {
  const k = `${cx}_${cz}`; if (kacheln.has(k)) return kacheln.get(k); const f = `public/bonn/${k}.bin`; if (!fs.existsSync(f)) { kacheln.set(k, null); return null; }
  let b = fs.readFileSync(f); if (b[0] === 0x1f) b = zlib.gunzipSync(b); const t = readTile(new Uint8Array(b)), ox = cx * SIZE, oz = cz * SIZE, W = (r) => r.map((v, i) => v / 100 + (i % 2 ? oz : ox)), kanten = [], ringe = [];
  const kante = (p, w) => { for (let i = 2; i < p.length; i += 2) kanten.push([p[i - 2], p[i - 1], p[i], p[i + 1], w]); };
  for (const h of t.houses) if (h.style !== Style.dach) for (const s of h.solids) if (s.unten === undefined || s.unten - h.base < 380) { const r = W(s.ring); ringe.push(r); kante([...r, r[0], r[1]], 0.1); }
  for (const l of t.lines) if ([LineKind.zaun, LineKind.mauer, LineKind.treppe, LineKind.gelaender].includes(l.kind)) kante(W(l.pts), 0.1); else if (l.kind === LineKind.hecke) kante(W(l.pts), l.b / 200); else if (l.kind === LineKind.gleis) kante(W(l.pts), 1.8);
  for (const r of beulen) if (r.some((v, i) => i % 2 === 0 && Math.abs(v - ox - SIZE / 2) < SIZE && Math.abs(r[i + 1] - oz - SIZE / 2) < SIZE)) { ringe.push(r); kante([...r, r[0], r[1]], 0.1); }
  for (const c of [...t.cuts.map((q) => q.ring), ...t.water.flatMap((w) => w.rings)]) { const r = W(c); ringe.push(r); kante([...r, r[0], r[1]], 0.3); }
  const v = { kanten, ringe, areas: t.areas.map((a) => ({ kind: a.kind, r: a.rings.map(W) })), dinge: t.things.filter((o) => ![T.senke, T.bodenzeichen].includes(o.kind) && o.kind !== 23).map((o) => [ox + o.x / 100, oz + o.z / 100, o.kind === T.stellplatz ? 2.7 : o.kind === T.laubbaum ? 0.5 : 0.35]).concat(zufahrt.get(k) ?? []), h: (x, z) => { const u = Math.min(65, Math.floor((x - ox) / 3.875 + 1)), w = Math.min(65, Math.floor((z - oz) / 3.875 + 1)); return t.heights[w * 67 + u] / 100; } };
  kacheln.set(k, v); return v;
}
const um = (x, z, r) => { const l = []; for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++) for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++) { const t = kachel(i, j); if (t) l.push(t); } return l; };
const belag = (x, z) => um(x, z, 0)[0]?.areas.find((a) => drinFlach(a.r, x, z))?.kind ?? -1;
const fahrbahn = D.wege.filter((w) => isRoad(w.t) && !w.t.tunnel && w.t.highway !== 'service'), netz = new Map();
for (const w of fahrbahn) for (let i = 1; i < w.p.length; i++) { const [a, b] = [w.p[i - 1], w.p[i]]; for (let x = Math.floor(Math.min(a[0], b[0]) / 100); x <= Math.floor(Math.max(a[0], b[0]) / 100); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / 100); z <= Math.floor(Math.max(a[1], b[1]) / 100); z++) { const k = `${x}_${z}`; netz.set(k, [...(netz.get(k) ?? []), [a, b, w]]); } }
const strassen = (x, z) => { const l = [], cx = Math.floor(x / 100), cz = Math.floor(z / 100); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) l.push(...(netz.get(`${cx + i}_${cz + j}`) ?? [])); return l; };
const offen = (f) => { const b = fs.readFileSync(`public/bonn/${f}`); return new Uint8Array(b[0] === 0x1f ? zlib.gunzipSync(b) : b); };
/** Kein Dienstwagen darf in einen Fahrstreifen ragen, sonst stauen sich Busse und Autos dahinter. */
const spurFrei = (await runnerImport('/scripts/bonn/stellfrei.ts', { configFile: false, logLevel: 'error' })).module.spurFrei(offen('karte.bin'), offen('basis.bin'), offen('bus.bin'));
const orte = [];
/** Passt ein Wagen hierhin? Drei Kreise entlang der Länge, Belag unter allen Ecken; `rand`: Abstand der Wagenmitte zur nächsten Straßenachse. */
function passt(x, z, ry, [L, W], rand) {
  const s = Math.sin(ry), c = Math.cos(ry), r = W / 2 + 0.3, u = L / 2 - W / 2;
  for (const a of [-L / 2, 0, L / 2]) for (const b of [-W / 2, W / 2]) if (!HOF.has(belag(x + s * a + c * b, z + c * a - s * b))) return false;
  const k = [-u, -u / 2, 0, u / 2, u].map((a) => [x + s * a, z + c * a]), l = um(x, z, L);
  for (const [px, pz] of k) { for (const t of l) { if (t.kanten.some((q) => strecke(q[0], q[1], q[2], q[3], px, pz) < r + q[4]) || t.dinge.some((q) => Math.hypot(q[0] - px, q[1] - pz) < r + q[2]) || t.ringe.some((q) => drin(q, px, pz))) return false; } for (const [a, b] of strassen(px, pz)) if (strecke(...a, ...b, px, pz) < rand) return false; for (const o of orte) if (Math.hypot(o.x - px, o.z - pz) < 14) { const [M, V] = MASS[o.art], q = Math.sin(o.ry), e = Math.cos(o.ry), m = (M - V) / 2; if (strecke(o.x - q * m, o.z - e * m, o.x + q * m, o.z + e * m, px, pz) < r + V / 2 + 0.25) return false; } }
  if (!spurFrei(x, z, ry, L, W)) return false; const h = um(x, z, 0)[0].h; return Math.abs(h(x + s * u, z + c * u) - h(x - s * u, z - c * u)) < L * 0.09;
}
const zahl = {}, merke = (art, x, z, ry, was) => { orte.push({ art, x, z, ry }); zahl[was] = (zahl[was] ?? 0) + 1; };
/** Flotte einer Wache auf den Hof davor stellen: so nah wie möglich am Haus, rechtwinklig zur nächsten Wand, gern nebeneinander. */
function wache(m, ring, flotte, was) {
  const kanten = ring ? ring.slice(1).map((p, i) => [...ring[i], ...p]) : um(...m, 45).flatMap((t) => t.kanten).filter((q) => q[4] === 0.1 && strecke(q[0], q[1], q[2], q[3], ...m) < 25); if (!kanten.length) return;
  const eigene = []; for (const art of flotte) {
    let best = null; for (let i = -23; i <= 23; i++) for (let j = -23; j <= 23; j++) {
      const x = m[0] + i * 2.2, z = m[1] + j * 2.2; let d = 1e9, k = null; for (const q of kanten) { const e = strecke(...q.slice(0, 4), x, z); if (e < d && Math.hypot(q[2] - q[0], q[3] - q[1]) > 4) { d = e; k = q; } } if (!k || d > 34) continue;
      const w = eigene.length ? eigene[0].ry : Math.atan2(-(k[3] - k[1]), k[2] - k[0]), nah = eigene.length ? Math.min(...eigene.map((o) => Math.hypot(o.x - x, o.z - z))) : 0, s0 = d + nah * 0.7;
      for (const [ry, quer] of [[w, 0], [w + Math.PI / 2, eigene.length ? 14 : 0]]) { const score = s0 + quer; if (!(best && score >= best.score) && passt(x, z, ry, MASS[art], 6.2)) { best = { score, x, z, ry }; break; } } // gleich ausgerichtet wie der erste
    } if (best) { eigene.push(best); merke(art, best.x, best.z, best.ry, was); }
  } if (!eigene.length) zahl[`${was} ohne Platz`] = (zahl[`${was} ohne Platz`] ?? 0) + 1;
}
const alle = [...D.wege.filter((w) => w.zu && w.p.length > 3).map((w) => ({ t: w.t, r: w.p })), ...D.flaechen.map((f) => ({ t: f.t, r: f.aussen[0] })), ...D.punkte.map((p) => ({ t: p.t, m: [p.x, p.z] }))].map((q) => ({ ...q, m: q.m ?? mitte(q.r) })).filter((q) => q.m[0] > D.box[0] && q.m[0] < D.box[2] && q.m[1] > D.box[1] && q.m[1] < D.box[3] && kachel(Math.floor(q.m[0] / SIZE), Math.floor(q.m[1] / SIZE)));
const gesehen = [], neu = (m, r) => { if (gesehen.some((q) => Math.hypot(q[0] - m[0], q[1] - m[1]) < r)) return false; gesehen.push(m); return true; };
for (const q of alle.filter((q) => q.t.amenity === 'police')) if (neu(q.m, 90)) wache(q.m, q.r, FLOTTE.polizei.slice(0, /präsidium/i.test(q.t.name ?? '') ? 5 : 3), 'Polizei');
for (const q of alle.filter((q) => q.t.amenity === 'fire_station')) if (neu(q.m, 90)) wache(q.m, q.r, /wache\s*[1-4]|berufs/i.test(q.t.name ?? '') ? FLOTTE.hauptwache : FLOTTE.feuerwehr.slice(0, 2), 'Feuerwehr');
for (const q of alle.filter((q) => q.t.emergency === 'ambulance_station')) if (neu(q.m, 60)) wache(q.m, q.r, FLOTTE.rettung, 'Rettungswache');
for (const q of alle.filter((q) => q.t.emergency === 'emergency_ward_entrance' || (q.t.amenity === 'hospital' && q.t.name))) if (neu(q.m, 160)) wache(q.m, q.r, FLOTTE.klinik.slice(0, 2), 'Krankenhaus');
for (const q of alle.filter((q) => /bonnorange/i.test(`${q.t.operator} ${q.t.name}`) && !['waste_basket', 'recycling', 'waste_disposal'].includes(q.t.amenity))) if (neu(q.m, 120)) wache(q.m, q.r, FLOTTE.hof, 'Stadtreinigung');
/** Fußwege als Strecken; steht ein Taxi quer davor, kommt aus der Gasse niemand mehr heraus. */
const fuss = D.wege.filter((w) => ['pedestrian', 'footway', 'path', 'steps', 'living_street'].includes(w.t.highway) && !w.zu && !w.t.tunnel).flatMap((w) => w.p.slice(1).map((p, i) => [...w.p[i], ...p])), taxis = alle.filter((q) => q.t.amenity === 'taxi').map((q) => q.m);
const fussNah = fuss.filter(([ax, az, bx, bz]) => taxis.some((m) => strecke(ax, az, bx, bz, ...m) < 70));
const versperrt = (x, z, ry) => { const s = Math.sin(ry), c = Math.cos(ry); return fussNah.some(([ax, az, bx, bz]) => { if (Math.min(ax, bx) > x + 6 || Math.max(ax, bx) < x - 6 || Math.min(az, bz) > z + 6 || Math.max(az, bz) < z - 6) return false; const l = Math.hypot(bx - ax, bz - az); if (l < 0.5 || Math.abs(((bx - ax) * s + (bz - az) * c) / l) > 0.8) return false; return [-2, -1, 0, 1, 2].some((u) => strecke(ax, az, bx, bz, x + s * u, z + c * u) < 2.2); }); };
/** Taxis: hintereinander am rechten Fahrbahnrand der nächsten Straße oder längs in ihrer Haltebucht. */
let nr = 0; for (const q of alle.filter((q) => q.t.amenity === 'taxi')) if (neu(q.m, 25)) {
  const n = Math.max(2, Math.min(6, +(q.t.capacity ?? 3) || 3)); let best = null; const d0 = [];
  for (const [a, b, w] of [...strassen(...q.m), ...D.wege.filter((w) => w.t.highway === 'service').flatMap((w) => w.p.slice(1).map((p, i) => [w.p[i], p, w]))]) { const d = strecke(...a, ...b, ...q.m); if (d < 22) d0.push([d, a, b]); } d0.sort((a, b) => a[0] - b[0]);
  for (const [, a, b] of d0.slice(0, 6)) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, s0 = (q.m[0] - a[0]) * ux + (q.m[1] - a[1]) * uz;
    for (const seite of [1, -1]) for (let v = 2.2; v < 11; v += 0.5) { const hx = ux * seite, hz = uz * seite, ry = Math.atan2(hx, hz), reihe = []; for (let k = -6; k <= 6 && reihe.length < n; k++) { const s = s0 + k * 5.9; if (s < -4 || s > l + 4) continue; const x = a[0] + ux * s - hz * v, z = a[1] + uz * s + hx * v; if (passt(x, z, ry, [4.9, 1.9], 2.1) && !versperrt(x, z, ry)) reihe.push([x, z, ry]); } const score = reihe.length * 10 - Math.abs(v - 3.5); if (reihe.length && (!best || score > best.score)) best = { score, reihe }; } }
  if (best) for (const r of best.reihe) merke(nr++ % 4 === 2 ? 'Großraumtaxi' : 'Taxikombi', ...r, 'Taxi'); else zahl['Taxi ohne Platz'] = (zahl['Taxi ohne Platz'] ?? 0) + 1;
}
const runde = (v) => Math.round(v * 100) / 100;
fs.writeFileSync('src/bonn/dienstOrte.ts', `/** Erzeugt von \`scripts/bonn/dienst.mjs\`, nicht von Hand ändern (© OpenStreetMap-Mitwirkende). Je vier Zahlen: Wagen (Stelle in \`DIENST_ARTEN\`), x, z, Drehung. */\nexport const DIENST_ARTEN = ${JSON.stringify(KENNUNG).replaceAll('"', "'").replaceAll(',', ', ')} as const;\nexport const DIENST_ORTE: readonly number[] = [\n${orte.map((o) => `  ${KENNUNG.indexOf(o.art)}, ${runde(o.x)}, ${runde(o.z)}, ${runde(Math.atan2(Math.sin(o.ry), Math.cos(o.ry)))},`).join('\n')}\n];\n`);
console.log(orte.length, 'Plätze', zahl);
