import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { brueckenkoerper, deckAt } from './buildParts';
import { FLAECHE, GARTENLINIE, LOW, LineKind, PFEILER_NULL, readTile } from './format';
import { buildSolids, solidPush } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const kachel = (n: string) => readTile(new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))));
const deck = (kind: number, pts: number[], w = 8) => ({ kind, w: w * 100, pts: pts.map((v) => v * 100) }), leer = { lines: [], houses: [] } as never as { lines: never[]; houses: never[] };
const koerper = (decks: ReturnType<typeof deck>[], boden = 0) => buildSolids({ ...leer } as never, 0, 0, brueckenkoerper({ decks, lines: [] }, () => boden));

describe('Bonn: Brücken', () => {
  const gerade = [20, 10, 50, 60, 10, 50];
  it('das Geländer hält auf beiden Seiten auf, ein offener Anschluss nicht', () => {
    const s = koerper([deck(0, gerade)]); for (const z of [46.4, 53.6]) { const p = solidPush(s, 40, z, 1, 10); expect(p, `${z}`).not.toBeNull(); expect(Math.abs(z + p!.z - 50)).toBeLessThan(3.1); } expect(solidPush(s, 40, 50, 1, 10)).toBeNull();
    const links = koerper([deck(16, gerade)]); expect([46.4, 53.6].filter((z) => solidPush(links, 40, z, 1, 10)).length).toBe(1);
  });
  it('unter der Brücke und auf Höhe des Geländes stößt niemand an', () => { expect(solidPush(koerper([deck(0, gerade)]), 40, 45.9, 1, 5)).toBeNull(); expect(solidPush(koerper([deck(0, gerade)], 9.9), 40, 45.9, 1, 10)).toBeNull(); });
  it('im Knick und zwischen zwei Stücken klafft kein Loch, begehbare Flächen an Bauten enden genau', () => {
    const knick = [deck(0, [20, 10, 50, 40, 10, 50, 40, 10, 80])]; for (let w = 0; w < 6.28; w += 0.2) for (const r of [1, 3.5]) { const x = 40 + Math.cos(w) * r, z = 50 + Math.sin(w) * r; expect(deckAt(knick, x, z, 10), `${w} ${r}`).toBeCloseTo(10); }
    expect(deckAt([deck(0, gerade)], 60.5, 50, 10)).toBeCloseTo(10); expect(deckAt([deck(FLAECHE, gerade)], 61, 50, 10)).toBeNull();
  });
  it('ein kurzes erstes Stück mit Gefälle hebt die Straße davor nicht an', () => {
    const rampe = [deck(0, [20, 10, 50, 24, 10.5, 50, 60, 12, 50]), deck(0, [20, 10, 50, 16, 9.5, 50])];
    expect(deckAt(rampe.slice(0, 1), 18.5, 50, 10)).toBeNull(); let y = 9.6; for (let x = 16.5; x < 40; x += 0.5) { const h = deckAt(rampe, x, 52, y + 0.5)!; expect(Math.abs(h - y), `${x}`).toBeLessThan(0.15); y = h; }
  });
  it('Pfeiler stehen auf keiner Fahrbahn, die Bahn ist eingezäunt', () => {
    const drin = (rings: number[][], x: number, z: number) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; }; let pfeiler = 0, zaun = 0;
    for (const n of ['-30_8', '-42_-11', '-43_-11', '-24_2', '-45_-2', '-14_26', '-16_24', '-36_8']) {
      const t = kachel(n), bahn = t.areas.filter((a) => LOW.has(a.kind)); for (const l of t.lines) {
        if (l.kind === LineKind.zaun && l.name === GARTENLINIE && l.a === 160 && l.b === 3) zaun++; if (l.kind !== LineKind.pfeiler) continue; expect(l.a / 100 - PFEILER_NULL).toBeGreaterThan(0);
        for (let i = 0; i < l.pts.length; i += 2) { pfeiler++; const x = l.pts[i], z = l.pts[i + 1]; if (x > 0 && z > 0 && x < CHUNK_SIZE * 100 && z < CHUNK_SIZE * 100) expect(bahn.some((a) => drin(a.rings, x, z)), `${n}: ${x}/${z}`).toBe(false); }
      }
    } expect(pfeiler).toBeGreaterThan(150); expect(zaun).toBeGreaterThan(10);
  });
});
