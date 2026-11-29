import * as THREE from 'three';
import type { WeaponId } from './weapons';

export type HeldId = WeaponId | 'bat';

const box = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.SphereGeometry(1, 8, 6);
const metal = new THREE.MeshLambertMaterial({ color: 0x23262b });
const steel = new THREE.MeshLambertMaterial({ color: 0x5c626b });
const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a33 });
const olive = new THREE.MeshLambertMaterial({ color: 0x35452f });
const lens = new THREE.MeshLambertMaterial({ color: 0x0e2a4a });

/**
 * Einfache Waffenmodelle für die rechte Hand. Ursprung = Hand, die lange Achse läuft entlang -y:
 * Der Arm zeigt beim Zielen nach vorn, dann zeigt -y nach vorn, +z nach oben.
 */
function build(id: HeldId): THREE.Group {
  const g = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  switch (id) {
    case 'pistol':
      part(box, metal, 0.06, 0.24, 0.07, 0, -0.1, 0.01);
      part(box, steel, 0.05, 0.1, 0.1, 0, -0.02, -0.06); // Griff
      break;
    case 'smg':
      part(box, metal, 0.08, 0.36, 0.1, 0, -0.15, 0.01);
      part(box, steel, 0.05, 0.05, 0.2, 0, -0.1, -0.12); // Magazin
      part(box, metal, 0.04, 0.12, 0.04, 0, -0.38, 0.02);
      break;
    case 'shotgun':
      part(box, steel, 0.05, 0.74, 0.05, 0, -0.32, 0.01);
      part(box, wood, 0.07, 0.16, 0.08, 0, -0.3, -0.03); // Vorderschaft
      part(box, wood, 0.07, 0.28, 0.09, 0, 0.14, -0.01); // Kolben
      break;
    case 'rifle':
      part(box, metal, 0.06, 0.66, 0.08, 0, -0.24, 0.01);
      part(box, lens, 0.045, 0.14, 0.05, 0, -0.18, 0.08); // Zielfernrohr
      part(box, steel, 0.05, 0.05, 0.16, 0, -0.2, -0.1); // Magazin
      part(box, metal, 0.06, 0.26, 0.08, 0, 0.16, -0.01); // Kolben
      break;
    case 'grenade':
      part(ball, olive, 0.09, 0.09, 0.09, 0, -0.05, 0);
      part(box, steel, 0.03, 0.04, 0.03, 0, 0.04, 0);
      break;
    case 'bat':
      part(box, wood, 0.07, 0.95, 0.07, 0, -0.4, 0);
      part(box, wood, 0.1, 0.3, 0.1, 0, -0.78, 0);
      break;
  }
  return g;
}

const cache = new Map<HeldId, THREE.Group>();
export function heldModel(id: HeldId): THREE.Group {
  let m = cache.get(id);
  if (!m) { m = build(id); cache.set(id, m); }
  return m;
}
