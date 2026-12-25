/**
 * Schritt 0: amtliche Daten (Geobasis NRW, Lizenz dl-de/zero-2-0: Gebäude mit Dachform, Gelände und Oberfläche 1 m, Kataster) und OpenStreetMap (ODbL,
 * „© OpenStreetMap-Mitwirkende“) für Bonn holen, rund 3 GB. Vorhandenes bleibt stehen. Danach `sammeln.mjs`, dann `kacheln.mjs`.
 * Aufruf: `node scripts/bonn/laden.mjs <Datenordner> [e0,n0,e1,n1]` (UTM-Kilometer, Vorgabe 364,5617,369,5623).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const [, , dir, box = '364,5617,369,5623'] = process.argv, [e0, n0, e1, n1] = box.split(',').map(Number), BASE = 'https://www.opengeodata.nrw.de/produkte/geobasis/';
if (!dir) { console.error('Datenordner fehlt'); process.exit(1); }
for (const d of ['lod2', 'dgm', 'dom', 'alkis']) fs.mkdirSync(path.join(dir, d), { recursive: true });
const names = async (p) => (await (await fetch(`${BASE}${p}index.json`)).json()).datasets.flatMap((d) => d.files.map((f) => f.name));
const jobs = [], dgm = await names('hm/dgm1_tiff/dgm1_tiff/'), dom = await names('hm/dom1_tiff/dom1_tiff/'), kat = (await names('lk/akt/gru_vereinfacht_gpkg/')).find((n) => /05314000.*bonn/i.test(n) || /bonn/i.test(n));
for (let e = e0; e <= e1; e++) for (let n = n0; n <= n1; n++) {
  jobs.push([`${BASE}3dg/lod2_gml/lod2_gml/LoD2_32_${e}_${n}_1_NW.gml`, `lod2/${e}_${n}.gml`]);
  const d = dgm.filter((x) => x.startsWith(`dgm1_32_${e}_${n}_1_`)).sort().pop(); if (d) jobs.push([`${BASE}hm/dgm1_tiff/dgm1_tiff/${d}`, `dgm/${e}_${n}.tif`]);
  const o = dom.filter((x) => x.startsWith(`dom1_32_${e}_${n}_1_`)).sort().pop(); if (o) jobs.push([`${BASE}hm/dom1_tiff/dom1_tiff/${o}`, `dom/${e}_${n}.tif`]);
}
if (kat) jobs.push([`${BASE}lk/akt/gru_vereinfacht_gpkg/${kat}`, 'alkis.zip']);
jobs.push(['https://download.bbbike.org/osm/bbbike/Bonn/Bonn.osm.pbf', 'bonn.osm.pbf']);
let bytes = 0;
await Promise.all([0, 1, 2, 3].map(async () => { // höchstens vier Dateien zugleich
  for (let j; (j = jobs.shift());) {
    const file = path.join(dir, j[1]); if (fs.existsSync(file)) continue;
    for (let k = 0; ; k++) try { const r = await fetch(j[0]); if (!r.ok) throw new Error(`HTTP ${r.status}`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(`${file}.teil`)); fs.renameSync(`${file}.teil`, file); bytes += fs.statSync(file).size; break; } catch (e) { if (k === 2) { console.warn(j[1], e.message); break; } }
  }
}));
if (fs.existsSync(path.join(dir, 'alkis.zip')) && !fs.readdirSync(path.join(dir, 'alkis')).length) execFileSync('tar', ['-xf', path.join(dir, 'alkis.zip'), '-C', path.join(dir, 'alkis')]);
console.log(`fertig, ${(bytes / 1e6).toFixed(0)} MB geladen`);
