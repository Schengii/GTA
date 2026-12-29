/**
 * Listet die größten Module, die beim Start geladen werden (vor der Verkleinerung, also nur zum Vergleichen).
 *   node scripts/startmodule.mjs [Anzahl 40]
 * Baut nur im Speicher, `dist` bleibt unberührt.
 */
import { build } from 'vite';

const zahl = +(process.argv[2] ?? 40), r = await build({ logLevel: 'error', build: { write: false } }), aus = (Array.isArray(r) ? r : [r]).flatMap((q) => q.output).filter((c) => c.type === 'chunk'), nach = new Map(aus.map((c) => [c.fileName, c]));
const start = new Set(), geh = (n) => { const c = nach.get(n); if (!c || start.has(n)) return; start.add(n); c.imports.forEach(geh); }; aus.filter((c) => c.isEntry).forEach((c) => geh(c.fileName));
const l = []; let summe = 0; for (const n of start) { const c = nach.get(n), roh = Object.values(c.modules).reduce((s, m) => s + m.renderedLength, 0) || 1; if (/three/.test(c.name)) continue; summe += c.code.length; for (const [id, m] of Object.entries(c.modules)) l.push([Math.round((m.renderedLength / roh) * c.code.length / 100) / 10, id.replace(/\\/g, '/').replace(/.*\/GTA\//, ''), c.name]); }
l.sort((a, b) => b[0] - a[0]); console.log(`Start ohne Three.js: ${(summe / 1000).toFixed(1)} kB in ${l.length} Modulen (Anteile geschätzt)`); for (const [k, id, c] of l.slice(0, zahl)) console.log(`${String(k).padStart(7)} kB  ${id}  (${c})`);
