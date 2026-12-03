import * as THREE from 'three';
import { merge, rod, vbox, vcyl } from '../render/vcGeo';
import { BROKEN_TILT, HEAD_OFFSET, PIVOT_POLE, PIVOT_WALL, camPivot, type SecCam } from './cameras';

/** Höchstzahl gleichzeitig gezeigter Kameras (um den Spieler). */
export const CAM_MESH_MAX = 64;

export interface CameraMeshes { poles: THREE.InstancedMesh; walls: THREE.InstancedMesh; heads: THREE.InstancedMesh }

/**
 * Überwachungskameras als drei InstancedMeshes mit Vertexfarben (drei Zeichenaufrufe): Mast mit Ausleger (Kreuzung),
 * Wandhalter (Laden) und das Gehäuse, das am Drehpunkt sitzt und nach dem Zerschießen herunterklappt.
 * Bauraum: Blick nach +z; Mast mit Fuß bei y = 0, Wandhalter mit Kamerahöhe im Ursprung, Gehäuse mit dem Drehpunkt im Ursprung.
 */
export function buildCameraMeshes(): CameraMeshes {
  const grey = 0x5b6168, dark = 0x22262b, lens = 0x0b0d10, h = HEAD_OFFSET;
  const poleGeo = merge([
    vcyl(0.07, 0.09, 5.1, 0, 2.55, 0, grey),
    vbox(0.32, 0.5, 0.18, 0, 1.0, 0, dark), // Schaltkasten am Mast
    rod(0, 5.0, 0, 0, PIVOT_POLE.y, PIVOT_POLE.z, 0.035, grey),
  ]);
  const wallGeo = merge([
    vbox(0.16, 0.16, 0.06, 0, 0, -0.38, dark), // Wandplatte (liegt an der Fassade)
    rod(0, 0, -0.36, 0, PIVOT_WALL.y, PIVOT_WALL.z, 0.03, grey),
  ]);
  const headGeo = merge([
    vbox(0.26, 0.24, 0.5, 0, 0, h, 0xd8dade), // Gehäuse
    vbox(0.32, 0.04, 0.56, 0, 0.14, h + 0.03, grey), // Sonnendach
    vcyl(0.075, 0.075, 0.04, 0, 0, 0, lens, 10).rotateX(Math.PI / 2).translate(0, 0, h + 0.27), // Linse
    vbox(0.05, 0.05, 0.02, 0.08, 0.07, h + 0.26, 0xd0221a), // rote Leuchte
  ]);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const poles = new THREE.InstancedMesh(poleGeo, mat, CAM_MESH_MAX);
  const walls = new THREE.InstancedMesh(wallGeo, mat, CAM_MESH_MAX);
  const heads = new THREE.InstancedMesh(headGeo, mat, CAM_MESH_MAX * 2);
  for (const m of [poles, walls, heads]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; }
  poles.name = 'secCamPoles'; walls.name = 'secCamWalls'; heads.name = 'secCamHeads';
  return { poles, walls, heads };
}

const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

/** Instanzen auf die Kameras um den Spieler setzen (`ground`: Bodenhöhe am Fuß, `broken`: zerschossene Kameras). */
export function updateCameraMeshes(m: CameraMeshes, cams: readonly SecCam[], ground: (x: number, z: number) => number, broken?: { has(id: string): boolean }) {
  let np = 0, nw = 0, nh = 0;
  for (const c of cams) {
    const gy = ground(c.x, c.z);
    e.set(0, c.yaw, 0); q.setFromEuler(e);
    if (c.pole) { if (np >= CAM_MESH_MAX) continue; m.poles.setMatrixAt(np++, mx.compose(pos.set(c.x, gy, c.z), q, one)); }
    else { if (nw >= CAM_MESH_MAX) continue; m.walls.setMatrixAt(nw++, mx.compose(pos.set(c.x, gy + c.y, c.z), q, one)); }
    const p = camPivot(c, gy);
    e.set(broken?.has(c.id) ? BROKEN_TILT : 0, c.yaw, 0); q.setFromEuler(e);
    m.heads.setMatrixAt(nh++, mx.compose(pos.set(p.x, p.y, p.z), q, one));
  }
  m.poles.count = np; m.walls.count = nw; m.heads.count = nh;
  for (const k of [m.poles, m.walls, m.heads]) k.instanceMatrix.needsUpdate = true;
}
