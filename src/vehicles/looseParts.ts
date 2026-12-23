/**
 * Abgefallene Fahrzeugteile (Spiegel, Stoßfänger, Hauben, Türen, Radkappen, Reifen, ganze Räder): fliegen vom Wagen weg,
 * prallen von Boden und Wänden ab und bleiben eine Weile liegen. Räder rollen ein Stück weiter und kippen dann um.
 * Wird erst nach dem Start nachgeladen; `flat` und `heightOf` sind rein und getestet.
 */
import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import type { Lost } from './bodyDamage';
import type { Vehicle } from './vehicle';

/** Höchstzahl der Teile, Liegezeit (s) und Dauer des Ausblendens (Versinken). */
export const MAX_LOOSE = 18, LOOSE_LIFE = 45;
const SINK = 1.2, GRAVITY = 14;
const ROUND = new Set(['wheel', 'tire', 'rim']);

export interface Loose {
  mesh: THREE.Mesh; part: string;
  vx: number; vy: number; vz: number;
  /** Drehgeschwindigkeit (rad/s) um die Weltachsen */
  w: THREE.Vector3;
  half: THREE.Vector3; t: number; resting: boolean;
  /** Rollendes Rad: Richtung, Rollwinkel und Neigung (0 aufrecht … π/2 liegt) */
  roll: { heading: number; spin: number; lean: number; side: number; speed: number } | null;
}
export interface LooseEnv {
  ground: (x: number, z: number, y: number) => number;
  push: (x: number, z: number, r: number, y: number) => { x: number; z: number } | null;
  /** Aufschlag eines Teils (Lautstärke 0 bis 1). */
  clank?: (x: number, z: number, loud: number, round: boolean) => void;
}

const UP = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
/** Halbe Höhe eines gedrehten Quaders über seiner Mitte. */
export function heightOf(o: THREE.Quaternion, half: THREE.Vector3): number {
  const e = m4.makeRotationFromQuaternion(o).elements;
  return Math.abs(e[1]) * half.x + Math.abs(e[5]) * half.y + Math.abs(e[9]) * half.z;
}
/** Dreht `o` um den Anteil `k` so, dass die dünnste Seite nach oben zeigt (Teile legen sich flach hin). */
export function flat(o: THREE.Quaternion, half: THREE.Vector3, k: number) {
  axis.set(0, 0, 0).setComponent(half.x <= half.y && half.x <= half.z ? 0 : half.y <= half.z ? 1 : 2, 1).applyQuaternion(o);
  if (axis.y < 0) axis.negate();
  o.premultiply(q.identity().slerp(new THREE.Quaternion().setFromUnitVectors(axis, UP), k)).normalize();
}

