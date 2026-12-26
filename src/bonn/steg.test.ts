import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { buildTile, type BonnBuilt } from './build';
import { deckAt } from './buildParts';
import { BAENKE, BORD, EBENE, HALLEN, KOERBE, LICHTMASTEN, MASTEN, PLATZ, SAEULEN, UMRISS, steig } from './bushof';
import { inRing } from './landmarks';
import { bonnSurface, setBonnBase, setBonnGround } from './region';
import { solidPush } from './solids';
import { BOGEN, ENDEN, ORT, bogenpunkt, gehhoehe, lauf } from './steg';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))), kacheln = new Map<string, BonnBuilt>();
const kachel = (x: number, z: number) => {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = kacheln.get(k); if (b) return b; b = buildTile(load(k), cx, cz); kacheln.set(k, b);
  const { decks } = b, ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE; setBonnGround(cx, cz, { h: b.h, raise: b.raise, ...(b.cuts.length && { cuts: b.cuts }), ...(decks.length && { deck: (px: number, pz: number, y: number) => deckAt(decks, px - ox, pz - oz, y) }) }); return b;
};
beforeAll(() => setBonnBase(load('basis')));
const wer = (s: BonnBuilt['solids'], x: number, z: number, y: number) => { const o: string[] = []; for (let i = 0; i < s.y.length / 3; i++) { if (y > s.y[i * 3 + 1] - 0.25 || y < s.y[i * 3 + 2]) continue; let d = 9; for (let k = s.at[i]; k < s.at[i + 1]; k++) d = Math.min(d, Math.hypot(s.ring[k * 2] - x, s.ring[k * 2 + 1] - z)); if (d < 1.2) o.push([s.y[i * 3], s.y[i * 3 + 1], s.y[i * 3 + 2]].map((v) => (v - ORT[2]).toFixed(1)).join('…')); } return o.join(' '); };

describe('Bonn: Fußgängerbrücke über die B9', () => {
  it('man geht die eine Treppe hinauf, über den Bogen und die andere hinunter', () => {
    const weg: [number, number][] = [], seite = (e: (typeof ENDEN)[number]) => {
      const p = (s: number, q: number): [number, number] => [e.u[0] * s + e.q[0] * q, e.u[1] * s + e.q[1] * q], l = lauf(e), u = (e.unten[0] + e.unten[1]) / 2, o = (e.oben[0] + e.oben[1]) / 2, m = (e.podest[0] + e.podest[1]) / 2;
      return [p(l[3][0] - 1.2, u), p(m, u), p(m, o), p(e.podest[0] - 3.4, o)];
    };
    const [a, b] = ENDEN.map(seite), bogen: [number, number][] = []; for (let w = -121.8; w > -180.4; w -= 1) bogen.push([...bogenpunkt(w)]); weg.push(...a, ...bogen, ...b.reverse());
    const fehler: string[] = []; let y = NaN, hoch = -Infinity;
    for (let i = 1; i < weg.length; i++) { const [ax, az] = weg[i - 1], [bx, bz] = weg[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3)); for (let k = 0; k < n; k++) {
      const lx = ax + ((bx - ax) * k) / n, lz = az + ((bz - az) * k) / n, x = ORT[0] + lx, z = ORT[1] + lz, t = kachel(x, z), g = bonnSurface(x, z, Number.isNaN(y) ? Infinity : y + 0.4);
      if (Math.abs(g - y) > 0.35) fehler.push(`Stufe ${(g - y).toFixed(2)} bei ${lx.toFixed(1)}/${lz.toFixed(1)}`); if (solidPush(t.solids, x, z, 0.35, g + 0.1)) fehler.push(`versperrt bei ${lx.toFixed(1)}/${lz.toFixed(1)}, Höhe ${(g - ORT[2]).toFixed(1)}: ${wer(t.solids, x, z, g + 0.1)}`); y = g; hoch = Math.max(hoch, g);
    } }
    expect(fehler).toEqual([]); expect(hoch).toBeCloseTo(ORT[2] + BOGEN.y[1], 1);
  });
  it('unter der Brücke bleiben mehr als 5,5 m frei', () => {
    for (let w = -124; w > -176; w -= 2) { const [x, z] = bogenpunkt(w); kachel(ORT[0] + x, ORT[1] + z); expect(ORT[2] + gehhoehe(w) - 0.7 - bonnSurface(ORT[0] + x, ORT[1] + z, 12)).toBeGreaterThan(5.5); }
  });
});
describe('Bonn: Busbahnhof', () => {
  it('die Ausstattung steht auf den Bussteigen, die Fahrgassen sind eben', () => {
    const fehler: string[] = [], hoehe = (x: number, z: number) => { kachel(PLATZ[0] + x, PLATZ[1] + z); return bonnSurface(PLATZ[0] + x, PLATZ[1] + z) - EBENE[0] - BORD - steig(x, z); };
    for (const [n, l] of Object.entries({ HALLEN, SAEULEN, MASTEN, BAENKE, KOERBE, LICHTMASTEN })) for (const [x, z] of l as readonly (readonly [number, number])[]) { const d = hoehe(x, z); if (Math.abs(d) > 0.07) fehler.push(`${n} ${x}/${z}: ${d.toFixed(2)}`); }
    expect(fehler).toEqual([]); const ring = UMRISS.flat(); let schief = 0;
    for (let x = -60; x < 60; x += 4) for (let z = -30; z < 34; z += 4) if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => inRing(ring, x + a, z + b))) schief = Math.max(schief, Math.abs(hoehe(x, z)));
    expect(schief).toBeLessThan(0.2);
  });
});
