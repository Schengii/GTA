import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { carModel } from '../vehicles/carData';
import { furnish, type Furnishing } from './furnishing';
import { GUESTS } from './interiorLayout';

const box = (m: Furnishing) => { const b = new THREE.Box3(); for (const p of carModel(m)!.parts) { p.g.computeBoundingBox(); b.union(p.g.boundingBox!); } return b; };

describe('Einrichtung aus Blender', () => {
  it('Modelle stehen auf dem Boden und bleiben schlank', () => {
    for (const m of ['Sofa', 'Bett', 'Schreibtisch', 'Buecherregal', 'Kueche', 'Tresen', 'Krankenbett', 'Kirchenbank', 'Laufband', 'Pflanze'] as const) {
      expect(Math.abs(box(m).min.y), m).toBeLessThan(0.06);
      expect(carModel(m)!.parts.reduce((n, p) => n + (p.g.index?.count ?? p.g.attributes.position.count) / 3, 0), m).toBeLessThan(3500);
    }
  });
  it('fasst einen ganzen Raum zu höchstens zwei Meshes zusammen, Leuchtendes getrennt', () => {
    const g = new THREE.Group();
    furnish().put('Sofa', 1, 2, 0, 0xff0000).put('Sessel', -1, 2).put('Fernseher', 0, 0).into(g);
    expect(g.children).toHaveLength(2);
    const only = new THREE.Group(); furnish().put('Stuhl', 0, 0).into(only);
    expect(only.children).toHaveLength(1);
    const none = new THREE.Group(); furnish().into(none); expect(none.children).toHaveLength(0);
  });
  it('dreht, verschiebt und färbt den Bezug je Möbel', () => {
    const g = new THREE.Group(); furnish().put('Sofa', 3, -2, Math.PI / 2, 0xff0000).into(g);
    const b = new THREE.Box3().setFromObject(g), c = (g.children[0] as THREE.Mesh).geometry.attributes.color;
    expect(b.max.z - b.min.z).toBeGreaterThan(b.max.x - b.min.x); // quer gestellt
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(3, 0);
    expect(Array.from({ length: c.count }, (_, i) => i).some((i) => c.getX(i) > 0.99 && c.getY(i) === 0)).toBe(true);
  });
  it('Sitzhöhen passen zu den sitzenden Gästen', () => {
    for (const [kind, model] of [['cafe', 'Schalenstuhl'], ['hospital', 'Wartebank']] as const) for (const q of GUESTS[kind]!) if (q.seat) {
      const b = box(model); expect(q.seat).toBeGreaterThan(b.min.y + 0.35); expect(q.seat).toBeLessThan(b.max.y);
    }
  });
});
