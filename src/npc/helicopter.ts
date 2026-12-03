import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { terrainHeight } from '../world/terrain';

/** Hubschrauber ab 4 Sternen, Beschuss bei 5. */
export const heliForStars = (stars: number) => stars >= 4;
export const HELI_FIRE_RANGE = 70;
/** Höchsttempo bei der Verfolgung (m/s): bei 4 Sternen 86 km/h, damit schnelle Flucht im Auto gelingt; bei 5 Sternen 108 km/h. */
export const heliSpeedFor = (stars: number) => (stars >= 5 ? 30 : 24);
export const HELI_DAMAGE = 2.5;

const policeBody = new THREE.MeshLambertMaterial({ color: 0x1b2a4a });
const armyMat = new THREE.MeshLambertMaterial({ color: 0x4a5a3a });
const whiteMat = new THREE.MeshLambertMaterial({ color: 0xe8ecf2 });
const darkMat = new THREE.MeshLambertMaterial({ color: 0x15171a });
const glassMat = new THREE.MeshLambertMaterial({ color: 0x6fa8c8 });

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = ownGeometry(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  mesh.position.set(x, y, z);
  return mesh;
};

/**
 * Polizeihubschrauber: kreist um den Spieler, leuchtet mit einem Suchscheinwerfer (Lichtkegel und heller Fleck am Boden)
 * und beschießt den Spieler ab 5 Sternen. Spawnt außerhalb der Sichtweite und fliegt zum Spieler.
 */
export class PoliceHeli {
  readonly group = new THREE.Group();
  x: number; y: number; z: number;
  heading = 0;
  private rotor: THREE.Group;
  private tailRotor: THREE.Mesh;
  private cone: THREE.Mesh;
  private spot: THREE.Mesh;
  private angle = Math.random() * Math.PI * 2;
  /** Sekunden bis zum nächsten Schuss. */
  fireCd = 2;
  /** Zieht ab (Fahndung vorbei). */
  leaving = false;
  alive = true;
  /** Militärhubschrauber: olivgrün, ohne Blaulicht und Suchscheinwerfer. */
  readonly army: boolean;

