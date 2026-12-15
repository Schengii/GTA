import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vehicle, VehicleSpec } from '../vehicles/vehicle';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { BED_FRONT, BED_PIVOT, BED_REAR, BED_TOP, CONTROL_Z, FLAT_LENGTH, FLAT_WIDTH, WINCH } from './flatbedDims';

/** Großer Abschleppwagen: Frontlenker-Fahrgestell mit Kippladefläche (Aufbau siehe `attachFlatbed`). */
export const FLATBED_SPEC: VehicleSpec = { ...VEHICLE_SPECS.truck, name: 'Abschleppwagen', maxSpeed: 24, accel: 5, brake: 16, length: FLAT_LENGTH, width: FLAT_WIDTH, color: 0xf2c200, bodyH: 1.0, style: 'flatbed', fixedColor: true, fragile: 0.5 };

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const lamps = new Map<number, THREE.MeshBasicMaterial>();
const lamp = (c: number) => { let m = lamps.get(c); if (!m) lamps.set(c, m = new THREE.MeshBasicMaterial({ color: c })); return m; };
const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
let mats: { deck: THREE.Material; yellow: THREE.Material; chrome: THREE.Material; dark: THREE.Material; red: THREE.MeshBasicMaterial; stripe: THREE.Material; orange: THREE.Material } | null = null;
const materials = () => mats ??= { deck: mat(0x3a3f45), yellow: mat(0xf2c200), chrome: mat(0xb8bcc2), dark: mat(0x16181b), red: new THREE.MeshBasicMaterial({ color: 0xb01010 }), stripe: mat(0xd8d8d0), orange: mat(0xe5671c) };

/** Sammelt Kästen und Zylinder und fasst sie je Material zu einem Mesh zusammen (wenige Draw-Calls trotz vieler Einzelteile). */
class Batch {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rotZ = 0) {
    const g = geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rotZ)), new THREE.Vector3(w, h, d)));
    const list = this.by.get(m) ?? [];
    list.push(g); this.by.set(m, list);
  }
  flush(parent: THREE.Object3D) {
    for (const [m, list] of this.by) {
      const mesh = new THREE.Mesh(mergeGeometries(list)!, m);
      mesh.castShadow = !(m instanceof THREE.MeshBasicMaterial);
      parent.add(mesh);
      for (const g of list) g.dispose();
    }
    this.by.clear();
  }
}

/** Beweglicher Teil der Ladefläche eines Bergungsfahrzeugs. */
export interface Bed { pivot: THREE.Group; slide: THREE.Group }
const beds = new WeakMap<Vehicle, Bed>();
export const bedOf = (v: Vehicle) => beds.get(v) ?? null;

/** Kippwinkel (rad) und Schiebeweg (m, nach hinten) der Ladefläche setzen. */
export function setBed(v: Vehicle, tilt: number, slide: number) {
  const b = beds.get(v);
  if (!b) return;
  b.pivot.rotation.x = -tilt;
  b.slide.position.z = -slide;
}

/**
 * Baut den Aufbau an ein Fahrgestell (Spec `FLATBED_SPEC`): Ladefläche aus Riffelblech mit Seitenschienen, Kopfwand mit Seilwinde
 * und Warnstreifen, Rampenkante hinten, seitliche Werkzeugkästen, Bedienpult, Heckleuchten und Kennzeichen.
 */
