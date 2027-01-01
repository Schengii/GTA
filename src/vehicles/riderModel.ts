import * as THREE from 'three';
import { createHuman, type HumanOpts } from '../npc/human';
import { BODY, bodyMat } from '../npc/humanBody';

/**
 * Fahrer auf Motorrad und Roller: die normale Figur, einmal in Sitzhaltung gebracht und als starre Geometrie festgehalten
 * (kein Skelett je Zweirad). Dazu ein runder Helm mit Visier. Die Geometrien werden geteilt, nie einzeln freigeben.
 */
const SEAT_Y = 0.98, SEAT_Z = -0.36;
/** Gelenkwinkel um die Querachse; negativ = nach vorn. */
const POSE: Record<string, number> = { spine: 0.38, legL: -1.3, legR: -1.3, kneeL: 1.35, kneeR: 1.35, armL: -1.05, armR: -1.05, elbowL: -0.35, elbowR: -0.35, head: -0.25 };

/** Figur mit Gelenkwinkeln `pose` als starres Netz, Hüfte in Höhe `y` bei `z`; `head` = Mitte des Kopfs. */
export function bakeHuman(look: HumanOpts, pose: Readonly<Record<string, number>>, y: number, z: number): { body: THREE.BufferGeometry; head: THREE.Vector3 } {
  const h = createHuman(look);
  const g = h.group;
  for (const [name, angle] of Object.entries(pose)) g.getObjectByName(name)!.rotation.x = angle;
  g.updateMatrixWorld(true);
  let skin: THREE.SkinnedMesh | null = null;
  g.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skin = o; });
  const mesh = skin! as THREE.SkinnedMesh;
  // Punkte im Raum des Netzes (vor der Spiegelung der Figur, die Pose ist ohnehin symmetrisch)
  const body = mesh.geometry.clone();
  const p = body.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); mesh.applyBoneTransform(i, v); p.setXYZ(i, v.x, v.y, v.z); }
  body.deleteAttribute('skinIndex'); body.deleteAttribute('skinWeight');
  body.computeVertexNormals();
  const dy = y - BODY.hipY;
  body.translate(0, dy, z);
  body.computeBoundingSphere();
  const head = mesh.worldToLocal(g.getObjectByName('head')!.localToWorld(new THREE.Vector3(0, BODY.headR + 0.05, 0)));
  mesh.geometry.dispose();
  return { body, head: head.add(new THREE.Vector3(0, dy, z)) };
}

let cache: { body: THREE.BufferGeometry; helmet: THREE.BufferGeometry; visor: THREE.BufferGeometry } | null = null;

function bake() {
  const { body, head } = bakeHuman({ shirt: 0xc23b22, pants: 0x2b3a55, skin: 0xe0b48c, hair: 0x2a1c12, hairStyle: 1, shoes: 0x1a1a1a, top: 0, legs: 0 }, POSE, SEAT_Y, SEAT_Z);
  const helmet = new THREE.SphereGeometry(BODY.headR * 1.28, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68).translate(head.x, head.y + 0.01, head.z);
  const visor = new THREE.BoxGeometry(BODY.headR * 1.7, 0.06, 0.03).translate(head.x, head.y, head.z + BODY.headR * 1.2);
  return { body, helmet, visor };
}

export function riderMeshes(helmetMat: THREE.Material, visorMat: THREE.Material): THREE.Mesh[] {
  const c = (cache ??= bake());
  const body = new THREE.Mesh(c.body, bodyMat);
  body.castShadow = true;
  return [body, new THREE.Mesh(c.helmet, helmetMat), new THREE.Mesh(c.visor, visorMat)];
}
