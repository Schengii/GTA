import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';

/** Schwenkwinkel (rad) und Dauer (s) der Hecktüren. */
const SWING = 1.95, TIME = 0.7;

/** Hecktüren eines Kastenwagens: zwei Flügel an den Heckecken schwenken auf, dahinter der dunkle Laderaum. `want` hält sie offen, danach fallen sie zu. */
export class RearDoors {
  private readonly leaves: THREE.Group[] = [];
  private readonly hole: THREE.Mesh;
  private readonly parts: THREE.Mesh[] = [];
  private k = 0;
  private hold = 0;
  constructor(private v: Vehicle, w = 0.8, y0 = 0.6, y1 = 1.95) {
    const z = -v.spec.length / 2 - 0.03, h = y1 - y0;
    const mesh = (ww: number, hh: number, d: number, color: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, d), new THREE.MeshLambertMaterial({ color })); this.parts.push(m); return m; };
    this.hole = mesh(w * 2, h, 0.02, 0x0b0c0e);
    this.hole.position.set(0, (y0 + y1) / 2, z); this.hole.visible = false;
    for (const s of [-1, 1]) {
      const g = new THREE.Group(), leaf = mesh(w - 0.01, h, 0.05, v.spec.color), pane = mesh(w * 0.62, h * 0.3, 0.056, 0x1c2730), grip = mesh(0.03, 0.2, 0.09, 0x202326);
      leaf.position.x = -s * w / 2; pane.position.set(-s * w / 2, h * 0.27, 0); grip.position.set(-s * (w - 0.08), -h * 0.08, 0);
      g.add(leaf, pane, grip); g.position.set(s * w, (y0 + y1) / 2, z - 0.03); g.visible = false;
      this.leaves.push(g); v.group.add(g);
    }
    v.group.add(this.hole);
  }
  /** Diesen Augenblick offen halten. */
  want() { this.hold = 1.2; }
  get open() { return this.k > 0.7; }
  update(dt: number) {
    this.hold -= dt;
    this.k = Math.max(0, Math.min(1, this.k + ((this.hold > 0 ? 1 : -1) * dt) / TIME));
    const e = this.k * this.k * (3 - 2 * this.k);
    this.hole.visible = this.k > 0;
    this.leaves.forEach((g, i) => { g.visible = this.k > 0; g.rotation.y = (i ? -1 : 1) * e * SWING; });
  }
  dispose() {
    this.v.group.remove(this.hole, ...this.leaves);
    for (const m of this.parts) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}
