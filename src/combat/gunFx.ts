/** Spuren der Schüsse (nachgeladen): ausgeworfene Patronenhülsen und Einschusslöcher, je ein Zeichenaufruf. */
import * as THREE from 'three';
import type { RayHit } from '../world/chunkManager';
import type { WeaponId } from './weapons';

export const CASINGS = 40, HOLES = 96;
/** So lange liegt eine Hülse (s), die letzten FADE Sekunden schrumpft sie weg. */
export const CASING_LIFE = 8;
const FADE = 0.6, GRAVITY = 14, BOUNCE = 0.35;
/** Größe [Radius, Länge] und Farbe der Hülse; Waffen ohne Auswurf (Revolver, Raketenwerfer, Granate) fehlen. Etwas größer als echt, sonst sieht man sie nicht. */
const SHELL: Partial<Record<WeaponId, readonly [r: number, len: number, color: number]>> = {
  pistol: [0.009, 0.034, 0xd8aa48], smg: [0.009, 0.034, 0xd8aa48], rifle: [0.01, 0.058, 0xcf9f3e], dmr: [0.011, 0.066, 0xcf9f3e], lmg: [0.011, 0.062, 0xcf9f3e],
  sniper: [0.013, 0.09, 0xcf9f3e], shotgun: [0.015, 0.07, 0xb8322a], autoshot: [0.015, 0.07, 0xb8322a],
};

/** Senkrechte auf die getroffene Seite eines Quaders (Mitte x, z; Breite w, Tiefe d; Oberkante aus y und h). */
export function wallNormal(px: number, py: number, pz: number, b: NonNullable<RayHit['wall']>): [number, number, number] {
  const dx = Math.abs(Math.abs(px - b.x) - b.w / 2), dz = Math.abs(Math.abs(pz - b.z) - b.d / 2), dy = b.y === undefined ? Infinity : Math.abs(py - b.y - b.h);
  if (dy < dx && dy < dz) return [0, 1, 0];
  return dx < dz ? [Math.sign(px - b.x), 0, 0] : [0, 0, Math.sign(pz - b.z)];
}

