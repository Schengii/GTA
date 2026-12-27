import * as THREE from 'three';
import { gearMesh } from '../traffic/gearModels';
import { BODY } from './humanBody';
import type { Human } from './human';

/** Setzt der Figur den Feuerwehrhelm auf (Modell `Feuerwehrhelm` aus `scripts/blender/einsatz.py`, im Raum der Figur gebaut); er sitzt am Kopfgelenk. */
export function helmAuf(h: Human) {
  const m = gearMesh('Feuerwehrhelm', () => new THREE.Mesh(new THREE.SphereGeometry(BODY.headR * 1.25, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, BODY.headY + 0.02, 0), new THREE.MeshLambertMaterial({ color: 0xe3e6c4 })));
  m.position.y = -BODY.neckY; h.group.getObjectByName('head')?.add(m);
}
