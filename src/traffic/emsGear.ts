import * as THREE from 'three';
import { merge, paint } from '../render/vcGeo';
import { carModel } from '../vehicles/carData';

/** Ausrüstung des Rettungsdienstes aus Blender (`equipment` in `scripts/blender/rettung.py`): je Modell ein Netz mit Vertexfarben, einmal gebaut und geteilt. */
export type Gear = 'Rolltrage' | 'Rolltrage-Gurte' | 'Rolltrage-Beine' | 'Rolltrage-Rollen' | 'Leichentuch' | 'Sanitaetsrucksack';
const geos = new Map<Gear, THREE.BufferGeometry>();
let mat: THREE.MeshLambertMaterial | null = null;

export function gear(name: Gear): THREE.Mesh {
  let g = geos.get(name);
  if (!g) geos.set(name, g = merge(carModel(name)!.parts.map((p) => paint(p.g.clone(), p.mat as unknown as number))));
  mat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const m = new THREE.Mesh(g, mat);
  m.castShadow = name !== 'Rolltrage-Rollen';
  return m;
}
