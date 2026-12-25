/**
 * Schritt 1 (nach `laden.mjs`): alle Rohdaten einmal lesen, in Spielkoordinaten umrechnen und als `daten.v8` ablegen. Schritt 2
 * (`kacheln.mjs`) baut daraus die Kacheln. Aufruf: `node scripts/bonn/sammeln.mjs <Datenordner>`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { readAlkis, readLod2 } from './quellen.mjs';
import { readPbf } from './osm.mjs';
import { H0, lonLatToUtm, toGame, toUtm } from './geo.mjs';
import { GEBIET, istKachel } from '../../src/bonn/gebiet.ts';

const r2 = (v) => Math.round(v * 100) / 100;
/** Ring in Spielkoordinaten [[x, z], …], ohne doppelten Schlusspunkt. */
const ring = (pts) => { const o = pts.map(([e, n]) => { const [x, z] = toGame(e, n); return [r2(x), r2(z)]; }); const a = o[0], b = o.at(-1); if (o.length > 1 && a[0] === b[0] && a[1] === b[1]) o.pop(); return o; };

const S = 248, SAUM = 70;
/** Berührt das Rechteck (Spielkoordinaten) eine Kachel der Stadt oder deren Saum? */
const nahe = (x0, z0, x1, z1) => { for (let cz = Math.floor((z0 - SAUM) / S); cz <= Math.floor((z1 + SAUM) / S); cz++) for (let cx = Math.floor((x0 - SAUM) / S); cx <= Math.floor((x1 + SAUM) / S); cx++) if (istKachel(cx, cz)) return true; return false; };
const naheRinge = (p) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const r of p) for (const q of r) for (const [x, z] of q) { if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } return nahe(a, b, c, d); };

