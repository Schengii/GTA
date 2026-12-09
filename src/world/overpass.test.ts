import { describe, expect, it } from 'vitest';
import { OP, OP_REACH, onTramRing, overpassAxis, overpassCenter, overpassHeight, profileAt } from './overpass';

describe('Überführung', () => {
  const found: { i: number; j: number; axis: 'z' | 'x' }[] = [];
  for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const axis = overpassAxis(i, j); if (axis) found.push({ i, j, axis }); }

  it('es gibt Überführungen, nur auf Hauptstraßen und nie in der Mitte oder an der Bahn', () => {
    expect(found.length).toBeGreaterThan(5);
    for (const f of found) { expect(Math.abs(f.i) >= 2 || Math.abs(f.j) >= 2).toBe(true); expect(f.j < 2 || f.j > 6).toBe(true); }
  });

  it('keine Überführung auf der Straßenbahnstrecke (Berliner Allee, Rasengleis)', () => {
    for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) if (onTramRing(i, j)) expect(overpassAxis(i, j)).toBeNull();
    expect(onTramRing(-2, -9)).toBe(true); // früher: Überführung mit Rampen quer über dem Gleis
    expect(onTramRing(-2, -8)).toBe(false);
  });

  it('Profil steigt stetig auf die Brückenhöhe und endet auf Straßenniveau', () => {
    expect(profileAt(0)).toBe(OP.h);
    expect(profileAt(OP.flat)).toBe(OP.h);
    expect(profileAt(OP_REACH + 1)).toBe(-1);
    let prev = OP.h;
    for (let s = OP.flat; s < OP_REACH; s += 1) { const h = profileAt(s); expect(h).toBeLessThanOrEqual(prev + 1e-9); expect(prev - h).toBeLessThan(0.14); prev = h; }
  });

  it('overpassHeight: auf der Brücke oben, daneben und weit weg keine Brücke', () => {
    const f = found[0], c = overpassCenter(f.i, f.j);
    expect(overpassHeight(c.x, c.z)).toBeCloseTo(OP.h, 5);
    const side = f.axis === 'z' ? overpassHeight(c.x + 12, c.z) : overpassHeight(c.x, c.z + 12);
    expect(side).toBe(-1);
    const along = f.axis === 'z' ? overpassHeight(c.x, c.z + 30) : overpassHeight(c.x + 30, c.z);
    expect(along).toBeGreaterThan(0.5);
    expect(along).toBeLessThan(OP.h);
  });
});
