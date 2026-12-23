import * as THREE from 'three';
import { gearGeometry, gearMat } from './gearModels';
import { withAircraftModels } from '../vehicles/modelLoader';
import { createHuman, type Human } from '../npc/human';
import { StretcherCrew, buildStretcher, STRETCHER_LEN, type CrewBox, type CrewPatient } from './stretcher';

/**
 * Rettungshubschrauber: fliegt aus der Ferne an, schwebt über dem Landeplatz, bis die Polizei ihn abgesperrt hat, landet,
 * die Besatzung holt den Schwerverletzten mit der Trage vom Unfallort, lädt ihn über die Hecktüren ein (`StretcherCrew`),
 * hebt ab und fliegt zum Krankenhaus.
 */
export type HeliPhase = 'approach' | 'hold' | 'land' | 'load' | 'lift' | 'away' | 'hover' | 'pad' | 'unload' | 'rise' | 'leave' | 'done';
/** Landeplatz auf dem Dach des Krankenhauses (Mitte und Höhe der Landefläche). */
export interface RoofPad { x: number; z: number; y: number }

const CRUISE = 48, LAND_RATE = 3.2, ROTOR_FULL = 42, ROTOR_IDLE = 16;
const redMat = new THREE.MeshBasicMaterial({ color: 0x400000 }), blueMat = new THREE.MeshBasicMaterial({ color: 0x000a40 });
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class RescueHeli {
  readonly group = new THREE.Group();
  phase: HeliPhase = 'approach';
  x: number; z: number; y: number; heading: number;
  /** Zum `StretcherCrew`: Heck der Kabine für die Türen (Kabinenlänge/-breite). */
  readonly spec = { length: 4.3, width: 2.0 };
  crew: StretcherCrew | null = null;
  private rotor: THREE.Object3D | null = null;
  private tail: THREE.Object3D | null = null;
  private rotorSpeed = ROTOR_FULL;
  private t = 0;
  private flash = 0;
  private dustT = 0;
  private lzY: number;
  private hover: { x: number; z: number; y: number };
  private approachHeading: number;
  /** Ziel nach dem Abheben (Krankenhaus oder weg von der Stadt). */
  private exit: { x: number; z: number };
  /** Dachlandeplatz des Krankenhauses: dort wird der Patient übergeben, bevor der Hubschrauber abfliegt. */
  private pad: RoofPad | null;
  /** Trage mit Patient, die auf dem Dach aus dem Heck rollt (nur während `unload`). */
  private roofBed: THREE.Group | null = null;
  private roofMedics: Human[] = [];

  constructor(private scene: THREE.Scene, private lz: { x: number; z: number }, from: { x: number; z: number }, private ground: (x: number, z: number) => number,
    private patient: CrewPatient | null, private obstacles: () => readonly CrewBox[], private scene_: { x: number; z: number }, private hooks: { dust: (x: number, z: number) => void }, hospital: RoofPad | null) {
    this.lzY = ground(lz.x, lz.z);
    const dx = from.x - lz.x, dz = from.z - lz.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    this.x = lz.x + ux * 420; this.z = lz.z + uz * 420; this.y = this.lzY + 60;
    this.hover = { x: lz.x + ux * 40, z: lz.z + uz * 40, y: this.lzY + 24 };
    this.heading = this.approachHeading = Math.atan2(-ux, -uz);
    this.pad = hospital;
    this.exit = hospital ?? { x: lz.x - ux * 900, z: lz.z - uz * 900 };
    withAircraftModels((m) => {
      const model = m.heliModel(0xd8261c, 0xffffff, 0xf2f2f2);
      this.group.add(model.group);
      this.rotor = model.rotor; this.tail = model.tail;
    });
    const mk = (m: THREE.Material, x: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.3), m); b.position.set(x, 2.78, 0.3); return b; };
    this.group.add(mk(redMat, -0.5), mk(blueMat, 0.5));
    this.place();
    scene.add(this.group);
  }

  get done() { return this.phase === 'done'; }
  /** Rotorabwind: der Landeplatz wird beim Anflug und Abflug freigeblasen. */
  private wash(dt: number) {
    if ((this.dustT -= dt) > 0 || this.y - this.lzY > 14) return;
    this.dustT = 0.1;
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 5;
    this.hooks.dust(this.lz.x + Math.cos(a) * r, this.lz.z + Math.sin(a) * r);
  }
  private dist(p: { x: number; z: number }) { return Math.hypot(p.x - this.x, p.z - this.z); }
  private pitch = 0; private roll = 0; private px = NaN; private pz = NaN; private ph = 0;
  /** Lage setzen: Nase senkt sich bei Fahrt, Schräglage in Kurven (weich nachgeführt, am Boden flach). */
  private place(dt = 0) {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.y = this.heading;
    if (dt > 0 && !Number.isNaN(this.px)) {
      const v = Math.hypot(this.x - this.px, this.z - this.pz) / dt, rate = angDiff(this.heading, this.ph) / dt;
      const air = Math.min(1, Math.max(0, (this.y - this.lzY) / 2.5)), onPad = this.pad ? Math.min(1, Math.max(0, (this.y - this.pad.y) / 2.5)) : 1;
      const lift = this.phase === 'unload' ? 0 : Math.max(air, onPad * (this.phase === 'load' ? 0 : 1)), k = Math.min(1, dt * 2.5);
      this.pitch += (Math.min(0.2, v * 0.014) * lift - this.pitch) * k;
      this.roll += (Math.max(-0.3, Math.min(0.3, -rate * 0.22 * Math.min(1, v / 6))) * lift - this.roll) * k;
    }
    this.px = this.x; this.pz = this.z; this.ph = this.heading;
    this.group.rotation.x = this.pitch; this.group.rotation.z = this.roll;
  }
  private turn(to: number, dt: number, rate = 1.4) { const d = angDiff(to, this.heading); this.heading += Math.sign(d) * Math.min(Math.abs(d), rate * dt); }
  private fly(tx: number, tz: number, ty: number, speed: number, dt: number) {
    const dx = tx - this.x, dz = tz - this.z, dy = ty - this.y, d = Math.hypot(dx, dz);
    const s = Math.min(d, speed * dt);
    if (d > 0.01) { this.x += (dx / d) * s; this.z += (dz / d) * s; }
    this.y += Math.sign(dy) * Math.min(Math.abs(dy), Math.max(2, speed * 0.4) * dt);
    return d;
  }

  /** Ein Schritt. `cordonReady`: Landeplatz ist abgesperrt (erst dann landet er). */
  update(dt: number, cordonReady: boolean) {
    this.t += dt; this.flash += dt;
    this.rotor && (this.rotor.rotation.y += dt * this.rotorSpeed);
    this.tail && (this.tail.rotation.x += dt * this.rotorSpeed * 1.4);
    const on = Math.sin(this.flash * 12) > 0;
    redMat.color.setHex(on ? 0xff3020 : 0x300606); blueMat.color.setHex(on ? 0x050a30 : 0x3a6bff);
    switch (this.phase) {
      case 'approach': {
        const dx = this.hover.x - this.x, dz = this.hover.z - this.z, d = Math.hypot(dx, dz);
        this.turn(Math.atan2(dx, dz), dt, 1.2);
        this.fly(this.hover.x, this.hover.z, this.hover.y, Math.max(7, Math.min(CRUISE, d * 0.35 + 6)), dt);
        if (d < 3) { this.phase = 'hold'; this.t = 0; }
        break;
      }
      case 'hold': { // schwebt und wartet auf die Absperrung
        this.turn(Math.atan2(this.lz.x - this.x, this.lz.z - this.z), dt, 0.5);
        this.y = this.hover.y + Math.sin(this.t * 1.3) * 0.25;
        if (cordonReady || this.t > 90) { this.phase = 'land'; this.t = 0; }
        break;
      }
      case 'land': {
        const k = Math.min(1, this.t / 6);
        this.turn(this.approachHeading, dt, 0.8);
        this.fly(this.lz.x, this.lz.z, this.y, 6, dt);
        const h = this.y - this.lzY;
        this.y -= Math.min(h, Math.max(0.8, Math.min(LAND_RATE, h * 0.35)) * dt);
        this.wash(dt);
        void k;
        if (this.y - this.lzY < 0.03) {
          this.y = this.lzY; this.rotorSpeed = ROTOR_IDLE; this.phase = 'load'; this.t = 0;
          this.crew = new StretcherCrew(this.scene, this as never, this.patient, this.ground, this.obstacles, this.scene_, {});
        }
        break;
      }
      case 'load': {
        this.rotorSpeed += (ROTOR_IDLE - this.rotorSpeed) * Math.min(1, dt);
        if (this.crew?.update(dt) || this.t > 240) { this.crew?.dispose(); this.crew = null; this.phase = 'lift'; this.t = 0; this.rotorSpeed = ROTOR_FULL; }
        break;
      }
      case 'lift': {
        this.rotorSpeed += (ROTOR_FULL - this.rotorSpeed) * Math.min(1, dt * 0.8);
        this.wash(dt);
        if (this.t > 2.5) this.y += Math.min(6, (this.t - 2.5) * 2.5) * dt; // steigt senkrecht
        this.turn(Math.atan2(this.exit.x - this.x, this.exit.z - this.z), dt, 0.9);
        if (this.y - this.lzY > 22) { this.phase = 'away'; this.t = 0; }
        break;
      }
      case 'away': {
        this.turn(Math.atan2(this.exit.x - this.x, this.exit.z - this.z), dt, 1.0);
        const pad = this.pad;
        if (!pad) { const d = this.fly(this.exit.x, this.exit.z, this.lzY + 70, Math.min(CRUISE, 10 + this.t * 6), dt); if (d < 8 || this.t > 40) this.phase = 'done'; break; }
        const d = this.fly(pad.x, pad.z, pad.y + 30, Math.min(CRUISE, 10 + this.t * 6, 6 + this.dist(pad) * 0.3), dt);
        if (d < 6 || this.t > 90) { this.phase = 'hover'; this.t = 0; }
        break;
      }
      case 'hover': { // über dem Dach: ausrichten und sinken
        const pad = this.pad!;
        this.turn(this.approachHeading, dt, 0.8);
        this.fly(pad.x, pad.z, pad.y + 6, 5, dt);
        if (Math.hypot(pad.x - this.x, pad.z - this.z) < 0.5 && this.y - pad.y < 7) { this.phase = 'pad'; this.t = 0; }
        break;
      }
      case 'pad': {
        const pad = this.pad!, h = this.y - pad.y;
        this.fly(pad.x, pad.z, this.y, 3, dt);
        this.y -= Math.min(h, Math.max(0.6, Math.min(LAND_RATE, h * 0.35)) * dt);
        if (this.y - pad.y < 0.03) { this.y = pad.y; this.phase = 'unload'; this.t = 0; this.startUnload(); }
        break;
      }
      case 'unload': { // Patient wird übergeben, Rotor im Leerlauf
        this.rotorSpeed += (ROTOR_IDLE - this.rotorSpeed) * Math.min(1, dt);
        this.moveBed();
        if (this.t > 9) { this.dropBed(); this.phase = 'rise'; this.t = 0; this.rotorSpeed = ROTOR_FULL; }
        break;
      }
      case 'rise': {
        const pad = this.pad!;
        this.rotorSpeed += (ROTOR_FULL - this.rotorSpeed) * Math.min(1, dt * 0.8);
        if (this.t > 2) this.y += Math.min(6, (this.t - 2) * 2.5) * dt;
        if (this.y - pad.y > 22) { this.phase = 'leave'; this.t = 0; }
        break;
      }
      case 'leave': {
        const pad = this.pad!, ox = pad.x - this.lz.x, oz = pad.z - this.lz.z, o = Math.hypot(ox, oz) || 1;
        const tx = pad.x + (ox / o) * 900, tz = pad.z + (oz / o) * 900; // vom Unfallort weg, über die Stadt hinaus
        this.turn(Math.atan2(tx - this.x, tz - this.z), dt, 1.0);
        const d = this.fly(tx, tz, pad.y + 60, Math.min(CRUISE, 10 + this.t * 6), dt);
        if (d < 10 || this.t > 40) this.phase = 'done';
        break;
      }
      default: break;
    }
    this.place(dt);
  }

  /** Rückwärtiger Punkt der Kabine (lokal -z hinten), in Weltkoordinaten, `back` Meter hinter dem Heck. */
  private rear(back: number) {
    const d = this.spec.length / 2 + back, s = Math.sin(this.heading), c = Math.cos(this.heading);
    return { x: this.x - s * d, z: this.z - c * d };
  }
  private startUnload() {
    const bed = buildStretcher();
    // Patient unter einer Decke: liegt auf der Matratze (Gruppe `top` hängt mit an der Liegehöhe)
    const cover = gearGeometry('Abdecktuch', 0xe8e8e8), body = cover ? new THREE.Mesh(cover, gearMat) : new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 1.45), new THREE.MeshLambertMaterial({ color: 0xe8e8e8 }));
    if (cover) { body.scale.set(0.62, 0.8, 0.72); body.position.set(0, 0.24, -0.12); } else body.position.set(0, 0.2, -0.12);
    bed.userData.top.add(body);
    this.roofBed = bed; this.scene.add(bed);
    const look = { shirt: 0xe0401c, pants: 0x222833, skin: 0xe0b48c, scale: 1.08, top: 6 as const, accent: 0xd8e2e2 };
    this.roofMedics = [createHuman(look), createHuman({ ...look, skin: 0xc49068, hairStyle: 2, hair: 0x2a1c12 })];
    for (const m of this.roofMedics) this.scene.add(m.group);
    this.moveBed();
  }
  /** Die Trage rollt in 4 s vom Heck 5 m über das Dach zur Tür und bleibt dort stehen. */
  private moveBed() {
    const bed = this.roofBed, pad = this.pad;
    if (!bed || !pad) return;
    const k = Math.min(1, this.t / 4), e = k * k * (3 - 2 * k), p = this.rear(0.4 + e * 5);
    bed.position.set(p.x, pad.y, p.z);
    bed.rotation.y = this.heading;
    const moving = k < 1, hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    this.roofMedics.forEach((m, i) => { // einer am Kopfende (zur Kabine), einer am Fußende (voran)
      const d = (STRETCHER_LEN / 2 + 0.45) * (i === 0 ? 1 : -1), x = p.x + hx * d, z = p.z + hz * d;
      m.group.position.set(x, pad.y, z);
      m.group.rotation.y = this.heading + Math.PI; // beide schauen in Fahrtrichtung (vom Heck weg)
      m.grip(1); m.crouch(0); m.animate(moving ? 1.5 : 0, 1 / 60);
    });
  }
  private dropBed() {
    if (!this.roofBed) return;
    this.scene.remove(this.roofBed); this.roofBed = null;
    for (const m of this.roofMedics) this.scene.remove(m.group);
    this.roofMedics = [];
  }

  dispose() {
    this.dropBed();
    this.crew?.dispose(); this.crew = null;
    this.scene.remove(this.group);
  }
}
