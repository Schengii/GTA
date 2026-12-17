import * as THREE from 'three';

/** Länge und Breite des Lichtkegels vor dem Kopfwagen (m). */
export const BEAM_LEN = 46, BEAM_NEAR = 1.1, BEAM_FAR = 5;
/** Ab dieser Nachtstärke brennen die Frontscheinwerfer. */
export const BEAM_ON = 0.35;

let geo: THREE.BufferGeometry | null = null;
let mat: THREE.MeshBasicMaterial | null = null;

/** Flacher Keil, vorn hell, hinten schwarz (additiv gemischt, also unsichtbar). Geteilt von allen Zügen. */
function beamGeometry() {
  if (geo) return geo;
  const pos: number[] = [], col: number[] = [];
  const quad = (z0: number, z1: number, w0: number, w1: number, c0: number, c1: number) => {
    for (const [x, z, c] of [[-w0, z0, c0], [w0, z0, c0], [w1, z1, c1], [-w0, z0, c0], [w1, z1, c1], [-w1, z1, c1]] as const) { pos.push(x, 0, z); col.push(c, c * 0.95, c * 0.7); }
  };
  const N = 6;
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N;
    quad(a * BEAM_LEN, b * BEAM_LEN, BEAM_NEAR + (BEAM_FAR - BEAM_NEAR) * a, BEAM_NEAR + (BEAM_FAR - BEAM_NEAR) * b, 0.38 * (1 - a) ** 1.6, 0.38 * (1 - b) ** 1.6);
  }
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Lichtkegel eines Zuges: hängt am Kopfwagen und wechselt beim Richtungswechsel den Wagen. */
export class HeadBeam {
  readonly mesh: THREE.Mesh;
  constructor() {
    mat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(beamGeometry(), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
  }
  /** `lead`: Kopfwagen; `front`: +1 = Nase bei lokal +z, -1 = bei lokal -z; `night` 0 bis 1. */
  update(lead: THREE.Object3D, len: number, front: 1 | -1, night: number) {
    const on = night > BEAM_ON;
    this.mesh.visible = on;
    if (!on) return;
    if (this.mesh.parent !== lead) lead.add(this.mesh);
    this.mesh.position.set(0, 0.15, front * (len / 2 + 0.3));
    this.mesh.rotation.set(0.03 * front, front > 0 ? 0 : Math.PI, 0);
  }
  dispose() { this.mesh.removeFromParent(); }
}
