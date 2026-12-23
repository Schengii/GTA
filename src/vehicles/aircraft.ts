import * as THREE from 'three';
import { withAircraftModels } from './modelLoader';

/** Bauform der Propellermaschinen: Schulterdecker, Tiefdecker, Doppeldecker, Ultraleicht. */
export type PlaneVariant = 'high' | 'low' | 'biplane' | 'ultra';

/** Flugzeug (Modell wird nachgeladen), Nase nach +z, Ursprung am Boden unter dem Rumpf. s = Maßstab; userData.prop = Propeller. */
export function buildPlane(color: number, jet: boolean, s: number, military = false, variant: PlaneVariant = 'high') {
  const g = new THREE.Group();
  g.scale.setScalar(s);
  withAircraftModels((m) => {
    const model = m.planeModel(color, jet, 1, military, variant);
    g.add(model);
    g.userData.prop = model.userData.prop;
    if (military) g.add(m.militaryStores(jet ? 'jet' : 'prop'));
  });
  return g;
}

/** Hubschrauber (Modell wird nachgeladen), Nase nach +z; userData.rotor und userData.tail sind die Rotoren. */
export function buildHeli(color: number, military = false, attack = false, rescue = false) {
  const g = new THREE.Group();
  withAircraftModels((m) => {
    const model = rescue ? m.rescueHeliModel() : m.heliModel(color, military ? 0x2e3a24 : 0x2a3a5a, military ? 0x3e4a30 : undefined, attack);
    g.add(model.group);
    g.userData.rotor = model.rotor; g.userData.tail = model.tail;
    if (military && !attack) g.add(m.militaryStores('heli')); // der Kampfhubschrauber trägt sie im Modell;
  });
  return g;
}

/** Steuereingaben: alle Achsen von -1 bis 1. */
export interface FlightInput {
  /** Gas (Flugzeug) bzw. Steigen (Hubschrauber) */
  throttle: number;
  /** Nase hoch = +1 (Flugzeug); vorwärts neigen = +1 (Hubschrauber) */
  pitch: number;
  /** nach rechts = +1 */
  turn: number;
}

export type AircraftKind = 'plane' | 'heli';

/**
 * Fliegendes Fahrzeug mit einfacher Arcade-Flugphysik (kein Strömungsmodell):
 * Flugzeug braucht Fahrt zum Abheben und sinkt unter Mindestgeschwindigkeit, Hubschrauber steigt und sinkt auf Knopfdruck.
 * Harte Landung (zu schnell sinkend, schief, Nase voran) endet mit Absturz.
 */
export class Aircraft {
  readonly group: THREE.Group;
  x: number; y: number; z: number;
  heading: number;
  pitch = 0;
  roll = 0;
  /** Fahrt entlang der Blickrichtung (m/s). */
  speed = 0;
  vy = 0;
  /** Gashebel 0..1 (Flugzeug). */
  throttle = 0;
  crashed = false;
  /** Panzerung: so viele Treffer übersteht die Maschine, bevor sie abstürzt (0 = zivil). */
  armor = 0;
  hits = 0;
  private shield = 0;
  /** Treffer abfangen: true = die Panzerung hält (danach 2 s Schutz zum Wegsteuern). */
  absorb(): boolean {
    if (this.shield > 0) return true;
    if (this.hits >= this.armor) return false;
    this.hits++; this.shield = 2; this.vy = Math.max(this.vy, 6);
    return true;
  }
  private rotorSpin = 0;

  constructor(readonly kind: AircraftKind, readonly name: string, readonly home: { x: number; z: number; y: number; heading: number }, color: number, opts: { jet?: boolean; scale?: number; speed?: number; military?: boolean; attack?: boolean; variant?: PlaneVariant } = {}) {
    this.speedMul = opts.speed ?? 1;
    this.group = kind === 'plane' ? buildPlane(color, opts.jet ?? false, opts.scale ?? 1, opts.military, opts.variant) : buildHeli(color, opts.military, opts.attack, name === 'Rettungshubschrauber');
    this.x = home.x; this.y = home.y; this.z = home.z; this.heading = home.heading;
    this.sync();
  }

  get stallSpeed() { return 26; }
  /** Faktor auf die Höchstgeschwindigkeit (Militärmaschinen sind schneller). */
  readonly speedMul: number;
  get maxSpeed() { return (this.kind === 'plane' ? 62 : 32) * this.speedMul; }
  /** Fahrwerk am Boden. */
  onGround(ground: number) { return this.y <= ground + 0.25; }

  /** Am Boden gegen ein Hindernis gerollt: zurück auf (x, z), steht still, Gas weg. */
  bump(x: number, z: number) {
    this.x = x; this.z = z; this.speed = 0; this.throttle = 0;
    this.sync();
  }

  /** Zurück zum Abstellplatz (nach Absturz). */
  reset() {
    this.x = this.home.x; this.y = this.home.y; this.z = this.home.z; this.heading = this.home.heading;
    this.pitch = this.roll = this.speed = this.vy = this.throttle = 0;
    this.crashed = false;
    this.hits = this.shield = 0;
    this.sync();
  }

