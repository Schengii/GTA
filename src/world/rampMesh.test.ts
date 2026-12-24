import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RampDetail, buildRampMesh, rampGeometry } from './rampMesh';
import { RAMP_H, RAMP_LEN, ramps } from './ramps';
import { streetGeometry } from './propShapes';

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

  it('das feine Modell steht an der nächsten Rampe, ihr Keil ist solange weg', () => {
    const list = ramps(), d = new RampDetail(buildRampMesh(list), list), m = new THREE.Matrix4(), size = (i: number) => { d.far.getMatrixAt(i, m); return m.determinant(); };
    d.update(list[3].x + 20, list[3].z);
    const fine = d.far.children[0];
    expect(fine.position.x).toBeCloseTo(list[3].x); expect(fine.visible).toBe(true);
    expect(size(3)).toBe(0); expect(size(4)).toBeCloseTo(1);
    d.update(list[3].x + 5000, list[3].z + 5000);
    expect(fine.visible).toBe(false); expect(size(3)).toBeCloseTo(1);
  });

  it('die Fahrfläche des Modells liegt auf der Rampenhöhe', () => {
    const mesh = new THREE.Mesh(streetGeometry('Stunt-Rampe')), ray = new THREE.Raycaster();
    for (const z of [-6, -3, 0, 3, 6]) for (const x of [-2.5, 0, 2.5]) {
      ray.set(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
      expect(Math.abs(ray.intersectObject(mesh)[0].point.y - (RAMP_H * (z + RAMP_LEN / 2)) / RAMP_LEN)).toBeLessThan(0.03);
    }
  });
});