/** Einschussloch: dunkle Mitte, ausgebrochener heller Rand, außen durchsichtig. */
function holeGeometry() {
  const seg = 9, rings: [number, number, number][] = [[0.024, 0x08, 0.96], [0.036, 0x55, 0.8], [0.075, 0x77, 0]]; // Radius, Helligkeit, Deckkraft
  const pos = [0, 0, 0], col = [0.02, 0.02, 0.02, 1], idx: number[] = [];
  for (const [r, c, a] of rings) for (let i = 0; i < seg; i++) {
    const w = (i / seg) * Math.PI * 2, k = r * (1 + 0.18 * Math.sin(i * 2.6 + r * 90)); // unregelmäßig ausgebrochen
    pos.push(Math.cos(w) * k, Math.sin(w) * k, 0); col.push(c / 255, c / 255, c / 255, a);
  }
  for (let i = 0; i < seg; i++) {
    const n = (i + 1) % seg; idx.push(0, 1 + i, 1 + n);
    for (let k = 0; k < 2; k++) { const a = 1 + k * seg, b = a + seg; idx.push(a + i, b + i, b + n, a + i, b + n, a + n); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

interface Casing { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; spin: number; t: number; rest: boolean; r: number; len: number }

export function createGunFx(scene: THREE.Scene, ground: (x: number, z: number, y: number) => number) {
  const casings = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7), new THREE.MeshLambertMaterial(), CASINGS);
  const holes = new THREE.InstancedMesh(holeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), HOLES);
  const list: (Casing | null)[] = Array.from({ length: CASINGS }, () => null);
  const o = new THREE.Object3D(), color = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0), n = new THREE.Vector3(), front = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
  let nextCasing = 0, nextHole = 0;
  for (const m of [casings, holes]) { m.frustumCulled = false; m.visible = false; for (let i = 0; i < m.count; i++) m.setMatrixAt(i, zero); scene.add(m); }
  for (let i = 0; i < CASINGS; i++) casings.setColorAt(i, color.setHex(0xd8aa48)); // Farbpuffer schon beim Vorbereiten des Shaders da

  const place = (i: number, c: Casing) => {
    const k = Math.min(1, (CASING_LIFE - c.t) / FADE);
    o.position.set(c.x, c.y, c.z); o.rotation.set(c.rx, c.ry, 0); o.scale.set(c.r * k, c.len * k, c.r * k); o.updateMatrix();
    casings.setMatrixAt(i, o.matrix); casings.instanceMatrix.needsUpdate = true;
  };
  return {
    /** Für die Shader-Vorbereitung. */
    meshes: [casings, holes] as const,
    list,
    get holeCount() { return nextHole; },
    /** Hülse nach rechts auswerfen; (fx, fz) Schussrichtung, (x, y, z) Mündung. */
    casing(id: WeaponId, x: number, y: number, z: number, fx: number, fz: number) {
      const s = SHELL[id];
      if (!s) return;
      const i = nextCasing, back = id === 'pistol' ? 0.15 : 0.45, v = 1.5 + Math.random() * 0.9, f = (Math.random() - 0.7) * 0.8;
      nextCasing = (nextCasing + 1) % CASINGS;
      const c = list[i] = { x: x - fx * back - fz * 0.06, y: y + 0.04, z: z - fz * back + fx * 0.06, vx: -fz * v + fx * f, vy: 1.7 + Math.random() * 0.8, vz: fx * v + fz * f, rx: Math.PI / 2, ry: Math.atan2(fx, fz), spin: 12 + Math.random() * 14, t: 0, rest: false, r: s[0], len: s[1] };
      casings.setColorAt(i, color.setHex(s[2])); casings.instanceColor!.needsUpdate = true;
      casings.visible = true; place(i, c);
    },
    /** Einschuss in Wand oder Boden; Pfähle, Laternen und Bäume bekommen kein Loch (rund und schmal). */
    impact(x: number, y: number, z: number, wall: RayHit['wall'] | undefined, floor: boolean, size = 1) {
      if (!wall && !floor) return;
      const [nx, ny, nz] = wall ? wallNormal(x, y, z, wall) : [0, 1, 0];
      if (!wall) { const g = ground(x, z, y + 0.3); if (Math.abs(g - y) > 0.4) return; y = g; }
      const i = nextHole % HOLES;
      nextHole++;
      n.set(nx, ny, nz); o.quaternion.setFromUnitVectors(front, n).premultiply(q.setFromAxisAngle(n, Math.random() * Math.PI * 2));
      o.position.set(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02); o.scale.setScalar(size * (0.85 + Math.random() * 0.4)); o.updateMatrix();
      holes.setMatrixAt(i, o.matrix); holes.instanceMatrix.needsUpdate = true; holes.visible = true;
    },
    update(dt: number) {
      if (!casings.visible) return;
      let any = false;
      for (let i = 0; i < CASINGS; i++) {
        const c = list[i];
        if (!c) continue;
        c.t += dt;
        if (c.t >= CASING_LIFE) { list[i] = null; casings.setMatrixAt(i, zero); casings.instanceMatrix.needsUpdate = true; continue; }
        any = true;
        if (c.rest) { if (c.t > CASING_LIFE - FADE) place(i, c); continue; }
        c.vy -= GRAVITY * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.spin * dt;
        const g = ground(c.x, c.z, c.y + 0.5) + c.r;
        if (c.y <= g) {
          c.y = g;
          if (c.vy > -1.2) { c.rest = true; c.rx = Math.PI / 2; } else { c.vy *= -BOUNCE; c.vx *= 0.5; c.vz *= 0.5; c.spin *= 0.5; }
        }
        place(i, c);
      }
      if (!any) casings.visible = false;
    },
  };
}
export type GunFx = ReturnType<typeof createGunFx>;
