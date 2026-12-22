import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import { DRIVER_TURN, DRIVER_WALK, MANEUVER_SPEED, TOW_CLEARANCE, YIELD_AHEAD, YIELD_MAX, legPose, type Leg } from './towAnim';
import { BED_REAR, BED_SLIDE, BED_TILT, BED_TOP, CONTROL_Z, FLAT_WIDTH, LOAD_PATH, WINCH, bedPoint } from './flatbedDims';
import { setBed } from './flatbedModel';

/** Dauer (s): Kippen und Schieben, Haken einhängen, Seilwinde zieht das Wrack hinauf, Fläche wieder einfahren. */
export const T_TILT = 3.0, T_ATTACH = 2.0, T_PULL = 6.5, T_RETURN = 3.2;
/** Beim Absetzen: Kippen, Wrack gleitet hinunter, Fläche einfahren. */
export const D_TILT = 2.8, D_SLIDE = 3.2, D_RETURN = 2.4;

const smooth = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const box = new THREE.BoxGeometry(1, 1, 1);
const cableMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
const hookMat = new THREE.MeshLambertMaterial({ color: 0xc8c8c8 });

/** Gemeinsame Schnittstelle der Anhänge-Szenen (Seilhaken und Ladefläche) für den Wrack-Einsatz. */
export interface HookScene {
  t: number; tAttach: number; tBack: number;
  hookUpdate(dt: number): boolean;
  haulUpdate(): void;
  dropUpdate(dt: number): boolean;
  readonly maneuvering: boolean;
  dispose(): void;
}

/**
 * Aufladen auf die Kippfläche: Der Wagen setzt rückwärts an das Wrack, der Fahrer bedient das Pult (Fläche kippt und gleitet nach
 * hinten, bis sie auf dem Boden aufsitzt), hängt das Windenseil an die Front des Wracks, die Winde zieht es die Rampe hinauf, dann
 * fährt die Fläche wieder ein. Auf der Fahrt steht das Wrack fest auf der Fläche; beim Schrottplatz gleitet es hinunter.
 */
export class FlatbedRig implements HookScene {
  t = 0;
  tAttach = 0; tBack = 0;
  private cable = new THREE.Mesh(box, cableMat);
  private hook = new THREE.Mesh(box, hookMat);
  private driver: Human;
  private legs: Leg[];
  private leg = 0; private legT = 0; private waited = 0;
  private start: { x: number; z: number; h: number };
  /** Wrack steht mit dem Heck in Fahrtrichtung (π) oder mit der Front (0). */
  private facing = 0;
  private tilt = 0; private slide = 0; private pitchSign = -1;
  private dropT = 0;
  private offset = { x: 0, z: 0 };
  private times = { walk1: 1.5, walk2: 1.5, walk3: 1.5, walk4: 1.5 };
  private spots!: { door: { x: number; z: number }; control: { x: number; z: number }; hook: { x: number; z: number } };

  constructor(private scene: THREE.Scene, private truck: Vehicle, private wreck: Vehicle, plan: { legs: Leg[] } | null, private clear: (x: number, z: number, r: number) => boolean = () => true) {
    this.legs = plan?.legs ?? [];
    wreck.towedBy = truck;
    this.start = { x: wreck.x, z: wreck.z, h: wreck.heading };
    this.driver = createHuman({ shirt: 0xe0b400, pants: 0x2a3140, skin: 0xe0b48c, scale: 1.1, top: 6, accent: 0xd8e2e2 });
    this.driver.group.visible = false;
    this.hook.scale.set(0.16, 0.16, 0.16);
    scene.add(this.driver.group, this.cable, this.hook);
    wreck.group.rotation.order = 'YXZ';
  }

  get maneuvering() { return this.leg < this.legs.length; }
  get loaded() { return this.t >= this.tBack + T_PULL; }

