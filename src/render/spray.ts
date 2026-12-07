import * as THREE from 'three';

/**
 * Gischt hinter fahrenden Autos auf nasser Straße: kleine helle Wölkchen hinter den Hinterrädern, ein InstancedMesh
 * (ein Zeichenaufruf). Die Entscheidung, wo und wie viel gesprüht wird, ist rein (`sprayEmitters`) und ohne Renderer testbar.
 */

/** Was die Gischt von einem Fahrzeug braucht (Ausschnitt von `Vehicle`). */
export interface SprayCar {
  x: number; z: number; heading: number; speed: number;
  wrecked: boolean; airborne: boolean;
  spec: { length: number; width: number; kind?: string };
}

/** Ab dieser Nässe (0..1) sprühen Reifen. */
export const SPRAY_WET = 0.25;
/** Ab diesem Tempo (m/s) entsteht Gischt, voll ab `SPRAY_FULL`. */
export const SPRAY_MIN_SPEED = 6;
export const SPRAY_FULL = 22;
/** Nur Fahrzeuge in diesem Umkreis der Kamera (m). */
export const SPRAY_REACH = 70;
/** Größe des Partikelvorrats. */
export const SPRAY_MAX = 220;

export interface SprayEmitter { x: number; z: number; heading: number; speed: number; rate: number }

/** Hinterräder, die gerade Gischt werfen, mit Partikeln je Sekunde. */
export function sprayEmitters(cars: readonly SprayCar[], wet: number, cx: number, cz: number): SprayEmitter[] {
  const out: SprayEmitter[] = [];
  if (wet < SPRAY_WET) return out;
  const w = Math.min(1, (wet - SPRAY_WET) / (1 - SPRAY_WET) * 1.4);
  for (const c of cars) {
    const sp = Math.abs(c.speed);
    if (sp < SPRAY_MIN_SPEED || c.wrecked || c.airborne || c.spec.kind === 'boat') continue;
    if (Math.abs(c.x - cx) > SPRAY_REACH || Math.abs(c.z - cz) > SPRAY_REACH) continue;
    const k = Math.min(1, (sp - SPRAY_MIN_SPEED) / (SPRAY_FULL - SPRAY_MIN_SPEED));
    const rate = (14 + 50 * k) * w;
    const s = Math.sin(c.heading), co = Math.cos(c.heading), back = -c.spec.length / 2 + 0.5;
    const wheels = c.spec.kind === 'bike' ? [0] : [-1, 1];
    for (const side of wheels) {
      const off = side * (c.spec.width / 2 - 0.25);
      // Fahrtrichtung bei heading 0 ist +z; quer ist +x
      out.push({ x: c.x + s * back + co * off, z: c.z + co * back - s * off, heading: c.heading, speed: sp * Math.sign(c.speed || 1), rate });
    }
  }
  return out;
}

interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number }

export function createSpray(scene: THREE.Scene) {
  const geo = new THREE.IcosahedronGeometry(0.5, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xd4dbe2, transparent: true, opacity: 0.13, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, SPRAY_MAX);
  mesh.count = 0;
  mesh.frustumCulled = false; // Wölkchen nur im Umkreis der Kamera
  mesh.renderOrder = 2;
  scene.add(mesh);
  const drops: Drop[] = [];
  const acc = new Map<number, number>(); // Restbruchteile je Rad, damit niedrige Raten nicht zu null abrunden
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  return {
    mesh,
    get alive() { return drops.length; },
    update(dt: number, cars: readonly SprayCar[], wet: number, groundY: (x: number, z: number) => number, cx: number, cz: number) {
      const em = sprayEmitters(cars, wet, cx, cz);
      em.forEach((e, i) => {
        const n = (acc.get(i) ?? 0) + e.rate * dt;
        let whole = Math.floor(n);
        acc.set(i, n - whole);
        const s = Math.sin(e.heading), c = Math.cos(e.heading), y = groundY(e.x, e.z) + 0.25;
        while (whole-- > 0 && drops.length < SPRAY_MAX) {
          const r = () => Math.random() - 0.5;
          const carry = e.speed * (0.62 + Math.random() * 0.22); // mitgerissen, langsamer als der Wagen
          drops.push({ x: e.x + r() * 0.3, y, z: e.z + r() * 0.3, vx: s * carry + r() * 1.4, vy: 0.8 + Math.random() * 1.2, vz: c * carry + r() * 1.4, life: 0, max: 0.3 + Math.random() * 0.3, size: 0.16 + Math.random() * 0.14 });
        }
      });
      if (em.length === 0) acc.clear();
      let n = 0;
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life += dt;
        if (d.life >= d.max) { drops[i] = drops[drops.length - 1]; drops.pop(); continue; }
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.vx *= 1 - 2.5 * dt; d.vz *= 1 - 2.5 * dt; d.vy -= 3 * dt;
        const t = d.life / d.max, size = d.size * (1 + 1.8 * t) * (1 - t * t); // wächst, verschwindet am Ende
        m.compose(p.set(d.x, d.y, d.z), q, sc.setScalar(size));
        mesh.setMatrixAt(n++, m);
      }
      mesh.count = n;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
