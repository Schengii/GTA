/**
 * Durchsichtiges Glas an Wahrzeichen: Teile mit dem Baustoff `klar#rrggbb` lässt die gemeinsame Szene aus (`facadeGeometry`), hier bekommt jedes gezeigte
 * Modell dafür ein eigenes Netz mit einem Material, das hindurchsehen lässt und im flachen Blick den Himmel spiegelt.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGloss } from '../render/materials';
import { carModel } from '../vehicles/carData';
import type { Special } from '../world/specials';
import { repeated } from '../binFile';

export const klarMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x8a9aa0, shininess: 90, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), 0.06, 'cabin');

/** Alle Scheiben eines Modells, null wenn es keine hat. */
export function klarGeometry(model: string): THREE.BufferGeometry | null {
  const teile = carModel(model)!.parts.filter((p) => String(p.mat).startsWith('klar')).map((p) => {
    const g = p.g.clone(); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(repeated(g.attributes.position.count, new THREE.Color(parseInt(String(p.mat).split('#')[1] ?? 'ffffff', 16)).toArray()), 3)); return g;
  });
  return teile.length ? mergeGeometries(teile) : null;
}

export class Scheiben {
  readonly group = new THREE.Group();
  private geos = new Map<string, THREE.BufferGeometry | null>(); private netze = new Map<Special, THREE.Mesh>();
  constructor(parent: THREE.Object3D) { this.group.name = 'bonn-scheiben'; parent.add(this.group); }
  update(shown: readonly Special[]) {
    const weg = new Set(this.netze.keys());
    for (const s of shown) {
      if (weg.delete(s)) continue;
      if (!this.geos.has(s.model)) this.geos.set(s.model, klarGeometry(s.model));
      const g = this.geos.get(s.model); if (!g) continue;
      const m = new THREE.Mesh(g, klarMat); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; m.scale.set(s.sx ?? 1, s.sy ?? 1, s.sz ?? 1); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = 2; this.group.add(m); this.netze.set(s, m);
    }
    for (const s of weg) { this.group.remove(this.netze.get(s)!); this.netze.delete(s); }
  }
}
