import { describe, expect, it } from 'vitest';
import { fillWild } from './wild';
import type { ChunkData } from './city';

const empty = () => ({ props: [], trees: [], colliders: [], buildings: [], gables: [], glows: [], labels: [], shops: [], specials: [], trims: [], roofs: [], antennas: [] }) as unknown as ChunkData;

describe('fillWild', () => {
  it('Strand-Kioske haben einen Eingang (Imbiss) direkt vor der Theke', () => {
    let d = empty(); // erster Kiosk an der Südküste
    for (let cx = -6; cx <= 6 && !d.shops.length; cx++) for (let cz = 4; cz <= 9 && !d.buildings.some((b) => b.w === 4.4 && b.d === 3.4); cz++) { d = empty(); fillWild(d, cx, cz); }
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
