/**
 * Zeile für `src/bonn/bauten.ts` vorschlagen: `node scripts/bonn/eintrag.mjs "Modell|vornX,vornZ|x,z;x,z…"`. Sucht die Häuser über den Punkten und die
 * Wand, die dem Punkt vor der Schauseite am nächsten liegt; die wird die Schauseite (Ursprung in ihrer Mitte). Liest nur `public/bonn/`.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { readTile } from '../../src/bonn/format.ts';
import { inRing } from '../../src/bonn/landmarks.ts';

const SIZE = 248, root = new URL('../../public/bonn/', import.meta.url), r1 = (v) => Math.round(v * 100) / 100;
const tile = (cx, cz) => { const f = new URL(`${cx}_${cz}.bin`, root); return fs.existsSync(f) ? readTile(zlib.gunzipSync(fs.readFileSync(f))) : null; };
for (const arg of process.argv.slice(2)) {
  const [model, vorn, over, reach = '500'] = arg.split('|'), [vx, vz] = vorn.split(',').map(Number), pts = over.split(';').map((p) => p.split(',').map(Number)); let best = null, y = Infinity;
  for (const [x, z] of pts) { const cx0 = Math.floor(x / SIZE), cz0 = Math.floor(z / SIZE); let ok = false;
    for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) for (let cz = cz0 - 1; cz <= cz0 + 1; cz++) { const t = tile(cx, cz); if (!t) continue; const ox = cx * SIZE, oz = cz * SIZE;
      for (const h of t.houses) { if (!h.solids.some((s) => inRing(s.ring, (x - ox) * 100, (z - oz) * 100))) continue; ok = true; y = Math.min(y, h.base / 100);
        for (const f of h.facades) { const us = f.polys.flatMap((p) => p.filter((_, i) => i % 2 === 0)), u0 = Math.min(...us) / 100, u1 = Math.max(...us) / 100, dx = f.dx / 1e4, dz = f.dz / 1e4, ax = ox + f.x / 100 + dx * u0, az = oz + f.z / 100 + dz * u0, L = u1 - u0; if (L < 2.5) continue;
          const u = (vx - ax) * dx + (vz - az) * dz, o = (vx - ax) * -dz + (vz - az) * dx, d = Math.hypot(Math.max(0, -u, u - L), o); if (o < 0) continue; if (!best || d < best.d) best = { d, a: [ax, az], b: [ax + dx * L, az + dz * L] }; } } }
    if (!ok) console.log(`!! kein Haus bei ${x},${z} (${model})`); }
  console.log(best ? `  ['${model}', ${best.a.map(r1)}, ${best.b.map(r1)}, ${y}, ${reach}, ${pts.flat()}],` : `!! ${model}: keine Wand`);
}