export function attachFlatbed(v: Vehicle) {
  if (beds.has(v)) return;
  const M = materials(), W = FLAT_WIDTH, len = BED_FRONT - BED_REAR, mid = (BED_FRONT + BED_REAR) / 2;
  // beweglich: Drehpunkt am Rahmen, darauf die Schiebegruppe mit der Fläche
  const pivot = new THREE.Group(), slide = new THREE.Group(), sb = new Batch(), fb = new Batch();
  pivot.position.set(0, BED_PIVOT.y, BED_PIVOT.z);
  pivot.add(slide);
  sb.add(box, M.deck, W * 0.98, 0.16, len, 0, BED_TOP - 0.08, mid);
  for (let z = BED_REAR + 0.4; z < BED_FRONT - 0.3; z += 0.55) sb.add(box, M.dark, W * 0.9, 0.012, 0.06, 0, BED_TOP + 0.006, z); // Riffelung
  for (const sx of [-1, 1]) {
    sb.add(box, M.yellow, 0.1, 0.22, len, sx * (W / 2 - 0.05), BED_TOP + 0.11, mid); // Seitenschiene
    sb.add(box, M.chrome, 0.06, 0.06, len, sx * (W / 2 - 0.05), BED_TOP + 0.25, mid);
    for (let z = BED_REAR + 0.5; z < BED_FRONT - 0.5; z += 1.15) sb.add(box, M.dark, 0.12, 0.1, 0.14, sx * (W / 2 - 0.05), BED_TOP + 0.05, z); // Zurrösen
    sb.add(box, M.dark, 0.1, 0.46, len, sx * (W / 2 - 0.05), BED_TOP - 0.38, mid); // Unterfahrschutz seitlich
  }
  sb.add(box, M.yellow, W * 0.98, 0.12, 0.34, 0, BED_TOP - 0.02, BED_REAR - 0.1); // Rampenkante
  for (let k = 0; k < 8; k++) sb.add(box, k % 2 ? M.dark : M.stripe, W * 0.98 / 8, 0.05, 0.36, -W * 0.49 + W * 0.98 / 16 + k * W * 0.98 / 8, BED_TOP + 0.03, BED_REAR - 0.1); // Warnstreifen
  // Kopfwand mit Gitter, Seilwinde und Rundumlicht
  sb.add(box, M.yellow, W * 0.98, 1.2, 0.18, 0, BED_TOP + 0.6, BED_FRONT - 0.09);
  for (let k = -3; k <= 3; k++) sb.add(box, M.dark, 0.05, 0.8, 0.2, k * 0.3, BED_TOP + 0.7, BED_FRONT - 0.09);
  sb.add(box, M.chrome, W * 0.98, 0.08, 0.24, 0, BED_TOP + 1.22, BED_FRONT - 0.09);
  sb.add(cyl, M.chrome, 0.34, 1.1, 0.34, 0, WINCH.y, WINCH.z - 0.15, Math.PI / 2);
  for (const sx of [-1, 1]) sb.add(box, M.dark, 0.08, 0.5, 0.5, sx * 0.6, WINCH.y, WINCH.z - 0.15);
  // Rücklichter und Kennzeichen am Ende der Fläche
  for (const sx of [-1, 1]) sb.add(box, M.red, 0.3, 0.14, 0.05, sx * (W / 2 - 0.3), BED_TOP - 0.1, BED_REAR - 0.3);
  sb.add(box, M.chrome, 0.5, 0.12, 0.03, 0, BED_TOP - 0.1, BED_REAR - 0.3);
  sb.flush(slide);
  v.group.add(pivot);
  // fest am Rahmen: Werkzeugkästen, Bedienpult, Stützbock unter der Fläche, Spritzschutz
  const fixed = new THREE.Group();
  for (const sx of [-1, 1]) {
    fb.add(box, M.orange, 0.5, 0.5, 1.3, sx * (W / 2 - 0.25), 0.78, 0.4);
    fb.add(box, M.chrome, 0.52, 0.04, 1.32, sx * (W / 2 - 0.25), 1.04, 0.4);
  }
  fb.add(box, M.dark, 0.3, 0.55, 0.2, W / 2 + 0.05, 1.2, CONTROL_Z); // Bedienpult mit Hebeln
  for (const [i, c] of [0xd02020, 0x20a040, 0xe0b400].entries()) fb.add(box, lamp(c), 0.06, 0.06, 0.06, W / 2 + 0.12, 1.34, CONTROL_Z - 0.06 + i * 0.06);
  fb.add(box, M.dark, W * 0.8, 0.12, 0.6, 0, 1.02, BED_PIVOT.z - 0.1); // Drehlager
  fb.flush(fixed);
  v.group.add(fixed);
  beds.set(v, { pivot, slide });
}
