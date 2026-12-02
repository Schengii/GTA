import * as THREE from 'three';

/** Trümmerstück eines zerschlagenen Straßenmöbels: fliegt, dreht sich, prallt auf, verschwindet. */
export interface Piece { mesh: THREE.Mesh; vx: number; vy: number; vz: number; sx: number; sz: number; t: number; floor: number }

export const DEBRIS_LIFE = 2.2, PIECES_PER_PROP = 4;
/** Umgeknickter Mast (Laterne, Ampel): kippt in TOPPLE_TIME Sekunden um, bleibt liegen und verschwindet nach POLE_LIFE. */
export const TOPPLE_TIME = 0.8, POLE_LIFE = 8;
export interface FallingPole { pivot: THREE.Group; t: number; dx: number; dz: number; bounced: boolean }
const GRAVITY = 16;
const dx0 = (p: FallingPole) => p.dx, dz0 = (p: FallingPole) => p.dz;
const box = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map<number, THREE.MeshLambertMaterial>();
const matOf = (c: number) => { let m = mats.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); mats.set(c, m); } return m; };

/** Kleine Zerstörungsanimation: ein angefahrener Hydrant, Mülleimer oder Briefkasten zerfällt in Stücke, die wegfliegen. */
export class DebrisField {
  readonly pieces: Piece[] = [];
  readonly poles: FallingPole[] = [];
  constructor(private scene: THREE.Scene) {}

  /** Wirft Trümmer an (x, z) weg von der Stoßquelle (fx, fz); `speed` ist das Tempo des Fahrzeugs. */
  burst(x: number, z: number, h: number, color: number, fx: number, fz: number, speed: number, floor = 0.3, rnd: () => number = Math.random) {
    const away = Math.atan2(x - fx, z - fz);
    for (let i = 0; i < PIECES_PER_PROP; i++) {
      const s = 0.12 + rnd() * 0.18;
      const mesh = new THREE.Mesh(box, matOf(color));
      mesh.scale.set(s * 1.6, s, s * 1.6);
      mesh.position.set(x, floor + h * (0.2 + rnd() * 0.7), z);
      const a = away + (rnd() - 0.5) * 1.4, v = Math.min(14, 3 + speed * 0.5) * (0.6 + rnd() * 0.6);
      this.scene.add(mesh);
      this.pieces.push({ mesh, vx: Math.sin(a) * v, vy: 3 + rnd() * 4, vz: Math.cos(a) * v, sx: (rnd() - 0.5) * 12, sz: (rnd() - 0.5) * 12, t: 0, floor });
    }
  }

  /** Mast knickt vom Aufprall (fx, fz) weg um: Fuß bleibt stehen, der Mast kippt in Fallrichtung auf den Boden. */
  topple(x: number, z: number, h: number, color: number, fx: number, fz: number, floor = 0.3, withHead = true) {
    const len = Math.hypot(x - fx, z - fz) || 1, dx = (x - fx) / len, dz = (z - fz) / len;
    const pivot = new THREE.Group();
    pivot.position.set(x, floor, z);
    const m = new THREE.Mesh(box, matOf(color));
    m.scale.set(0.2, h, 0.2); m.position.y = h / 2;
    pivot.add(m);
    if (withHead) { const head = new THREE.Mesh(box, matOf(0xf0e6b0)); head.scale.set(0.5, 0.2, 0.5); head.position.y = h; pivot.add(head); }
    this.scene.add(pivot);
    this.poles.push({ pivot, t: 0, dx, dz, bounced: false });
  }

  update(dt: number) {
    for (let i = this.poles.length - 1; i >= 0; i--) {
      const p = this.poles[i];
      p.t += dt;
      const k = Math.min(1, p.t / TOPPLE_TIME), a = (Math.PI / 2) * k * k; // beschleunigt wie ein fallender Mast
      // Drehung um die Achse quer zur Fallrichtung (Kippen in Richtung dx/dz)
      p.pivot.rotation.set(0, 0, 0);
      p.pivot.rotateOnWorldAxis(new THREE.Vector3(dz0(p), 0, -dx0(p)), a);
      if (k >= 1 && !p.bounced) { p.bounced = true; p.pivot.position.y += 0.05; }
      if (p.t > POLE_LIFE) { this.scene.remove(p.pivot); this.poles.splice(i, 1); }
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i], m = p.mesh;
      p.t += dt;
      p.vy -= GRAVITY * dt;
      m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
      m.rotation.x += p.sx * dt; m.rotation.z += p.sz * dt;
      if (m.position.y < p.floor + m.scale.y / 2) { m.position.y = p.floor + m.scale.y / 2; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.6; p.vz *= 0.6; p.sx *= 0.5; p.sz *= 0.5; }
      if (p.t > DEBRIS_LIFE) { this.scene.remove(m); this.pieces.splice(i, 1); }
    }
  }

  clear() { for (const p of this.pieces) this.scene.remove(p.mesh); this.pieces.length = 0; for (const p of this.poles) this.scene.remove(p.pivot); this.poles.length = 0; }
}
