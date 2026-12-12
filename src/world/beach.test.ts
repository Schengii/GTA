import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { PROMENADE } from './beach';
import { biomeAt, isShore, terrainHeight } from './terrain';

const chunkAt = (x: number, z: number) => generateChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));

describe('Strand', () => {
  it('die Küste am Pier gilt als Strand, ohne Kakteen', () => {
    expect(biomeAt(PROMENADE.x, PROMENADE.z)).toBe('beach');
    const d = chunkAt(PROMENADE.x - 60, PROMENADE.z);
    expect(d.props.filter((p) => p.color === 0x3f7d3a && isShore(p.x, p.z))).toEqual([]);
  });

  it('die Promenade liegt überall über dem Sand', () => {
    const planks = [PROMENADE.x - 40, PROMENADE.x + 40].flatMap((x) => chunkAt(x, PROMENADE.z).props)
      .filter((p) => p.w === 2 && p.d === PROMENADE.width);
    expect(planks.length).toBeGreaterThan(20);
    for (const p of planks) expect(p.y + p.h).toBeGreaterThan(terrainHeight(p.x, p.z));
  });
});
