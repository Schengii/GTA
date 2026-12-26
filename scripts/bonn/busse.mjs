/**
 * Buslinien von Bonn aus OpenStreetMap (je Linie und Richtung der längste Verlauf) als `public/bonn/bus.bin`: Fahrstreifen des Straßennetzes in Fahrtrichtung und die Haltestellen.
 * Die Nummern der Fahrstreifen gelten nur für die `karte.bin`, mit der gerechnet wurde: nach jedem `kacheln.mjs … karte` neu laufen lassen.
 *   node --no-warnings scripts/bonn/busse.mjs <Datenordner> (rund eine halbe Minute, danach aus `buslinien.v8`)
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import zlib from 'node:zlib';
import { runnerImport } from 'vite';
import { lonLatToUtm, toGame } from './geo.mjs';
import { readPbf } from './osm.mjs';

const dir = process.argv[2]; if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }
const zeig = process.argv.includes('--zeig');
/** Stadtbuslinien, Schnellbusse und Nachtbusse, die durch Bonn fahren; Fernbusse und Linien der Nachbarstädte nicht. */
const LINIEN = /^(6\d\d|SB(51|55|56|57|58|60|69|85)|N(10|[1-9])|117|516|529|537|540|541|550|551|800|817|842|845|855|856|857|858|882|883|884)$/;

/** Zielanzeige: Bussteige und Abkürzungen des Hauptbahnhofs ausgeschrieben. */
const ziel = (s) => (s ?? '').replace(/^(Bonn )?Hbf( [A-F]\d?)?$/, 'Hauptbahnhof').replace(/^Bonn Hauptbahnhof$/, 'Hauptbahnhof');

/** Routen aus dem Kartenauszug, einmal gelesen und als `buslinien.v8` abgelegt: Verlauf als Punkte in Spielmetern, Lücken als null. */
function routen() {
  const datei = path.join(dir, 'buslinien.v8'); if (fs.existsSync(datei)) return v8.deserialize(fs.readFileSync(datei));
  const rel = [], pbf = path.join(dir, 'bonn.osm.pbf'), nichts = () => {}, wege = new Map(), pos = new Map(), namen = new Map();
  readPbf(pbf, { node: nichts, way: nichts, relation(id, m, t) { if (t.type === 'route' && t.route === 'bus' && LINIEN.test(t.ref ?? '')) rel.push({ id, t, m }); } });
  const brauch = new Set(rel.flatMap((r) => r.m.filter((m) => m.type === 'way').map((m) => m.ref))), halt = new Set(rel.flatMap((r) => r.m.filter((m) => m.type === 'node').map((m) => m.ref)));
  readPbf(pbf, { node: nichts, way(id, refs, t) { if (brauch.has(id)) { wege.set(id, refs); if (t?.name) namen.set(`w${id}`, t.name); } }, relation: nichts });
  const kn = new Set([...wege.values()].flat()); readPbf(pbf, { node(id, lat, lon, t) { if (kn.has(id) || halt.has(id)) pos.set(id, toGame(...lonLatToUtm(lon, lat))); if (halt.has(id)) namen.set(id, t?.name ?? ''); }, way: nichts, relation: nichts });
  const out = rel.map((r) => {
    const l = r.m.filter((m) => m.type === 'way' && !/plat/.test(m.role)).map((m) => wege.get(m.ref)).filter(Boolean); let last = null; const p = [];
    l.forEach((q, i) => { // Wege aneinanderhängen; Kreisel sind geschlossen und werden nur vom Eintritt bis zum Austritt befahren
      const n = l[i + 1], v = l[i - 1]; if (q[0] === q.at(-1)) { const a = Math.max(0, q.indexOf(last)), ziel = n ? q.findIndex((k) => n[0] === k || n.at(-1) === k) : -1; if (ziel < 0) return; for (let k = a; ; k = (k + 1) % (q.length - 1)) { p.push(pos.get(q[k]) ?? null); if (k === ziel % (q.length - 1)) break; } last = q[ziel]; return; }
      const um = last !== null && (q[0] === last || q.at(-1) === last) ? q.at(-1) === last : !!n && (q[0] === n[0] || q[0] === n.at(-1)); if (v && last !== null && q[0] !== last && q.at(-1) !== last) p.push(null); const s = um ? q.slice().reverse() : q; for (const k of s) p.push(pos.get(k) ?? null); last = s.at(-1); });
    const halte = []; for (const m of r.m) { if (!/^(platform|stop)/.test(m.role)) continue; const o = m.type === 'node' ? pos.get(m.ref) : pos.get(wege.get(m.ref)?.[0]), name = namen.get(m.type === 'way' ? `w${m.ref}` : m.ref) ?? ''; if (o) halte.push({ x: o[0], z: o[1], name, steig: /plat/.test(m.role) }); }
    return { id: r.id, linie: r.t.ref, von: ziel(r.t.from), nach: ziel(r.t.to), farbe: r.t.colour ?? '', p, halte };
  });
  fs.writeFileSync(datei, v8.serialize(out)); return out;
}

const { module: M } = await runnerImport('/scripts/bonn/busnetz.ts', { configFile: false, logLevel: 'error' });
const lade = (n) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))), aus = M.linien(routen(), lade('basis'), lade('karte'), zeig);
console.log(aus.info); if (aus.bytes) { const z = zlib.gzipSync(aus.bytes, { level: 9 }); fs.writeFileSync('public/bonn/bus.bin', z); console.log(`bus.bin ${aus.bytes.length} → ${z.length} Bytes`); }
