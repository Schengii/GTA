/**
 * Schritt 0: amtliche Daten (Geobasis NRW, Lizenz dl-de/zero-2-0: Gebäude mit Dachform, Gelände und Oberfläche 1 m, Kataster) und OpenStreetMap (ODbL,
 * „© OpenStreetMap-Mitwirkende“) für Bonn holen, rund 6 GB. Vorhandenes bleibt stehen. Danach `sammeln.mjs`, dann `kacheln.mjs`.
 * Aufruf: `node scripts/bonn/laden.mjs <Datenordner>`. Gebäude und Oberfläche braucht nur das Stadtgebiet (`src/bonn/gebiet.ts`), das Gelände auch die Umgebung.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { GEBIET, ZEILEN, CZ0 } from '../../src/bonn/gebiet.ts';
import { UMLAND, toUtm } from './geo.mjs';

const [, , dir] = process.argv, BASE = 'https://www.opengeodata.nrw.de/produkte/geobasis/';
if (!dir) { console.error('Datenordner fehlt'); process.exit(1); }
for (const d of ['lod2', 'dgm', 'dom', 'alkis']) fs.mkdirSync(path.join(dir, d), { recursive: true });
const names = async (p) => (await (await fetch(`${BASE}${p}index.json`)).json()).datasets.flatMap((d) => d.files.map((f) => f.name));
const jobs = [], dgm = await names('hm/dgm1_tiff/dgm1_tiff/'), dom = await names('hm/dom1_tiff/dom1_tiff/'), kataster = (await names('lk/akt/gru_vereinfacht_gpkg/')).filter((n) => /05314000|05382000/.test(n)); // Bonn und der Kreis ringsum
const S = 248, km = (v) => Math.floor(v / 1000), [e0, n1] = toUtm(GEBIET.cx0 * S - UMLAND, GEBIET.cz0 * S - UMLAND).map(km), [e1, n0] = toUtm((GEBIET.cx1 + 1) * S + UMLAND, (GEBIET.cz1 + 1) * S + UMLAND).map(km), stadt = new Set();
ZEILEN.forEach((r, j) => { for (let i = 0; i < r.length; i += 2) for (let cx = r[i]; cx <= r[i + 1]; cx++) for (const x of [cx * S - 60, (cx + 1) * S + 60]) for (const z of [(CZ0 + j) * S - 60, (CZ0 + j + 1) * S + 60]) stadt.add(toUtm(x, z).map(km).join('_')); });
for (let e = e0; e <= e1; e++) for (let n = n0; n <= n1; n++) {
  const d = dgm.filter((x) => x.startsWith(`dgm1_32_${e}_${n}_1_`)).sort().pop(); if (d) jobs.push([`${BASE}hm/dgm1_tiff/dgm1_tiff/${d}`, `dgm/${e}_${n}.tif`]); if (!stadt.has(`${e}_${n}`)) continue;
  jobs.push([`${BASE}3dg/lod2_gml/lod2_gml/LoD2_32_${e}_${n}_1_NW.gml`, `lod2/${e}_${n}.gml`]);
  const o = dom.filter((x) => x.startsWith(`dom1_32_${e}_${n}_1_`)).sort().pop(); if (o) jobs.push([`${BASE}hm/dom1_tiff/dom1_tiff/${o}`, `dom/${e}_${n}.tif`]);
}
for (const k of kataster) jobs.push([`${BASE}lk/akt/gru_vereinfacht_gpkg/${k}`, `alkis_${/_(05\d+)_/.exec(k)[1]}.zip`]);
jobs.push(['https://download.bbbike.org/osm/bbbike/Bonn/Bonn.osm.pbf', 'bonn.osm.pbf']);
let bytes = 0;
await Promise.all([0, 1, 2, 3].map(async () => { // höchstens vier Dateien zugleich
  for (let j; (j = jobs.shift());) {
    const file = path.join(dir, j[1]); if (fs.existsSync(file)) continue;
    for (let k = 0; ; k++) try { const r = await fetch(j[0]); if (!r.ok) throw new Error(`HTTP ${r.status}`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(`${file}.teil`)); fs.renameSync(`${file}.teil`, file); bytes += fs.statSync(file).size; break; } catch (e) { if (k === 2) { console.warn(j[1], e.message); break; } }
  }
}));
for (const f of fs.readdirSync(dir)) { const nr = /^alkis_(\d+)\.zip$/.exec(f)?.[1]; if (nr && !fs.readdirSync(path.join(dir, 'alkis')).some((q) => q.includes(nr))) execFileSync('tar', ['-xf', path.join(dir, f), '-C', path.join(dir, 'alkis')]); }
console.log(`fertig, ${(bytes / 1e6).toFixed(0)} MB geladen`);
