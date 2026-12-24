import * as THREE from 'three';
import { gearGeometry } from '../traffic/gearModels';
import { isFound, type Collectible } from './collectibles';

/** Alle Päckchen als ein InstancedMesh: kleiner Karton mit warmem Leuchten, damit man ihn im Schatten findet. */
export function buildPackageMesh(list: readonly Collectible[]): THREE.InstancedMesh {
  const mat = new THREE.MeshLambertMaterial({ color: 0xd9962b, emissive: 0x6a3a00 });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), mat, list.length);
  mesh.name = 'packages';
  mesh.frustumCulled = false; // Instanzen über die ganze Welt verteilt; gezeichnet werden nur die nahen (`count`)
  mesh.count = 0;
  return mesh;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
/** Sobald geladen: Paket mit Schnur und Aufkleber (`scripts/blender/gegenstaende.py`) statt des Kastens. */
const fineMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2200 });
const one = new THREE.Vector3(1, 1, 1);
/** Sichtweite der Päckchen in m; weiter weg sind sie kleiner als zwei Pixel. Alle 50 zusammen wären 26 000 Dreiecke. */
export const PACKAGE_REACH = 180;

/** Drehen und schweben lassen; gezeichnet werden nur nicht gefundene Päckchen (Bits in a, b) im Umkreis von (x, z). */
export function updatePackageMesh(mesh: THREE.InstancedMesh, list: readonly Collectible[], a: number, b: number, t: number, x: number, z: number) {
  const fine = mesh.material === fineMat ? null : gearGeometry('Paeckchen');
  if (fine) { mesh.geometry = fine; mesh.material = fineMat; }
  q.setFromAxisAngle(up, t * 1.6);
  let n = 0;
  for (const c of list) {
    if (isFound(a, b, c.id) || Math.hypot(c.x - x, c.z - z) > PACKAGE_REACH) continue;
    pos.set(c.x, c.y + 0.6 + Math.sin(t * 2 + c.id) * 0.12, c.z);
    m.compose(pos, q, one);
    mesh.setMatrixAt(n++, m);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
}
