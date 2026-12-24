import { describe, expect, it } from 'vitest';
import { fillWild } from './wild';
import { CHUNK_SIZE } from './dims';
import type { ChunkData } from './city';

const empty = () => ({ props: [], trees: [], colliders: [], buildings: [], gables: [], glows: [], labels: [], shops: [], specials: [], trims: [], roofs: [], antennas: [] }) as unknown as ChunkData;

describe('fillWild', () => {
  it('Strand-Kioske haben einen Eingang (Imbiss) direkt vor der Theke', () => {
    const d = empty();
    fillWild(d, Math.floor(-2373 / CHUNK_SIZE), Math.floor(2185 / CHUNK_SIZE));
    expect(d.shops.length).toBeGreaterThan(0);
    const s = d.shops[0], b = d.buildings.find((x) => x.w === 4.4 && x.d === 3.4)!;
    expect(s.kind).toBe('food');
    expect(Math.abs(s.x - b.x)).toBeLessThan(1);
    expect(s.z - b.z).toBeGreaterThan(b.d / 2);
  });
  it('ist deterministisch', () => {
    const a = empty(), b = empty();
    fillWild(a, 3, 5); fillWild(b, 3, 5);
    expect(a.props.length).toBe(b.props.length);
    expect(a.shops.length).toBe(b.shops.length);
  });
});
