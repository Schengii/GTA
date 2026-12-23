import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { NATURE, isNature, natureGeometry } from './propShapes';

describe('Naturformen aus Blender', () => {
  it('jede Form hat eine nahe und eine deutlich gröbere ferne Fassung im Einheitsmaß', () => {
    for (const model of Object.values(NATURE).flat()) {
      const near = natureGeometry(model, false), far = natureGeometry(model, true), tris = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;
      expect(tris(far), model).toBeLessThan(tris(near) / 4); expect(tris(far), model).toBeLessThan(150);
      for (const g of [near, far]) {
        const b = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
        expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), model).toBeLessThan(0.53);
        expect(b.max.y, model).toBeLessThan(1.25); expect(b.min.y, model).toBeLessThan(0.16);
      }
      if (model !== 'Busch') expect(near.getAttribute('color'), model).toBeTruthy();
    }
  });
  it('Straßenmöbel zählen nicht dazu', () => { expect(isNature('cyl')).toBe(false); expect(isNature('box')).toBe(false); expect(isNature('rock')).toBe(true); });
});
