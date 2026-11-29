import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CELL } from '../world/city';
import { DIRS, ROAD_CENTER, intersectionCenter, laneOffset } from '../traffic/trafficAI';

const POLICE_SPEC: VehicleSpec = { ...VEHICLE_SPECS.sedan, name: 'Streifenwagen', color: 0x1b2a4a, maxSpeed: 46, accel: 17 };

interface Cop {
  vehicle: Vehicle;
  reverseT: number;
  stuckT: number;
  lights: THREE.Mesh;
  busted: number;
}

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Zahl der Streifenwagen je Fahndungsstufe. */
export const copsForStars = (stars: number) => (stars <= 0 ? 0 : Math.min(8, stars * 2));

export class PoliceManager {
  readonly cops: Cop[] = [];
  private spawnTimer = 0;
  private flash = 0;
  /** Sekunden, die der Spieler festgesetzt ist. */
  arrestTimer = 0;
  onBusted: Array<() => void> = [];

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  get count() { return this.cops.length; }

  isCop(v: Vehicle) { return this.cops.some((c) => c.vehicle === v); }

  /** Kleinster Abstand eines Polizeiwagens zum Punkt. */
  nearest(x: number, z: number) {
    let d = Infinity;
    for (const c of this.cops) d = Math.min(d, Math.hypot(c.vehicle.x - x, c.vehicle.z - z));
    return d;
  }

  private spawn(px: number, pz: number) {
    for (let tries = 0; tries < 10; tries++) {
      const ang = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 40;
      const gx = px + Math.cos(ang) * dist, gz = pz + Math.sin(ang) * dist;
      const c = intersectionCenter(Math.round((gx - ROAD_CENTER) / CELL), Math.round((gz - ROAD_CENTER) / CELL));
      const d = DIRS[Math.floor(Math.random() * 4)];
      const o = laneOffset(d);
      const x = c.x - d.dx * 40 + o.x, z = c.z - d.dz * 40 + o.z;
      if (Math.hypot(x - px, z - pz) < 70) continue;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 10)) continue;
      const v = new Vehicle(POLICE_SPEC, x, z, Math.atan2(d.dx, d.dz));
      v.aiControlled = true;
      v.disposable = true;
      const lights = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
      lights.position.set(0, 1.62, -0.1);
      v.group.add(lights);
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.cops.push({ vehicle: v, reverseT: 0, stuckT: 0, lights, busted: 0 });
      return;
    }
  }

  private remove(i: number) {
    const c = this.cops[i];
    this.scene.remove(c.vehicle.group);
    const k = this.vehicles.indexOf(c.vehicle);
    if (k >= 0) this.vehicles.splice(k, 1);
    this.cops.splice(i, 1);
  }

  /** `target`: Position des Spielers, `targetSpeed`: dessen Tempo (Auto oder zu Fuß). */
  update(dt: number, stars: number, tx: number, tz: number, targetSpeed: number, world: ChunkManager | null) {
    this.flash += dt;
    const want = copsForStars(stars);
    this.spawnTimer -= dt;
    if (this.cops.length < want && this.spawnTimer <= 0) {
      this.spawn(tx, tz);
      this.spawnTimer = 1.2;
    }

    let arresting = false;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i], v = c.vehicle;
      if (v.wrecked) { v.aiControlled = false; this.cops.splice(i, 1); continue; } // Wrack bleibt liegen
      const dx = tx - v.x, dz = tz - v.z;
      const dist = Math.hypot(dx, dz);
      // Überzählige oder weit entfernte Wagen abziehen
      if ((stars === 0 && dist > 120) || dist > 320 || (this.cops.length > want && dist > 160)) { this.remove(i); continue; }

      const red = Math.sin(this.flash * 14 + i) > 0;
      (c.lights.material as THREE.MeshBasicMaterial).color.setHex(red ? 0xff2020 : 0x2060ff);

      let throttle = 0, steer = 0;
      if (stars > 0) {
        const delta = angleDelta(v.heading, Math.atan2(dx, dz));
        if (c.reverseT > 0) {
          c.reverseT -= dt;
          throttle = -1;
          steer = -Math.sign(delta) * 0.8;
        } else {
          steer = THREE.MathUtils.clamp(delta * 2.2, -1, 1);
          throttle = Math.abs(delta) > 1.9 ? 0.4 : dist < 20 && targetSpeed < 3.5 ? 0 : 1;
          if (v.speed < 1 && dist > 20) {
            c.stuckT += dt;
            if (c.stuckT > 1.5) { c.reverseT = 1.4; c.stuckT = 0; }
          } else c.stuckT = 0;
        }
        if (dist < 14 && targetSpeed < 3.5) arresting = true;
      } else {
        throttle = 0.5; // ohne Fahndung langsam weiterrollen und verschwinden
        steer = 0;
      }
      v.update(dt, { throttle, steer, handbrake: stars > 0 && dist < 20 && targetSpeed < 3.5 }, world);
    }

    this.arrestTimer = arresting ? this.arrestTimer + dt : Math.max(0, this.arrestTimer - dt * 2);
    if (this.arrestTimer > 3) {
      this.arrestTimer = 0;
      this.onBusted.forEach((f) => f());
    }
  }

  clear() {
    for (let i = this.cops.length - 1; i >= 0; i--) this.remove(i);
    this.arrestTimer = 0;
  }
}