/** Eine CityGML-Kachel: Gebäude mit Flächen in Spielkoordinaten (`f`: Art und Ringe als flache Listen x, y, z). */
function buildings(file) {
  return readLod2(file).map((b) => {
    const f = b.faces.map((q) => ({ t: q.t, r: q.rings.map((p) => { const o = []; for (let i = 0; i < p.length - 3; i += 3) { const [x, z] = toGame(p[i], p[i + 1]); o.push(r2(x), r2(p[i + 2] - H0), r2(z)); } return o; }) }));
    const umriss = f.filter((q) => q.t === 'G').map((q) => { const p = q.r[0], o = []; for (let i = 0; i < p.length; i += 3) o.push([p[i], p[i + 2]]); return o; }).filter((r) => r.length > 2);
    const ys = f.flatMap((q) => q.r.flatMap((p) => p.filter((_, i) => i % 3 === 1))), dach = f.filter((q) => q.t === 'R').flatMap((q) => q.r[0].filter((_, i) => i % 3 === 1)), xs = umriss.flat().map((p) => p[0]), zs = umriss.flat().map((p) => p[1]);
    const foot = umriss.reduce((s, r) => { let a = 0; for (let i = 0, k = r.length - 1; i < r.length; k = i++) a += r[k][0] * r[i][1] - r[i][0] * r[k][1]; return s + Math.abs(a / 2); }, 0);
    return { id: b.of, part: b.id, fn: b.fn, roof: b.roof, h: b.h, name: b.name, f: f.filter((q) => q.t === 'W' || q.t === 'R'), umriss, foot, y0: Math.min(...ys), y1: Math.max(...ys), traufe: dach.length ? Math.min(...dach) : Math.max(...ys), x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }).filter((b) => b.umriss.length && nahe(b.x0, b.z0, b.x1, b.z1));
}

if (!isMainThread) {
  for (const f of workerData.files) parentPort.postMessage(buildings(f));
} else {
  const dir = process.argv[2], t0 = Date.now(), log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${s}`);
  const [e0, n1] = toUtm(GEBIET.cx0 * S - 100, GEBIET.cz0 * S - 100), [e1, n0] = toUtm((GEBIET.cx1 + 1) * S + 100, (GEBIET.cz1 + 1) * S + 100), box = [e0, n0, e1, n1];
  // Gebäude (mehrere Dateien nebeneinander)
  const files = fs.readdirSync(path.join(dir, 'lod2')).map((f) => path.join(dir, 'lod2', f)), n = Math.min(6, os.cpus().length), bau = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, bad) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { files: files.filter((_, k) => k % n === i) }, argv: [dir] });
    w.on('message', (l) => { for (const b of l) bau.push(b); }); w.on('error', bad); w.on('exit', ok);
  })));
  bau.sort((a, b) => (a.part < b.part ? -1 : 1));
  log(`${bau.length} Gebäudeteile`);
  // Kataster: Bonn und, für die Ränder, der Rhein-Sieg-Kreis
  const gpkg = fs.readdirSync(path.join(dir, 'alkis')).filter((f) => f.endsWith('.gpkg')).sort().map((f) => path.join(dir, 'alkis', f)), rand = (r) => { const [x0, z1] = toGame(...r.hull.slice(0, 2)), [x1, z0] = toGame(...r.hull.slice(2)); return nahe(x0, z0, x1, z1); };
  const kat = new Map(), teile = [];
  for (const datei of gpkg) for (const r of readAlkis(datei, 'GebauedeBauwerk', box, rand)) {
    kat.set(r.oid.replace(/BL$/, ''), { fn: r.gfkzshh, art: r.funktion, name: r.name, geschosse: r.anzahlgs, adr: r.lagebeztxt });
    if (['Durchfahrt im Gebäude', 'Durchfahrt an überbautem Verkehrsweg', 'Arkade', 'Auskragender Geschossteil', 'Überdachung', 'Tiefgarage'].includes(r.funktion)) teile.push({ art: r.funktion, p: r.polys.map((p) => p.map(ring)) });
  }
  for (const b of bau) { const k = kat.get(b.id); if (k) { b.art = k.art; b.adr = k.adr; b.name ||= k.name ?? ''; } }
  log(`${bau.filter((b) => b.art).length} davon mit Kataster, ${teile.length} Bauteile`);
  const nutz = gpkg.flatMap((datei) => readAlkis(datei, 'Nutzung', box, rand)).map((r) => ({ art: r.nutzart, bez: r.bez ?? '', name: r.name ?? '', p: r.polys.map((p) => p.map(ring)) })).filter((n) => naheRinge(n.p));
  log(`${nutz.length} Nutzungsflächen`);
  // OpenStreetMap (ODbL)
  const pos = new Map(), punkte = [], wege = [], rel = [], roh = new Map();
  const [bx0, bz1] = toGame(box[0], box[1]), [bx1, bz0] = toGame(box[2], box[3]);
  const KEEP = ['highway', 'building', 'landuse', 'leisure', 'natural', 'railway', 'barrier', 'waterway', 'amenity', 'historic', 'man_made', 'area:highway', 'tourism', 'bridge', 'place', 'emergency', 'power', 'shop', 'office', 'advertising', 'public_transport', 'building:part', 'removed:highway'];
  readPbf(path.join(dir, 'bonn.osm.pbf'), {
    node(id, lat, lon, t) {
      const [x, z] = toGame(...lonLatToUtm(lon, lat)); if (x < bx0 - 1500 || x > bx1 + 1500 || z < bz0 - 1500 || z > bz1 + 1500) return;
      const p = [r2(x), r2(z)]; pos.set(id, p);
      if (t && nahe(x, z, x, z) && KEEP.some((k) => t[k])) punkte.push({ x: p[0], z: p[1], t });
    },
    way(id, refs, t) {
      const pts = refs.map((r) => pos.get(r)).filter(Boolean); if (pts.length < 2 || !pts.some(([x, z]) => nahe(x, z, x, z))) return;
      const w = { id, t, p: pts, zu: refs[0] === refs.at(-1), refs }; roh.set(id, w);
      if (KEEP.some((k) => t[k])) wege.push(w);
    },
    relation(id, m, t) { if (t.type === 'multipolygon' && KEEP.some((k) => t[k])) rel.push({ id, m, t }); else if (t.type === 'route' || t.type === 'associatedStreet') return; },
  });
  // Mehrfachflächen: Teilwege zu Ringen verbinden
  const flaechen = [];
  for (const r of rel) {
    const rings = (role) => {
      const segs = r.m.filter((m) => m.type === 'way' && (m.role === role || (role === 'outer' && m.role === ''))).map((m) => roh.get(m.ref)).filter(Boolean).map((w) => ({ a: w.refs[0], b: w.refs.at(-1), p: w.p.slice() }));
      const out = [];
      while (segs.length) {
        const s = segs.pop(); let on = true;
        while (s.a !== s.b && on) { on = false; for (let i = 0; i < segs.length; i++) { const q = segs[i]; if (q.a === s.b) { s.p.push(...q.p.slice(1)); s.b = q.b; } else if (q.b === s.b) { s.p.push(...q.p.slice(0, -1).reverse()); s.b = q.a; } else continue; segs.splice(i, 1); on = true; break; } }
        if (s.a === s.b && s.p.length > 3) out.push(s.p.slice(0, -1));
      }
      return out;
    };
    const o = rings('outer'); if (o.length) flaechen.push({ id: r.id, t: r.t, aussen: o, innen: rings('inner') });
  }
  for (const w of wege) { w.kn = w.refs; delete w.refs; }
  log(`${punkte.length} Punkte, ${wege.length} Wege, ${flaechen.length} Mehrfachflächen`);
  // Häuser: Teile zusammenfassen, Angaben aus der Karte (Bauweise, Farben, Baujahr) und Läden über die Lage zuordnen
  const haeuser = new Map(); for (const b of bau) { const l = haeuser.get(b.id); if (l) l.push(b); else haeuser.set(b.id, [b]); }
  const RC = 64, gitter = new Map(), key = (x, z) => Math.floor(x / RC) * 100003 + Math.floor(z / RC);
  for (const w of [...wege.filter((w) => w.t.building && w.zu).map((w) => ({ t: w.t, r: [w.p] })), ...flaechen.filter((f) => f.t.building).map((f) => ({ t: f.t, r: [...f.aussen, ...f.innen] }))]) {
    const xs = w.r.flat().map((p) => p[0]), zs = w.r.flat().map((p) => p[1]);
    for (let x = Math.floor(Math.min(...xs) / RC); x <= Math.floor(Math.max(...xs) / RC); x++) for (let z = Math.floor(Math.min(...zs) / RC); z <= Math.floor(Math.max(...zs) / RC); z++) { const k = x * 100003 + z; if (!gitter.has(k)) gitter.set(k, []); gitter.get(k).push(w); }
  }
  const drin = (rs, x, z) => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, az] = r[i], [bx, bz] = r[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };
  /** Ein Punkt sicher im Grundriss (Mitte, sonst Probe neben einer Kante). */
  const innen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0] / r.length; z += p[1] / r.length; } if (drin([r], x, z)) return [x, z]; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (const s of [1, -1]) { const q = [(a[0] + b[0]) / 2 - s * (b[1] - a[1]) / L, (a[1] + b[1]) / 2 + s * (b[0] - a[0]) / L]; if (drin([r], ...q)) return q; } } return r[0]; };
  const info = new Map(); let mitKarte = 0;
  for (const [id, l] of haeuser) { const g = l.reduce((a, b) => (b.foot > a.foot ? b : a)), [x, z] = innen(g.umriss[0]), w = (gitter.get(key(x, z)) ?? []).find((q) => drin(q.r, x, z)); if (w) mitKarte++; info.set(id, { t: w?.t ?? {}, x, z }); }
  const nah = new Map(); for (const b of bau) for (let x = Math.floor((b.x0 - 5) / RC); x <= Math.floor((b.x1 + 5) / RC); x++) for (let z = Math.floor((b.z0 - 5) / RC); z <= Math.floor((b.z1 + 5) / RC); z++) { const k = x * 100003 + z; if (!nah.has(k)) nah.set(k, []); nah.get(k).push(b); }
  let laeden = 0; const HAENDLER = new Set(['restaurant', 'pub', 'bar', 'biergarten', 'cafe', 'ice_cream', 'fast_food', 'pharmacy', 'bank']);
  for (const p of [...punkte, ...wege.filter((w) => w.t.building && (w.t.shop || HAENDLER.has(w.t.amenity) || w.t.tourism === 'hotel')).map((w) => { const [x, z] = innen(w.p); return { x, z, t: w.t }; })]) {
    if (!p.t.shop && !HAENDLER.has(p.t.amenity) && p.t.tourism !== 'hotel') continue;
    const b = (nah.get(key(p.x, p.z)) ?? []).find((q) => q.umriss.some((r) => drin([r], p.x, p.z))); if (!b) continue;
    (info.get(b.id).laeden ??= []).push({ x: p.x, z: p.z, t: { shop: p.t.shop, amenity: p.t.amenity, tourism: p.t.tourism } }); laeden++;
  }
  log(`${haeuser.size} Häuser, ${mitKarte} mit Angaben aus der Karte, ${laeden} Läden`);
  // Gebäude spaltenweise (1 km), damit die Rechenprozesse nur ihren Teil lesen
  const spalten = new Map();
  for (const [id, l] of haeuser) { const i = info.get(id), k = Math.floor(i.x / 1000); if (!spalten.has(k)) spalten.set(k, []); spalten.get(k).push({ id, ...i, l }); }
  for (const f of fs.readdirSync(dir)) if (/^bau_.*\.v8$/.test(f)) fs.rmSync(path.join(dir, f));
  for (const [k, l] of spalten) fs.writeFileSync(path.join(dir, `bau_${k}.v8`), v8.serialize(l));
  fs.writeFileSync(path.join(dir, 'daten.v8'), v8.serialize({ box: [bx0, bz0, bx1, bz1], teile, nutz, punkte, wege: wege.filter((w) => !w.t.building || w.t.highway), flaechen: flaechen.filter((f) => !f.t.building) }));
  log(`daten.v8 ${(fs.statSync(path.join(dir, 'daten.v8')).size / 1e6).toFixed(0)} MB`);
}
