import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Human } from './human';
import type { Ped } from './pedestrians';

/**
 * Regenschirme der Passanten (nachgeladen): ein InstancedMesh für alle, der Schirm hängt an der rechten Hand und
 * öffnet sich beim Aufspannen. Wer telefoniert, sitzt, flieht oder hilft, hat die Hand nicht frei.
 */
export const UMBRELLA_RAIN = 0.25, UMBRELLA_MAX = 40;
const REACH = 70, COLORS = [0x1c1e24, 0x1c1e24, 0x24364f, 0x7d2428, 0x2f5a44, 0xc9a23a, 0x8a8f98, 0x5a3a66];

/** Feste Eigenart je Passant aus seinem Gehtempo (kein Zufallswurf). */
const trait = (p: Ped, k: number) => { const v = p.speed * k; return v - Math.floor(v); };
export const ownsUmbrella = (p: Ped) => trait(p, 377.1) < 0.6;

/** Hält der Passant gerade einen Schirm? */
export function wantsUmbrella(p: Ped, rain: number): boolean {
  return rain > UMBRELLA_RAIN && ownsUmbrella(p) && p.hp > 0 && p.state === 'walk' && p.panic <= 0 && !p.angry && !p.help && !p.flee && !p.dodge && !p.taken
    && p.freezeT === undefined && !p.walkPhone && p.activity !== 'phone' && p.activity !== 'sit' && p.rising === undefined;
}

/** Schirm: Griff im Ursprung, Dach oben; Dachfarbe kommt je Instanz, Stock und Griff sind dunkle Vertexfarben. */
export function umbrellaGeometry(): THREE.BufferGeometry {
  const tint = (g: THREE.BufferGeometry, c: number) => {
    const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv');
    n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).fill(c), 3));
    return n;
  };
  const dome = (r: number, y: number) => { // acht Bahnen, zwischen den Speichen hochgezogen
    const g = new THREE.SphereGeometry(r, 16, 3, 0, Math.PI * 2, 0, Math.PI * 0.36).translate(0, y - r, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = Math.hypot(p.getX(i), p.getZ(i)) / r, dip = Math.abs(Math.sin(a * 4)) * q * q; p.setXYZ(i, p.getX(i) * (1 - 0.05 * dip), p.getY(i) + 0.035 * dip, p.getZ(i) * (1 - 0.05 * dip)); }
    g.computeVertexNormals();
    return g;
  };
  const top = 0.86, outer = dome(0.6, top), inner = dome(0.597, top - 0.004);
  const ix = inner.index!.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; } // Innenseite
  inner.computeVertexNormals();
  return mergeGeometries([tint(outer, 1), tint(inner, 0.6), tint(new THREE.CylinderGeometry(0.007, 0.007, 0.95, 5).translate(0, 0.42, 0), 0.12), tint(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6).translate(0, -0.04, 0), 0.05)])!;
}

export class Umbrellas {
  mesh: THREE.InstancedMesh | null = null;
  private open = new WeakMap<Ped, number>();
  private hands = new WeakMap<Human, THREE.Object3D>();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private pos = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(); private c = new THREE.Color();
  private busy = false;

  constructor(private scene: THREE.Scene) {}

  private make() {
    const mesh = new THREE.InstancedMesh(umbrellaGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), UMBRELLA_MAX);
    mesh.castShadow = true; mesh.count = 0;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), REACH + 5);
    this.scene.add(mesh);
    return mesh;
  }

  update(dt: number, peds: readonly Ped[], rain: number, px: number, pz: number) {
    if (rain <= UMBRELLA_RAIN && !this.busy) { if (this.mesh) this.mesh.visible = false; return; }
    const mesh = (this.mesh ??= this.make());
    let n = 0;
    this.busy = false;
    for (const p of peds) {
      const want = wantsUmbrella(p, rain), now = this.open.get(p) ?? (want ? 1 : 0); // neu aufgetauchte Passanten haben ihn schon auf
      const k = want ? Math.min(1, now + dt * 1.6) : Math.max(0, now - dt * 4);
      this.open.set(p, k);
      if (k > 0 || now > 0) { p.human.umbrella(Math.min(1, k * 2)); this.busy = true; }
      if (k <= 0 || n >= UMBRELLA_MAX || Math.hypot(p.x - px, p.z - pz) > REACH) continue;
      let hand = this.hands.get(p.human);
      if (!hand) { hand = p.human.group.getObjectByName('hand')!; this.hands.set(p.human, hand); }
      hand.updateWorldMatrix(true, false);
      this.pos.setFromMatrixPosition(hand.matrixWorld);
      const wide = 0.12 + 0.88 * k; // zusammengefaltet schmal
      this.e.set(-0.2, p.human.group.rotation.y, -0.2, 'YXZ'); // nach hinten und innen über den Kopf geneigt
      mesh.setMatrixAt(n, this.m.compose(this.pos, this.q.setFromEuler(this.e), this.s.set(wide, 1, wide)));
      mesh.setColorAt(n++, this.c.setHex(COLORS[Math.floor(trait(p, 911.7) * COLORS.length)]));
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.boundingSphere!.center.set(px, 0, pz);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
