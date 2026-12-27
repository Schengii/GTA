/**
 * Quellen für das Baualter holen (nach `laden.mjs`, vor `kacheln.mjs`): `node scripts/bonn/baualter.mjs <Datenordner>`.
 * `denkmale.json`: die Denkmallisten der Bonner Ortsteile und von Königswinter (Wikipedia, CC BY-SA 4.0) mit Adresse, Lage, Baujahr und Fotoname.
 * `zensus.json`: Gebäude nach Baujahrzehnt je 100-m-Zelle (Zensus 2022, © Statistisches Bundesamt, dl-de/by-2-0). Ausgewertet in `baujahre.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import readline from 'node:readline';
import { createInflateRaw } from 'node:zlib';
import { baujahr, lonLatToLaea, toLonLat } from './baujahre.mjs';
import { E0, N0, lonLatToUtm } from './geo.mjs';

const [, , dir] = process.argv, H = { 'User-Agent': 'reference-data-fetch/1.0' }, API = 'https://de.wikipedia.org/w/api.php?format=json&formatversion=2&action=query';
if (!dir) { console.error('Datenordner fehlt'); process.exit(1); }
/** Eine Datei aus einem Zip-Archiv als Datenstrom (Verzeichnis am Ende des Archivs, Verfahren „deflate“). */
function ausZip(file, name) {
  const b = fs.readFileSync(file); let p = b.lastIndexOf('PK\x05\x06', undefined, 'latin1'); const n = b.readUInt16LE(p + 10); p = b.readUInt32LE(p + 16);
  for (let i = 0; i < n; i++) {
    const [groesse, l, e, k, von] = [b.readUInt32LE(p + 20), b.readUInt16LE(p + 28), b.readUInt16LE(p + 30), b.readUInt16LE(p + 32), b.readUInt32LE(p + 42)];
    if (name.test(b.toString('utf8', p + 46, p + 46 + l))) { const a = von + 30 + b.readUInt16LE(von + 26) + b.readUInt16LE(von + 28); return Readable.from([b.subarray(a, a + groesse)]).pipe(createInflateRaw()); }
    p += 46 + l + e + k;
  }
  throw new Error(`${file}: ${name} fehlt`);
}
/** Zu viele Anfragen beantwortet die Seite mit Text statt JSON: warten und noch einmal. */
const frage = async (q) => { for (let k = 0; ; k++) { const r = await fetch(API + q, { headers: H }), t = await r.text(); if (t.startsWith('{')) return JSON.parse(t); if (k === 6) throw new Error(`HTTP ${r.status}: ${t.slice(0, 80)}`); await new Promise((f) => setTimeout(f, 10000 * (k + 1))); } };

// Denkmallisten: eine Seite je Ortsteil, Zeilen als Vorlage „Denkmalliste1 Tabellenzeile“
const titel = []; for (let w = ''; w !== null;) { const j = await frage(`&list=allpages&apprefix=${encodeURIComponent('Liste der Baudenkmäler im Bonner Ortsteil')}&aplimit=500${w}`); titel.push(...j.query.allpages.map((p) => p.title)); w = j.continue ? `&apcontinue=${encodeURIComponent(j.continue.apcontinue)}` : null; }
titel.push('Liste der Baudenkmäler in Königswinter');
const rein = (s) => (s ?? '').replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?|&nbsp;/g, ' ').trim(), denkmale = [];
for (let i = 0; i < titel.length; i += 20) {
  const j = await frage(`&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(titel.slice(i, i + 20).join('|'))}`);
  for (const p of j.query.pages) for (const zeile of (p.revisions?.[0].slots.main.content ?? '').split('{{Denkmalliste1 Tabellenzeile').slice(1)) {
    const f = {}; for (const m of zeile.matchAll(/^\|\s*([A-Za-z]+)\s*=[ \t]*(.*)$/gm)) f[m[1]] ??= m[2];
    const lat = +f.NS, lon = +f.EW, [E, N] = lonLatToUtm(lon, lat);
    denkmale.push({ ort: p.title.replace(/.*(Ortsteil| in) /, ''), ...(lat && lon ? { x: +(E - E0).toFixed(1), z: +(N0 - N).toFixed(1) } : {}), adr: rein(f.Adresse), was: rein(f.Bezeichnung), jahr: baujahr(rein(f.Bauzeit), f.BauzeitSort), bild: rein(f.Bild), text: rein(f.Beschreibung) });
  }
  await new Promise((r) => setTimeout(r, 500));
}
fs.writeFileSync(path.join(dir, 'denkmale.json'), JSON.stringify(denkmale));

// Zensus: nur die Zellen rund um das Stadtgebiet
const name = 'Gebaeude_nach_Baujahr_Jahrzehnte.zip', zip = path.join(dir, 'zensus', name); fs.mkdirSync(path.dirname(zip), { recursive: true });
if (!fs.existsSync(zip)) { const r = await fetch(`https://www.destatis.de/static/DE/zensus/gitterdaten/${name}`, { headers: H }); if (!r.ok) throw new Error(`Zensus: HTTP ${r.status}`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(zip)); }
const ecken = [[-17500, -7500], [-1500, -7500], [-17500, 11000], [-1500, 11000]].map(([x, z]) => lonLatToLaea(...toLonLat(x, z))), [e0, e1, n0, n1] = [0, 1].flatMap((k) => [Math.min, Math.max].map((f) => f(...ecken.map((e) => e[k])) / 100)), zellen = [];
for await (const z of readline.createInterface({ input: ausZip(zip, /Baujahr_JZ_100m-Gitter\.csv$/) })) { const f = z.split(';'), x = +f[1] / 100, y = +f[2] / 100; if (x > e0 && x < e1 && y > n0 && y < n1) zellen.push([Math.floor(x), Math.floor(y), ...f.slice(4).map((v) => +v || 0)]); }
fs.writeFileSync(path.join(dir, 'zensus.json'), JSON.stringify(zellen));
console.log(`${denkmale.length} Denkmäler, ${denkmale.filter((d) => d.jahr).length} mit Baujahr; ${zellen.length} Zensuszellen`);