  /** Punkt im Fahrzeugsystem (z vor/zurück, x nach links) in Weltkoordinaten. */
  private tp(z: number, x: number) {
    const t = this.truck, s = Math.sin(t.heading), c = Math.cos(t.heading);
    return { x: t.x + s * z + c * x, z: t.z + c * z - s * x };
  }
  private bedWorld(zb: number, h: number, tilt = this.tilt, slide = this.slide) {
    const p = bedPoint(zb, h, tilt, slide), w = this.tp(p.z, 0);
    return new THREE.Vector3(w.x, this.truck.group.position.y + p.y, w.z);
  }

  private maneuver(dt: number): boolean {
    const l = this.legs[this.leg];
    if (!l) return true;
    const dur = l.len / MANEUVER_SPEED + 0.6;
    if (this.waited < YIELD_MAX && this.wouldHit(l, dur)) { this.waited += dt; return false; }
    this.legT += dt;
    const p = legPose(l, smooth(this.legT / dur)), tr = this.truck;
    tr.x = p.x; tr.z = p.z; tr.heading = p.h; tr.vx = 0; tr.vz = 0;
    tr.sync();
    if (this.legT >= dur) { this.leg++; this.legT = 0; }
    return this.leg >= this.legs.length;
  }
  private wouldHit(l: Leg, dur: number) {
    const half = this.truck.spec.length * 0.42;
    const points = (t: number) => { const p = legPose(l, smooth(t / dur)); return [0, half, -half].map((o) => ({ x: p.x + Math.sin(p.h) * o, z: p.z + Math.cos(p.h) * o })); };
    const now = points(this.legT), next = points(this.legT + YIELD_AHEAD);
    return next.some((q, i) => !this.clear(q.x, q.z, TOW_CLEARANCE[1]) && this.clear(now[i].x, now[i].z, TOW_CLEARANCE[1]));
  }

  /** Wrack auf Rampe/Fläche setzen: `lam` = Weg des Wrackmittelpunkts ab der Hinterkante der Fläche (negativ: noch auf dem Boden). */
  private placeAlong(lam: number, lateral: number, heading: number) {
    const w = this.wreck, L = w.spec.length, tr = this.truck;
    const ramp = bedPoint(BED_REAR, BED_TOP, this.tilt, this.slide); // Hinterkante der Fläche
    let zt: number, pitch: number, y: number;
    if (lam < 0) {
      zt = ramp.z + lam;
      pitch = this.tilt * smooth((lam + L / 2) / L);
      const wp = this.tp(zt, lateral);
      y = groundHeight(wp.x, wp.z) + 0.12 + Math.sin(this.tilt) * Math.max(0, lam + L / 2) * 0.5;
      this.apply(wp.x, wp.z, heading, y, pitch);
      return;
    }
    const p = bedPoint(BED_REAR + lam, BED_TOP + 0.12, this.tilt, this.slide);
    zt = p.z; y = tr.group.position.y + p.y; pitch = this.tilt;
    const wp = this.tp(zt, lateral);
    this.apply(wp.x, wp.z, heading, y, pitch);
  }
  private apply(x: number, z: number, h: number, y: number, pitch: number) {
    const w = this.wreck;
    if (w.tumble) w.upright(); // lag auf dem Dach
    w.vx = 0; w.vz = 0; w.x = x; w.z = z; w.heading = h;
    w.group.position.set(x, y, z);
    w.group.rotation.y = h; w.group.rotation.x = this.pitchSign * pitch; w.group.rotation.z = 0;
  }

  /** Wrack fährt fest auf der Fläche mit (nach dem Aufladen und auf der Fahrt). */
  carry() {
    this.placeAlong(LOAD_PATH, 0, this.truck.heading + this.facing);
  }

