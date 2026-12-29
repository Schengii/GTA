/**
 * Dateien unter `public/bonn/` lesen und schreiben. Neue Stände liegen ungepackt im Repo: Git verrechnet sie dann mit dem vorigen Stand und legt nur die Änderung ab
 * (gemessen über fünf Bauten: 35 kB statt 6 MB für 105 Kacheln). Der Produktions-Build packt sie (`packedModels` in `vite.config.ts`), das Spiel liest beides.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

export const entpackt = (b) => (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b);
export const lies = (datei) => entpackt(fs.readFileSync(datei));
/** Schreibt nur, wenn sich der Inhalt ändert; eine alte gepackte Datei mit demselben Inhalt bleibt stehen. Liefert die Größe in Byte. */
export function schreib(datei, bytes) { const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (!fs.existsSync(datei) || !lies(datei).equals(b)) fs.writeFileSync(datei, b); return b.length; }
