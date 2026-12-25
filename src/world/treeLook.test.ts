import { describe, expect, it } from 'vitest';
import { treeGeometry } from './treeData';
import { GROSS, TREE_FORMS, treeLook } from './treeLook';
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
        expect(l.crown.every((v) => Number.isFinite(v) && v > 0)).toBe(true);
      }
    }
    expect([...city].sort()).toEqual(['ahorn', 'birke', 'hainbuche', 'kirsche', 'linde']);
    expect(wild.has('kirsche')).toBe(false);
    expect(treeLook(1, 0.5, true)).toEqual(treeLook(1, 0.5, true));
  });
  it('hohe Bäume bekommen eine Form mit Ästen, kleine behalten die einfache', () => {
    const klein = new Set<string>(), hoch = new Set<string>(); for (let h = 0; h < 1; h += 0.01) for (const kind of [0, 1] as const) { klein.add(treeLook(kind, h, false).form); hoch.add(treeLook(kind, h, false, false, GROSS + 0.2).form); }
    for (const f of ['oak', 'plane', 'poplar', 'birchbig', 'pinebig']) { expect(hoch.has(f), f).toBe(true); expect(klein.has(f), f).toBe(false); }
  });
  it('Baummodelle aus Blender: gültige Zahlen, Kronen passen zur Kamera-Kollision, Dreiecke begrenzt', () => {
    for (const form of TREE_FORMS) {
      const near = treeGeometry(form), far = treeGeometry(form, true), p = near.attributes.position, leaf = near.attributes.aLeaf;
      const gross = ['oak', 'plane', 'poplar', 'birchbig', 'pinebig'].includes(form); expect(near.index!.count / 3, form).toBeLessThan(gross ? 1950 : 650); if (gross) expect(near.index!.count / 3, form).toBeGreaterThan(800); expect(far.index!.count / 3, form).toBeLessThan(20);
      expect(Math.max(...(near.index!.array as Uint16Array))).toBeLessThan(p.count);
      expect((p.array as Float32Array).every(Number.isFinite)).toBe(true);
      let top = 0, low = 9, wide = 0, bark = 0;
      for (let i = 0; i < p.count; i++) {
        if (leaf.getY(i) < 0.5) { bark++; continue; }
        top = Math.max(top, p.getY(i)); low = Math.min(low, p.getY(i)); wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
      }
      expect(bark).toBeGreaterThan(20);
      expect(top, form).toBeGreaterThan(5); expect(top, form).toBeLessThan(6.8);
      expect(low, form).toBeGreaterThan(0.1); // durchsichtige Ecken der Zweigflächen, das Laub endet höher
      expect(wide, form).toBeLessThan(gross ? 2.75 : 2.6);
    }
  });
  it('Parkrasen: Halme nur auf freier Wiese, ohne Stadtpark keine', () => {
    expect(tuftsAt(5, 5)).toHaveLength(0);
    const t = tuftsAt(5, 5, (x) => x > 22);
    expect(t.length).toBeGreaterThan(0);
    for (let k = 0; k < t.length; k += 8) { expect(t[k]).toBeGreaterThan(22); expect(t[k + 3]).toBeLessThan(0.3); }
  });
});
