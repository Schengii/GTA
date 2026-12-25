import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { deckAt } from './buildParts';
import { type BonnBuilt, buildTile } from './build';
import { readTile, ThingKind } from './format';
import { inRing, LANDMARKS } from './landmarks';
import { FORMEN, PARK, parkTeile } from './park';
import { setBonnBase } from './region';
import { solidPush } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const built = new Map<string, BonnBuilt>(), tile = (x: number, z: number) => { const k = `${Math.floor(x / CHUNK_SIZE)}_${Math.floor(z / CHUNK_SIZE)}`; let b = built.get(k); if (!b) { b = buildTile(load(k), +k.split('_')[0], +k.split('_')[1]); built.set(k, b); } return b; };
const boden = (x: number, z: number, y: number) => deckAt(tile(x, z).decks, x - Math.floor(x / CHUNK_SIZE) * CHUNK_SIZE, z - Math.floor(z / CHUNK_SIZE) * CHUNK_SIZE, y);
beforeAll(() => { setBonnBase(load('basis')); });

describe('Rheinaue: Ausstattung', () => {
  it('jedes Modell steht in park.bin', () => {
    const b = Uint8Array.from(fs.readFileSync('src/bonn/park.bin')), kopf = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + new DataView(b.buffer).getUint32(0, true))));
    for (const m of [...PARK.map((l) => l.model), ...Object.values(FORMEN).map((f) => f[0])]) expect(kopf[m], m).toBeDefined(); expect(new Set(LANDMARKS.map((l) => l.model)).size).toBe(LANDMARKS.length);
  });
  it('über jede Pontonbrücke kommt man trocken und in der Mitte frei, durch das Geländer nicht', () => {
    for (const l of PARK.filter((o) => o.model.startsWith('Ponton'))) {
      const x0 = (l.a[0] + l.b[0]) / 2, z0 = l.a[1], p = l.decks![0].pts, w = l.decks![0].w;
      for (let i = 3; i < p.length; i += 3) for (const k of [0.1, 0.5, 0.9]) {
        const x = x0 + p[i - 3] + (p[i] - p[i - 3]) * k, z = z0 + p[i - 1] + (p[i + 2] - p[i - 1]) * k, y = l.y + p[i - 2] + (p[i + 1] - p[i - 2]) * k, d = Math.hypot(p[i] - p[i - 3], p[i + 2] - p[i - 1]);
        const g = boden(x, z, y + 0.5); expect(g, `${l.model} ${i}`).not.toBeNull(); expect(Math.abs(g! - y), l.model).toBeLessThan(0.15); expect(solidPush(tile(x, z).solids, x, z, 0.45, y), `${l.model} ${i}`).toBeNull();
        if (d > 5 && k === 0.5) { const q = w / 2 + 0.05, rx = x - ((p[i + 2] - p[i - 1]) / d) * q, rz = z + ((p[i] - p[i - 3]) / d) * q; expect(solidPush(tile(rx, rz).solids, rx, rz, 0.3, y), `${l.model} Geländer`).not.toBeNull(); }
      }
    }
  });
  it('das einfache Holzdeck der Karte ist unter den neuen Brücken weg', () => {
    for (const [cx, cz] of [[-31, 7], [-30, 7], [-29, 8]]) expect(tile(cx * CHUNK_SIZE + 5, cz * CHUNK_SIZE + 5).decks.filter((d) => (d.kind & 15) === 3)).toEqual([]);
  });
  it('Schilf und Seerosen stehen im Wasser, Weiden und grasende Gänse an Land, kein Baum in einer Weide', () => {
    const n: Record<string, number> = {};
    for (const [cx, cz] of [[-31, 7], [-30, 7], [-29, 8], [-28, 8]]) {
      const ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE, t = readTile(load(`${cx}_${cz}`)), { teile } = parkTeile(t, ox, oz, CHUNK_SIZE, () => 0), nass = (x: number, z: number) => t.water.some((w) => w.rings.filter((r) => inRing(r, (x - ox) * 100, (z - oz) * 100)).length % 2 === 1);
      for (const p of teile) { n[p.form] = (n[p.form] ?? 0) + 1; if (['schilf', 'schilfBreit', 'rosen', 'gans', 'ente', 'erpel', 'schwan'].includes(p.form)) expect(nass(p.x, p.z), `${p.form} ${p.x} ${p.z}`).toBe(true); if (['weide', 'schlank', 'grast', 'steht'].includes(p.form)) expect(nass(p.x, p.z), `${p.form} ${p.x} ${p.z}`).toBe(false);
        if (p.drift) for (let k = 0; k < 8; k++) expect(nass(p.x + p.drift.r * Math.cos(k * 0.785), p.z + p.drift.r * Math.sin(k * 0.785)), `Kreis ${p.form}`).toBe(true);
        if (p.form === 'weide' || p.form === 'schlank') expect(t.things.some((o) => o.kind === ThingKind.laubbaum && Math.hypot(o.x / 100 + ox - p.x, o.z / 100 + oz - p.z) < 5)).toBe(false); }
    }
    for (const f of ['schilf', 'rosen', 'weide', 'weideFern', 'gans', 'steine']) expect(n[f], f).toBeGreaterThan(0); expect(n.weideFern).toBe((n.weide ?? 0) + (n.schlank ?? 0));
  });
  it('gleiche Kachel, gleiche Ausstattung; außerhalb der Rheinaue nichts', () => {
    const bau = () => parkTeile(readTile(load('-30_7')), -30 * CHUNK_SIZE, 7 * CHUNK_SIZE, CHUNK_SIZE, () => 0).teile; expect(bau()).toEqual(bau());
    expect(parkTeile(readTile(load('-41_-2')), -41 * CHUNK_SIZE, -2 * CHUNK_SIZE, CHUNK_SIZE, () => 0).teile).toEqual([]);
  });
  it('auf den Rampenturm des großen Spielplatzes und in die Halfpipe kommt man zu Fuß', () => {
    expect(boden(-7213, 2558, 20.6)).toBeCloseTo(20.37, 1); expect(boden(-7203, 2560, 21.6)).toBeCloseTo(21.37, 1);
    const g = boden(-6609, 2584, 9.8); expect(g).toBeCloseTo(9.49, 1); expect(solidPush(tile(-6609, 2584).solids, -6609, 2584, 0.45, 9.5)).toBeNull();
  });
});
