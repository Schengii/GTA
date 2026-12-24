import * as THREE from 'three';
import { gearMesh } from '../traffic/gearModels';

export interface Grenade {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  fuse: number;
  mesh: THREE.Mesh;
}

/** Strahltest für die Wand: liefert den Abstand t (0..len) oder null (Welt = Gebäude, Hindernisse). */
export type WallTrace = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number) => number | null;

const GRAVITY = 22;
export const BLAST_RADIUS = 7;
export const BLAST_CORE = 2.5;

/** Schaden einer Explosion im Abstand d: Vollschaden im Kern, dann linear bis 0 am Rand. */
export function blastDamage(max: number, d: number, radius = BLAST_RADIUS, core = BLAST_CORE): number {
  if (d >= radius) return 0;
  if (d <= core) return max;
  return max * (1 - (d - core) / (radius - core));
}

const geo = new THREE.SphereGeometry(0.11, 8, 6);
const mat = new THREE.MeshLambertMaterial({ color: 0x35452f });

/** Handgranaten: Wurfbogen, Abprallen am Boden und an Wänden, Zünder. */
export class Grenades {
  readonly active: Grenade[] = [];

  constructor(private scene: THREE.Scene) {}

  /** Wirft eine Granate; vx/vz aus der Blickrichtung (normiert) mit Wurfweite, vy steil nach oben. */
  throw(x: number, y: number, z: number, dx: number, dz: number, power = 14, fuse = 2.2) {
    const mesh = gearMesh('Handgranate', () => new THREE.Mesh(geo, mat));
    mesh.castShadow = true;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    const g: Grenade = { x, y, z, vx: dx * power, vy: 6.5, vz: dz * power, fuse, mesh };
    this.active.push(g);
    return g;
  }

  /** `floorAt(x,z)`: Bodenhöhe; `onExplode` bei Ablauf des Zünders. */
  update(dt: number, floorAt: (x: number, z: number) => number, wall: WallTrace, onExplode: (x: number, y: number, z: number) => void) {
    for (const g of [...this.active]) {
      g.fuse -= dt;
      g.vy -= GRAVITY * dt;
      const sx = g.vx * dt, sy = g.vy * dt, sz = g.vz * dt;
      const len = Math.hypot(sx, sy, sz);
      if (len > 1e-6) {
        const t = wall(g.x, g.y, g.z, sx / len, sy / len, sz / len, len);
        if (t !== null) { // an der Wand: Position davor, horizontal gedämpft zurück
          g.x += (sx / len) * Math.max(0, t - 0.05); g.y += (sy / len) * Math.max(0, t - 0.05); g.z += (sz / len) * Math.max(0, t - 0.05);
          g.vx *= -0.35; g.vz *= -0.35; g.vy *= 0.6;
        } else { g.x += sx; g.y += sy; g.z += sz; }
      }
      const floor = floorAt(g.x, g.z) + 0.11;
      if (g.y < floor) {
        g.y = floor;
        if (Math.abs(g.vy) > 2) g.vy *= -0.4; else g.vy = 0;
        g.vx *= 0.7; g.vz *= 0.7;
      }
      g.mesh.position.set(g.x, g.y, g.z);
      const roll = Math.hypot(g.vx, g.vz) * dt * 1.4; // überschlägt sich im Flug, rollt am Boden aus
      g.mesh.rotation.x += roll; g.mesh.rotation.z += roll * 0.6;
      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.active.splice(this.active.indexOf(g), 1);
        onExplode(g.x, g.y, g.z);
      }
    }
  }

  clear() {
    for (const g of this.active) this.scene.remove(g.mesh);
    this.active.length = 0;
  }
}
