import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { farGeometry } from './farGeo';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from './vehicle';

const tris = (v: Vehicle) => { let n = 0; v.group.traverse((o) => { const m = o as THREE.Mesh; let on = m.visible; for (let p = o.parent; p; p = p.parent) on &&= p.visible; if (m.isMesh && on) n += (m.geometry.index ?? m.geometry.attributes.position).count / 3; }); return n; };

describe('Fernstufe der Fahrzeuge', () => {
  it('spart bei schweren Fahrzeugen mehr als die Hälfte, behält den Umriss und kommt unverändert zurück', () => {
    for (const k of ['firetruck', 'truck', 'bus', 'ambulance', 'sedan', 'apc'] as const) {
      const v = new Vehicle(VEHICLE_SPECS[k] as VehicleSpec, 0, 0, 0), near = tris(v), geos: THREE.BufferGeometry[] = [];
      v.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) geos.push((o as THREE.Mesh).geometry); });
      const a = new THREE.Box3().setFromObject(v.group);
      v.setFar(true);
      const b = new THREE.Box3().setFromObject(v.group), far = tris(v);
      expect(far, k).toBeLessThan(near * 0.5);
      expect(far, k).toBeGreaterThan(150);
      if (k === 'apc') a.max.y = b.max.y; // Antennen entfallen in der Ferne
      expect(a.max.distanceTo(b.max), k).toBeLessThan(0.35); expect(a.min.distanceTo(b.min), k).toBeLessThan(0.35);
      v.setFar(false);
      const back: THREE.BufferGeometry[] = [];
      v.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) back.push((o as THREE.Mesh).geometry); });
      expect(back).toEqual(geos); expect(tris(v)).toBe(near);
    }
  });
  it('gleiche Quelle liefert dieselbe geteilte Fassung, kleine Teile bleiben', () => {
    const g = new THREE.SphereGeometry(1, 24, 16), box = new THREE.BoxGeometry(1, 1, 1);
    expect(farGeometry(g)).toBe(farGeometry(g)); expect(farGeometry(g)).not.toBe(g);
    expect(farGeometry(box)).toBe(box);
  });
});
