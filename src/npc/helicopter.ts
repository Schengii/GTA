import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { terrainHeight } from '../world/terrain';
import { withAircraftModels } from '../vehicles/modelLoader';

/** Hubschrauber ab 4 Sternen, Beschuss bei 5. */
export const heliForStars = (stars: number) => stars >= 4;
export const HELI_FIRE_RANGE = 70;
/**
 * Höchsttempo bei der Verfolgung (m/s): 4 Sterne 65 km/h, 5 Sterne 76 km/h. Wer im Zickzack durch die Stadt flieht, kommt netto
 * auf rund 18 bis 23 m/s: bei 4 Sternen reicht das knapp, bei 5 Sternen braucht es schnelle gerade Strecken oder Deckung
 * (Tunnel, Überführung, Parkhaus). Vorher 30 m/s: der Hubschrauber blieb dauerhaft über dem Spieler.
 */
export const heliSpeedFor = (stars: number) => (stars >= 5 ? 21 : 18);
/** Bis zu dieser Entfernung (m) hält der Scheinwerfer die Fahndung am Laufen. */
export const HELI_HOLD = 100;
/** Sichtweite des Suchscheinwerfers (m). */
export const HELI_SIGHT = 200;
export const HELI_DAMAGE = 2.5;

const whiteMat = new THREE.MeshLambertMaterial({ color: 0xe8ecf2 });
const darkMat = new THREE.MeshLambertMaterial({ color: 0x15171a });

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = ownGeometry(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  mesh.position.set(x, y, z);
  return mesh;
};

/**
 * Polizeihubschrauber: kreist um den Spieler, leuchtet mit einem Suchscheinwerfer (Lichtkegel und heller Fleck am Boden)
 * und beschießt den Spieler ab 5 Sternen. Spawnt außerhalb der Sichtweite und fliegt zum Spieler.
 */
/** Sichtbarkeit des Suchscheinwerfers je Nachtstärke: am Tag aus (sonst grauer Fleck am Boden), ab Dämmerung voll. */
export function searchlightGlow(night: number): number {
  return Math.min(1, Math.max(0, (night - 0.1) / 0.3));
}

export class PoliceHeli {
  readonly group = new THREE.Group();
  x: number; y: number; z: number;
  heading = 0;
  private rotor: THREE.Object3D = new THREE.Object3D();
  private tailRotor: THREE.Object3D = new THREE.Object3D();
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
    withAircraftModels((m) => {
      const model = m.heliModel(bodyColor ?? (army ? 0x4a5a3a : 0x1b2a4a), army ? 0x2e3a24 : 0xe8ecf2, army ? 0x3e4a30 : 0xe8ecf2);
      model.group.position.y = -1.45; // Modell steht auf den Kufen, der Hubschrauber rechnet von der Rumpfmitte
      g.add(model.group);
      this.rotor = model.rotor;
      this.tailRotor = model.tail;
    });
    if (!army) { // Suchscheinwerfer unter dem Bug und Kamerakugel
      g.add(box(0.35, 0.3, 0.35, darkMat, 0.55, -0.85, 1.4), box(0.3, 0.3, 0.3, whiteMat, -0.55, -0.85, 1.6));
    }
    // Blaulicht
    const red = box(0.3, 0.14, 0.3, new THREE.MeshBasicMaterial({ color: 0xff3020 }), 0.45, 1.45, -1.2);
    const blue = box(0.3, 0.14, 0.3, new THREE.MeshBasicMaterial({ color: 0x3a6bff }), -0.45, 1.45, -1.2);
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
  /** `night` 0 Tag … 1 Nacht: Der Lichtkegel ist nur in der Dämmerung und nachts zu sehen. */
  update(dt: number, tx: number, tz: number, ty: number, flash: boolean, lit = true, maxSpeed = 30, night = 1) {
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
    const glow = searchlightGlow(night);
    (this.cone.material as THREE.MeshBasicMaterial).opacity = 0.09 * glow;
    (this.spot.material as THREE.MeshBasicMaterial).opacity = 0.35 * glow;
    this.cone.visible = this.spot.visible = !this.leaving && lit && !this.army && glow > 0;
    if (this.leaving && this.y > ty + 100 && this.distTo(tx, tz) > 300) this.alive = false;
  }
}
