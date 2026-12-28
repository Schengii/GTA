/**
 * Hallen der öffentlichen Parkhäuser und Tiefgaragen nach `src/bonn/garagen.json`; nach jedem Lauf von `orte.mjs` (dort entstehen die Einfahrten):
 *   node --no-warnings scripts/bonn/garagen.mjs [pruefen]   (rund 10 s)
 */
import fs from 'node:fs';
import { runnerImport } from 'vite';
const { module: M } = await runnerImport('/scripts/bonn/garagen.ts', { configFile: false, logLevel: 'error' });
const { liste, zu, ohne } = M.einpassen(); if (process.argv[2] !== 'pruefen') fs.writeFileSync('src/bonn/garagen.json', `{"hallen":[\n${liste.map(({ plaetze: _, ...a }) => JSON.stringify(a)).join(',\n')}\n],"zu":[\n${zu.map((a) => JSON.stringify(a)).join(',\n')}\n]}\n`);
for (const a of liste) console.log(a.art, a.tor, a.x, a.z, `${(a.u1 - a.u0).toFixed(1)} × ${(a.w1 - a.w0).toFixed(1)} m, ${a.n} Ebenen, ${a.plaetze} Plätze`); console.log(`${liste.length} Anlagen, ohne Halle: ${ohne.join(' | ') || 'keine'}`);
