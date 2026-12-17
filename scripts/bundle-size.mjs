// Bundle-Budget: Bytes, die der Browser beim Start lädt (index und alle statisch eingebundenen Chunks), ohne Three.js.
// Nur `index-*.js` zu messen täuscht: Rolldown spaltet gemeinsame Module je nach Importen in eigene Chunks ab,
// dann schrumpft `index`, obwohl beim Start genauso viel geladen wird. Nachgeladene Chunks (`import()`) zählen nicht.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BUDGET = 900_000; // 2026-12-17 von 800 kB angehoben (Stand 799,7 kB nach Regen und Straßendetails)
const dir = 'dist/assets';
const files = readdirSync(dir);
const entry = files.find((f) => f.startsWith('index-') && f.endsWith('.js'));
if (!entry) { console.error('Kein index-*.js in dist/assets, erst bauen.'); process.exit(1); }

const seen = new Set();
const walk = (f) => {
  if (seen.has(f)) return;
  seen.add(f);
  const src = readFileSync(join(dir, f), 'utf8');
  // statische Importe stehen am Dateianfang: import{…}from"./x.js" oder import"./x.js"; dynamische import("./x.js") nicht
  for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*)"\.\/([^"]+\.js)"/g)) walk(m[1]);
};
walk(entry);

let total = 0;
const rows = [];
for (const f of seen) {
  const size = statSync(join(dir, f)).size;
  if (f.startsWith('three-')) continue;
  total += size;
  rows.push(`  ${f}: ${(size / 1000).toFixed(1)} kB`);
}
console.log(`Spielcode beim Start (ohne Three.js): ${(total / 1000).toFixed(1)} kB von ${BUDGET / 1000} kB`);
console.log(rows.join('\n'));
if (total > BUDGET) { console.error('Bundle-Budget überschritten.'); process.exit(1); }
