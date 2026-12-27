import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { buildTile, type BonnBuilt } from './build';
import { deckAt } from './buildParts';
import { Ground } from './format';
import { bonnSurface, setBonnBase, setBonnGround } from './region';
import { solidPush } from './solids';
import { ABGAENGE, AUFZUEGE, type Abgang, UBAHN, tiefe } from './ubahn';
import { STUETZEN } from './bahnsteig';
import { TREPPEN, WEGE, gangboden } from './unterwege';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))), kacheln = new Map<string, BonnBuilt>();
const kachel = (x: number, z: number) => {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = kacheln.get(k); if (b) return b; b = buildTile(load(k), cx, cz); kacheln.set(k, b);
  const { decks } = b, ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE; setBonnGround(cx, cz, { h: b.h, raise: b.raise, ...(b.cuts.length && { cuts: b.cuts }), ...(decks.length && { deck: (px: number, pz: number, y: number) => deckAt(decks, px - ox, pz - oz, y) }) }); return b;
};
beforeAll(() => setBonnBase(load('basis')));
const wer = (s: BonnBuilt['solids'], x: number, z: number, y: number) => { const o: string[] = []; for (let i = 0; i < s.y.length / 3; i++) { if (y > s.y[i * 3 + 1] - 0.25 || y < s.y[i * 3 + 2]) continue; let d = 9; for (let k = s.at[i]; k < s.at[i + 1]; k++) d = Math.min(d, Math.hypot(s.ring[k * 2] - x, s.ring[k * 2 + 1] - z)); if (d < 1.2) o.push([s.y[i * 3], s.y[i * 3 + 1], s.y[i * 3 + 2]].map((v) => (v).toFixed(1)).join('…')); } return o.join(' '); };

