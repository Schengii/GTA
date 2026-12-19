import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Weather } from '../render/weather';
import { generateChunk, groundHeight, type Collider } from './city';
import { CHUNK_SIZE } from './dims';
import { inRampZone } from './ramps';
import { REST, SEA_LEVEL, desertAt, highwayDist, restY, roadDistance, terrainHeight } from './terrain';
import { Umland, buildRock } from './umland';
import { BUOYS, LANES, laneAt, laneStep, rockSpots } from './umlandSpots';

const chunkAt = (x: number, z: number) => generateChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));

describe('Umland', () => {
  it('Felsen stehen abseits von Straßen, Autobahn und Stunt-Rampen, jede Form kommt vor', () => {
    const list = rockSpots();
    expect(list.length).toBeGreaterThan(12);
    expect(new Set(list.map((r) => r.kind)).size).toBe(3);
    for (const r of list) {
      const { geo, cols } = buildRock(r);
      expect(geo.attributes.position.array.every((v) => Number.isFinite(v))).toBe(true);
      for (const c of cols) { expect(roadDistance(c.x, c.z)).toBeGreaterThan(c.r + 8); expect(highwayDist(c.x, c.z)).toBeGreaterThan(c.r + 12); expect(inRampZone(c.x, c.z)).toBe(false); }
      for (const b of chunkAt(r.x, r.z).buildings) expect(Math.hypot(b.x - r.x, b.z - r.z)).toBeGreaterThan(r.r);
    }
  });
  it('Felsflächen zeigen nach außen', () => {
    const r = rockSpots().find((q) => q.kind === 'mesa')!, g = buildRock(r).geo, p = g.attributes.position, n = g.attributes.normal;
    let out = 0;
    for (let i = 0; i < p.count; i++) if (p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i) + n.getY(i) * 5 > 0) out++;
    expect(out / p.count).toBeGreaterThan(0.9);
  });
  it('Raststätte: ebene Fläche, freie Zufahrt, Säulen, drei Eingänge', () => {
    for (let x = REST.x0; x <= REST.x1; x += 8) for (let z = REST.z0; z <= REST.z1; z += 6) expect(Math.abs(terrainHeight(x, z) - restY())).toBeLessThan(0.05);
    for (let x = 1915; x < REST.x0; x++) expect(Math.abs(groundHeight(x + 1, 297, 9) - groundHeight(x, 297, 9))).toBeLessThan(0.25);
    const c = chunkAt(1967, 302), shops = c.shops.filter((s) => s.x > REST.x0 && s.x < REST.x1 && s.z > REST.z0 && s.z < REST.z1);
    expect(c.pumps?.length).toBe(4);
    expect(shops.map((s) => s.kind).sort()).toEqual(['food', 'hotel', 'kiosk']);
    for (const s of shops) expect(c.colliders.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < q.r + 0.5)).toBe(false);
    for (let x = 1915; x < 1940; x++) expect(c.colliders.some((q) => Math.hypot(q.x - x, q.z - 297) < q.r + 1.2)).toBe(false);
  });
  it('Schiffe und Tonnen bleiben im Wasser, Bug zeigt in Fahrtrichtung', () => {
    for (const l of LANES) for (let a = 0; a < 6.28; a += 0.1) {
      const p = laneAt(l, a), q = laneAt(l, laneStep(l, a, 1));
      for (const d of [-0.5, 0, 0.5]) expect(terrainHeight(p.x + Math.sin(p.heading) * l.len * d, p.z + Math.cos(p.heading) * l.len * d)).toBeLessThan(SEA_LEVEL - 1.5);
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeCloseTo(l.v, 0);
      expect((q.x - p.x) * Math.sin(p.heading) + (q.z - p.z) * Math.cos(p.heading)).toBeGreaterThan(0);
    }
    for (const b of BUOYS) expect(terrainHeight(b.x, b.z)).toBeLessThan(SEA_LEVEL - 1);
  });
  it('Hindernisse der Schiffe fahren mit', () => {
    const cols: Collider[] = [], u = new Umland(new THREE.Scene(), cols), big = cols.find((c) => c.r === 9)!, x = big.x;
    for (let i = 0; i < 20; i++) u.update(1, new THREE.Vector3(980, 5, 1100), { night: 0, rain: 0, fog: new THREE.Color(), view: 1 }, true);
    expect(Math.abs(big.x - x)).toBeGreaterThan(5);
  });
  it('Wetter: Nebel und Sandsturm nur ohne Regen, Sandsturm nur in der Wüste', () => {
    const seen = new Set<string>();
    for (let r = 0.01; r < 1; r += 0.02) {
      const w = new Weather(() => r);
      for (let i = 0; i < 400; i++) w.update(0.5);
      if (w.fog > 0.9) seen.add('fog');
      if (w.dust > 0.9) seen.add('dust');
      if (w.rain > 0.4) seen.add('rain');
      expect([w.rain, w.fog, w.dust].filter((v) => v > 0.01).length).toBeLessThan(2);
      expect(w.clear()).toBe(w.rain + w.fog + w.dust > 0.05);
    }
    expect(seen.size).toBe(3);
    expect(desertAt(0, 0)).toBe(0);
    expect(desertAt(2500, 300)).toBeGreaterThan(0.95);
  });
});
