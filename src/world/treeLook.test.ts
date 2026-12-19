import { describe, expect, it } from 'vitest';
import { leafCrownGeo, leafCrownFarGeo } from './propShapes';
import { treeLook } from './treeLook';
import { tuftsAt } from './grassField';

describe('Baumarten', () => {
  it('alle Arten kommen vor, Maße bleiben nah an der Krone der Kamera-Kollision, Kirschen nur in der Stadt', () => {
    const city = new Set<string>(), wild = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const h = i / 200, a = treeLook(1, h, true), b = treeLook(1, h, false);
      city.add(a.species); wild.add(b.species);
      for (const l of [a, b, treeLook(0, h, true)]) {
        expect(l.w).toBeGreaterThan(0.6); expect(l.w).toBeLessThanOrEqual(1.12);
        expect(l.h).toBeGreaterThan(0.8); expect(l.h).toBeLessThan(1.2);
        expect([...l.crown, ...l.bark].every((v) => Number.isFinite(v) && v > 0)).toBe(true);
      }
    }
    expect([...city].sort()).toEqual(['ahorn', 'birke', 'hainbuche', 'kirsche', 'linde']);
    expect(wild.has('kirsche')).toBe(false);
    expect(treeLook(1, 0.5, true)).toEqual(treeLook(1, 0.5, true));
  });
  it('Zweigflächen: gültige Zahlen, Kennung nur an ihnen, Dreiecke begrenzt', () => {
    const p = leafCrownGeo.attributes.position, c = leafCrownGeo.attributes.aCard;
    expect(p.count / 3).toBeLessThan(200); expect(leafCrownFarGeo.attributes.position.count / 3).toBe(20);
    expect((p.array as Float32Array).every(Number.isFinite)).toBe(true);
    let cards = 0; for (let i = 0; i < c.count; i++) if (c.getZ(i) > 0.5) cards++;
    expect(cards).toBe(16 * 12);
  });
  it('Parkrasen: Halme nur auf freier Wiese, ohne Stadtpark keine', () => {
    expect(tuftsAt(5, 5)).toHaveLength(0);
    const t = tuftsAt(5, 5, (x) => x > 22);
    expect(t.length).toBeGreaterThan(0);
    for (let k = 0; k < t.length; k += 8) { expect(t[k]).toBeGreaterThan(22); expect(t[k + 3]).toBeLessThan(0.3); }
  });
});
