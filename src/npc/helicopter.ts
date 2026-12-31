import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { terrainHeight } from '../world/terrain';
import { withAircraftModels } from '../vehicles/modelLoader';
import { AIR_HP, CRASH_G } from '../combat/airTarget';

export * from './heliRules';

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
  /** Lebenspunkte; bei 0 stürzt der Hubschrauber ab (`crashing`), nach dem Aufschlag ist `alive` false. */
  hp: number;
  readonly maxHp: number;
  crashing = false;
  /** Wird einmal beim Aufschlag gerufen (Explosion, Aufräumen). */
  onImpact: ((h: PoliceHeli) => void) | null = null;
  private fall = 0;
  /** Militärhubschrauber: olivgrün, ohne Blaulicht und Suchscheinwerfer. */
  readonly army: boolean;

  constructor(x: number, z: number, army = false, startY?: number, bodyColor?: number) {
    this.army = army;
    this.maxHp = this.hp = army ? AIR_HP.army : AIR_HP.heli;
    this.x = x; this.z = z; this.y = startY ?? terrainHeight(x, z) + 40;
    const g = this.group;
    withAircraftModels((m) => {
      const model = m.heliModel(bodyColor ?? (army ? 0x4a5a3a : 0x1b2a4a), army ? 0x2e3a24 : 0xe8ecf2, army ? 0x3e4a30 : 0xe8ecf2, army);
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
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
    this.cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 20, 1, true), coneMat);
    this.spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff3c0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.group.userData.parts = { red, blue };
  }

  /** Lichtkegel und Bodenfleck gehören in die Szene (nicht an den Hubschrauber, weil sie zum Ziel zeigen). */
  get extras(): THREE.Object3D[] { return [this.cone, this.spot]; }

  /** Schaden; beim ersten Treffer unter 0 Lebenspunkten beginnt der Absturz. */
  damage(n: number): 'hit' | 'killed' {
    if (this.crashing || !this.alive) return 'hit';
    this.hp -= n;
    if (this.hp > 0) return 'hit';
    this.crashing = true; this.fall = 0; this.cone.visible = this.spot.visible = false;
    return 'killed';
  }

  /** Absturz: dreht sich um die Hochachse, fällt immer schneller, schlägt auf dem Boden auf. */
  private crash(dt: number) {
    this.fall += CRASH_G * dt;
    this.y -= this.fall * dt;
    this.heading += dt * (3 + this.fall * 0.15);
    this.x += Math.sin(this.heading) * 4 * dt; this.z += Math.cos(this.heading) * 4 * dt;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.set(0.35, this.heading, 0.5, 'YXZ');
    this.rotor.rotation.y += dt * 25;
    if (this.y <= terrainHeight(this.x, this.z) + 1.2) { this.crashing = false; this.alive = false; this.onImpact?.(this); }
  }

  /** Fliegt im Auftrag der GSG 9 (`bonn/abseilen.ts`): `update` ruht, geführt wird über `schwebe`. */
  gast = false;
  /** Fliegt nach (gx, gz) auf Höhe `gy` und bleibt dort stehen, Nase nach `kurs`; liefert den Abstand (m). */
  schwebe(dt: number, gx: number, gz: number, gy: number, kurs: number): number {
    if (this.crashing) { this.crash(dt); return Infinity; }
    const dx = gx - this.x, dz = gz - this.z, d = Math.hypot(dx, dz), ziel = Math.min(34, d * 0.55), k = Math.min(1, dt * 1.4);
    this.tempo += (ziel - this.tempo) * k; const st = Math.min(d, this.tempo * dt); if (d > 0.01) { this.x += dx / d * st; this.z += dz / d * st; }
    this.y += (gy + Math.sin(this.angle += dt * 1.3) * 0.12 - this.y) * Math.min(1, dt * (d < 60 ? 0.9 : 0.4));
    const aim = d > 30 ? Math.atan2(dx, dz) : kurs, df = Math.atan2(Math.sin(aim - this.heading), Math.cos(aim - this.heading)); this.heading += df * Math.min(1, dt * 1.2);
    this.group.position.set(this.x, this.y, this.z); this.group.rotation.set(Math.max(-0.16, Math.min(0.2, (this.tempo - 8) * 0.008 * (d > 45 ? 1 : -1))) * Math.min(1, this.tempo / 10), this.heading, -df * 0.12 * Math.min(1, this.tempo / 10), 'YXZ');
    this.rotor.rotation.y += dt * 40; this.tailRotor.rotation.x += dt * 50; return Math.hypot(d, (gy - this.y) * 1.5);
  }
  private tempo = 20;
  /** Abstand zum Punkt (waagerecht). */
  distTo(x: number, z: number) { return Math.hypot(this.x - x, this.z - z); }

  /** Fliegt Kreise um das Ziel (tx, tz); ty = Bodenhöhe dort. `flash` lässt das Blaulicht wechseln. */
  /** `night` 0 Tag … 1 Nacht: Der Lichtkegel ist nur in der Dämmerung und nachts zu sehen. */
  update(dt: number, tx: number, tz: number, ty: number, flash: boolean, lit = true, maxSpeed = 30, night = 1) {
    if (this.crashing) { this.crash(dt); return; }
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
