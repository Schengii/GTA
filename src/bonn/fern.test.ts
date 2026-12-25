import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHUNK_SIZE } from '../world/dims';
import { terrainHeight } from '../world/terrain';
import { FernArt, FernNetz, FERN_E, FERN_X, FERN_Y, buildFern, fernTransfers, haus, type FernGeo, type Wild } from './buildFern';
import { BonnFern, type FernWorker } from './fern';
import type { FernAuftrag } from './fern.worker';
import { BLOCK, readFern, writeFern } from './fernFormat';
import { standData } from './fernMat';
import { readTile } from './format';
import { Land, bonnFade, bonnLandTeil, bonnNah, isBonnChunk, setBonnBase } from './region';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array; readdirSync(p: string): string[] }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
beforeAll(() => { setBonnBase(load('basis')); });
const wild: Wild = { hoehe: () => 20, farbe: () => [0.1, 0.2, 0.05], baeume: () => [{ x: 5, z: 5, s: 2, kind: 1 }] };
/** Ecken eines Dreiecks in Metern ab der Blockecke. */
const ecke = (g: FernGeo, i: number) => [g.pos[i * 3] / FERN_E - FERN_X, g.pos[i * 3 + 1] / FERN_E - FERN_Y, g.pos[i * 3 + 2] / FERN_E - FERN_X];

describe('Bonn: Dateien der Fernfassung', () => {
  it('zu jedem Block mit Bonner Kacheln gibt es eine Datei mit genau diesen Kacheln', () => {
    const soll = new Map<string, number>(); for (let cx = -64; cx <= -11; cx++) for (let cz = -19; cz <= 43; cz++) if (isBonnChunk(cx, cz)) { const k = `${Math.floor(cx / BLOCK)}_${Math.floor(cz / BLOCK)}`; soll.set(k, (soll.get(k) ?? 0) + 1); }
    const da = fs.readdirSync('public/bonn/fern').filter((f) => f !== 'farben.bin').map((f) => f.slice(0, -4)); expect(da.sort()).toEqual([...soll.keys()].sort());
    for (const k of da.slice(0, 12)) expect(readFern(load(`fern/${k}`)).kacheln.length, k).toBe(soll.get(k));
  });
  it('lassen sich verlustfrei schreiben und lesen, die Höhen stimmen mit der nahen Kachel überein', () => {
    const b = load('fern/-11_-1'), d = readFern(b); expect(writeFern(d)).toEqual(b); expect(d.haeuser.length).toBeGreaterThan(500); expect(d.baeume.length).toBeGreaterThan(900);
    const t = readTile(load('-41_-2')), k = d.kacheln.find((q) => q.i === 3 + 2 * BLOCK)!, HN = Math.sqrt(t.heights.length); let schief = 0; // jede 4. Höhe der feinen Kachel, in Dezimetern
    for (let j = 0; j < 17; j++) for (let i = 0; i < 17; i++) if (Math.abs(k.h[j * 17 + i] - t.heights[(j * 4 + 1) * HN + i * 4 + 1] / 10) > 6) schief++; expect(schief).toBeLessThan(12);
  });
});

