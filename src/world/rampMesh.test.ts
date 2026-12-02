import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildRampMesh, rampGeometry } from './rampMesh';
import { ramps } from './ramps';

describe('Rampen-Mesh', () => {
  it('alle Flächen zeigen nach außen (sonst unsichtbar bei FrontSide)', () => {
    const p = rampGeometry().getAttribute('position');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3();
    const inside = new THREE.Vector3(0, 0, 0); // liegt im konvexen Keil
    let bad = 0;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      n.subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      mid.copy(a).add(b).add(c).divideScalar(3).sub(inside);
      if (n.dot(mid) <= 0) bad++;
    }
    expect(bad).toBe(0);
  });

  it('eine Instanz je Rampe, an der richtigen Stelle', () => {
    const list = ramps(), mesh = buildRampMesh(list), m = new THREE.Matrix4(), v = new THREE.Vector3();
    expect(mesh.count).toBe(list.length);
    mesh.getMatrixAt(5, m); v.setFromMatrixPosition(m);
    expect(v.x).toBeCloseTo(list[5].x); expect(v.y).toBeCloseTo(list[5].base); expect(v.z).toBeCloseTo(list[5].z);
  });
});
