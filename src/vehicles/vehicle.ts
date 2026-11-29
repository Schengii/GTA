import * as THREE from 'three';
import { groundHeight } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';

export interface VehicleSpec {
  name: string;
  maxSpeed: number; // m/s
  accel: number;
  brake: number;
  steerMax: number; // rad
  grip: number;
  length: number;
  width: number;
  color: number;
  bodyH: number;
  cabinLen: number;
  cabinH: number;
  cabinZ: number;
  glass: boolean;
}

export const VEHICLE_SPECS = {
  sedan: { name: 'Limousine', maxSpeed: 38, accel: 12, brake: 24, steerMax: 0.55, grip: 6, length: 4.4, width: 1.85, color: 0x2f6fb5, bodyH: 0.55, cabinLen: 0.5, cabinH: 0.5, cabinZ: -0.05, glass: true },
  sport: { name: 'Sportwagen', maxSpeed: 55, accel: 20, brake: 30, steerMax: 0.5, grip: 7.5, length: 4.2, width: 1.9, color: 0xc9302c, bodyH: 0.45, cabinLen: 0.38, cabinH: 0.4, cabinZ: -0.08, glass: true },
  van: { name: 'Lieferwagen', maxSpeed: 28, accel: 7, brake: 18, steerMax: 0.5, grip: 5, length: 5.2, width: 2.1, color: 0xe3d9b8, bodyH: 0.6, cabinLen: 0.72, cabinH: 1.0, cabinZ: -0.12, glass: false },
} satisfies Record<string, VehicleSpec>;

/** Fahrbahnzustand: grip 1 = trocken, kleiner = nass (Regen). Wird von main.ts gesetzt. */
export const roadConditions = { grip: 1 };

export interface DriveInput { throttle: number; steer: number; handbrake: boolean }

