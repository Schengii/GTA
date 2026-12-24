import * as THREE from 'three';
import { BROKEN_TILT, camPivot, type SecCam } from './cameras';
import { streetGeometry } from './propShapes';

/** Höchstzahl gleichzeitig gezeigter Kameras (um den Spieler). */
export const CAM_MESH_MAX = 64;

export interface CameraMeshes { poles: THREE.InstancedMesh; walls: THREE.InstancedMesh; heads: THREE.InstancedMesh }

/**
 * Überwachungskameras aus Blender (`scripts/blender/stadttechnik.py`) als drei InstancedMeshes mit Vertexfarben (drei Zeichenaufrufe): Mast mit Ausleger (Kreuzung),
 * Wandhalter (Laden) und das Gehäuse, das am Drehpunkt sitzt und nach dem Zerschießen herunterklappt.
 * Bauraum: Blick nach +z; Mast mit Fuß bei y = 0, Wandhalter mit Kamerahöhe im Ursprung, Gehäuse mit dem Drehpunkt im Ursprung.
 */
export function buildCameraMeshes(): CameraMeshes {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const poles = new THREE.InstancedMesh(streetGeometry('Kameramast'), mat, CAM_MESH_MAX);
  const walls = new THREE.InstancedMesh(streetGeometry('Kamerawand'), mat, CAM_MESH_MAX);
  const heads = new THREE.InstancedMesh(streetGeometry('Kamerakopf'), mat, CAM_MESH_MAX * 2);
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

/** Schwenk (rad) um die Blickrichtung und seine Dauer (s) hin und zurück; Drehtempo beim Verfolgen (rad/s). */
export const PAN = 0.55, PAN_TIME = 16, TRACK_SPEED = 1.6;
const turned = new Map<string, number>();
const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Köpfe bewegen: im Ruhezustand langsamer Schwenk mit kurzer Rast an den Enden, bei Fahndung folgen sie dem Gesuchten (`target`), solange
 * er in Reichweite und im Blickfeld ist. Rein zur Ansicht, was eine Kamera sieht, regelt weiter `camSees`.
 */
export function swivelCameras(m: CameraMeshes, cams: readonly SecCam[], ground: (x: number, z: number) => number, t: number, dt: number, target: { x: number; z: number } | null, broken?: { has(id: string): boolean }) {
  if (turned.size > 400) turned.clear();
  for (let i = 0; i < Math.min(cams.length, m.heads.count); i++) {
    const c = cams[i], p = camPivot(c, ground(c.x, c.z)), off = broken?.has(c.id), seed = (c.x * 0.37 + c.z * 0.73) % PAN_TIME;
    let want = Math.max(-1, Math.min(1, 1.35 * Math.sin(((t + seed) / PAN_TIME) * Math.PI * 2))) * PAN, tilt = 0.1, fast = false;
    if (target && !off) {
      const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz), a = norm(Math.atan2(dx, dz) - c.yaw);
      if (d < c.range && Math.abs(a) < c.fov / 2) { want = a; tilt = Math.min(0.9, Math.atan2(p.y - ground(target.x, target.z) - 1.2, Math.max(1, d))); fast = true; }
    }
    const now = turned.get(c.id) ?? want, step = (fast ? TRACK_SPEED : 0.4) * dt, next = off ? now : now + Math.max(-step, Math.min(step, want - now));
    turned.set(c.id, next);
    e.set(off ? BROKEN_TILT : tilt, c.yaw + next, 0); q.setFromEuler(e);
    m.heads.setMatrixAt(i, mx.compose(pos.set(p.x, p.y, p.z), q, one));
  }
  m.heads.instanceMatrix.needsUpdate = true;
}