  constructor(x: number, z: number, army = false, startY?: number, bodyColor?: number) {
    this.army = army;
    this.x = x; this.z = z; this.y = startY ?? terrainHeight(x, z) + 40;
    const g = this.group;
    const bodyMat = bodyColor !== undefined ? new THREE.MeshLambertMaterial({ color: bodyColor }) : army ? armyMat : policeBody;
    g.add(box(2.2, 1.8, 4.6, bodyMat, 0, 0, 0)); // Rumpf
    g.add(box(2.0, 0.7, 3.0, whiteMat, 0, -0.7, 0.2)); // Unterseite
    g.add(box(1.8, 0.9, 1.5, glassMat, 0, 0.35, 1.9)); // Kanzel
    g.add(box(0.5, 0.6, 5.2, bodyMat, 0, 0.5, -4.4)); // Heckausleger
    g.add(box(0.2, 1.4, 0.8, bodyMat, 0, 1.0, -6.7)); // Leitwerk
    g.add(box(0.3, 0.3, 2.4, darkMat, 0.9, -1.4, 0.4)); g.add(box(0.3, 0.3, 2.4, darkMat, -0.9, -1.4, 0.4)); // Kufen
    g.add(box(0.14, 0.9, 0.14, darkMat, 0.9, -1.0, 0.4)); g.add(box(0.14, 0.9, 0.14, darkMat, -0.9, -1.0, 0.4));
    g.add(box(0.5, 0.5, 0.5, darkMat, 0, 1.15, 0)); // Rotormast
    // Hauptrotor (drehend)
    this.rotor = new THREE.Group();
    this.rotor.position.y = 1.5;
    this.rotor.add(box(11, 0.06, 0.35, darkMat), box(0.35, 0.06, 11, darkMat));
    g.add(this.rotor);
    this.tailRotor = box(0.06, 2.2, 0.25, darkMat, 0.3, 1.0, -6.8);
    g.add(this.tailRotor);
    // Blaulicht
    const red = box(0.4, 0.2, 0.4, new THREE.MeshBasicMaterial({ color: 0xff3020 }), 0.7, 1.05, 0.2);
    const blue = box(0.4, 0.2, 0.4, new THREE.MeshBasicMaterial({ color: 0x3a6bff }), -0.7, 1.05, 0.2);
    g.add(red, blue);
    // Suchscheinwerfer: Lichtkegel nach unten (additiv) und Lichtfleck am Boden
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 20, 1, true), coneMat);
    this.spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.group.userData.parts = { red, blue };
  }

  /** Lichtkegel und Bodenfleck gehören in die Szene (nicht an den Hubschrauber, weil sie zum Ziel zeigen). */
  get extras(): THREE.Object3D[] { return [this.cone, this.spot]; }

  /** Abstand zum Punkt (waagerecht). */
  distTo(x: number, z: number) { return Math.hypot(this.x - x, this.z - z); }

  /** Fliegt Kreise um das Ziel (tx, tz); ty = Bodenhöhe dort. `flash` lässt das Blaulicht wechseln. */
  update(dt: number, tx: number, tz: number, ty: number, flash: boolean, lit = true, maxSpeed = 30) {
    if (!this.leaving) this.angle += dt * 0.5; // beim Abziehen in feste Richtung davonfliegen
    const R = this.leaving ? 400 : 22;
    const gx = tx + Math.cos(this.angle) * R, gz = tz + Math.sin(this.angle) * R;
    const d = Math.hypot(gx - this.x, gz - this.z);
    const sp = Math.min(d * 1.2, this.leaving ? 38 : maxSpeed);
    if (d > 0.5) { this.x += ((gx - this.x) / d) * sp * dt; this.z += ((gz - this.z) / d) * sp * dt; }
    const wantY = Math.max(terrainHeight(this.x, this.z), ty) + (this.leaving ? 120 : 30);
    this.y += (wantY - this.y) * Math.min(1, dt * 0.8);
    // Blickrichtung zum Ziel, leicht nach vorn geneigt
    const aim = Math.atan2(tx - this.x, tz - this.z);
    this.heading += Math.atan2(Math.sin(aim - this.heading), Math.cos(aim - this.heading)) * Math.min(1, dt * 1.5);
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.set(0.08, this.heading, Math.sin(this.angle * 3) * 0.04, 'YXZ');
    this.rotor.rotation.y += dt * 40;
    this.tailRotor.rotation.x += dt * 50;
    const parts = this.group.userData.parts as { red: THREE.Mesh; blue: THREE.Mesh };
    if (this.army) { (parts.red.material as THREE.MeshBasicMaterial).color.setHex(0x1a2a14); (parts.blue.material as THREE.MeshBasicMaterial).color.setHex(0x1a2a14); }
    else {
      (parts.red.material as THREE.MeshBasicMaterial).color.setHex(flash ? 0xff3020 : 0x300000);
      (parts.blue.material as THREE.MeshBasicMaterial).color.setHex(flash ? 0x000a30 : 0x3a6bff);
    }
    // Scheinwerfer: vom Hubschrauber auf das Ziel
    const len = Math.max(1, this.y - 1.5 - ty);
    const ox = this.x, oy = this.y - 1.4, oz = this.z;
    const midX = (ox + tx) / 2, midY = (oy + ty) / 2, midZ = (oz + tz) / 2;
    const dir = new THREE.Vector3(tx - ox, ty - oy, tz - oz);
    const L = dir.length() || 1;
    this.cone.position.set(midX, midY, midZ);
    this.cone.scale.set(3.4, L, 3.4);
    this.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize()); // Kegelspitze (+y) zeigt zum Hubschrauber, Öffnung zum Ziel
    this.spot.position.set(tx, ty + 0.06, tz);
    this.spot.scale.setScalar(4.2 + len * 0.02);
    this.cone.visible = this.spot.visible = !this.leaving && lit && !this.army;
    if (this.leaving && this.y > ty + 100 && this.distTo(tx, tz) > 300) this.alive = false;
  }
}
