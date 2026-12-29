import { beforeAll, describe, expect, it } from 'vitest';
import { BONN_COLLECTIBLES } from '../world/collectibles';
import { CHUNK_SIZE } from '../world/dims';
import { PROPERTIES } from '../gameplay/home';
import { buildTile } from './build';
import { NAMEN, TEIL } from './fassaden';
import { BONN_PAKETE } from './pakete';
import { bonnHeight, bonnSurface, setBonnBase, setBonnGround } from './region';
import { solidPush } from './solids';
import { BonnTown } from './town';
import { VOR, wohnungstueren } from './wohnungen';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const kachel = (x: number, z: number) => { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), b = buildTile(load(`${cx}_${cz}`), cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); return b; };
beforeAll(() => { setBonnBase(load('basis')); });

describe('Bonn: Wohnungen und Päckchen', () => {
  it('jeder Eingang liegt vor einer echten Haustür und ist vom Gehweg aus frei erreichbar', () => {
    const l = Object.entries(PROPERTIES).filter(([, p]) => p.bonn); expect(l).toHaveLength(4);
    for (const [id, p] of l) {
      const b = p.bonn!, k = kachel(b.x, b.z), T = k.fassaden.teile, wx = b.x - b.nx * VOR, wz = b.z - b.nz * VOR; let tuer = Infinity;
      for (let i = 0; i < T.length; i += TEIL) if (NAMEN[T[i]].startsWith('Haustuer')) tuer = Math.min(tuer, Math.hypot(T[i + 1] - wx, T[i + 3] - wz)); expect(tuer, id).toBeLessThan(0.1);
      expect(Math.abs(bonnHeight(b.x, b.z) - b.y), id).toBeLessThan(0.7); for (let d = 0; d < 5; d += 0.5) { const x = b.x + b.nx * d, z = b.z + b.nz * d, h = solidPush(k.solids, x, z, 0.35, bonnSurface(x, z, 1e6)); expect(h ? Math.round(Math.hypot(h.x - x, h.z - z) * 100) / 100 : 0, `${id} ${d} m vor der Tür`).toBeLessThan(0.05); }
      expect(wohnungstueren(k.cx, k.cz).map((s) => s.prop)).toEqual([id]);
    }
  });
  it('alle Päckchen liegen frei auf einem Weg', () => {
    expect(BONN_PAKETE).toHaveLength(BONN_COLLECTIBLES); const t = new BonnTown(load('karte')), schlecht: string[] = [];
    for (const [name, x, z] of BONN_PAKETE) { const k = kachel(x, z), y = bonnSurface(x, z, 1e6); if (solidPush(k.solids, x, z, 0.5, y)) schlecht.push(`${name}: Hindernis`); if (Math.abs(y - bonnHeight(x, z)) > 1) schlecht.push(`${name}: Höhe ${y} statt ${bonnHeight(x, z)}`); if (t.foot.snap(x, z, 10)!.d > 0.2) schlecht.push(`${name}: kein Weg`); } expect(schlecht).toEqual([]);
  }, 60_000);
});