  /** Ein Zeitschritt; `ground` = tragende Höhe unter dem Fluggerät. Gibt true zurück, wenn es abgestürzt ist. */
  update(dt: number, input: FlightInput, ground: number, piloted: boolean): boolean {
    const inp = piloted ? input : { throttle: 0, pitch: 0, turn: 0 };
    const grounded = this.onGround(ground);
    this.shield = Math.max(0, this.shield - dt);
    if (this.kind === 'plane') this.updatePlane(dt, inp, ground, grounded, piloted);
    else this.updateHeli(dt, inp, ground, grounded, piloted);
    const { prop, rotor, tail } = this.group.userData as { prop?: THREE.Object3D; rotor?: THREE.Object3D; tail?: THREE.Object3D };
    if (prop) prop.rotation.z += dt * this.throttle * 60;
    if (rotor) { this.rotorSpin += dt * (piloted || this.y > ground + 0.3 ? 40 : 0); rotor.rotation.y = this.rotorSpin; if (tail) tail.rotation.x = this.rotorSpin * 1.2; }
    // Boden
    if (this.y <= ground) {
      const k = this.armor ? 1.6 : 1; // verstärktes Fahrwerk
      const hard = this.vy < -9 * k || Math.abs(this.roll) > 0.55 * k || this.pitch < -0.4 * k;
      if (hard && piloted && !this.crashed) { this.crashed = true; return true; }
      this.y = ground; if (this.vy < 0) this.vy = 0;
    }
    this.y = Math.min(this.y, ground + 450);
    this.sync();
    return false;
  }

  private updatePlane(dt: number, inp: FlightInput, ground: number, grounded: boolean, piloted: boolean) {
    this.throttle = Math.max(0, Math.min(1, this.throttle + inp.throttle * 0.4 * dt));
    if (!piloted) this.throttle = 0;
    // Steigen kostet Fahrt, Sturzflug bringt welche (Nase hoch 0,32 rad = etwa -12 m/s Zielfahrt); am Boden keine Kopplung
    const target = Math.max(0, this.throttle * this.maxSpeed - (grounded ? 0 : Math.sin(this.pitch) * 38));
    const rate = target > this.speed ? 6 : grounded ? 6 : 3;
    this.speed += Math.sign(target - this.speed) * Math.min(Math.abs(target - this.speed), rate * dt);
    const lift = Math.max(0, Math.min(1, (this.speed - (this.stallSpeed - 6)) / 12));
    if (grounded) {
      this.heading -= inp.turn * 0.55 * Math.min(1, this.speed / 8) * Math.min(1, 14 / Math.max(this.speed, 14)) * dt * 2;
      this.roll += (0 - this.roll) * Math.min(1, dt * 6);
      // Rotation: Nase hoch erst mit genug Fahrt
      const want = inp.pitch > 0 && this.speed > this.stallSpeed ? 0.3 * inp.pitch : 0;
      this.pitch += (want - this.pitch) * Math.min(1, dt * 2.5);
      this.vy = this.speed > this.stallSpeed + 2 && this.pitch > 0.12 ? Math.sin(this.pitch) * this.speed * 0.8 : 0;
      this.y += this.vy * dt;
    } else {
      this.pitch += (inp.pitch * 0.32 - this.pitch) * Math.min(1, dt * 1.6);
      if (inp.pitch === 0) this.pitch += (0.04 - this.pitch) * Math.min(1, dt * 0.8);
      this.roll += (inp.turn * 0.7 - this.roll) * Math.min(1, dt * 2.2);
      this.heading -= Math.tan(this.roll) * 0.55 * (Math.min(this.speed, 40) / 40) * dt * 1.4;
      const climb = Math.sin(this.pitch) * this.speed * lift;
      const sink = (1 - lift) * (7 + Math.max(0, this.stallSpeed - this.speed) * 0.3);
      this.vy += (climb - sink - this.vy) * Math.min(1, dt * 1.8);
      this.y += this.vy * dt;
      // ohne Fahrt kippt die Nase
      if (lift < 0.5) this.pitch += (-0.35 - this.pitch) * Math.min(1, dt * 0.8);
    }
    this.x += Math.sin(this.heading) * Math.cos(this.pitch) * this.speed * dt;
    this.z += Math.cos(this.heading) * Math.cos(this.pitch) * this.speed * dt;
    void ground;
  }

  private updateHeli(dt: number, inp: FlightInput, ground: number, grounded: boolean, piloted: boolean) {
    const climbTarget = inp.throttle * 7;
    this.vy += (climbTarget - this.vy) * Math.min(1, dt * 1.6);
    if (grounded && climbTarget <= 0 && this.vy < 0) this.vy = 0;
    this.y += this.vy * dt;
    const airborne = this.y > ground + 0.5;
    const fwdTarget = airborne ? inp.pitch * this.maxSpeed : 0;
    this.speed += (fwdTarget - this.speed) * Math.min(1, dt * (airborne ? 0.9 : 3));
    this.heading -= inp.turn * 1.15 * dt * (airborne || Math.abs(this.speed) > 1 ? 1 : 0.4);
    this.pitch += (inp.pitch * 0.25 - this.pitch) * Math.min(1, dt * 2);
    this.roll += (inp.turn * 0.18 - this.roll) * Math.min(1, dt * 2);
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;
    void piloted;
  }

  private sync() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.set(-this.pitch, this.heading, this.roll);
  }
}
