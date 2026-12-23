import * as THREE from 'three';
import { type HeldId, weaponGeometry, weaponMaterial } from '../combat/models';

type V3 = readonly [number, number, number];

/** Ausgestellte Waffen (Waffenladen, Waffenkammer, Wache): dieselben Modelle wie in der Hand, je Art ein InstancedMesh mit geteilter Geometrie. */
export function armsRack() {
  const spots = new Map<HeldId, THREE.Matrix4[]>();
  const api = {
    /** Hängt eine Waffe auf: Lage des Griffs, Richtung der Mündung, Richtung des Visiers (rechtwinklig dazu), Maßstab. */
    hang(id: HeldId, x: number, y: number, z: number, muzzle: V3, up: V3, s = 1) {
      const down = new THREE.Vector3(...muzzle).negate(), top = new THREE.Vector3(...up);
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(down, top), down, top).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);
      const list = spots.get(id);
      if (list) list.push(m); else spots.set(id, [m]);
      return api;
    },
    into(group: THREE.Object3D) {
      for (const [id, list] of spots) {
        const mesh = new THREE.InstancedMesh(weaponGeometry(id), weaponMaterial, list.length);
        list.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.name = 'waffen';
        group.add(mesh);
      }
    },
  };
  return api;
}
