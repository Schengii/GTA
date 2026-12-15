import * as THREE from 'three';

export type Owner = 'player' | 'enemy';

export interface Bullet {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  damage: number;
  owner: Owner;
  /** Standort des Schützen (Beamte): er trifft sich nicht selbst, seine Kollegen schon. */
  from?: { x: number; z: number };
  /** Rakete: explodiert beim Aufprall (Wand, Boden, Fahrzeug, Flieger). */
  rocket?: boolean;
}

/** Strahltest für ein Geschoss: von (o) in Richtung (d, normiert) über die Länge len; liefert Treffer mit Abstand t. */
export type Trace<H extends { t: number }> = (b: Bullet, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number) => H | null;

const geo = new THREE.BoxGeometry(0.06, 0.06, 1.4);
const mats: Record<Owner, THREE.MeshBasicMaterial> = {
  player: new THREE.MeshBasicMaterial({ color: 0xfff1a8, fog: false }),
  enemy: new THREE.MeshBasicMaterial({ color: 0xff8a4a, fog: false }),
};

/**
 * Projektile mit endlicher Geschwindigkeit. Jeder Schritt prüft die zurückgelegte Strecke
 * gegen die Welt (kein Durchfliegen von Wänden bei hohem Tempo).
 */
export class Bullets {
  readonly active: Bullet[] = [];
  private meshes = new Map<Bullet, THREE.Mesh>();
  private free: THREE.Mesh[] = [];

  constructor(private scene: THREE.Scene, private maxCount = 64) {}

  get count() { return this.active.length; }

  fire(x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, damage: number, owner: Owner, life = 1.2) {
    if (this.active.length >= this.maxCount) this.kill(this.active[0]); // ältestes ersetzen
    const len = Math.hypot(dx, dy, dz) || 1;
    const b: Bullet = { x, y, z, vx: (dx / len) * speed, vy: (dy / len) * speed, vz: (dz / len) * speed, life, damage, owner };
    let m = this.free.pop();
    if (!m) { m = new THREE.Mesh(geo); this.scene.add(m); }
    m.material = mats[owner];
    m.visible = true;
    this.meshes.set(b, m);
    this.active.push(b);
    this.place(b, m);
    return b;
  }

  private place(b: Bullet, m: THREE.Mesh) {
    m.position.set(b.x, b.y, b.z);
    m.lookAt(b.x + b.vx, b.y + b.vy, b.z + b.vz);
  }

  private kill(b: Bullet) {
    const m = this.meshes.get(b);
    if (m) { m.visible = false; this.free.push(m); this.meshes.delete(b); }
    const i = this.active.indexOf(b);
    if (i >= 0) this.active.splice(i, 1);
  }

  /** `onHit` bekommt Geschoss, Treffer und Auftreffpunkt. */
  update<H extends { t: number }>(dt: number, trace: Trace<H>, onHit: (b: Bullet, h: H, px: number, py: number, pz: number) => void) {
    for (const b of [...this.active]) {
      b.life -= dt;
      const speed = Math.hypot(b.vx, b.vy, b.vz);
      const len = speed * dt;
      const dx = b.vx / speed, dy = b.vy / speed, dz = b.vz / speed;
      const h = trace(b, b.x, b.y, b.z, dx, dy, dz, len);
      if (h) {
        onHit(b, h, b.x + dx * h.t, b.y + dy * h.t, b.z + dz * h.t);
        this.kill(b);
        continue;
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.life <= 0 || b.y < -400) { this.kill(b); continue; }
      const m = this.meshes.get(b);
      if (m) this.place(b, m);
    }
  }

  clear() { for (const b of [...this.active]) this.kill(b); }
}
