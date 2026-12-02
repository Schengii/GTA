import { describe, expect, it } from 'vitest';
import { findPath } from './pathfind';

describe('findPath', () => {
  it('geht geradeaus, wenn nichts im Weg ist', () => {
    const p = findPath(0, 0, 200, 0, () => false)!;
    expect(p.length).toBeGreaterThan(0);
    expect(p[p.length - 1]).toEqual({ x: 200, z: 0 });
  });
  it('umfährt eine Wand mit Lücke', () => {
    // Wand bei x = 100 für |z| < 120; Lücke bei z > 120
    const wall = (_x: number, _z: number, px: number, pz: number) => Math.abs(px - 100) < 14 && Math.abs(pz) < 120;
    const p = findPath(0, 0, 200, 0, wall)!;
    expect(p).not.toBeNull();
    expect(Math.max(...p.map((q) => Math.abs(q.z)))).toBeGreaterThan(110);
    for (const q of p.slice(0, -1)) expect(wall(0, 0, q.x, q.z)).toBe(false);
  });
  it('meldet null, wenn das Ziel eingeschlossen ist', () => {
    const ring = (_x: number, _z: number, px: number, pz: number) => Math.hypot(px - 200, pz) > 20 && Math.hypot(px - 200, pz) < 90;
    expect(findPath(0, 0, 200, 0, ring)).toBeNull();
  });
});
