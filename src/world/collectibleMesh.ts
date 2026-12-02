import * as THREE from 'three';
import { isFound, type Collectible } from './collectibles';

/** Alle Päckchen als ein InstancedMesh: kleiner Karton mit warmem Leuchten, damit man ihn im Schatten findet. */
export function buildPackageMesh(list: readonly Collectible[]): THREE.InstancedMesh {
  const mat = new THREE.MeshLambertMaterial({ color: 0xd9962b, emissive: 0x6a3a00 });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), mat, list.length);
  mesh.name = 'packages';
  mesh.frustumCulled = false; // Instanzen über die ganze Welt verteilt; 50 kleine Kästen kosten nichts
  updatePackageMesh(mesh, list, 0, 0, 0);
  return mesh;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(0, 0, 0);

/** Drehen und schweben lassen; gefundene Päckchen (Bits in a, b) auf Größe 0 setzen. */
export function updatePackageMesh(mesh: THREE.InstancedMesh, list: readonly Collectible[], a: number, b: number, t: number) {
  q.setFromAxisAngle(up, t * 1.6);
  for (const c of list) {
    pos.set(c.x, c.y + 0.6 + Math.sin(t * 2 + c.id) * 0.12, c.z);
    m.compose(pos, q, isFound(a, b, c.id) ? none : one);
    mesh.setMatrixAt(c.id, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}
