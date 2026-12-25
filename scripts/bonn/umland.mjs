/**
 * Bodenbedeckung rings um die Stadt (Wald, Felder, Ortschaften, Weinberge, Wasser) aus OpenStreetMap (ODbL), je Punkt des groben Höhenrasters (31 m)
 * eine Art. Hängt sie an `public/bonn/basis.bin` an; `kacheln.mjs` ruft das nach jedem ganzen Bau auf, einzeln: `node scripts/bonn/umland.mjs <Datenordner>`.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Reader, Writer } from '../../src/bonn/format.ts';
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { UMLAND, lonLatToUtm, toGame } from './geo.mjs';
import { readPbf } from './osm.mjs';

/** Arten, spätere überdecken frühere: 0 Wiese, 1 Ort, 2 Feld, 3 Weinberg, 4 Wald, 5 Wasser. */
const ORT = ['residential', 'commercial', 'industrial', 'retail', 'railway', 'allotments', 'cemetery', 'farmyard', 'construction', 'garages', 'education', 'religious'];
const art = (t) => (t.landuse === 'forest' || t.natural === 'wood' ? 4 : t.landuse === 'vineyard' ? 3 : t.landuse === 'farmland' || t.landuse === 'orchard' || t.landuse === 'plant_nursery' ? 2 : ORT.includes(t.landuse) ? 1 : t.natural === 'water' || t.landuse === 'reservoir' ? 5 : 0);
const S = 248, STEP = 31, X0 = GEBIET.cx0 * S - UMLAND, Z0 = GEBIET.cz0 * S - UMLAND, NX = (GEBIET.cx1 - GEBIET.cx0 + 1 + (2 * UMLAND) / S) * 8 + 1, NZ = (GEBIET.cz1 - GEBIET.cz0 + 1 + (2 * UMLAND) / S) * 8 + 1;

export function umland(dir, datei) {
  const g = new Uint8Array(NX * NZ), pos = new Map(), roh = new Map(), rel = [], flaechen = [], R = 3000;
  readPbf(path.join(dir, 'bonn.osm.pbf'), {
    node(id, lat, lon) { const [x, z] = toGame(...lonLatToUtm(lon, lat)); if (x > X0 - R && x < X0 + NX * STEP + R && z > Z0 - R && z < Z0 + NZ * STEP + R) pos.set(id, [x, z]); },
    way(id, refs, t) { const p = refs.map((r) => pos.get(r)).filter(Boolean); if (p.length < 2) return; roh.set(id, { p, a: refs[0], b: refs.at(-1) }); const k = art(t); if (k && refs[0] === refs.at(-1)) flaechen.push({ k, r: [p] }); },
    relation(id, m, t) { const k = t.type === 'multipolygon' ? art(t) : 0; if (k) rel.push({ k, m }); },
  });
  for (const { k, m } of rel) { // Teilwege zu Ringen verbinden; am Rand des Ausschnitts Abgeschnittenes gerade schließen
    const segs = m.filter((q) => q.type === 'way').map((q) => roh.get(q.ref)).filter(Boolean).map((w) => ({ a: w.a, b: w.b, p: w.p.slice() })), out = [];
    while (segs.length) { const s = segs.pop(); for (let on = true; s.a !== s.b && on;) { on = false; for (let i = 0; i < segs.length; i++) { const q = segs[i]; if (q.a === s.b) { s.p.push(...q.p.slice(1)); s.b = q.b; } else if (q.b === s.b) { s.p.push(...q.p.slice(0, -1).reverse()); s.b = q.a; } else continue; segs.splice(i, 1); on = true; break; } } if (s.p.length > 3) out.push(s.p); }
    if (out.length) flaechen.push({ k, r: out });
  }
  flaechen.sort((a, b) => a.k - b.k);
  for (const { k, r } of flaechen) { let z0 = Infinity, z1 = -Infinity; for (const p of r) for (const q of p) { z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    for (let j = Math.max(0, Math.ceil((z0 - Z0) / STEP)); j < NZ && Z0 + j * STEP <= z1; j++) { const z = Z0 + j * STEP, s = []; for (const p of r) for (let i = 0, q = p.length - 1; i < p.length; q = i++) if (p[i][1] > z !== p[q][1] > z) s.push(p[i][0] + ((p[q][0] - p[i][0]) * (z - p[i][1])) / (p[q][1] - p[i][1])); s.sort((a, b) => a - b); for (let i = 0; i + 1 < s.length; i += 2) for (let x = Math.max(0, Math.ceil((s[i] - X0) / STEP)); x < NX && X0 + x * STEP < s[i + 1]; x++) g[j * NX + x] = k; } }
  const alt = fs.readFileSync(datei), b = alt[0] === 31 ? zlib.gunzipSync(alt) : alt, l = new Reader(b); l.u8(); for (let i = 0; i < 4; i++) l.i(); const w = new Writer(); w.u8(1); for (const v of [GEBIET.cx0, GEBIET.cz0, GEBIET.cx1, GEBIET.cz1]) w.i(v); for (let i = 0; i < NX * NZ; i++) w.i(l.i()); // Höhen unverändert übernehmen
  for (let i = 0; i < g.length;) { let n = 1; while (i + n < g.length && g[i + n] === g[i]) n++; w.i(n * 8 + g[i]); i += n; }
  const z = zlib.gzipSync(w.done(), { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(datei, z); return { bytes: z.length, teile: [0, 1, 2, 3, 4, 5].map((k) => ((100 * g.reduce((s, v) => s + +(v === k), 0)) / g.length).toFixed(1) + ' %'), g };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = umland(process.argv[2], fileURLToPath(new URL('../../public/bonn/basis.bin', import.meta.url))); console.log(`basis.bin ${r.bytes} Bytes; Wiese, Ort, Feld, Weinberg, Wald, Wasser: ${r.teile.join(', ')}`); for (let j = 0; j < NZ; j += 14) { let t = ''; for (let i = 0; i < NX; i += 7) t += '.o:v#~'[r.g[j * NX + i]]; console.log(t); } }
