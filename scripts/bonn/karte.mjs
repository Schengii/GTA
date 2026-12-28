/** Übersichtskarte (`public/bonn/karte.bin`) aus den gesammelten Daten; wird von `kacheln.mjs` geschrieben. Ortsteilgrenzen kommen direkt aus der OSM-Datei. */
import fs from 'node:fs';
import path from 'node:path';
import { HaltKind, Way, WayFlag, writeMap } from '../../src/bonn/mapFormat.ts';
import * as F from './flaechen.mjs';
import { lonLatToUtm, toGame } from './geo.mjs';
import { readPbf } from './osm.mjs';
import { RANK, isBridge, isTunnel, parkWidth, pathWidth } from './strassen.mjs';
import { GEBIET, istKachel } from '../../src/bonn/gebiet.ts';

const key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
/** Linie vereinfachen (Douglas-Peucker); Punkte, für die `keep` gilt, bleiben. */
function thin(p, tol, keep = () => false) {
  const on = new Uint8Array(p.length); on[0] = on[p.length - 1] = 1; const cuts = [0];
  for (let i = 1; i < p.length - 1; i++) if (keep(p[i])) { on[i] = 1; cuts.push(i); } cuts.push(p.length - 1);
  const go = (a, b) => { if (b - a < 2) return; const [ax, az] = p[a], [bx, bz] = p[b], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); let m = 0, k = 0; for (let i = a + 1; i < b; i++) { const d = l < 0.01 ? Math.hypot(p[i][0] - ax, p[i][1] - az) : Math.abs((p[i][0] - ax) * dz - (p[i][1] - az) * dx) / l; if (d > m) { m = d; k = i; } } if (m > tol) { on[k] = 1; go(a, k); go(k, b); } };
  for (let i = 1; i < cuts.length; i++) go(cuts[i - 1], cuts[i]);
  return p.filter((_, i) => on[i]);
}
const thinRing = (r, tol) => { const p = r.map((q) => [q.X / 100, q.Y / 100]); if (p.length < 5) return p; const h = p.length >> 1; return [...thin(p.slice(0, h + 1), tol).slice(0, -1), ...thin([...p.slice(h), p[0]], tol).slice(0, -1)]; };

/** Ortsteile (Verwaltungsgrenzen der Stufe 10) in Spielkoordinaten. */
function quarters(file) {
  const rel = [], need = new Set(), node = new Map(), way = new Map();
  readPbf(file, { node() {}, way() {}, relation(id, m, t) { if (t.boundary === 'administrative' && t.admin_level === '10' && t.name) { const w = m.filter((q) => q.type === 'way' && q.role !== 'inner').map((q) => q.ref); rel.push({ name: t.name, w }); for (const r of w) need.add(r); } } });
  const refs = new Set(); readPbf(file, { node() {}, way(id, r) { if (need.has(id)) { way.set(id, r); for (const n of r) refs.add(n); } }, relation() {} });
  readPbf(file, { node(id, lat, lon) { if (refs.has(id)) node.set(id, toGame(...lonLatToUtm(lon, lat))); }, way() {}, relation() {} });
  return rel.map((r) => {
    const segs = r.w.map((id) => way.get(id)?.slice()).filter(Boolean), rings = [];
    while (segs.length) { const s = segs.pop(); let on = true; while (s[0] !== s.at(-1) && on) { on = false; for (let i = 0; i < segs.length; i++) { const q = segs[i]; if (q[0] === s.at(-1)) s.push(...q.slice(1)); else if (q.at(-1) === s.at(-1)) s.push(...q.slice(0, -1).reverse()); else continue; segs.splice(i, 1); on = true; break; } } if (s[0] === s.at(-1) && s.length > 3) rings.push(s.slice(0, -1).map((n) => node.get(n)).filter(Boolean)); }
    return { name: r.name.replace('Bonn-Zentrum', 'Zentrum').replace('Bonn-Castell', 'Castell').replace('Schwarzrheindorf/Vilich-Rheindorf', 'Schwarzrheindorf'), rings };
  });
}

