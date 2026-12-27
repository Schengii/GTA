import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { buildTile, type BonnBuilt } from './build';
import type { Lane } from './crossings';
import { WayFlag } from './mapFormat';
import { bonnSurface, bonnTown, setBonnBase, setBonnGround } from './region';
import { solidPush } from './solids';
import { BonnTown } from './town';
import { TrafficNet, laneOffsets } from './trafficNet';
import { gleichmaessig } from './tunnel';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let net: TrafficNet; const kacheln = new Map<string, BonnBuilt>();
const kachel = (x: number, z: number) => { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = kacheln.get(k); if (!b) { b = buildTile(load(k), cx, cz); kacheln.set(k, b); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); } return b; };
beforeAll(() => { setBonnBase(load('basis')); const town = new BonnTown(load('karte')); bonnTown.map = town; net = new TrafficNet(town.drive, town.crossings); });

describe('Bonn: Straßentunnel', () => {
  /** Fährt alle Spuren der Tunnel ab, deren Einfahrt im Rechteck liegt. */
  const abfahren = (x0: number, z0: number, x1: number, z1: number) => {
    const unten = (l: Lane) => (net.way(l).flags & WayFlag.tunnel) !== 0, fehler: string[] = [], gesehen = new Set<Lane>(), stapel: { l: Lane; y: number }[] = []; let m = 0, tief = 99;
    /** Ein Stück entlangfahren wie ein Wagen: Bodenhöhe nur, was er von seiner jetzigen Höhe aus erreicht. */
    const fahre = (l: Lane, y: number, ab: number) => {
      const w = net.way(l), e = net.graph.edges[l >> 1], start = y; let letzte = y;
      for (const v of laneOffsets(w, !!(l & 1))) { y = start; for (let s = ab; s < e.len; s += 1.5) {
        const q = net.at(l, s), x = q.x - q.tz * v, z = q.z + q.tx * v, b = kachel(x, z), h = bonnSurface(x, z, Number.isNaN(y) ? Infinity : y + 0.6), wo = `${w.name || w.cls} ${x.toFixed(0)}/${z.toFixed(0)}`;
        if (Math.abs(h - y) > 0.35) fehler.push(`Stufe ${(h - y).toFixed(2)} ${wo}`); if (solidPush(b.solids, x, z, 0.9, h + 0.1)) fehler.push(`Wand ${wo}`); y = h; m += 1.5; tief = Math.min(tief, h);
      } letzte = y; }
      return letzte;
    };
    for (let l = 0; l < net.good.length; l++) { if (!net.good[l] || unten(l) || !net.next(l).some(unten)) continue; const e = net.graph.nodes[net.end(l)]; if (e.x < x0 || e.x > x1 || e.z < z0 || e.z > z1) continue; kachel(e.x, e.z); stapel.push({ l, y: fahre(l, NaN, Math.max(0, net.graph.edges[l >> 1].len - 25)) }); }
    const einfahrten = stapel.length;
    while (stapel.length) { const { l, y } = stapel.pop()!; for (const n of net.next(l)) if (unten(n) && !gesehen.has(n)) { gesehen.add(n); stapel.push({ l: n, y: fahre(n, y, 0) }); } }
    return { fehler: fehler.slice(0, 20), einfahrten, stuecke: gesehen.size, m, tief };
  };
  it('Bad Godesberg ist samt der Einfahrt Friesdorf, der Verzweigung im Berg und den Rampen am Heiderhof durchgehend befahrbar', () => {
    const q = abfahren(-6950, 4350, -5650, 5950);
    expect(q.fehler).toEqual([]); expect(q.einfahrten).toBeGreaterThan(3); expect(q.stuecke).toBeGreaterThan(8); expect(q.m).toBeGreaterThan(3500); expect(q.tief).toBeLessThan(5); // die Ausfahrt Friesdorf führt unter der anderen Fahrtrichtung hindurch
  });
  it('Oberdollendorf ist in beiden Richtungen durchgehend befahrbar', () => {
    const q = abfahren(-4300, 3900, -3950, 4800);
    expect(q.fehler).toEqual([]); expect(q.einfahrten).toBe(2); expect(q.m).toBeGreaterThan(2000);
  });
  it('die Decke verbindet nur benachbarte Stücke der Röhre', () => {
    const n = 20, pts = [...Array.from({ length: n + 1 }, (_, i) => [i * 3, 0]), ...Array.from({ length: n + 1 }, (_, i) => [(n - i) * 3, 8])].flat(), tris: number[] = [], P = 2 * n + 2; for (let i = 1; i < P - 1; i++) tris.push(0, i, i + 1); // Röhre 60 × 8 m, von einer Ecke aus als Fächer zerlegt
    const flaeche = () => { let a = 0; for (let i = 0; i < tris.length; i += 3) { const [p, q, r] = [0, 1, 2].map((k) => tris[i + k] * 2); a += Math.abs((pts[q] - pts[p]) * (pts[r + 1] - pts[p + 1]) - (pts[r] - pts[p]) * (pts[q + 1] - pts[p + 1])) / 2; } return a; }, lang = () => { let l = 0; for (let i = 0; i < tris.length; i++) { const p = tris[i] * 2, q = tris[i - (i % 3) + ((i + 1) % 3)] * 2; l = Math.max(l, Math.abs(pts[p] - pts[q])); } return l; };
    expect(lang()).toBeGreaterThan(50); const a = flaeche(); gleichmaessig({ pts, tris }); expect(flaeche()).toBeCloseTo(a, 6); expect(lang()).toBeLessThan(7);
  });
});
