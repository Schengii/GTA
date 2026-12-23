import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { weaponGeometry } from '../combat/models';
import { armsRack } from './armsRack';

describe('Ausgestellte Waffen', () => {
  it('hängt Waffen mit der Mündung in die gewünschte Richtung, je Art ein Mesh mit geteilter Geometrie', () => {
    const g = new THREE.Group();
    armsRack().hang('rifle', 1, 2, 3, [1, 0, 0], [0, 1, 0]).hang('rifle', 0, 0, 0, [0, 1, 0], [0, 0, 1], 2).hang('pistol', 0, 0, 0, [1, 0, 0], [0, 1, 0]).into(g);
    expect(g.children).toHaveLength(2);
    const mesh = g.children[0] as THREE.InstancedMesh, m = new THREE.Matrix4();
    expect(mesh.geometry).toBe(weaponGeometry('rifle'));
    mesh.getMatrixAt(0, m);
    const tip = new THREE.Vector3(0, -0.7, 0).applyMatrix4(m); // Mündung liegt im Modell bei -y
    expect(tip.x).toBeCloseTo(1.7); expect(tip.y).toBeCloseTo(2); expect(tip.z).toBeCloseTo(3);
    expect(m.determinant()).toBeCloseTo(1); // nicht gespiegelt
    mesh.getMatrixAt(1, m);
    expect(new THREE.Vector3(0, -0.7, 0).applyMatrix4(m).y).toBeCloseTo(1.4);
  });
});
