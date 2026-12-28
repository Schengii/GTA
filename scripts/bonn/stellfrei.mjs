/**
 * Stellplätze, die in eine Fahrspur ragen: Die Breite vieler Straßen ist geschätzt, deshalb stünden dort Autos so weit auf der Fahrbahn, dass kein Bus vorbeikommt
 * und sich dahinter alles staut. Solche Plätze fallen weg. Beliebig oft wiederholbar; nach `karte.bin` und `busse.mjs`, vor `dienst.mjs`:
 *   node --no-warnings scripts/bonn/stellfrei.mjs [pruefen]   (rund 10 s; `pruefen` zählt nur)
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { runnerImport } from 'vite';
import { ThingKind, readTile, writeTile } from '../../src/bonn/format.ts';

const nur = process.argv[2] === 'pruefen', ordner = 'public/bonn/', offen = (f) => { const b = fs.readFileSync(ordner + f); return new Uint8Array(b[0] === 0x1f ? zlib.gunzipSync(b) : b); };
const kacheln = fs.readdirSync(ordner).filter((n) => /^-?\d+_-?\d+\.bin$/.test(n)).map((f) => { const [cx, cz] = f.slice(0, -4).split('_').map(Number), t = readTile(offen(f)); return { f, cx, cz, t, things: t.things }; });
const { module: M } = await runnerImport('/scripts/bonn/stellfrei.ts', { configFile: false, logLevel: 'error' });
const { weg, bus } = M.stoerende(offen('karte.bin'), offen('basis.bin'), offen('bus.bin'), kacheln); let zahl = 0;
for (const k of kacheln) { const bleibt = k.things.filter((o) => !weg.has(o)); if (bleibt.length === k.things.length) continue; zahl++; if (nur) continue; k.t.things = bleibt; const z = zlib.gzipSync(Buffer.from(writeTile(k.t)), { level: 9 }); z.fill(0, 4, 8); fs.writeFileSync(ordner + k.f, z); }
console.log(`${nur ? 'Prüfung: ' : ''}${weg.size} von ${kacheln.reduce((n, k) => n + k.things.filter((o) => o.kind === ThingKind.stellplatz).length, 0)} Stellplätzen ragen in eine Fahrspur (${bus} auf Buslinien), ${zahl} Kacheln`);
