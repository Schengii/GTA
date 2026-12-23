import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Mesher } from '../render/mesher';
import { CHUNK_SIZE, generateChunk, type ChunkData } from './city';
import type { LotSource } from './chunkManager';
import { PASSAGE, YARD_SIZE } from './courtyards';
import { LotScene } from './lotScene';
import { buildStation } from '../trains/viaduct';
import { modelKit } from './modelKit';
import { ringLine } from './ringLine';
import type { NearItem } from './nearSwap';
import { flatRoofs, furnishRoof } from './roofDetail';
import { buildSite } from './siteDetail';
import { buildYard } from './yardDetail';

const chunks: ChunkData[] = [];
for (let cx = -3; cx < 4; cx++) for (let cz = -3; cz < 4; cz++) { const d = generateChunk(cx, cz); if (d.kind === 'city') chunks.push(d); }
const source = (d: ChunkData): LotSource => ({ boxes: d.buildings, towers: d.towers, roofs: d.roofs, gables: d.gables, sites: d.sites, yards: d.yards, shops: d.shops, awnings: d.awnings, posters: [], ox: d.cx * CHUNK_SIZE, oz: d.cz * CHUNK_SIZE, wild: false });

describe('Flachdächer', () => {
  it('bekommen Attika und Aufbauten, die auf dem Dach bleiben', () => {
    for (const r of flatRoofs(source(chunks[0]))) {
      const m = new Mesher();
      furnishRoof(m, r, []);
      const g = m.build(); g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(g.getAttribute('position').array.some(Number.isNaN)).toBe(false);
      expect(b.max.x - r.x).toBeLessThan(r.w / 2 + 0.4); expect(r.x - b.min.x).toBeLessThan(r.w / 2 + 0.4);
      expect(b.max.z - r.z).toBeLessThan(r.d / 2 + 0.4); expect(b.min.y).toBeGreaterThanOrEqual(r.y - 1e-3);
    }
  });
  it('Satteldächer bleiben frei', () => {
    for (const d of chunks) for (const r of flatRoofs(source(d))) {
      expect(d.gables.some((g) => Math.abs(g.y - r.y) < 0.1 && Math.hypot(g.x - r.x, g.z - r.z) < 1)).toBe(false);
    }
  });
});

describe('Sondergrundstücke', () => {
  it('alle Arten kommen vor und werden gezeichnet', () => {
    const kinds = new Set<string>();
    for (const d of chunks) for (const s of d.sites) {
      if (kinds.has(s.kind)) continue;
      kinds.add(s.kind);
      const m = new Mesher(); buildSite(m, s);
      const p = m.build().getAttribute('position');
      expect(p.count).toBeGreaterThan(300);
      expect(p.count / 3).toBeLessThan(7000); // Dreiecke je Grundstück
      expect(p.array.some(Number.isNaN)).toBe(false);
    }
    expect([...kinds].sort()).toEqual(['build', 'deck', 'park', 'plaza', 'scrap', 'steg']);
  });
  it('Parkhaus und Ringbahnsteig: jede Gruppe ersetzt genau ihre einfachen Teile, die Modelle bleiben im Rahmen', () => {
    const s = chunks.flatMap((d) => d.sites).find((q) => q.kind === 'deck')!, m = new Mesher(), items: NearItem[] = [];
    buildSite(m, s, items);
    const station = new Mesher(), at = ringLine().stations[0], ring: NearItem[] = [];
    buildStation(station, ringLine(), at.s, at.ex, at.ez, ring);
    for (const [mesh, list, budget] of [[m, items, 26000], [station, ring, 15000]] as const) {
      let end = 0, tris = 0;
      for (const it of list) {
        expect(it.from).toBeGreaterThanOrEqual(end); end = it.to;
        const kit = modelKit(); it.near(kit);
        const g = kit.all()!; g.computeBoundingSphere(); tris += (g.index?.count ?? g.attributes.position.count) / 3;
        expect(Math.hypot(g.boundingSphere!.center.x - it.x, g.boundingSphere!.center.z - it.z)).toBeLessThan(3);
      }
      expect(end).toBeLessThanOrEqual(mesh.tris * 3);
      expect(list.length).toBeGreaterThan(12);
      expect(tris).toBeLessThan(budget);
    }
  });
  it('wo eine Brückentreppe ein Haus verdrängt hat, schwebt kein Gesims mehr', () => {
    let n = 0;
    for (const d of chunks) for (const s of d.sites) if (s.kind === 'plaza') {
      n++;
      const on = (o: { x: number; z: number }) => Math.abs(o.x - s.x) < 2 && Math.abs(o.z - s.z) < 2;
      expect([d.buildings, d.trims, d.roofs, d.towers, d.gables].some((l) => l.some(on))).toBe(false);
    }
    expect(n).toBeGreaterThan(0);
  });
});

