import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { PIER_X, terrainHeight } from './terrain';
import { inBeachPath, pathEnd, pathStart } from './beachPath';

const cx = Math.floor(PIER_X / CHUNK_SIZE);
const chunks = () => {
  const l = [];
  for (let cz = Math.floor(pathStart() / CHUNK_SIZE); cz <= Math.floor(pathEnd() / CHUNK_SIZE); cz++) l.push(generateChunk(cx, cz));
  return l;
};

describe('Strandweg', () => {
  it('beginnt am Stadtrand und endet an der Promenade', () => {
    expect(pathStart()).toBeLessThan(600);
    expect(pathEnd()).toBeGreaterThan(1000);
  });
  it('hat Wegweiser an beiden Enden und Laternen dazwischen', () => {
    const c = chunks();
    const texts = c.flatMap((d) => d.labels.map((l) => l.text));
    expect(texts).toContain('ZUM STRAND');
    expect(texts).toContain('INNENSTADT');
    expect(c.flatMap((d) => d.glows).filter((g) => Math.abs(g.x - (PIER_X - 2.55)) < 0.1).length).toBeGreaterThan(8);
  });
  it('ist frei von Bewuchs und ohne steile Stufen', () => {
    for (const d of chunks()) expect(d.trees.filter((t) => inBeachPath(t.x, t.z))).toEqual([]);
    for (let z = pathStart(); z < pathEnd() - 2; z += 2) expect(Math.abs(terrainHeight(PIER_X, z + 2) - terrainHeight(PIER_X, z))).toBeLessThan(0.7);
  });
});
