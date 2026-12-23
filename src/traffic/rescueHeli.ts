import * as THREE from 'three';
import { withAircraftModels } from '../vehicles/modelLoader';
import { createHuman, type Human } from '../npc/human';
import { carModel } from '../vehicles/carData';
import { gear } from './emsGear';
import { BODY_LEN, HANDLE, SLOTS, StretcherCrew, buildStretcher, medicLook, type CrewBox, type CrewPatient } from './stretcher';

/**
 * Rettungshubschrauber: fliegt aus der Ferne an, schwebt über dem Landeplatz, bis die Polizei ihn abgesperrt hat, landet,
 * die Besatzung holt den Schwerverletzten mit der Trage vom Unfallort, lädt ihn über die Hecktüren ein (`StretcherCrew`),
 * hebt ab und fliegt zum Krankenhaus. Auf dem Dach schiebt die Besatzung die Trage in das Aufzughaus (`LIFT`).
 * Modell mit Türschalen am Heck, Kabine und Pilot: `rescueHeliModel` in `vehicles/aircraftModels.ts`.
 */
export type HeliPhase = 'approach' | 'hold' | 'land' | 'load' | 'lift' | 'away' | 'hover' | 'pad' | 'unload' | 'rise' | 'leave' | 'done';
/** Landeplatz auf dem Dach des Krankenhauses (Mitte und Höhe der Landefläche). */
export interface RoofPad { x: number; z: number; y: number }