describe('Bonn: Netze der Fernfassung', () => {
  it('jede Wand eines Hauses zeigt nach außen, jede Dachfläche nach oben', () => {
    const grund = { base: 100, eave: 160, top: 210, wand: 0xffffff, dach: 0x884422, art: 1, x: 500, z: 500, ang: 40 };
    for (const h of [{ ...grund, w: 120, d: 90, first: 15, ring: null }, { ...grund, w: 120, d: 90, first: 6, ring: null }, { ...grund, w: 90, d: 90, first: 0, ring: null }, { ...grund, top: 160, w: 120, d: 90, first: 15, ring: null }, { ...grund, top: 160, w: 0, d: 0, first: 15, ring: [440, 440, 440, 560, 560, 560, 560, 440] }, { ...grund, top: 160, w: 0, d: 0, first: 15, ring: [440, 440, 560, 440, 560, 560, 440, 560] }]) {
      const n = new FernNetz(); haus(n, h); const g = n.fertig(); expect(g.index.length).toBeGreaterThan(0);
      for (let i = 0; i < g.index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3(...ecke(g, g.index[i + k]))), m = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3), v = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        if (Math.min(a.y, b.y, c.y) > 15.9) expect(v.y, 'Dach').toBeGreaterThan(-0.01); else expect(v.x * (m.x - 50) + v.z * (m.z - 50), 'Wand').toBeGreaterThan(0);
      }
    }
  });
  it('ein Block aus der Innenstadt ist heil und wird ohne doppelte Speicherblöcke verschickt', () => {
    const f = buildFern(readFern(load('fern/-11_-1')), -11, -1, wild), g = f.netz, n = g.pos.length / 3; let top = 0; for (const i of g.index) if (i > top) top = i; expect(top).toBeLessThan(n); expect(g.index.length / 3).toBeLessThan(90000);
    expect(f.wald.n).toBeGreaterThan(300); expect(f.wald.ort.length).toBe(f.wald.n * 4); expect(f.lampen.length % 4).toBe(0); const t = fernTransfers(f.netz, f.wald, f.lampen); expect(new Set(t).size).toBe(t.length);
    let boden = 0; for (let i = 0; i < n; i++) if (g.art[i * 4 + 2] === FernArt.boden) boden++; expect(boden).toBeGreaterThan(BLOCK * BLOCK * 17 * 17 - 1);
  });
  it('Blöcke ohne Bonner Kacheln bekommen Gelände und Bäume der Spielwelt', () => {
    const f = buildFern(null, -4, 7, wild); expect(f.wald.n).toBe(BLOCK * BLOCK); const y = new Set<number>(); for (let i = 0; i < f.netz.pos.length / 3; i++) y.add(Math.round(ecke(f.netz, i)[1])); expect(y.has(20)).toBe(true);
  });
});

describe('Bonn: Fernsicht im Spiel', () => {
  it('bestellt Blöcke von nah nach fern, räumt sie wieder weg und merkt sich, was in voller Güte steht', () => {
    const auftraege: FernAuftrag[] = [], w: FernWorker = { postMessage: (m) => { auftraege.push(m); }, onmessage: null, onerror: null }, scene = new THREE.Scene(), nah = new Set(['-41,-2']);
    const f = new BonnFern(scene, (n) => n, new Uint8Array(1), (cx, cz) => (nah.has(`${cx},${cz}`) ? 2 : 0), () => w), x = -9990, z = 60, klein = buildFern(null, 0, 0, wild), sende = (d: unknown) => w.onmessage!({ data: d } as MessageEvent);
    expect(auftraege.map((a) => a[0])).toEqual(['basis', 'horizont']); const weg: number[] = [];
    for (let n = 0; n < 2000 && !(f.count > 60); n++) { f.update(x, z); for (const a of auftraege.splice(0)) if (a[0] === 'block') { const [, , bx, bz] = a; weg.push(Math.hypot(bx + 0.5 - x / (4 * CHUNK_SIZE), bz + 0.5 - z / (4 * CHUNK_SIZE))); sende(['block', { ...klein, bx, bz }]); } }
    expect(f.count).toBeGreaterThan(60); expect(weg[0]).toBeLessThan(1.2); expect(weg[weg.length - 1]).toBeGreaterThan(weg[0] + 1); f.group.visible = true; expect(f.covers(-41, -2)).toBe(true); expect(f.covers(0, 0)).toBe(false);
    const rot = (cx: number, cz: number) => standData[((cz & 127) * 128 + (cx & 127)) * 2]; expect(rot(-41, -2)).toBe(255); expect(rot(-42, -2)).toBe(0); nah.clear(); f.update(x, z); expect(rot(-41, -2)).toBe(0);
    for (let n = 0; n < 200; n++) f.update(4000, 0); expect(f.count).toBe(0);
  });
});

describe('Bonn: Umland', () => {
  it('das Siebengebirge steht bewaldet im Südosten, am Rand der Stadt gibt es keine Äcker der Spielwelt', () => {
    expect(terrainHeight(-2480, 7566)).toBeGreaterThan(150); let wald = 0; for (let i = 0; i < 400; i++) wald += bonnLandTeil(-3100 + (i % 20) * 50, 4800 + Math.floor(i / 20) * 50, Land.wald) / 400; expect(wald).toBeGreaterThan(0.45);
    expect(bonnNah(-9920, -420)).toBe(true); expect(bonnNah(-3537, 6283)).toBe(true); expect(bonnNah(-1000, 0)).toBe(false); expect(bonnFade(-9920, -420)).toBe(0); expect(bonnFade(-1600, 0)).toBe(1);
  });
});
