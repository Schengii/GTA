import { describe, expect, it } from 'vitest';
import { FRONT_CONE, REAR_LIMIT, driveByAim, driveByMuzzle } from './driveBy';

const dir = (a: number) => [Math.sin(a), Math.cos(a)] as const;

describe('Freies Zielen aus dem Auto', () => {
  it('vorn, links und rechts wie die festen Tasten', () => {
    expect(driveByAim(0, ...dir(0)).side).toBe(0);
    expect(driveByAim(0, ...dir(FRONT_CONE - 0.05)).side).toBe(0);
    expect(driveByAim(0, 1, 0).side).toBe(-1); // +x ist links bei Blick nach +z
    expect(driveByAim(0, -1, 0).side).toBe(1);
  });

  it('dreht mit der Fahrtrichtung', () => {
    const h = 1.2;
    const a = driveByAim(h, ...dir(h + Math.PI / 2));
    expect(a.side).toBe(-1);
    expect(a.rel).toBeCloseTo(Math.PI / 2);
    expect(a.clamped).toBe(false);
  });

  it('begrenzt den Schuss nach hinten auf REAR_LIMIT', () => {
    const a = driveByAim(0, 0.05, -1); // fast genau nach hinten, leicht links
    expect(a.clamped).toBe(true);
    expect(a.rel).toBeCloseTo(REAR_LIMIT);
    expect(a.side).toBe(-1);
    expect(Math.hypot(a.dx, a.dz)).toBeCloseTo(1);
    const b = driveByAim(0, -0.05, -1);
    expect(b.rel).toBeCloseTo(-REAR_LIMIT);
    expect(b.side).toBe(1);
  });

  it('Mündung liegt außerhalb der Karosserie, auf der Seite des Fensters', () => {
    const w = 1.85, l = 4.4;
    for (let rel = FRONT_CONE + 0.01; rel <= REAR_LIMIT; rel += 0.1) {
      const left = driveByMuzzle(-1, rel, w, l), right = driveByMuzzle(1, -rel, w, l);
      expect(left.x).toBeGreaterThan(w / 2);
      expect(right.x).toBeLessThan(-w / 2);
    }
    const front = driveByMuzzle(0, 0, w, l);
    expect(front.z).toBeGreaterThan(0);
  });
});
