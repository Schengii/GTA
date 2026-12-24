/**
 * Maße eines Wahrzeichens für Blender: schreibt Fassaden und Dächer der Häuser, die ein Modell ersetzt (`src/bonn/landmarks.ts`), im Maß des
 * Modells nach `scripts/blender/bonn/<Modell>.json`. Aufruf: `node scripts/bonn/vorlage.mjs [Modell …]` (liest nur `public/bonn/`).
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { readTile } from '../../src/bonn/format.ts';
import { LANDMARKS, frame, landmarkOf, toLocal } from '../../src/bonn/landmarks.ts';

const SIZE = 248, root = new URL('../../', import.meta.url), nur = process.argv.slice(2), r2 = (v) => Math.round(v * 100) / 100;
fs.mkdirSync(new URL('scripts/blender/bonn/', root), { recursive: true });
for (const l of LANDMARKS) {
  if (nur.length && !nur.includes(l.model)) continue;
  const f = frame(l), houses = [], seen = new Set();
  for (const [x, z] of l.over) {
    const cx0 = Math.floor(x / SIZE), cz0 = Math.floor(z / SIZE);
    for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) for (let cz = cz0 - 1; cz <= cz0 + 1; cz++) {
      const file = new URL(`public/bonn/${cx}_${cz}.bin`, root); if (seen.has(file.href) || !fs.existsSync(file)) continue; seen.add(file.href);
      const ox = cx * SIZE, oz = cz * SIZE, L = (x, z) => toLocal(f, ox + x / 100, oz + z / 100).map(r2), turn = (dx, dz) => [dx * f.c - dz * f.s, dx * f.s + dz * f.c].map((v) => Math.round(v * 1e5) / 1e5);
      for (const h of readTile(zlib.gunzipSync(fs.readFileSync(file))).houses) {
        if (landmarkOf(h.solids, ox, oz) !== l) continue;
        houses.push({ name: h.name, adr: h.adr, base: r2(h.base / 100 - l.y), eave: r2(h.eave / 100 - l.y),
          solids: h.solids.map((s) => ({ top: r2(s.top / 100 - l.y), ring: Array.from({ length: s.ring.length / 2 }, (_, i) => L(s.ring[i * 2], s.ring[i * 2 + 1])) })),
          walls: h.facades.map((q) => ({ at: L(q.x, q.z), d: turn(q.dx / 1e4, q.dz / 1e4), side: q.side, polys: q.polys.map((p) => Array.from({ length: p.length / 2 }, (_, i) => [r2(p[i * 2] / 100), r2(p[i * 2 + 1] / 100 - l.y)])) })),
          roofs: h.roofs.map((q) => q.rings.map((r) => Array.from({ length: r.length / 3 }, (_, i) => { const [x, z] = L(r[i * 3], r[i * 3 + 2]); return [x, r2(r[i * 3 + 1] / 100 - l.y), z]; }))) });
      }
    }
  }
  fs.writeFileSync(new URL(`scripts/blender/bonn/${l.model}.json`, root), JSON.stringify({ w: r2(f.w), houses }).replace(/\{"name"/g, '\n{"name"').replace(/"(solids|walls|roofs)"/g, '\n"$1"') + '\n');
  console.log(l.model, `Breite ${f.w.toFixed(2)} m, ${houses.length} Häuser:`, houses.map((h) => `${h.name || h.adr} Fuß ${h.base} Traufe ${h.eave} (${h.walls.length} Wände, ${h.roofs.length} Dächer)`).join('; '));
}
