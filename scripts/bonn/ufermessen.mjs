/** Querneigung der Wege am Rhein messen: node --no-warnings scripts/bonn/ufermessen.mjs [Anzahl Stellen] [Kacheln cx0,cz0,cx1,cz1;…] (wenige Sekunden) */
import fs from 'node:fs';
import { GEBIET } from '../../src/bonn/gebiet.ts';
import { HN, readTile } from '../../src/bonn/format.ts';
import { Way, WayFlag, readMap } from '../../src/bonn/mapFormat.ts';
import { rheinStrom } from '../../src/bonn/rhein.ts';
import { lies } from './datei.mjs';
const SIZE = 248, Z = SIZE / 64, X0 = GEBIET.cx0 * SIZE, Z0 = GEBIET.cz0 * SIZE, K = new Map();
const kachel = (cx, cz) => { const k = `${cx}_${cz}`; if (!K.has(k)) { const f = `public/bonn/${k}.bin`; K.set(k, fs.existsSync(f) ? readTile(new Uint8Array(lies(f))) : null); } return K.get(k); };
const H = (x, z) => { const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE), t = kachel(cx, cz); if (!t) return null; const u = (x - cx * SIZE) / Z + 1, v = (z - cz * SIZE) / Z + 1, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * HN + i, h = t.heights; return (a + b <= 1 ? h[q] * (1 - a - b) + h[q + 1] * a + h[q + HN] * b : h[q + HN + 1] * (a + b - 1) + h[q + HN] * (1 - a) + h[q + 1] * (1 - b)) / 100; };
const nur = process.argv[3]?.split(';').map((k) => k.split(',').map(Number)), q = [], m = readMap(new Uint8Array(lies('public/bonn/karte.bin')));
for (const w of m.ways) { if (w.cls < Way.zufahrt || w.cls === Way.treppe || w.flags & (WayFlag.bruecke | WayFlag.tunnel)) continue;
  for (let i = 2; i < w.pts.length; i += 2) { const ax = X0 + w.pts[i - 2] / 10, az = Z0 + w.pts[i - 1] / 10, dx = X0 + w.pts[i] / 10 - ax, dz = Z0 + w.pts[i + 1] / 10 - az, l = Math.hypot(dx, dz); if (!l || !rheinStrom(ax, az)) continue;
    for (let s = 2; s < l; s += 5) { const x = ax + (dx * s) / l, z = az + (dz * s) / l, h = w.w / 20 * 0.9, a = H(x - dz / l * h, z + dx / l * h), b = H(x + dz / l * h, z - dx / l * h), c = H(x, z); if (a === null || b === null || c > 12 || (nur && !nur.some(([a0, b0, a1, b1]) => x >= a0 * SIZE && x < (a1 + 1) * SIZE && z >= b0 * SIZE && z < (b1 + 1) * SIZE))) continue; q.push([Math.abs(a - b) / (2 * h), x, z, c, w.w / 10, w.cls, w.name]); } } }
q.sort((a, b) => b[0] - a[0]); const t = (g) => q.filter((e) => e[0] > g).length;
console.log(`${q.length} Stellen, über 5 %: ${t(0.05)}, 10 %: ${t(0.1)}, 20 %: ${t(0.2)}, 30 %: ${t(0.3)}`);
const gez = []; for (const e of q) { if (gez.length >= +(process.argv[2] ?? 12)) break; if (gez.some((g) => Math.hypot(g[1] - e[1], g[2] - e[2]) < 150)) continue; gez.push(e); console.log(e.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)).join(' ')); }