const S = 248, drin = ([x, z]) => istKachel(Math.floor(x / S), Math.floor(z / S));
const JA = /^(yes|designated|official)$/;
/** Busstraßen (für andere gesperrt) und Einbahnstraßen, in die Busse von beiden Seiten hineindürfen. */
const busflags = (t) => { const zu = /^(private|no)$/.test(t.access ?? '') || /^no$/.test(t.motor_vehicle ?? '') || /^no$/.test(t.vehicle ?? '') || t.highway === 'pedestrian'; return ((JA.test(t.bus ?? '') || JA.test(t.psv ?? '')) && zu ? WayFlag.bus : 0) | (t['oneway:bus'] === 'no' || t['oneway:psv'] === 'no' || /opposite/.test(t.busway ?? '') ? WayFlag.busgegen : 0); };
/** Wege 1 und 3 führen zur Autobahn des Spiels. `D`: gesammelte Daten, `strassen`/`wege`: mit Breiten aus `kacheln.mjs`, `halte`: Haltelinien von dort. */
export function buildMap(D, strassen, wege, halte, dir) {
  const x0 = GEBIET.cx0 * S, z0 = GEBIET.cz0 * S, x1 = (GEBIET.cx1 + 1) * S, z1 = (GEBIET.cz1 + 1) * S, dm = ([x, z]) => [Math.round((x - x0) * 10), Math.round((z - z0) * 10)], hit = (p) => p.some(drin);
  const foot = wege.filter((w) => w.t.footway !== 'sidewalk' && w.t.footway !== 'crossing' && w.t.path !== 'crossing' && w.t.highway !== 'corridor' && !(w.t.access === 'private'));
  const all = [...strassen, ...foot].filter((w) => hit(w.p) && (w.id > 3 || w.id === 1 || w.id === 3)), use = new Map(); for (const w of all) for (const p of w.p) { const k = key(p); use.set(k, (use.get(k) ?? 0) + 1); }
  const ways = all.map((w) => {
    const t = w.t, r = RANK[t.highway], cls = r ?? (t.highway === 'pedestrian' ? Way.zone : t.highway === 'cycleway' ? Way.rad : t.highway === 'steps' ? Way.treppe : Way.weg);
    const flags = (t.oneway === 'yes' || t.junction === 'roundabout' || r === 0 ? WayFlag.einbahn : 0) | (isBridge(t) ? WayFlag.bruecke : 0) | (isTunnel(t) ? WayFlag.tunnel : 0) | (/private|no/.test(t.access ?? '') ? WayFlag.privat : 0) | (t.junction === 'roundabout' || t.junction === 'circular' ? WayFlag.kreisel : 0) | (/_link$/.test(t.highway) ? WayFlag.rampe : 0) | busflags(t);
    const speed = parseInt(t.maxspeed) || [100, 70, 50, 50, 50, 30, 10, 10, 5, 5, 20, 5][cls], p = t.oneway === '-1' ? w.p.slice().reverse() : w.p, [pl, pr] = r >= 2 && r < 7 && w.w > 5 ? parkWidth(t).map((v) => Math.round(v * 10)) : [0, 0];
    return { cls, flags: t.oneway === '-1' ? flags | 1 : flags, lanes: Math.min(9, Math.round(parseFloat(t.lanes) || 0)), speed: Math.min(130, speed), w: Math.round((w.w ?? pathWidth(t)) * 10), pl, pr, name: (t.name ?? (r <= 2 ? t.ref : '') ?? '').slice(0, 60), pts: thin(p, r === undefined ? 0.8 : 0.4, (q) => use.get(key(q)) > 1).flatMap(dm) };
  });
  // Flächen, in Feldern von 992 m verschmolzen (die ganze Gegend auf einmal rechnet Clipper minutenlang)
  const T = 992, kinds = [[], [], [], [], [], []], clip = F.rect(F.cm(x0), F.cm(z0), F.cm(x1), F.cm(z1));
  for (const n of D.nutz) { const k = /gewässer/i.test(n.art) ? 0 : n.art === 'Wald' || n.art === 'Gehölz' ? 2 : n.art === 'Bahnverkehr' ? 3 : n.art === 'Friedhof' ? 4 : n.art === 'Landwirtschaft' ? 5 : n.art.startsWith('Sport') || n.art.startsWith('Unland') ? 1 : -1; if (k >= 0) for (const r of n.p) kinds[k].push(...F.evenOdd(r.map((q) => F.path(q)))); }
  for (const w of [...D.wege.filter((q) => q.zu).map((q) => ({ t: q.t, r: [q.p] })), ...D.flaechen.map((f) => ({ t: f.t, r: [...f.aussen, ...f.innen] }))]) if (/^(park|garden|pitch|playground)$/.test(w.t.leisure ?? '') || /^(grass|meadow|village_green)$/.test(w.t.landuse ?? '')) kinds[1].push(...F.evenOdd(w.r.map((q) => F.path(q))));
  const areas = [];
  const boxed = kinds.map((a) => a.map((r) => { const xs = r.map((q) => q.X), zs = r.map((q) => q.Y); return { r, a: Math.min(...xs), b: Math.min(...zs), c: Math.max(...xs), d: Math.max(...zs) }; }));
  for (let tx = x0; tx < x1; tx += T) for (let tz = z0; tz < z1; tz += T) if ([0, 1, 2, 3].some((i) => [0, 1, 2, 3].some((j) => drin([tx + (i + 0.5) * S, tz + (j + 0.5) * S])))) boxed.forEach((l, kind) => {
    const X = F.cm(tx), Z = F.cm(tz), W = F.cm(T), a = l.filter((q) => q.c > X && q.a < X + W && q.d > Z && q.b < Z + W).map((q) => q.r); if (!a.length) return;
    for (const g of F.groups(F.cut(F.offset(F.offset(F.union(a), 1.2), -1.2), F.rect(X, Z, Math.min(X + W, F.cm(x1)), Math.min(Z + W, F.cm(z1)))))) { if (Math.abs(F.area(g[0])) < (kind === 0 ? 60 : 250)) continue; const rings = g.filter((r, i) => !i || Math.abs(F.area(r)) > 150).map((r) => thinRing(r, 1).flatMap(dm)).filter((r) => r.length > 5); if (rings.length) areas.push({ kind, rings }); }
  });
  const rails = D.wege.filter((w) => (/^(rail|light_rail|tram)$/.test(w.t.railway ?? '') || w.t.rack) && !isTunnel(w.t) && w.t.service !== 'yard' && w.t.service !== 'siding' && hit(w.p)).map((w) => ({ kind: w.t.railway === 'rail' ? 0 : 1, pts: thin(w.p, 0.8).flatMap(dm) }));
  const rhein = D.nutz.filter((n) => n.bez === 'Fluss').flatMap((n) => n.p.flatMap((r) => F.evenOdd(r.map((q) => F.path(q)))));
  const teile = quarters(path.join(dir, 'bonn.osm.pbf')).filter((q) => q.rings.some(hit)).map((q) => {
    const rings = F.cut(F.evenOdd(q.rings.map((r) => F.path(r))), clip); if (!rings.length) return null;
    const land = F.minus(rings, rhein), big = (land.length ? land : rings).reduce((a, b) => (Math.abs(F.area(b)) > Math.abs(F.area(a)) ? b : a)); let a = 0, cx = 0, cz = 0; // Schwerpunkt ohne den Rhein
    for (let i = 0, j = big.length - 1; i < big.length; j = i++) { const p = big[j], s = big[i], c = p.X * s.Y - s.X * p.Y; a += c; cx += (p.X + s.X) * c; cz += (p.Y + s.Y) * c; }
    const [x, z] = dm([cx / (3 * a) / 100, cz / (3 * a) / 100]); return { name: q.name, x, z, rings: rings.map((r) => thinRing(r, 4).flatMap(dm)).filter((r) => r.length > 5) };
  }).filter(Boolean);
  // Plätze und Parks mit Namen
  const spots = [...D.wege.filter((q) => q.zu).map((q) => ({ t: q.t, r: [q.p] })), ...D.flaechen.map((f) => ({ t: f.t, r: f.aussen }))].flatMap(({ t, r }) => {
    const kind = t.place === 'square' || (t.highway === 'pedestrian' && t.name) ? 0 : /^(park|garden)$/.test(t.leisure ?? '') ? 1 : -1; if (kind < 0 || !t.name || t.name === 'Dreieck' || !r.some(hit)) return [];
    const p = r.reduce((a, b) => (Math.abs(F.area(F.path(b))) > Math.abs(F.area(F.path(a))) ? b : a)), size = Math.abs(F.area(F.path(p))); if (size < (kind ? 1500 : 200)) return [];
    const [x, z] = dm(p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0])); return [{ kind, name: t.name, x, z, size, rings: r.map((q) => thin(q, 0.8).flatMap(dm)) }];
  }).sort((a, b) => b.size - a.size);
  const gesperrt = JSON.parse(fs.readFileSync(new URL('./gesperrt.json', import.meta.url), 'utf8')).map(([x, z, r]) => ({ kind: HaltKind.zu, x, z, dx: Math.sin((r / 128) * Math.PI), dz: Math.cos((r / 128) * Math.PI) })); // Stücke mit Hindernissen (`sperren.mjs`)
  const halts = [...halte, ...gesperrt].filter((h) => drin([h.x, h.z])).map((h) => { const [x, z] = dm([h.x, h.z]); return { kind: h.kind, x, z, ry: Math.round((Math.atan2(h.dx, h.dz) / (Math.PI * 2)) * 256) & 255 }; }).sort((a, b) => a.x - b.x || a.z - b.z);
  return { map: writeMap({ ways, areas, rails, quarters: teile, spots, halts }), info: `${ways.length} Wege, ${areas.length} Flächen, ${rails.length} Gleise, ${teile.length} Ortsteile, ${spots.length} Plätze und Parks, ${halts.length} Haltelinien` };
}
