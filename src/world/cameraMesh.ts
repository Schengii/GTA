import * as THREE from 'three';
import { merge, rod, vbox, vcyl } from '../render/vcGeo';
import type { SecCam } from './cameras';

/** Höchstzahl gleichzeitig gezeigter Kameras (um den Spieler). */
export const CAM_MESH_MAX = 64;

/**
 * Überwachungskameras als zwei InstancedMeshes mit Vertexfarben (zwei Zeichenaufrufe): Mast mit Ausleger und Gehäuse
 * (Kreuzung) bzw. Wandhalter mit Gehäuse (Laden). Bauraum: Gehäuse blickt nach +z, Fuß bei y = 0 (Mast) bzw. Halter an der
 * Wand bei z = 0 (Laden, Höhe der Kamera = Ursprung).
 */
export function buildCameraMeshes() {
  const grey = 0x5b6168, dark = 0x22262b, lens = 0x0b0d10;
  const head = (y: number, z: number) => [
    vbox(0.26, 0.24, 0.5, 0, y, z, 0xd8dade), // Gehäuse
    vbox(0.32, 0.04, 0.56, 0, y + 0.14, z + 0.03, grey), // Sonnendach
    vcyl(0.075, 0.075, 0.04, 0, 0, 0, lens, 10).rotateX(Math.PI / 2).translate(0, y, z + 0.27), // Linse
    vbox(0.05, 0.05, 0.02, 0.08, y + 0.07, z + 0.26, 0xd0221a), // rote Leuchte
  ];
  const poleGeo = merge([
    vcyl(0.07, 0.09, 5.1, 0, 2.55, 0, grey),
    vbox(0.32, 0.5, 0.18, 0, 1.0, 0, dark), // Schaltkasten am Mast
    rod(0, 5.0, 0, 0, 5.0, 0.55, 0.035, grey),
    ...head(4.9, 0.7),
  ]);
  const wallGeo = merge([
    vbox(0.16, 0.16, 0.06, 0, 0, -0.38, dark), // Wandplatte (liegt an der Fassade)
    rod(0, 0, -0.36, 0, 0, -0.12, 0.03, grey),
    ...head(-0.05, 0.12),
  ]);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const poles = new THREE.InstancedMesh(poleGeo, mat, CAM_MESH_MAX);
  const walls = new THREE.InstancedMesh(wallGeo, mat, CAM_MESH_MAX);
  for (const m of [poles, walls]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; }
  poles.name = 'secCamPoles'; walls.name = 'secCamWalls';
  return { poles, walls };
}

const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);

/** Instanzen auf die Kameras um den Spieler setzen (`ground`: Bodenhöhe am Fuß). */
export function updateCameraMeshes(m: { poles: THREE.InstancedMesh; walls: THREE.InstancedMesh }, cams: readonly SecCam[], ground: (x: number, z: number) => number) {
  let np = 0, nw = 0;
  for (const c of cams) {
    q.setFromAxisAngle(up, c.yaw);
    if (c.pole) {
      if (np >= CAM_MESH_MAX) continue;
      pos.set(c.x, ground(c.x, c.z), c.z);
      m.poles.setMatrixAt(np++, mx.compose(pos, q, one));
    } else {
      if (nw >= CAM_MESH_MAX) continue;
      pos.set(c.x, ground(c.x, c.z) + c.y, c.z);
      m.walls.setMatrixAt(nw++, mx.compose(pos, q, one));
    }
  }
  m.poles.count = np; m.walls.count = nw;
  m.poles.instanceMatrix.needsUpdate = true; m.walls.instanceMatrix.needsUpdate = true;
}