export class LooseParts {
  readonly list: Loose[] = [];
  private mat = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 50, specular: 0x333333 });
  constructor(private scene: THREE.Object3D, private env: LooseEnv) {}

  /** Teil `l` löst sich vom Wagen `v`; `kick` (m/s) kommt zur Fahrt dazu (Explosion). */
  launch(v: Vehicle, l: Lost, kick = 0) {
    const g = v.lostGeometry(l);
    if (!g) return;
    v.group.updateMatrixWorld();
    const round = ROUND.has(l.part), box = new THREE.Box3().setFromBufferAttribute(g.geo.attributes.position as THREE.BufferAttribute), c = box.getCenter(new THREE.Vector3()), wheel = l.wheel !== undefined;
    if (!wheel) g.geo.translate(-c.x, -c.y, -c.z); // eigene Netze sitzen in Fahrzeugkoordinaten, Räder schon um ihre Nabe
    const mesh = new THREE.Mesh(g.geo, this.mat), half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    if (g.own) ownGeometry(mesh);
    mesh.castShadow = half.length() > 0.3;
    mesh.position.copy(wheel ? new THREE.Vector3(l.x, l.y, l.z) : c).applyMatrix4(v.group.matrixWorld);
    mesh.quaternion.copy(v.group.quaternion);
    const s = Math.sin(v.heading), co = Math.cos(v.heading), ox = l.dx * co + l.dz * s, oz = -l.dx * s + l.dz * co, n = this.seed = (this.seed * 16807) % 2147483647, r = (k: number) => ((n >> k) & 255) / 255 - 0.5;
    const out = 1.4 + kick * 0.5 + r(3), keep = round ? 0.9 : 0.75;
    const it: Loose = {
      mesh, part: l.part, half, t: 0, resting: false, roll: null,
      vx: v.vx * keep + ox * out + r(5), vz: v.vz * keep + oz * out + r(9), vy: (l.part === 'hood' || l.part === 'trunk' ? 4 : 2) + kick * (0.8 + r(7)) + Math.min(3, v.speed * 0.08),
      w: new THREE.Vector3(r(4) * 9, r(8) * 7, r(11) * 9),
    };
    if (round) {
      const sp = Math.hypot(it.vx, it.vz);
      it.roll = { heading: sp > 0.5 ? Math.atan2(it.vx, it.vz) : v.heading + Math.PI / 2, spin: 0, lean: 0.05, side: l.x > 0 ? 1 : -1, speed: sp };
      it.vy = 1.2 + kick * 0.6;
    }
    this.scene.add(mesh);
    this.list.push(it);
    if (this.list.length > MAX_LOOSE) this.drop(0);
  }
  private seed = 48271;
  private drop(i: number) { this.scene.remove(this.list[i].mesh); if (!(this.scene as THREE.Scene).isScene && this.list[i].mesh.userData.ownGeo) this.list[i].mesh.geometry.dispose(); this.list.splice(i, 1); }

  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i], pos = p.mesh.position;
      p.t += dt;
      if (p.t > LOOSE_LIFE) { pos.y -= dt * 0.35; if (p.t > LOOSE_LIFE + SINK) this.drop(i); continue; }
      if (p.resting) continue;
      p.vy -= GRAVITY * dt;
      pos.x += p.vx * dt; pos.y += p.vy * dt; pos.z += p.vz * dt;
      const wall = this.env.push(pos.x, pos.z, 0.25, pos.y);
      if (wall) { // von Mauern und Masten abprallen
        const len = Math.hypot(wall.x, wall.z) || 1, nx = wall.x / len, nz = wall.z / len, vn = p.vx * nx + p.vz * nz;
        pos.x += wall.x; pos.z += wall.z;
        if (vn < 0) { p.vx -= nx * vn * 1.5; p.vz -= nz * vn * 1.5; if (p.roll) { p.roll.heading = Math.atan2(p.vx, p.vz); p.roll.speed *= 0.6; } }
      }
      const y0 = this.env.ground(pos.x, pos.z, pos.y);
      if (p.roll) this.rolling(p, p.roll, y0, dt); else this.tumble(p, y0, dt);
    }
  }

  private tumble(p: Loose, y0: number, dt: number) {
    const o = p.mesh.quaternion, pos = p.mesh.position, wl = p.w.length();
    if (wl > 1e-3) o.premultiply(q.setFromAxisAngle(axis.copy(p.w).divideScalar(wl), wl * dt)).normalize();
    if (pos.y > y0 + heightOf(o, p.half)) return;
    const fall = -p.vy;
    if (fall > 1.5) this.env.clank?.(pos.x, pos.z, Math.min(1, fall / 9), false);
    p.vy = fall > 1.2 ? fall * 0.3 : 0;
    const rub = Math.exp(-dt * 5); // rutscht mit Reibung aus
    p.vx *= rub; p.vz *= rub; p.w.multiplyScalar(fall > 1.2 ? 0.55 : Math.exp(-dt * 12));
    flat(o, p.half, 1 - Math.exp(-dt * 9));
    pos.y = y0 + heightOf(o, p.half);
    if (Math.hypot(p.vx, p.vz) < 0.15 && p.w.length() < 0.2 && p.vy === 0) { flat(o, p.half, 1); pos.y = y0 + heightOf(o, p.half) + 0.005; p.resting = true; }
  }

  private rolling(p: Loose, r: NonNullable<Loose['roll']>, y0: number, dt: number) {
    const R = p.half.y, wide = p.half.x, pos = p.mesh.position, high = Math.cos(r.lean) * R + Math.sin(r.lean) * wide;
    if (pos.y <= y0 + high) {
      const fall = -p.vy;
      if (fall > 1.8) this.env.clank?.(pos.x, pos.z, Math.min(1, fall / 8), true);
      p.vy = fall > 1 ? fall * 0.55 : 0;
      pos.y = y0 + high;
      r.speed *= Math.exp(-dt * (r.lean > 0.6 ? 4 : 0.45));
      if (r.speed < 2.4 || r.lean > 0.35) r.lean = Math.min(Math.PI / 2, r.lean + dt * (0.35 + r.lean * 3.2)); // zu langsam: kippt um
      r.heading += r.side * Math.sin(r.lean) * dt * 0.9; // schräg rollende Räder laufen einen Bogen
      p.vx = Math.sin(r.heading) * r.speed; p.vz = Math.cos(r.heading) * r.speed;
      if (r.lean >= Math.PI / 2 && r.speed < 0.2) p.resting = true;
    }
    r.spin += (r.speed / R) * dt;
    p.mesh.rotation.set(0, 0, 0);
    p.mesh.quaternion.setFromAxisAngle(UP, r.heading).multiply(q.setFromAxisAngle(axis.set(0, 0, 1), -r.side * r.lean)).multiply(new THREE.Quaternion().setFromAxisAngle(axis.set(1, 0, 0), r.spin));
  }

  clear() { while (this.list.length) this.drop(0); }
}