const WHEEL_R = 0.35;
const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.26, 12).rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x151515 });
const glassMat = new THREE.MeshLambertMaterial({ color: 0x1d2733 });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xd01818 });
const trimMat = new THREE.MeshLambertMaterial({ color: 0x23262b });
const plateMat = new THREE.MeshLambertMaterial({ color: 0xf1f1ea });
const hubMat = new THREE.MeshLambertMaterial({ color: 0xb9bec4 });
const hubGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.04, 10).rotateZ(Math.PI / 2);

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const m = new THREE.Mesh(bodyGeo, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/** Schaden an der Karosserie aus Aufprallgeschwindigkeit (m/s); kleine Rempler sind harmlos. */
export function impactDamage(impact: number) {
  return impact <= 5 ? 0 : (impact - 5) * 2.2;
}

export class Vehicle {
  hp = 100;
  /** Aktuelle Lackfarbe (pro Fahrzeug, die Spezifikation bleibt unverändert). */
  paint: number;
  wrecked = false;
  /** Sekunden, die ein Wrack noch brennt (Rauch). */
  burn = 0;
  private bodyMat: THREE.MeshLambertMaterial;
  readonly group = new THREE.Group();
  x: number; z: number; heading: number;
  vx = 0; vz = 0;
  steer = 0;
  lastImpact = 0;
  /** Wird von der Verkehrs-KI gesteuert (nicht von main.ts bewegt). */
  aiControlled = false;
  /** Darf entfernt werden, wenn weit weg und ohne Fahrer. */
  disposable = false;
  private frontPivots: THREE.Group[] = [];
  private spinners: THREE.Mesh[] = [];

  constructor(readonly spec: VehicleSpec, x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.paint = spec.color;
    const { length: L, width: W } = spec;
    const bodyMat = this.bodyMat = new THREE.MeshLambertMaterial({ color: spec.color });
    const bodyY = 0.35 + spec.bodyH / 2;
    this.group.add(box(W, spec.bodyH, L, bodyMat, 0, bodyY, 0));
    const cabY = 0.35 + spec.bodyH + spec.cabinH / 2;
    const cabMat = spec.glass ? glassMat : bodyMat;
    this.group.add(box(W * 0.92, spec.cabinH, L * spec.cabinLen, cabMat, 0, cabY, L * spec.cabinZ));
    if (spec.glass) {
      this.group.add(box(W * 0.94, 0.06, L * spec.cabinLen * 0.92, bodyMat, 0, cabY + spec.cabinH / 2, L * spec.cabinZ));
    }
    for (const sx of [-1, 1]) {
      this.group.add(box(0.3, 0.14, 0.05, headMat, sx * W * 0.32, bodyY + 0.05, L / 2, false));
      this.group.add(box(0.3, 0.14, 0.05, tailMat, sx * W * 0.32, bodyY + 0.05, -L / 2, false));
      if (spec.glass) { // Außenspiegel an der Windschutzscheibe
        this.group.add(box(0.14, 0.1, 0.22, bodyMat, sx * (W / 2 + 0.1), cabY - spec.cabinH / 2 + 0.08, L * spec.cabinZ + (L * spec.cabinLen) / 2 - 0.1, false));
      }
    }
    // Stoßstangen, Kühlergrill, Kennzeichen
    this.group.add(box(W * 1.02, 0.16, 0.14, trimMat, 0, 0.5, L / 2 + 0.02, false));
    this.group.add(box(W * 1.02, 0.16, 0.14, trimMat, 0, 0.5, -L / 2 - 0.02, false));
    this.group.add(box(W * 0.45, 0.14, 0.05, trimMat, 0, bodyY + 0.08, L / 2 + 0.01, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, 0.5, L / 2 + 0.1, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, 0.5, -L / 2 - 0.1, false));
    for (const sz of [1, -1]) {
      for (const sx of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * (W / 2 - 0.05), WHEEL_R, sz * L * 0.32);
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.castShadow = true;
        pivot.add(wheel);
        const hub = new THREE.Mesh(hubGeo, hubMat);
        hub.position.x = sx * 0.14;
        wheel.add(hub);
        this.group.add(pivot);
        this.spinners.push(wheel);
        if (sz === 1) this.frontPivots.push(pivot);
      }
    }
    this.sync();
  }

  get forwardSpeed() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }
  get speed() { return Math.hypot(this.vx, this.vz); }

  /** Schaden anrichten; gibt true zurück, wenn das Fahrzeug dadurch zum Wrack wurde. */
  damage(amount: number): boolean {
    if (this.wrecked || amount <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp > 0) {
      // Karosserie dunkelt mit dem Schaden nach
      this.bodyMat.color.setHex(this.paint).multiplyScalar(0.45 + 0.55 * (this.hp / 100));
      return false;
    }
    this.wrecked = true;
    this.burn = 10;
    this.bodyMat.color.setHex(0x1a1a1a);
    return true;
  }

  /** Karosserie instand setzen (Werkstatt); Wracks sind nicht mehr zu retten. */
  repair(): boolean {
    if (this.wrecked) return false;
    this.hp = 100;
    this.bodyMat.color.setHex(this.paint);
    return true;
  }

  /** Neue Lackfarbe (Werkstatt). */
  recolor(color: number) {
    this.paint = color;
    this.bodyMat.color.setHex(color).multiplyScalar(0.45 + 0.55 * (this.hp / 100));
  }

  update(dt: number, input: DriveInput, world: ChunkManager | null) {
    if (this.wrecked) input = { throttle: 0, steer: 0, handbrake: true };
    const { spec } = this;
    const brakePower = spec.brake * (0.55 + 0.45 * roadConditions.grip);
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    let fs = this.vx * sinH + this.vz * cosH;
    let ls = this.vx * -cosH + this.vz * sinH;

    const t = input.throttle;
    if (t > 0) {
      if (fs < -0.5) fs += brakePower * dt;
      else fs += spec.accel * t * dt * (1 - Math.max(0, fs) / spec.maxSpeed);
    } else if (t < 0) {
      if (fs > 0.5) fs -= brakePower * dt;
      else fs += spec.accel * t * dt * (1 - Math.max(0, -fs) / (spec.maxSpeed * 0.35));
    } else {
      const drag = (1.5 + 0.02 * fs * fs) * dt;
      fs -= Math.sign(fs) * Math.min(Math.abs(fs), drag);
    }
    // Nasse Straße: weniger Seitenhalt (Rutschen) und längerer Bremsweg
    let grip = spec.grip * roadConditions.grip;
    if (input.handbrake) {
      fs -= Math.sign(fs) * Math.min(Math.abs(fs), brakePower * 0.5 * dt);
      grip *= 0.15;
    }
    ls *= Math.exp(-grip * dt);

    const target = input.steer;
    this.steer += (target - this.steer) * Math.min(1, dt * 8);
    const steerAngle = this.steer * spec.steerMax / (1 + Math.abs(fs) / 14);
    const wheelbase = spec.length * 0.6;
    this.heading += (fs * Math.tan(steerAngle) / wheelbase) * (input.handbrake ? 1.6 : 1) * dt;

    const s2 = Math.sin(this.heading), c2 = Math.cos(this.heading);
    this.vx = s2 * fs + -c2 * ls;
    this.vz = c2 * fs + s2 * ls;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.lastImpact = 0;
    if (world) this.collideWorld(world);
    this.sync(dt);
  }

  private collideWorld(world: ChunkManager) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const r = this.spec.width * 0.55;
    for (const off of [this.spec.length * 0.3, 0, -this.spec.length * 0.3]) {
      const push = world.pushOutCircle(this.x + s * off, this.z + c * off, r);
      if (!push) continue;
      this.x += push.x;
      this.z += push.z;
      const len = Math.hypot(push.x, push.z) || 1;
      const nx = push.x / len, nz = push.z / len;
      const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) {
        this.vx -= 1.25 * vn * nx;
        this.vz -= 1.25 * vn * nz;
        this.vx *= 0.92; this.vz *= 0.92;
        this.lastImpact = Math.max(this.lastImpact, -vn);
      }
    }
  }

  /** Mesh an Zustand anpassen. */
  sync(dt = 0) {
    const gy = groundHeight(this.x, this.z);
    this.group.position.set(this.x, THREE.MathUtils.lerp(this.group.position.y, gy, dt ? Math.min(1, dt * 15) : 1), this.z);
    this.group.rotation.y = this.heading;
    const steerVis = this.steer * this.spec.steerMax;
    for (const p of this.frontPivots) p.rotation.y = steerVis;
    const spin = (this.forwardSpeed * dt) / WHEEL_R;
    for (const w of this.spinners) w.rotation.x += spin;
  }
}

/** Zwei Fahrzeuge gegeneinander (je zwei Kreise) auseinanderschieben und Impuls austauschen. */
export function collideVehicles(a: Vehicle, b: Vehicle) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.spec.length + b.spec.length) / 2 + 1) return;
  const pts = (v: Vehicle) => {
    const s = Math.sin(v.heading), c = Math.cos(v.heading), o = v.spec.length * 0.25;
    return [[v.x + s * o, v.z + c * o], [v.x - s * o, v.z - c * o]];
  };
  const ra = a.spec.width * 0.55, rb = b.spec.width * 0.55;
  for (const [ax, az] of pts(a)) {
    for (const [bx, bz] of pts(b)) {
      const dx = bx - ax, dz = bz - az;
      const dist = Math.hypot(dx, dz);
      const min = ra + rb;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist, nz = dz / dist;
      const push = (min - dist) / 2;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel < 0) {
        const j = -rel * 0.9;
        a.vx -= j * nx; a.vz -= j * nz;
        b.vx += j * nx; b.vz += j * nz;
        a.lastImpact = Math.max(a.lastImpact, -rel);
        b.lastImpact = Math.max(b.lastImpact, -rel);
      }
    }
  }
}
