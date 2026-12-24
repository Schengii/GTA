import * as THREE from 'three';
import type { Human } from '../npc/human';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import { SEA_LEVEL } from '../world/terrain';
import { FISH, type FishState } from './fishing';

/** Schuppenfarben der Fische in der Reihenfolge von `FISH`. */
const SCALES = [0x8fa3b5, 0x4f7d8c, 0xb8a24a, 0x7f8c84, 0x3d5878, 0x8a5a3c, 0x51617a, 0xe0a526];
const POINTS = 14, CAST = 0.7, SHOW = 2.4;

/** Freie Stelle im Wasser 6 bis 14 m vor dem Punkt (auch die Schnur davor ist frei vom Steg), möglichst in Blickrichtung `h`; `height` = Boden samt Steg. null, wenn dort kein Wasser ist. */
export function castSpot(x: number, z: number, h: number, height: (x: number, z: number) => number): { x: number; z: number } | null {
  for (let k = 0; k < 16; k++) {
    const a = h + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * Math.PI / 8;
    for (const r of [8, 11, 14, 6]) { const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, bx = -Math.sin(a) * 3, bz = -Math.cos(a) * 3; if ([[bx, bz], [bx * 1.5, bz * 1.5], [0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].every(([a, b]) => height(px + a, pz + b) < SEA_LEVEL - 0.2)) return { x: px, z: pz }; }
  }
  return null;
}

/** Rute in der Hand, Schnur, Schwimmer und Fang; nachgeladen, sobald zum ersten Mal ausgeworfen wird. Der Ablauf selbst steht in `fishing.ts`. */
export class FishingGear {
  private rod: THREE.Group | null = null;
  private float: THREE.Mesh; private ring: THREE.Mesh; private line: THREE.Line; private fish: THREE.Mesh | null = null;
  private spot: { x: number; z: number } | null = null;
  private t = 0; private bite = 0; private caught = 0; private shown = false;
  private tip = new THREE.Vector3(); private end = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {
    this.float = new THREE.Mesh(gearGeometry('Schwimmer') ?? new THREE.SphereGeometry(0.05, 8, 6), gearMat);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3));
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xe8edf0, transparent: true, opacity: 0.7 })); this.line.frustumCulled = false;
    this.float.scale.setScalar(1.6);
  }

  /** Rute zu sehen (dann gehört die rechte Hand ihr und nicht der Waffe). */
  get active() { return this.shown; }
  /** Blickrichtung zum Schwimmer. */
  facing(x: number, z: number) { return this.spot ? Math.atan2(this.spot.x - x, this.spot.z - z) : null; }

  cast(x: number, z: number, h: number, height: (x: number, z: number) => number) { this.spot = castSpot(x, z, h, height); this.t = 0; this.caught = 0; }
  /** Art `i` hängt für einen Moment an der Schnur. */
  land(i: number) {
    const g = gearGeometry('Fisch', SCALES[i] ?? 0x8fa3b5);
    if (!g || !FISH[i]) return;
    this.fish = new THREE.Mesh(g, gearMat); this.fish.scale.setScalar(0.8 + i * 0.12); this.caught = SHOW;
    if (this.shown) this.scene.add(this.fish);
  }

  update(dt: number, state: FishState, human: Human, near: boolean) {
    this.caught = Math.max(0, this.caught - dt);
    const on = near && !!this.spot && (state !== 'idle' || this.caught > 0);
    if (on !== this.shown) this.show(on, human);
    if (!on || !this.rod) return;
    this.t += dt; this.bite = state === 'bite' ? this.bite + dt : 0;
    const lift = this.caught > 0 ? 0.35 : 0, jerk = this.bite ? Math.sin(this.bite * 30) * 0.05 + 0.12 : 0, swing = this.t < CAST ? Math.sin((this.t / CAST) * Math.PI) * 0.5 : 0;
    this.rod.rotation.x = -0.78 - lift - swing + jerk;
    human.grip(1, 0);
    human.group.updateMatrixWorld(true);
    this.rod.children[0].localToWorld(this.tip.set(0, -2.6, 0));
    const hang = this.caught > 0, k = Math.min(1, this.t / CAST), s = this.spot!;
    if (hang) this.end.set(this.tip.x, this.tip.y - 0.9 - Math.sin(this.t * 5) * 0.03, this.tip.z);
    else this.end.set(this.tip.x + (s.x - this.tip.x) * k, this.tip.y + (SEA_LEVEL - this.tip.y) * k * k + Math.sin(k * Math.PI) * 1.2, this.tip.z + (s.z - this.tip.z) * k);
    if (k >= 1 && !hang) this.end.y = SEA_LEVEL + Math.sin(this.t * 2.1) * 0.02 - (this.bite ? 0.12 + Math.sin(this.bite * 18) * 0.08 : 0);
    this.float.visible = !hang; this.float.position.copy(this.end); this.float.rotation.z = Math.sin(this.t * 1.7) * 0.12;
    if (this.fish) { this.fish.position.copy(this.end); this.fish.rotation.set(Math.sin(this.t * 14) * 0.18, human.group.rotation.y + Math.PI / 2, Math.sin(this.t * 11) * 0.12); }
    const p = this.line.geometry.getAttribute('position') as THREE.BufferAttribute, sag = hang ? 0 : this.bite ? 0.03 : 0.45 * k;
    for (let i = 0; i < POINTS; i++) { const u = i / (POINTS - 1); p.setXYZ(i, this.tip.x + (this.end.x - this.tip.x) * u, this.tip.y + (this.end.y + 0.1 - this.tip.y) * u - sag * 4 * u * (1 - u), this.tip.z + (this.end.z - this.tip.z) * u); }
    p.needsUpdate = true;
    const w = (this.t * (this.bite ? 1.6 : 0.45)) % 1; // Kreise auf dem Wasser
    this.ring.visible = k >= 1 && !hang; this.ring.position.set(s.x, SEA_LEVEL + 0.03, s.z); this.ring.scale.setScalar(0.1 + w * (this.bite ? 1.3 : 0.6)); (this.ring.material as THREE.MeshBasicMaterial).opacity = (1 - w) * (this.bite ? 0.7 : 0.35);
  }

  private show(on: boolean, human: Human) {
    this.shown = on;
    if (on) {
      if (!this.rod) {
        const g = gearGeometry('Angelrute'); if (!g) { this.shown = false; return; }
        const m = new THREE.Mesh(g, gearMat); m.rotation.y = Math.PI; m.castShadow = true; // Rolle nach unten
        this.rod = new THREE.Group(); this.rod.add(m);
      }
      human.hold(this.rod);
      this.scene.add(this.float, this.ring, this.line);
    } else {
      human.hold(null); human.grip(0);
      this.scene.remove(this.float, this.ring, this.line); this.spot = null;
    }
    if (this.fish) { if (on) this.scene.add(this.fish); else { this.scene.remove(this.fish); this.fish = null; } }
  }
}
