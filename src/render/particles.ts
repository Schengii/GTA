import * as THREE from 'three';

interface P { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; vx: number; vy: number; vz: number; life: number; max: number; grow: number; size: number }

/** Einfacher Partikelpool: Qualm, Funken, Mündungsfeuer. */
export class Particles {
  private pool: P[] = [];
  private next = 0;
  private geo = new THREE.BoxGeometry(1, 1, 1);

  constructor(scene: THREE.Scene, count = 80) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, max: 1, grow: 0, size: 1 });
    }
  }

  get alive() { return this.pool.filter((p) => p.life > 0).length; }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, size: number, life: number, grow = 0, opacity = 0.6) {
    const p = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    p.mesh.position.set(x, y, z);
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.max = life; p.grow = grow; p.size = size;
    p.mat.color.setHex(color);
    p.mat.userData.base = opacity;
    p.mesh.scale.setScalar(size);
    p.mesh.visible = true;
  }

  smoke(x: number, z: number, y = 0.3, color = 0xd8d8d8) {
    const r = () => Math.random() - 0.5;
    this.emit(x, y, z, r() * 1.2, 0.8 + Math.random() * 0.6, r() * 1.2, color, 0.5, 1.1, 1.8, 0.45);
  }

  sparks(x: number, y: number, z: number, n = 6) {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.emit(x, y, z, r() * 8, 2 + Math.random() * 4, r() * 8, 0xffc247, 0.1, 0.4, 0, 1);
  }

  flash(x: number, y: number, z: number) {
    this.emit(x, y, z, 0, 0, 0, 0xfff1a8, 0.35, 0.06, 0, 1);
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.grow === 0) p.vy -= 12 * dt; // Funken fallen, Qualm steigt
      p.size += p.grow * dt;
      p.mesh.scale.setScalar(p.size);
      p.mat.opacity = (p.mat.userData.base as number) * (p.life / p.max);
    }
  }
}