const CRUISE = 48, LAND_RATE = 3.2, ROTOR_FULL = 42, ROTOR_IDLE = 16;
const beaconMat = new THREE.MeshBasicMaterial({ color: 0x400000 }), strobeMat = new THREE.MeshBasicMaterial({ color: 0x55585c }), blueMat = new THREE.MeshBasicMaterial({ color: 0x000a40 });
/** Auf dem Dach steht die Nase nach Osten: Das Heck zeigt zum Aufzughaus. */
const PAD_HEADING = Math.PI / 2;
/** Aufzughaus auf dem Krankenhausdach (`addHospital` in `world/civic.ts`): Mitte der Öffnung (Ostseite) und Tiefe, ab Mitte der Landefläche. */
export const LIFT = { x: -14.2, z: 5.5, depth: 3 };
/** Ablauf der Übergabe (s): Türen, Trage heraus, Tempo der Trage (m/s), Ende. */
const UNLOAD = { doors: 1.3, out: 2.6, pull: 1.7, speed: 1.9, shut: 7.2, end: 12.5 };
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class RescueHeli {
  readonly group = new THREE.Group();
  phase: HeliPhase = 'approach';
  x: number; z: number; y: number; heading: number;
  /** Zum `StretcherCrew`: Kabine zwischen Nasenansatz und Türschalen (Länge/Breite) und Türöffnung. */
  readonly spec = { length: 4.74, width: 1.9 };
  get gateSpec() { return carModel('Rettungshubschrauber')?.gate; }
  private gate = 0;
  private swing: ((k: number) => void) | null = null;
  /** Türschalen am Heck: 0 zu, 1 offen. */
  setGate(k: number) { this.gate = k; this.swing?.(k); }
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
  /** Trage mit Patient, die auf dem Dach aus dem Heck rollt (nur während `unload`), ihr Weg und ihre Richtung (Kopfende). */
  private roofBed: ReturnType<typeof buildStretcher> | null = null;
  private roofPath: { x: number; z: number }[] = [];
  private bedH = 0;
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
      const model = m.rescueHeliModel();
      this.group.add(model.group);
      this.rotor = model.rotor; this.tail = model.tail; this.swing = model.setGate; model.setGate(this.gate);
    });
    // Rote Zusammenstoßlichter oben und unten, weiße Blitzer an Leitwerk und Kufen, Blaulicht vorn unter der Kanzel
    for (const [mat, r, x, y, z] of [[beaconMat, 0.09, 0, 2.95, -1.55], [beaconMat, 0.08, 0, 0.53, -0.4], [strobeMat, 0.07, 0, 4.27, -7.57], [strobeMat, 0.05, 1.16, 0.12, -1.8], [strobeMat, 0.05, -1.16, 0.12, -1.8], [blueMat, 0.07, 0.3, 0.63, 2.55], [blueMat, 0.07, -0.3, 0.63, 2.55]] as const) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 7), mat); b.position.set(x, y, z); this.group.add(b);
    }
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
    const f = this.flash % 1.1; // Doppelblitz
    beaconMat.color.setHex(this.flash % 1 < 0.45 ? 0xff3020 : 0x4a0a08);
    strobeMat.color.setHex(f < 0.06 || (f > 0.16 && f < 0.22) ? 0xffffff : 0x55585c);
    blueMat.color.setHex(Math.sin(this.flash * 12) > 0 ? 0x3a6bff : 0x050a30);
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
          this.crew = new StretcherCrew(this.scene, this, this.patient, this.ground, this.obstacles, this.scene_, {});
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
        this.turn(PAD_HEADING, dt, 0.8);
        this.fly(pad.x, pad.z, pad.y + 6, 5, dt);
        if (Math.hypot(pad.x - this.x, pad.z - this.z) < 0.5 && this.y - pad.y < 7 && Math.abs(angDiff(PAD_HEADING, this.heading)) < 0.05) { this.phase = 'pad'; this.t = 0; }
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
        this.moveBed(dt);
        if (this.t > UNLOAD.end) { this.dropBed(); this.phase = 'rise'; this.t = 0; this.rotorSpeed = ROTOR_FULL; }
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
  /** Dachhöhe: Die Landefläche (12 x 12 m) liegt 11 cm über dem Dach. */
  private roofY(x: number, z: number) { const p = this.pad!, d = Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - 6; return p.y - 0.11 * Math.max(0, Math.min(1, d / 0.5)); }
  private startUnload() {
    const pad = this.pad!, bed = buildStretcher(), body = createHuman({ shirt: 0x6a7a9a, pants: 0x3a3a44, skin: 0xe0b48c, scale: 1.1, top: 2, accent: 0xe8e8e8 }), belts = gear('Rolltrage-Gurte');
    // Patient liegt zugedeckt und angegurtet auf der Matratze (`top` hängt an der Liegehöhe)
    body.fall(1); body.rest(1); body.animate(0, 0);
    body.group.position.set(0, 0.1, -(BODY_LEN / 2 - 0.02)); body.group.rotation.y = Math.PI;
    belts.rotation.y = Math.PI; belts.position.set(0, -0.1, 0.075 - 1);
    body.group.add(belts);
    bed.userData.top.add(body.group);
    this.roofBed = bed; this.bedH = this.heading; this.scene.add(bed);
    this.roofMedics = [createHuman(medicLook(0)), createHuman(medicLook(1))];
    for (const m of this.roofMedics) this.scene.add(m.group);
    const lift = { x: pad.x + LIFT.x, z: pad.z + LIFT.z };
    this.roofPath = [this.rear(-SLOTS[0]), this.rear(2.3), { x: lift.x + 3, z: lift.z }, { x: lift.x - LIFT.depth / 2, z: lift.z }];
    this.moveBed(0);
  }
  /** Weg der Trage nach `s` Metern: Punkt und Fahrtrichtung. */
  private along(s: number) {
    const p = this.roofPath;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], d = Math.hypot(b.x - a.x, b.z - a.z);
      if (s <= d || i === p.length - 1) { const k = Math.min(1, s / d); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h: Math.atan2(b.x - a.x, b.z - a.z), end: s >= d }; }
      s -= d;
    }
    return { ...p[0], h: this.heading + Math.PI, end: true };
  }
  /** Besatzung kommt zum Heck, öffnet die Türschalen, zieht die Trage heraus und schiebt sie in das Aufzughaus. */
  private moveBed(dt: number) {
    const bed = this.roofBed, t = this.t, U = UNLOAD;
    if (!bed) return;
    this.setGate(smooth((t - U.doors + 0.9) / 1.1) * (1 - smooth((t - U.shut) / 1.1)));
    const first = SLOTS[0] + 2.3, pull = smooth((t - U.doors - 0.4) / U.pull), rolled = Math.max(0, t - U.out - U.pull * 0.4), s = first * pull + Math.max(0, rolled - 0.6) * U.speed, p = this.along(s);
    const inside = smooth((SLOTS[0] - s + 1) / 1.5), g = this.gateSpec, y = this.roofY(p.x, p.z);
    this.bedH += Math.sign(angDiff(p.h + Math.PI, this.bedH)) * Math.min(Math.abs(angDiff(p.h + Math.PI, this.bedH)), 1.5 * dt); // Fußende voran
    bed.position.set(p.x, y + ((g?.y0 ?? 0.7) + 0.045) * inside, p.z);
    bed.rotation.y = this.bedH;
    bed.userData.setLift(1 - inside);
    const moving = pull > 0 && !p.end, hx = Math.sin(this.bedH), hz = Math.cos(this.bedH);
    this.roofMedics.forEach((m, i) => { // 1 zieht am Fußende, 0 schiebt am Kopfende
      const d = i ? -(HANDLE + 0.27) : HANDLE + 0.4, side = i ? -1 : 1, wait = this.rear(1.3), c = Math.cos(this.heading), sn = Math.sin(this.heading);
      const grip = { x: p.x + hx * d, z: p.z + hz * d }, spot = { x: wait.x + c * side * 0.85, z: wait.z - sn * side * 0.85 };
      const start = this.rear(-2.6), from = { x: start.x + c * side * 1.5, z: start.z - sn * side * 1.5 }, bend = { x: wait.x + c * side * 1.5, z: wait.z - sn * side * 1.5 };
      const on = i ? smooth((t - U.doors) / 0.6) : smooth((s - first + 1) / 1.2); // an den Griff treten
      const w = Math.min(1, t / (U.doors - 0.1)), a = w < 0.75 ? from : bend, b = w < 0.75 ? bend : spot, k = w < 0.75 ? w / 0.75 : (w - 0.75) / 0.25;
      const x0 = a.x + (b.x - a.x) * k, z0 = a.z + (b.z - a.z) * k, x = x0 + (grip.x - x0) * on, z = z0 + (grip.z - z0) * on;
      const v = dt > 0 ? Math.hypot(x - m.group.position.x, z - m.group.position.z) / dt : 0, walk = w < 1 ? Math.atan2(b.x - a.x, b.z - a.z) : this.heading;
      const face = on > 0.5 ? (i && s < first * 0.98 ? this.heading : this.bedH + Math.PI) : walk, turn = angDiff(face, m.group.rotation.y);
      m.group.position.set(x, this.roofY(x, z), z);
      m.group.rotation.y = dt > 0 ? m.group.rotation.y + Math.sign(turn) * Math.min(Math.abs(turn), 5 * dt) : walk;
      m.grip(on > 0.5 ? 1 : 0, i && s >= first * 0.98 ? -1 : 1);
      m.animate(moving || v > 0.3 ? Math.min(3, v) : 0, dt);
    });
  }
  private dropBed() {
    if (!this.roofBed) return;
    this.scene.remove(this.roofBed); this.roofBed = null; this.setGate(0);
    for (const m of this.roofMedics) this.scene.remove(m.group);
    this.roofMedics = [];
  }

  dispose() {
    this.dropBed();
    this.crew?.dispose(); this.crew = null;
    this.scene.remove(this.group);
  }
}