describe('Innenhöfe', () => {
  const spots = chunks.flatMap((d) => d.yards ?? []);
  it('alle Arten kommen vor, ohne NaN und sparsam', () => {
    const kinds = new Set<string>();
    for (const s of spots) {
      kinds.add(s.kind);
      const m = new Mesher(); buildYard(m, s);
      expect(m.tris).toBeLessThan(s.kind === 'escape' ? 1500 : 420);
      expect(m.build().getAttribute('position').array.some(Number.isNaN)).toBe(false);
    }
    expect([...kinds].sort()).toEqual(['bed', 'bench', 'bikes', 'bins', 'crates', 'duct', 'dumpster', 'escape', 'line', 'planter']);
    const per = new Map<string, number>(); // Dreiecke je Block
    for (const s of spots) { const m = new Mesher(), k = `${Math.floor(s.x / 62)},${Math.floor(s.z / 62)}`; buildYard(m, s); per.set(k, (per.get(k) ?? 0) + m.tris); }
    const all = [...per.values()];
    expect(Math.max(...all)).toBeLessThan(7500); expect(all.reduce((a, b) => a + b, 0) / all.length).toBeLessThan(3500);
  });
  it('vor jedem Gegenstand bleibt ein Durchgang, nichts steht nahe am Bordstein', () => {
    for (const d of chunks) for (const s of d.yards ?? []) {
      if (!(s.kind in YARD_SIZE)) continue;
      const [, depth] = YARD_SIZE[s.kind as keyof typeof YARD_SIZE], q = (v: number) => ((v % 62) + 62) % 62;
      const x = s.x + s.nx * depth, z = s.z + s.nz * depth;
      expect(Math.min(q(x), 48 - q(x), q(z), 48 - q(z))).toBeGreaterThan(3.5);
      for (let o = 0.4; o < PASSAGE - 0.45; o += 0.2) {
        const px = x + s.nx * (o + 0.35), pz = z + s.nz * (o + 0.35);
        expect(d.buildings.some((b) => (b.y ?? 0) < 2 && Math.abs(px - b.x) < b.w / 2 && Math.abs(pz - b.z) < b.d / 2)).toBe(false);
        expect(d.colliders.some((c) => c.r > 0 && (c.y ?? 0) < 2 && Math.hypot(px - c.x, pz - c.z) < c.r + 0.1)).toBe(false);
      }
    }
  });
});

describe('LotScene', () => {
  it('baut je Bild höchstens ein Netz und räumt entladene Chunks ab', () => {
    const scene = new THREE.Scene(), ls = new LotScene(scene), d = chunks.find((c) => c.sites.length)!, lots = new Map([['a', source(d)]]);
    const x = d.cx * CHUNK_SIZE + 10, z = d.cz * CHUNK_SIZE + 10;
    ls.update(lots, x, 5, z); expect(ls.group.children.length).toBe(1);
    for (let k = 0; k < 30; k++) { const n = ls.group.children.length; ls.update(lots, x, 5, z); expect(ls.group.children.length - n).toBeLessThanOrEqual(1); }
    const yards = () => ls.group.children.filter((c) => c.name === 'hof').length;
    expect(yards()).toBeGreaterThan(0); expect(yards()).toBeLessThan(9); // nur Höfe in der Nähe
    ls.update(lots, x + 900, 5, z);
    expect(ls.group.children.find((c) => c.name === 'daecher')!.visible).toBe(false);
    expect(yards()).toBe(0);
    ls.update(new Map(), x, 5, z); expect(ls.group.children.length).toBe(0);
  });
});

describe('Höfe und Dächer aus der Nähe', () => {
  it('Modelle treten an die Stelle der einfachen Teile und verschwinden wieder', () => {
    const d = chunks.find((c) => c.yards!.some((s) => s.kind === 'bins') && flatRoofs(source(c)).some((r) => r.low))!, src = source(d);
    const scene = new THREE.Scene(), lot = new LotScene(scene), lots = new Map([['a', src]]), s = d.yards!.find((q) => q.kind === 'bins')!, r = flatRoofs(src).find((q) => q.low && q.y < 14)!;
    const fine = (name: string) => lot.group.children.filter((o) => o.name === name).flatMap((o) => o.children).filter((o) => o.visible).length;
    const go = (x: number, y: number, z: number) => { for (let k = 0; k < 40; k++) lot.update(lots, x, y, z); };
    go(s.x + s.nx, 2, s.z + s.nz);
    expect(fine('hof')).toBeGreaterThan(0);
    expect(fine('daecher')).toBe(0); // von unten bleibt das Dach einfach
    go(r.x, r.y + 3, r.z);
    expect(fine('daecher')).toBeGreaterThan(0);
    go(r.x + 600, 2, r.z);
    expect(lot.group.children.filter((o) => o.name === 'hof')).toHaveLength(0);
  });
});

describe('Sondergrundstücke aus der Nähe', () => {
  it('jede Gruppe hat eine Fassung aus Modellen, die auf dem Grundstück und über dem Boden bleibt', () => {
    const sites = chunks.flatMap((c) => c.sites ?? []);
    for (const kind of ['build', 'scrap', 'park', 'plaza'] as const) {
      const s = sites.find((q) => q.kind === kind)!, m = new Mesher(), items: NearItem[] = [];
      buildSite(m, s, items);
      expect(items.length, kind).toBeGreaterThan(1);
      let end = 0;
      for (const it of items) {
        expect(it.from, kind).toBeGreaterThanOrEqual(end); expect(it.to, kind).toBeGreaterThan(it.from); end = it.to; // Bereiche überlappen nicht
        const kit = modelKit(); it.near(kit);
        const g = kit.all()!; g.computeBoundingBox();
        const b = g.boundingBox!, edge = kind === 'plaza' ? 0.6 : 0.9;
        expect(Number.isFinite(b.min.x + b.max.y), kind).toBe(true);
        expect(b.min.y, kind).toBeGreaterThan(0);
        expect(b.min.x, kind).toBeGreaterThan(s.x - s.w / 2 - edge); expect(b.max.x, kind).toBeLessThan(s.x + s.w / 2 + (kind === 'build' ? 3.5 : edge));
        expect(b.min.z, kind).toBeGreaterThan(s.z - s.d / 2 - edge); expect(b.max.z, kind).toBeLessThan(s.z + s.d / 2 + edge);
      }
      expect(end).toBeLessThanOrEqual(m.tris * 3);
    }
  });
});
