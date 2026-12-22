import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { FarCity, tileDist, type ChunkSource } from './farCity';
import { farData } from './farData';
import { isCityChunk } from './terrain';

const source: ChunkSource = (cx, cz, done) => done(farData(generateChunk(cx, cz)));
const fill = (f: FarCity, reach: number) => { for (let i = 0; i < 60; i++) f.update(10, 10, reach, 4); };

describe('Fernstadt', () => {
  it('am Boden wird nichts gebaut und nichts gezeichnet', () => {
    const f = new FarCity(new THREE.Scene(), () => false, source);
    f.update(0, 0, 0);
    expect(f.group.visible).toBe(false);
    expect(f.tiles.size).toBe(0);
  });

  it('geladene Chunks fehlen in der Fernstadt, alle anderen in Sichtweite sind da', () => {
    const near = new Set(['0,0', '0,-1', '-1,0', '-1,-1']);
    const f = new FarCity(new THREE.Scene(), (k) => near.has(k), source);
    fill(f, 300);
    for (const k of near) expect(f.tiles.has(k)).toBe(false);
    for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
      const k = cx + ',' + cz;
      if (!near.has(k)) expect(f.tiles.has(k), k).toBe(tileDist(cx, cz, 10, 10) <= 300);
    }
  });

  it('ein nachgeladener Chunk verschwindet sofort aus den zusammengelegten Häusern', () => {
    const near = new Set<string>(), f = new FarCity(new THREE.Scene(), (k) => near.has(k), source);
    fill(f, 200);
    const houses = () => Math.max(...f.group.children.map((m) => (m instanceof THREE.InstancedMesh ? m.count : 0))); // Häuser sind das größte Netz
    const d = generateChunk(0, 0), before = houses();
    near.add('0,0'); f.update(10, 10, 200);
    expect(before - houses()).toBe(d.buildings.length + d.towers.length);
  });

  it('außerhalb der Stadt entstehen Geländekacheln, die nur in Sichtweite sichtbar sind', () => {
    const f = new FarCity(new THREE.Scene(), () => false, source), x = 12 * CHUNK_SIZE + 5;
    expect(isCityChunk(12, 0)).toBe(false);
    for (let i = 0; i < 20; i++) f.update(x, 5, 100, 4);
    const t = f.tiles.get('12,0')!;
    expect(t.terrain!.visible).toBe(true);
    f.update(x + 9 * CHUNK_SIZE, 5, 100, 0);
    expect(t.terrain!.visible).toBe(false);
  });
});
