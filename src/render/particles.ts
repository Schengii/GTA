import * as THREE from 'three';

interface P { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; vx: number; vy: number; vz: number; life: number; max: number; grow: number; size: number }

/**
 * Partikel als Scheiben, die immer zur Kamera zeigen. `userData.soft` = 1 zeichnet eine runde, am Rand auslaufende Wolke mit
 * unregelmäßigem Umriss, 0 ein hartes Quadrat. Nur Shader, keine Textur.
 */
function billboard(mat: THREE.MeshBasicMaterial) {
  const soft = { value: 1 };
  mat.userData.soft = soft;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSoft = soft;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPuff;')
      .replace('#include <project_vertex>', `vPuff = position.xy * 2.0;
        float puffScale = length(modelMatrix[0].xyz);
        vec4 mvPosition = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
        mvPosition.xy += position.xy * puffScale * 1.35;
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPuff;\nuniform float uSoft;')
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
        float puffR = length(vPuff) * (1.0 + 0.12 * sin(atan(vPuff.y, vPuff.x) * 5.0) + 0.08 * sin(atan(vPuff.y, vPuff.x) * 3.0 + 1.7));
        diffuseColor.a *= mix(step(max(abs(vPuff.x), abs(vPuff.y)), 0.75), 1.0 - smoothstep(0.35, 1.0, puffR), uSoft);`);
  };
  mat.customProgramCacheKey = () => 'gta-puff';
}

/** Einfacher Partikelpool: Qualm, Funken, Mündungsfeuer. */
export class Particles {
  private pool: P[] = [];
  private next = 0;
  private geo = new THREE.PlaneGeometry(1, 1);

  constructor(scene: THREE.Scene, count = 260) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      billboard(mat);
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
    (p.mat.userData.soft as { value: number }).value = grow !== 0 ? 1 : 0; // wachsende Wolken weich, Funken und Trümmer kantig
    p.mesh.scale.setScalar(size);
    p.mesh.visible = true;
  }

  smoke(x: number, z: number, y = 0.3, color = 0xd8d8d8) {
    const r = () => Math.random() - 0.5;
    this.emit(x, y, z, r() * 1.2, 0.8 + Math.random() * 0.6, r() * 1.2, color, 0.5, 1.1, 1.8, 0.45);
  }

  /** Eine dichte, weiße Wolke der Rauchgranate (groß, langsam wachsend, lange sichtbar). */
  smokeScreen(x: number, z: number, y = 0.8) {
    const r = () => Math.random() - 0.5;
    this.emit(x, y, z, r() * 0.8, 0.5 + Math.random() * 0.5, r() * 0.8, 0xf0f0ec, 3.4, 5.5, 1.6, 0.8);
  }

  sparks(x: number, y: number, z: number, n = 6) {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.emit(x, y, z, r() * 8, 2 + Math.random() * 4, r() * 8, 0xffc247, 0.1, 0.4, 0, 1);
  }

  flash(x: number, y: number, z: number) {
    this.emit(x, y, z, 0, 0, 0, 0xfff1a8, 0.45, 0.06, 0.01, 1);
  }

  /** Feuerball einer Explosion: heller Kern, orange Hülle, dann aufsteigender dunkler Qualm. */
  fireball(x: number, y: number, z: number, scale = 1) {
    const r = () => Math.random() - 0.5;
    this.emit(x, y + 0.6, z, 0, 0.5, 0, 0xffffe0, 2.6 * scale, 0.22, 9 * scale, 1); // Blitz
    for (let i = 0; i < 9; i++) this.emit(x + r() * 1.2, y + 0.6, z + r() * 1.2, r() * 7 * scale, 1.5 + Math.random() * 4.5, r() * 7 * scale, i % 3 === 0 ? 0xffd24a : 0xff7a1a, (1.0 + Math.random() * 0.8) * scale, 0.55 + Math.random() * 0.35, 3.2 * scale, 0.95);
    for (let i = 0; i < 6; i++) this.emit(x + r() * 1.5, y + 1.2, z + r() * 1.5, r() * 3, 3 + Math.random() * 2.5, r() * 3, 0x2a2420, (1.2 + Math.random()) * scale, 2.4 + Math.random(), 2.6 * scale, 0.7);
  }

  /** Trümmerteile (Karosserie, dunkles Blech), fliegen weit und fallen. */
  debris(x: number, y: number, z: number, color: number, n = 8) {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.emit(x, y + 0.8, z, r() * 12, 4 + Math.random() * 6, r() * 12, i % 3 === 0 ? 0x1a1a1a : color, 0.18 + Math.random() * 0.22, 0.9 + Math.random() * 0.5, 0, 1);
  }

  /** Flammen und schwarzer Rauch eines brennenden Wracks; intensity 0..1 (sinkt beim Löschen). */
  flames(x: number, y: number, z: number, intensity: number) {
    if (intensity <= 0) return;
    const r = () => Math.random() - 0.5;
    if (Math.random() < 0.4 + 0.6 * intensity) this.emit(x + r() * 1.6, y, z + r() * 1.6, r() * 0.8, 1.6 + Math.random() * 1.8 * intensity, r() * 0.8, Math.random() < 0.4 ? 0xffd24a : 0xff6a1a, (0.35 + 0.5 * intensity) * (0.7 + Math.random() * 0.6), 0.45 + 0.3 * intensity, -0.35, 0.95);
    if (Math.random() < 0.5 * intensity + 0.1) this.emit(x + r(), y + 0.8, z + r(), r() * 0.8, 2.2 + 1.2 * intensity, r() * 0.8, 0x1c1a18, 0.7 + 0.4 * intensity, 2.0 + 1.0 * intensity, 1.8, 0.6);
  }

  /** Dampfwolke beim Löschen. */
  steam(x: number, y: number, z: number) {
    const r = () => Math.random() - 0.5;
    this.emit(x + r() * 2, y, z + r() * 2, r() * 1.2, 1.2 + Math.random(), r() * 1.2, 0xf0f4f6, 0.9, 1.8, 2.4, 0.55);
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
