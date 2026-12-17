import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Mesher } from '../render/mesher';
import { CHUNK_SIZE, generateChunk, type ChunkData } from './city';
import type { LotSource } from './chunkManager';
import { LotScene } from './lotScene';
import { flatRoofs, furnishRoof } from './roofDetail';
import { buildSite } from './siteDetail';

const chunks: ChunkData[] = [];
for (let cx = -3; cx < 4; cx++) for (let cz = -3; cz < 4; cz++) { const d = generateChunk(cx, cz); if (d.kind === 'city') chunks.push(d); }
const source = (d: ChunkData): LotSource => ({ boxes: d.buildings, towers: d.towers, roofs: d.roofs, gables: d.gables, sites: d.sites, ox: d.cx * CHUNK_SIZE, oz: d.cz * CHUNK_SIZE, wild: false });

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

describe('LotScene', () => {
  it('baut je Bild höchstens ein Netz und räumt entladene Chunks ab', () => {
    const scene = new THREE.Scene(), ls = new LotScene(scene), d = chunks.find((c) => c.sites.length)!, lots = new Map([['a', source(d)]]);
    const x = d.cx * CHUNK_SIZE + 10, z = d.cz * CHUNK_SIZE + 10;
    ls.update(lots, x, 5, z); expect(ls.group.children.length).toBe(1);
    ls.update(lots, x, 5, z); expect(ls.group.children.length).toBe(2);
    ls.update(lots, x + 900, 5, z);
    expect(ls.group.children.find((c) => c.name === 'daecher')!.visible).toBe(false);
    ls.update(new Map(), x, 5, z); expect(ls.group.children.length).toBe(0);
  });
});
