import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { skipHidden, splitShadowMaterials } from './drawCost';
import { createHuman } from '../npc/human';
import { nearTram, tramDistance } from '../world/tramRoute';

describe('Rechenzeit beim Zeichnen', () => {
  it('je Mesh-Art ein eigenes Tiefenmaterial, Ausgestanztes bleibt bei Three.js', () => {
    splitShadowMaterials(); splitShadowMaterials(); // zweimal darf nichts kaputt machen
    const g = new THREE.BoxGeometry(), solid = new THREE.MeshLambertMaterial(), cut = new THREE.MeshLambertMaterial({ alphaTest: 0.4 });
    const a = new THREE.InstancedMesh(g, solid, 2), b = new THREE.InstancedMesh(g, solid, 2), leaf = new THREE.InstancedMesh(g, cut, 2), skin = new THREE.SkinnedMesh(g, solid);
    b.setColorAt(0, new THREE.Color(1, 0, 0));
    const kinds = [a, b, skin].map((m) => m.customDepthMaterial);
    for (const k of kinds) expect(k).toBeInstanceOf(THREE.MeshDepthMaterial);
    expect(new Set(kinds).size).toBe(3);
    expect(new THREE.InstancedMesh(g, solid, 1).customDepthMaterial).toBe(kinds[0]);
    expect(leaf.customDepthMaterial).toBeUndefined();
    expect(new THREE.Mesh(g, solid).customDepthMaterial).toBeUndefined();
    const own = new THREE.MeshDepthMaterial(); a.customDepthMaterial = own;
    expect(a.customDepthMaterial).toBe(own); // ausdrücklich gesetztes gilt weiter
  });

  it('unsichtbare Gruppen rechnen keine Weltmatrizen, beim Einblenden stimmen sie sofort', () => {
    const scene = new THREE.Scene(), g = new THREE.Group(), child = new THREE.Object3D();
    skipHidden(scene); g.add(child); scene.add(g); child.position.y = 1;
    g.position.x = 5; g.visible = false; scene.updateMatrixWorld();
    expect(child.matrixWorld.elements[12]).toBe(0);
    g.visible = true; scene.updateMatrixWorld();
    expect(child.matrixWorld.elements[12]).toBe(5); expect(child.matrixWorld.elements[13]).toBe(1);
  });

  it('Gelenke der Figuren folgen ihrer Drehung', () => {
    const h = createHuman({ shirt: 1, pants: 2, skin: 3 }), hand = h.group.getObjectByName('hand')!, arm = hand.parent!.parent!;
    const at = () => { h.group.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld); };
    arm.rotation.set(0, 0, 0); const low = at();
    arm.rotation.x = -Math.PI / 2; const front = at();
    expect(front.y - low.y).toBeGreaterThan(0.3);
    expect(arm.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion().setFromEuler(arm.rotation))).toBeLessThan(1e-3);
  });

  it('Vorprüfung am Gleis sagt nie fälschlich nein, spart aber die meisten Wagen', () => {
    let far = 0, n = 0;
    for (let x = -700; x <= 700; x += 13) for (let z = -700; z <= 700; z += 13) {
      n++;
      for (const r of [0.5, 6, 30]) if (tramDistance(x, z) < r) expect(nearTram(x, z, r), `${x},${z}`).toBe(true);
      if (!nearTram(x, z, 30)) far++;
    }
    expect(far / n).toBeGreaterThan(0.5);
  });
});
