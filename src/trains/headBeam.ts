import * as THREE from 'three';

/** Länge und Breite des Lichtkegels vor dem Kopfwagen (m). */
export const BEAM_LEN = 46, BEAM_NEAR = 1.1, BEAM_FAR = 5;
/** Ab dieser Nachtstärke brennen die Frontscheinwerfer. */
export const BEAM_ON = 0.35;

let geo: THREE.BufferGeometry | null = null;
let mat: THREE.MeshBasicMaterial | null = null;

/** Flacher Lichtfleck (additiv gemischt, schwarz = unsichtbar). Geteilt von allen Zügen. */
function beamGeometry() {
  if (geo) return geo;
  const pos: number[] = [], col: number[] = [];
  // Gitter mit weichen Rändern: hell in der Mitte, zum Rand, zum Ende und direkt am Zug auslaufend
  const N = 12, M = 8, light = (a: number, u: number) => 0.34 * (1 - a) ** 1.5 * Math.min(1, a * 7 + 0.25) * Math.cos((u * Math.PI) / 2) ** 1.6;
  const at = (a: number, u: number) => { const w = BEAM_NEAR * 1.5 + (BEAM_FAR - BEAM_NEAR) * a, c = light(a, u); pos.push(u * w, 0, a * BEAM_LEN); col.push(c, c * 0.95, c * 0.72); };
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) {
    const a0 = (i / N) ** 1.5, a1 = ((i + 1) / N) ** 1.5, u0 = (k / M) * 2 - 1, u1 = ((k + 1) / M) * 2 - 1;
    at(a0, u0); at(a0, u1); at(a1, u1); at(a0, u0); at(a1, u1); at(a1, u0);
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
    mat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    this.mesh = new THREE.Mesh(beamGeometry(), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
  }
  /** `lead`: Kopfwagen; `front`: +1 = Nase bei lokal +z, -1 = bei lokal -z; `night` 0 bis 1. */
  update(lead: THREE.Object3D, len: number, front: 1 | -1, night: number) {
    const on = night > BEAM_ON;
    this.mesh.visible = on;
    if (!on) return;
    if (this.mesh.parent !== lead) lead.add(this.mesh);
    this.mesh.position.set(0, 0.05, front * (len / 2 + 0.3));
    this.mesh.rotation.set(0, front > 0 ? 0 : Math.PI, 0);
  }
  dispose() { this.mesh.removeFromParent(); }
}
