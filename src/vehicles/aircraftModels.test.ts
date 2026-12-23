import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { heliGeometry, militaryStores, planeGeometry } from './aircraftModels';

const box = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
const VARIANTS = ['high', 'low', 'biplane', 'ultra'] as const;

describe('Luftfahrzeuge aus Blender', () => {
  it('alle Rümpfe stehen auf dem Boden und sind links wie rechts gleich breit', () => {
    const all = [planeGeometry(1, true), planeGeometry(1, true, true), planeGeometry(1, false, true), ...VARIANTS.map((v) => planeGeometry(1, false, false, v))].map((p) => p.body);
    all.push(heliGeometry(1).body, heliGeometry(1, 2, 3, true).body);
    for (const g of all) { const b = box(g); expect(b.min.y).toBeGreaterThan(-0.06); expect(b.min.y).toBeLessThan(0.12); expect(b.max.x + b.min.x).toBeCloseTo(0, 1); }
  });
  it('Propeller drehen über dem Boden', () => {
    for (const p of [planeGeometry(1, false, true), ...VARIANTS.map((v) => planeGeometry(1, false, false, v))]) {
      const a = p.prop!.getAttribute('position'); let r = 0;
      for (let i = 0; i < a.count; i++) r = Math.max(r, Math.hypot(a.getX(i), a.getY(i)));
      expect(p.propY - r).toBeGreaterThan(0);
    }
  });
  it('beide Seitenleitwerke und beide Radverkleidungen sind da', () => {
    const count = (g: THREE.BufferGeometry, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => { const a = g.getAttribute('position'); let n = 0; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) n++; } return n; };
    const jet = planeGeometry(1, true, true).body, high = planeGeometry(1, false, false, 'high').body;
    expect(count(jet, 0.8, 2, 2.6, 4, -8, -3)).toBeGreaterThan(5); expect(count(jet, -2, -0.8, 2.6, 4, -8, -3)).toBeGreaterThan(5);
    expect(Math.abs(count(high, 1, 1.7, 0, 0.8, -1.2, 0.6) - count(high, -1.7, -1, 0, 0.8, -1.2, 0.6))).toBeLessThan(12);
  });
  it('vier Raketen als eigene Teile, geteilte Geometrie', () => {
    for (const k of ['jet', 'prop'] as const) {
      const s = militaryStores(k).children.filter((c) => c.name === 'store') as THREE.Mesh[];
      expect(s).toHaveLength(4); expect(s[0].geometry).toBe(s[3].geometry);
    }
  });
});
