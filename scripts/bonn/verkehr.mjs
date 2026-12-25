/**
 * Holt aus dem OpenStreetMap-Auszug, was `sammeln.mjs` für den Straßenraum nicht mitnimmt, nach <Datenordner>/verkehr.json: Ortstafeln und einzeln erfasste
 * Verkehrszeichen, Buslinien je Haltestelle (aus den Linien-Relationen) und Wegweiser. Aufruf: node scripts/bonn/verkehr.mjs <Datenordner> (rund eine halbe Minute).
 */
import fs from 'node:fs';
import path from 'node:path';
import { lonLatToUtm, toGame } from './geo.mjs';
import { readPbf } from './osm.mjs';

const dir = process.argv[2]; if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }
const pos = new Map(), wege = new Map(), zeichen = [], halte = new Map(), linien = [], weiser = [], r1 = (v) => Math.round(v * 10) / 10;
readPbf(path.join(dir, 'bonn.osm.pbf'), {
  node(id, lat, lon, t) {
    if (lat < 50.6 || lat > 50.8 || lon < 6.95 || lon > 7.25) return; const p = toGame(...lonLatToUtm(lon, lat)).map(r1); pos.set(id, p); if (!t) return;
    if (t.traffic_sign && !/^(no|none|stop)$/.test(t.traffic_sign)) zeichen.push({ x: p[0], z: p[1], id, art: t.traffic_sign, name: t.name ?? '', richtung: t.direction ?? t['traffic_sign:direction'] ?? '' });
    if (t.highway === 'bus_stop' || t.public_transport) halte.set(id, { x: p[0], z: p[1], name: t.name ?? '', tram: t.railway === 'tram_stop' || t.tram === 'yes' });
  },
  way(id, refs, t) { if (t.public_transport === 'platform' || t.highway === 'platform') { const p = pos.get(refs[0]); if (p) halte.set(`w${id}`, { x: p[0], z: p[1], name: t.name ?? '', tram: false }); } if (t.highway) wege.set(id, refs); },
  relation(id, m, t) {
    if (t.type === 'route' && /^(bus|tram|light_rail|subway)$/.test(t.route ?? '') && t.ref) linien.push({ ref: t.ref, art: t.route, nach: t.to ?? '', halte: m.filter((q) => /^(platform|stop)/.test(q.role)).map((q) => (q.type === 'way' ? `w${q.ref}` : q.ref)) });
    else if (t.type === 'destination_sign' && t.destination) weiser.push({ ziel: t.destination, ref: t['destination:ref'] ?? '', farbe: t['colour:back'] ?? '', pfeil: t['destination:arrow'] ?? '', m });
  },
});
const je = new Map(); for (const l of linien) for (const h of l.halte) { if (!halte.has(h)) continue; const q = halte.get(h), k = `${Math.round(q.x)},${Math.round(q.z)}`; if (!je.has(k)) je.set(k, { x: q.x, z: q.z, name: q.name, linien: new Map() }); const z = je.get(k).linien; if (!z.has(l.ref)) z.set(l.ref, { art: l.art, nach: l.nach }); }
const punkt = (m, rolle) => { const q = m.find((e) => e.role === rolle); if (!q) return null; if (q.type === 'node') return pos.get(q.ref) ?? null; const w = wege.get(q.ref); return w ? pos.get(w[Math.floor(w.length / 2)]) ?? null : null; };
const aus = { zeichen, halte: [...je.values()].map((h) => ({ ...h, linien: [...h.linien].map(([ref, l]) => [ref, l.nach, l.art]).sort((a, b) => a[0].localeCompare(b[0], 'de', { numeric: true })) })), weiser: weiser.map((w) => ({ ziel: w.ziel, ref: w.ref, farbe: w.farbe, pfeil: w.pfeil, schild: punkt(w.m, 'sign'), knoten: punkt(w.m, 'intersection'), von: punkt(w.m, 'from'), nach: punkt(w.m, 'to') })).filter((w) => w.knoten || w.schild) };
fs.writeFileSync(path.join(dir, 'verkehr.json'), JSON.stringify(aus)); console.log(`${aus.zeichen.length} Zeichen, ${aus.halte.length} Haltestellen mit Linien, ${aus.weiser.length} Wegweiser`); console.log(JSON.stringify(aus.halte.find((h) => /Hauptbahnhof/.test(h.name))), JSON.stringify(aus.zeichen.filter((z) => z.art === 'city_limit').slice(0, 3)), JSON.stringify(aus.weiser.slice(0, 2)));
