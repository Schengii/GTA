import * as THREE from 'three';
import { loadModels } from '../vehicles/carData';
import { facadeGeometry, facadeMaterial } from './facadeScene';
import type { Special } from './specials';
import url from './special.bin?url';

export const loadSpecials = () => loadModels(url);

/** Modell eines Sondergebäudes; gespiegelt mit umgekehrter Punktfolge, damit die Außenseiten außen bleiben. */
export function specialGeometry(model: string, mirror = false): THREE.BufferGeometry {
  const g = facadeGeometry(model);
  if (mirror) {
    for (const name of ['position', 'normal']) { const a = g.getAttribute(name) as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
    for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) { // Ecken 1 und 2 jedes Dreiecks tauschen
      const n = a.itemSize, v = a.array;
      for (let i = n; i < v.length; i += 3 * n) for (let k = 0; k < n; k++) { const t = v[i + k]; v[i + k] = v[i + n + k]; v[i + n + k] = t; }
    }
  }
  g.computeBoundingSphere();
  return g;
}

/** Reichweite (m) der Modelle bei mittlerer Grafikstufe; dahinter bleibt der einfache Bau. */
export const SPECIAL_REACH = 165;

/** Zeichnet die Sondergebäude, die `ChunkManager.nearSpecials` meldet (dort fallen im selben Bild die einfachen Teile weg). */
export class SpecialScene {
  readonly group = new THREE.Group();
  private mat = facadeMaterial(null);
  private geos = new Map<string, THREE.BufferGeometry>();
  private shown: readonly Special[] = [];

  constructor(scene: THREE.Scene) { this.group.name = 'sonderbauten'; scene.add(this.group); }

  update(near: readonly Special[]) {
    if (near === this.shown) return;
    this.shown = near;
    const want = new Set(near);
    for (const o of [...this.group.children] as THREE.InstancedMesh[]) if (!want.delete(o.userData.special as Special)) { this.group.remove(o); o.dispose(); }
    for (const s of want) this.group.add(this.mesh(s));
  }

  private mesh(s: Special) {
    const key = s.model + (s.mirror ? '|' : '');
    let geo = this.geos.get(key);
    if (!geo) this.geos.set(key, geo = specialGeometry(s.model, s.mirror));
    const o = new THREE.InstancedMesh(geo, this.mat, 1);
    o.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.ry), new THREE.Vector3(s.sx ?? 1, s.sy ?? 1, s.sz ?? 1)));
    o.setColorAt(0, new THREE.Color(s.color));
    o.name = s.model; o.userData.special = s; o.castShadow = o.receiveShadow = true;
    o.computeBoundingSphere();
    return o;
  }
}
