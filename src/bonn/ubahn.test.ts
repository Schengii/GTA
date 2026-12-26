import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { buildTile, type BonnBuilt } from './build';
import { deckAt } from './buildParts';
import { bonnSurface, setBonnBase, setBonnGround } from './region';
import { solidPush } from './solids';
import { ABGAENGE, AUFZUEGE, UBAHN, tiefe } from './ubahn';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))), kacheln = new Map<string, BonnBuilt>();
const kachel = (x: number, z: number) => {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = kacheln.get(k); if (b) return b; b = buildTile(load(k), cx, cz); kacheln.set(k, b);
  const { decks } = b, ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE; setBonnGround(cx, cz, { h: b.h, raise: b.raise, ...(b.cuts.length && { cuts: b.cuts }), ...(decks.length && { deck: (px: number, pz: number, y: number) => deckAt(decks, px - ox, pz - oz, y) }) }); return b;
};
beforeAll(() => setBonnBase(load('basis')));
const wer = (s: BonnBuilt['solids'], x: number, z: number, y: number) => { const o: string[] = []; for (let i = 0; i < s.y.length / 3; i++) { if (y > s.y[i * 3 + 1] - 0.25 || y < s.y[i * 3 + 2]) continue; let d = 9; for (let k = s.at[i]; k < s.at[i + 1]; k++) d = Math.min(d, Math.hypot(s.ring[k * 2] - x, s.ring[k * 2 + 1] - z)); if (d < 1.2) o.push([s.y[i * 3], s.y[i * 3 + 1], s.y[i * 3 + 2]].map((v) => (v).toFixed(1)).join('…')); } return o.join(' '); };

describe('Bonn: Zugänge der U-Bahn', () => {
  it('jeder Lauf führt vom Gehweg bis zum Rollgitter, dort und an den Brüstungen ist Schluss', () => {
    const fehler: string[] = [];
    for (const a of ABGAENGE) {
      const ort = (x: number, z: number): [number, number] => [a.o[0] + a.u[0] * x - a.u[1] * z, a.o[1] + a.u[1] * x + a.u[0] * z], halt = (x: number, z: number, y: number) => { const [p, q] = ort(x, z); return solidPush(kachel(p, q).solids, p, q, 0.3, y); };
      for (const [z] of a.laufe) {
        let y = NaN; for (let x = -1; x < a.ende - 0.5; x += 0.2) {
          const [p, q] = ort(x, z), t = kachel(p, q), g = bonnSurface(p, q, Number.isNaN(y) ? Infinity : y + 0.4), soll = a.y - tiefe(a, x);
          if (Math.abs(g - y) > 0.3) fehler.push(`${a.model} ${x.toFixed(1)}/${z}: Stufe ${(g - y).toFixed(2)}`); if (Math.abs(g - soll) > 0.25) fehler.push(`${a.model} ${x.toFixed(1)}/${z}: Boden ${(g - soll).toFixed(2)}`); if (solidPush(t.solids, p, q, 0.3, g + 0.1)) fehler.push(`${a.model} ${x.toFixed(1)}/${z} versperrt: ${wer(t.solids, p, q, g + 0.1)}`); y = g;
        }
        if (!halt(a.ende, z, a.y - a.t + 0.1)) fehler.push(`${a.model}: Gitter offen`);
      }
      for (let x = 0.5; x < a.ende; x += 2) for (const z of [a.innen[0] - 0.1, a.innen[1] + 0.1]) for (const h of [0.1, 0.1 - tiefe(a, x)]) if (!halt(x, z, a.y + h + (h > 0 && a.rand ? 1.2 : 0))) fehler.push(`${a.model} ${x}/${z.toFixed(1)}: Brüstung offen bei ${h.toFixed(1)}`);
    }
    expect(fehler).toEqual([]);
  });
  it('wo ein Modell ein Haus der amtlichen Daten ersetzt, fehlt dieses in der Nähe', () => {
    for (const l of UBAHN) for (const [x, z] of l.over) expect([0, -1, 1].some((i) => [0, -1, 1].some((j) => kachel(x + i * CHUNK_SIZE, z + j * CHUNK_SIZE).far.some((f) => f.model === l.model && f.roofs.index.length > 0))), l.model).toBe(true);
  });
  it('die Aufzüge stehen auf dem Gehweg', () => {
    const fehler: string[] = []; for (const { at: [x, z], y, u, art } of AUFZUEGE) { kachel(x, z); kachel(x + u[0] * 2, z + u[1] * 2); const d = bonnSurface(x + u[0] * 1.6, z + u[1] * 1.6) - y; if (Math.abs(d) > 0.14) fehler.push(`${art} ${x}/${z}: ${d.toFixed(2)}`); } expect(fehler).toEqual([]);
  });
});
