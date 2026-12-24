import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { PROMENADE } from './beach';
import { PIER_X, PIER_Z, biomeAt, isShore, terrainHeight } from './terrain';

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

  it('Modelle ersetzen ihre einfachen Teile lückenlos, Menschen und Möbel teilen sich keine', () => {
    let people = 0;
    for (let k = -2; k <= 2; k++) {
      const d = chunkAt(PROMENADE.x + k * CHUNK_SIZE, PROMENADE.z), own = new Set<number>();
      for (const p of d.people ?? []) {
        expect(p.br[1]).toBeGreaterThan(p.br[0]);
        for (let i = p.br[0]; i < p.br[1]; i++) { expect(Math.hypot(d.props[i].x - p.x, d.props[i].z - p.z)).toBeLessThan(6); own.add(i); }
        people++;
      }
      for (const f of d.furniture ?? []) for (let i = f.br[0]; i < f.br[1]; i++) expect(own.has(i), f.model).toBe(false);
    }
    expect(people).toBeGreaterThan(8);
  });

  it('der Pier besteht aus 14 Stücken ohne Lücke', () => {
    const z = (chunk: number) => generateChunk(Math.floor(PIER_X / CHUNK_SIZE), chunk).furniture?.filter((f) => f.model === 'Pierstueck').map((f) => f.z) ?? [];
    const c = Math.floor(PIER_Z / CHUNK_SIZE), all = [...z(c - 1), ...z(c), ...z(c + 1)].sort((a, b) => a - b);
    expect(all.length).toBe(14);
    for (let i = 1; i < 14; i++) expect(all[i] - all[i - 1]).toBeCloseTo(86 / 14);
  });
});