  hookUpdate(dt: number): boolean {
    if (!this.maneuver(dt)) { this.cable.visible = this.hook.visible = false; this.driver.group.visible = false; return false; }
    const tr = this.truck, w = this.wreck, L = w.spec.length;
    if (this.t === 0) { // Ausgangslage im Fahrzeugsystem, Wegstrecken des Fahrers
      const s = Math.sin(tr.heading), c = Math.cos(tr.heading), dx = w.x - tr.x, dz = w.z - tr.z;
      this.offset = { x: dx * c - dz * s, z: dx * s + dz * c };
      this.facing = Math.abs(angleDelta(tr.heading, w.heading)) <= Math.PI / 2 ? 0 : Math.PI;
      this.pitchSign = this.facing === 0 ? -1 : 1;
      const door = tr.doorPoint(0.55), control = this.tp(CONTROL_Z, FLAT_WIDTH / 2 + 0.9);
      const dir = { x: tr.x - w.x, z: tr.z - w.z }, dl = Math.hypot(dir.x, dir.z) || 1;
      const hook = { x: w.x + dir.x / dl * (L / 2 + 0.7), z: w.z + dir.z / dl * (L / 2 + 0.7) };
      this.spots = { door, control, hook };
      const walk = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.max(1.2, Math.hypot(a.x - b.x, a.z - b.z) / DRIVER_WALK * 1.3);
      this.times = { walk1: walk(door, control), walk2: walk(control, hook), walk3: walk(hook, control), walk4: walk(control, door) };
      this.cable.visible = this.hook.visible = true;
    }
    this.t += dt;
    const t = this.t, T = this.times, { door, control, hook } = this.spots;
    const t1 = T.walk1, t2 = t1 + T_TILT, t3 = t2 + T.walk2, t4 = t3 + T_ATTACH, t5 = t4 + T.walk3, t6 = t5 + T_PULL, t7 = t6 + T_RETURN, t8 = t7 + T.walk4;
    this.tAttach = t3; this.tBack = t5;
    // Fläche
    const tiltK = t < t1 ? 0 : t < t2 ? smooth((t - t1) / T_TILT) : t < t6 ? 1 : 1 - smooth((t - t6) / T_RETURN);
    this.tilt = BED_TILT * tiltK; this.slide = BED_SLIDE * tiltK;
    setBed(tr, this.tilt, this.slide);
    // Wrack: Winde zieht es hinauf
    const heading = tr.heading + this.facing;
    const lam0 = this.offset.z - bedPoint(BED_REAR, BED_TOP, BED_TILT, BED_SLIDE).z; // Abstand der Wrackmitte von der Rampenkante (negativ)
    if (t < t5) { // liegt noch am Boden
      this.tilt = BED_TILT * tiltK; // (Fläche kippt, das Wrack bleibt)
      w.vx = 0; w.vz = 0;
    } else if (t < t6) {
      const u = smooth((t - t5) / T_PULL);
      this.placeAlong(lerp(lam0, LOAD_PATH, u), this.offset.x * (1 - smooth(u * 1.4)), this.start.h + angleDelta(this.start.h, heading) * smooth(u));
    } else this.placeAlong(LOAD_PATH, 0, heading);
    // Fahrer
    const g = this.driver.group, d = this.driver;
    let pos = door, crouch = 0, speed = 0, hand = new THREE.Vector3(door.x, 1.0, door.z);
    const mix = (a: { x: number; z: number }, b: { x: number; z: number }, k: number) => ({ x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k) });
    if (t < t1) { pos = mix(door, control, smooth(t / t1)); speed = 2; }
    else if (t < t2) pos = control;
    else if (t < t3) { pos = mix(control, hook, smooth((t - t2) / T.walk2)); speed = 2; }
    else if (t < t4) { pos = hook; crouch = 0.85; }
    else if (t < t5) { pos = mix(hook, control, smooth((t - t4) / T.walk3)); speed = 2; }
    else if (t < t7) pos = control;
    else if (t < t8) { pos = mix(control, door, smooth((t - t7) / T.walk4)); speed = 2; }
    else pos = door;
    g.visible = t < t8;
    g.position.set(pos.x, groundHeight(pos.x, pos.z, tr.group.position.y + 0.5), pos.z);
    const target = t < t2 ? control : t < t4 ? hook : t < t7 ? control : door;
    const want = Math.atan2(target.x - pos.x || Math.sin(tr.heading), target.z - pos.z || Math.cos(tr.heading));
    if (t <= dt) g.rotation.y = want; else g.rotation.y += Math.max(-DRIVER_TURN * dt, Math.min(DRIVER_TURN * dt, angleDelta(g.rotation.y, want)));
    d.crouch(crouch); d.animate(speed, dt);
    // Seil von der Winde zum Fahrer bzw. zum Haken am Wrack
    const winch = this.bedWorld(WINCH.z, WINCH.y + BED_TOP);
    const front = this.frontOf();
    if (t < t3) hand = t < t2 ? winch.clone().add(new THREE.Vector3(0, -0.2, 0)) : new THREE.Vector3(pos.x, 0.9, pos.z);
    else if (t < t4) hand = new THREE.Vector3(lerp(hook.x, front.x, smooth((t - t3) / T_ATTACH)), lerp(0.9, front.y, smooth((t - t3) / T_ATTACH)), lerp(hook.z, front.z, smooth((t - t3) / T_ATTACH)));
    else hand = front;
    this.drawCable(winch, hand);
    return t >= t8;
  }

  /** Einhängepunkt an der Front des Wracks (dem Fahrzeug zugewandtes Ende). */
  private frontOf() {
    const w = this.wreck, L = w.spec.length / 2 - 0.1, f = this.truck.heading, dir = Math.cos(w.heading - f) >= 0 ? 1 : -1;
    const p = Math.abs(w.group.rotation.x);
    return new THREE.Vector3(w.x + Math.sin(w.heading) * L * dir * Math.cos(p), w.group.position.y + 0.45 + Math.sin(p) * L, w.z + Math.cos(w.heading) * L * dir * Math.cos(p));
  }
  private drawCable(a: THREE.Vector3, b: THREE.Vector3) {
    const len = Math.max(0.05, a.distanceTo(b));
    this.cable.position.copy(a).add(b).multiplyScalar(0.5);
    this.cable.scale.set(0.05, 0.05, len);
    this.cable.lookAt(b);
    this.hook.position.copy(b);
  }

  haulUpdate() {
    this.carry();
    this.cable.visible = this.hook.visible = true;
    this.drawCable(this.bedWorld(WINCH.z, WINCH.y + BED_TOP, 0, 0), this.frontOf());
    this.driver.group.visible = false;
  }

  /** Beim Schrottplatz: Fläche kippt, das Wrack gleitet hinunter, Fläche fährt ein; true, wenn alles fertig ist. */
  dropUpdate(dt: number): boolean {
    this.dropT += dt;
    const t = this.dropT, tr = this.truck, heading = tr.heading + this.facing;
    const k1 = smooth(t / D_TILT);
    const tiltK = t < D_TILT ? k1 : t < D_TILT + D_SLIDE ? 1 : 1 - smooth((t - D_TILT - D_SLIDE) / D_RETURN);
    this.tilt = BED_TILT * tiltK; this.slide = BED_SLIDE * tiltK;
    setBed(tr, this.tilt, this.slide);
    const lam0 = this.wreck.spec.length / -2 - 0.3;
    if (t < D_TILT) this.placeAlong(LOAD_PATH, 0, heading);
    else if (t < D_TILT + D_SLIDE) { const u = (t - D_TILT) / D_SLIDE; this.placeAlong(lerp(LOAD_PATH, lam0 - 1.2, u * u), 0, heading); } // rutscht an, wird schneller
    else this.placeAlong(lam0 - 1.2, 0, heading);
    this.cable.visible = this.hook.visible = false;
    return t >= D_TILT + D_SLIDE + D_RETURN;
  }

  dispose() {
    this.scene.remove(this.driver.group, this.cable, this.hook);
    const w = this.wreck;
    w.group.rotation.x = 0;
    w.group.position.y = groundHeight(w.x, w.z) + 0.12;
    if (w.towedBy === this.truck) w.towedBy = null;
    setBed(this.truck, 0, 0);
  }
}