describe('Bonn: Zugänge der U-Bahn', () => {
  const laeufe = (liste: readonly Abgang[]) => {
    const fehler: string[] = [];
    for (const a of liste) {
      const ort = (x: number, z: number): [number, number] => [a.o[0] + a.u[0] * x - a.u[1] * z, a.o[1] + a.u[1] * x + a.u[0] * z], halt = (x: number, z: number, y: number) => { const [p, q] = ort(x, z); return solidPush(kachel(p, q).solids, p, q, 0.3, y); };
      for (const [z] of a.laufe) {
        let y = NaN; for (let x = -1; x < a.ende - 0.5; x += 0.2) {
          const [p, q] = ort(x, z), t = kachel(p, q), g = bonnSurface(p, q, Number.isNaN(y) ? Infinity : y + 0.4), soll = a.y - tiefe(a, x);
          if (Math.abs(g - y) > 0.3) fehler.push(`${a.model} ${x.toFixed(1)}/${z}: Stufe ${(g - y).toFixed(2)}`); if (Math.abs(g - soll) > 0.25) fehler.push(`${a.model} ${x.toFixed(1)}/${z}: Boden ${(g - soll).toFixed(2)}`); if (solidPush(t.solids, p, q, 0.3, g + 0.1)) fehler.push(`${a.model} ${x.toFixed(1)}/${z} versperrt: ${wer(t.solids, p, q, g + 0.1)}`); y = g;
        }
        if (halt(a.ende, z, a.y - a.t + 0.1)) fehler.push(`${a.model}: Gang versperrt`); if (!a.durch && !halt(a.ende + 0.1, z, a.y - a.t + 2.5)) fehler.push(`${a.model}: kein Sturz über dem Gang`);
      }
      for (let x = 0.5; x < a.ende; x += 2) for (const z of [a.innen[0] - 0.1, a.innen[1] + 0.1]) for (const h of [0.1, 0.1 - tiefe(a, x)]) if (!halt(x, z, a.y + h + (h > 0 && a.rand ? 1.2 : 0))) fehler.push(`${a.model} ${x}/${z.toFixed(1)}: Brüstung offen bei ${h.toFixed(1)}`);
    }
    return fehler;
  };
  it('jeder Lauf führt vom Gehweg bis in den Gang der Station, an den Brüstungen ist Schluss', () => { expect(laeufe(ABGAENGE)).toEqual([]); });
  it('Unterführungen: Jede Treppe führt in den Gang, und der ist auf ganzer Länge frei', () => {
    const fehler = laeufe(TREPPEN), prueft = (name: string, p: number, q: number, soll: number) => { const t = kachel(p, q), g = bonnSurface(p, q, soll + 0.6); if (Math.abs(g - soll) > 0.3) fehler.push(`${name} ${p.toFixed(1)}/${q.toFixed(1)}: Boden ${(g - soll).toFixed(2)}`); if (solidPush(t.solids, p, q, 0.3, g + 0.1)) fehler.push(`${name} ${p.toFixed(1)}/${q.toFixed(1)} versperrt: ${wer(t.solids, p, q, g + 0.1)}`); };
    for (const t of TREPPEN) { const l = Math.hypot(t.zu[0] - t.o[0], t.zu[1] - t.o[1]), z = t.laufe[0][0]; for (let s = t.ende - 0.4; s < l; s += 0.4) { const p = t.o[0] + t.u[0] * s - t.u[1] * z, q = t.o[1] + t.u[1] * s + t.u[0] * z; prueft(t.model, p, q, t.y - t.t); } }
    for (const w of WEGE) for (const { p } of w.achsen) for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0.5; s < l - 0.4; s += 0.5) { const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l; prueft(w.name, x, z, gangboden(w, x, z)); } }
    expect(fehler).toEqual([]);
  });
  it('die Seiten der Bahnsteige zeigen nach außen (sonst zeichnet sie die Grafikkarte nicht)', () => {
    const g = kachel(-10250, -40).geos.ground, p = g.attrs.position.array, n = g.attrs.normal.array, ix = g.index; let gut = 0, falsch = 0;
    for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]), v = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...f); if (l < 0.05 || Math.abs(f[1]) > l * 0.05 || g.attrs.aKind.array[a * 4] !== Ground.beton) continue; if (f[0] * n[a * 4] + f[2] * n[a * 4 + 2] > 0) gut++; else falsch++; }
    expect(gut).toBeGreaterThan(200); expect(falsch).toBe(0);
  });
  it('die Säulen der Bahnsteighalle stehen in keiner Treppe', () => {
    const o = [-10243.2, -30.7], u = [-0.8884, -0.4591]; for (const [s, v] of STUETZEN) { const x = o[0] + u[0] * s - u[1] * v, z = o[1] + u[1] * s + u[0] * v; for (const t of TREPPEN) { const dx = x - t.o[0], dz = z - t.o[1], p = dx * t.u[0] + dz * t.u[1], q = dz * t.u[0] - dx * t.u[1]; expect(p > -1 && p < t.ende + 0.5 && q > t.innen[0] - 0.4 && q < t.innen[1] + 0.4, `${s.toFixed(1)}/${v} in ${t.model}`).toBe(false); } }
  });
  it('wo ein Modell ein Haus der amtlichen Daten ersetzt, fehlt dieses in der Nähe', () => {
    for (const l of UBAHN) for (const [x, z] of l.over) expect([0, -1, 1].some((i) => [0, -1, 1].some((j) => kachel(x + i * CHUNK_SIZE, z + j * CHUNK_SIZE).far.some((f) => f.model === l.model && f.roofs.index.length > 0))), l.model).toBe(true);
  });
  it('die Aufzüge stehen auf dem Gehweg', () => {
    const fehler: string[] = []; for (const { at: [x, z], y, u, art } of AUFZUEGE) { kachel(x, z); kachel(x + u[0] * 2, z + u[1] * 2); const d = bonnSurface(x + u[0] * 1.6, z + u[1] * 1.6) - y; if (Math.abs(d) > 0.14) fehler.push(`${art} ${x}/${z}: ${d.toFixed(2)}`); } expect(fehler).toEqual([]);
  });
});
