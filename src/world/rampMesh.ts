import * as THREE from 'three';
import { RAMP_H, RAMP_HALF_W, RAMP_LEN, type Ramp } from './ramps';

const SKIRT = 1.2; // reicht unter die Geländeoberfläche, damit kleine Unebenheiten keine Lücke zeigen
const TOP = new THREE.Color(0x4d5157), STRIPE = new THREE.Color(0xe0a81c), SIDE = new THREE.Color(0xc98e17);

/**
 * Keil einer Rampe in lokalen Koordinaten: x quer, z entlang (Absprung bei +z), y ab dem Fuß. Oben Asphalt mit gelben
 * Querstreifen am Absprung, Seiten und Stirn gelb. Nicht indiziert, damit jede Fläche eigene Farben und Normalen hat.
 */
export function rampGeometry(): THREE.BufferGeometry {
  const W = RAMP_HALF_W, L = RAMP_LEN / 2, H = RAMP_H, pos: number[] = [], col: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) => {
    for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); col.push(color.r, color.g, color.b); }
  };
  // Fahrfläche in Abschnitten: der letzte Abschnitt vor der Kante gestreift
  const N = 7;
  for (let k = 0; k < N; k++) {
    const z0 = -L + (2 * L * k) / N, z1 = -L + (2 * L * (k + 1)) / N, y0 = (H * k) / N, y1 = (H * (k + 1)) / N;
    quad([-W, y0, z0], [-W, y1, z1], [W, y1, z1], [W, y0, z0], k === N - 1 || k === N - 3 ? STRIPE : TOP);
  }
  quad([-W, H, L], [-W, -SKIRT, L], [W, -SKIRT, L], [W, H, L], SIDE); // Stirn am Absprung
  quad([W, 0, -L], [W, -SKIRT, -L], [-W, -SKIRT, -L], [-W, 0, -L], SIDE); // Fuß
  quad([W, 0, -L], [W, H, L], [W, -SKIRT, L], [W, -SKIRT, -L], SIDE); // Seite rechts (Dreieck + Schürze)
  quad([-W, 0, -L], [-W, -SKIRT, -L], [-W, -SKIRT, L], [-W, H, L], SIDE); // Seite links
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Alle Rampen als ein InstancedMesh (ein Zeichenaufruf). */
export function buildRampMesh(list: readonly Ramp[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(rampGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  list.forEach((r, i) => {
    q.setFromAxisAngle(up, r.heading);
    m.compose(new THREE.Vector3(r.x, r.base, r.z), q, one);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.name = 'stunt-ramps';
  return mesh;
}
