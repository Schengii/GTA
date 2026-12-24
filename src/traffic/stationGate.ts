import * as THREE from 'three';
import { gearGeometry, gearMat, loadGear } from './gearModels';

/** Lichte Breite und Höhe (m) der Tore von Feuer- und Rettungswache, Zahl der Lamellen, Fahrzeit (s), Tiefe des Torblatts hinter der Fassade. */
export const GATE_W = 5, GATE_H = 3.72, GATE_TIME = 1.5;
const LEAVES = 4, INSET = 0.29, HALL_MID = 5.48;

/** Geteilte Materialien, erst beim ersten Tor angelegt (UUIDs verschöben den Zufallsstrom der Läufe mit `?seed`). */
let mats: { hall: THREE.Material; lamp: THREE.Material; dark: THREE.Material; box: THREE.BufferGeometry } | null = null;

/**
 * Sektionaltor einer Wache: Lamellen (`Torlamelle`, scripts/blender/absperrung.py) fahren hinter der Fassade hoch, dahinter liegt die
 * beleuchtete Fahrzeughalle. `hole` nimmt das Torblatt aus dem Gebäudemodell (false: nur der einfache Bau steht da, dann öffnet sich
 * eine dunkle Fläche). `want` hält das Tor offen; ist es wieder zu, meldet `update` true und das Gebäude bekommt sein Torblatt zurück.
 */
export class StationGate {
  readonly group = new THREE.Group();
  private readonly leaves: THREE.Mesh[] = [];
  private dark: THREE.Mesh | null = null;
  private hold = 1.5;
  /** 0 = zu, 1 = offen. */
  k = 0;
  constructor(private scene: THREE.Scene, x: number, y: number, z: number, ry: number, private tint: number, private hole: (on: boolean) => boolean) {
    mats ??= {
      hall: new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xa8a498 }), lamp: new THREE.MeshBasicMaterial({ color: 0xfff7e0 }),
      dark: new THREE.MeshBasicMaterial({ color: 0x101214 }), box: new THREE.BoxGeometry(1, 1, 1),
    };
    this.group.position.set(x, y, z); this.group.rotation.y = ry; this.group.name = 'wachentor';
    if (!this.furnish()) { void loadGear(); this.dark = new THREE.Mesh(mats.box, mats.dark); this.dark.position.z = 0.35; this.group.add(this.dark); }
    this.place();
    scene.add(this.group);
  }
  /** Halle und Lamellen einsetzen; false, solange die Modelle fehlen oder das feine Gebäude noch nicht steht (dann später noch einmal). */
  private furnish(): boolean {
    const m = mats!, hall = gearGeometry('Fahrzeughalle'), plain = gearGeometry('Torlamelle', this.tint), glass = gearGeometry('Torlamelle-Fenster', this.tint);
    if (!hall || !plain || !glass || !this.hole(true)) return false;
    const h = new THREE.Mesh(hall, m.hall); h.position.z = -HALL_MID; this.group.add(h);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(m.box, m.lamp); l.scale.set(0.13, 0.03, 8); l.position.set(s * 1.2, 3.82, -5.2); this.group.add(l); }
    for (let i = 0; i < LEAVES; i++) { const o = new THREE.Mesh(i === 2 ? glass : plain, gearMat); o.scale.set(GATE_W + 0.04, GATE_H / LEAVES / 0.85, 1); o.position.z = -INSET; this.leaves.push(o); this.group.add(o); }
    if (this.dark) { this.group.remove(this.dark); this.dark = null; }
    return true;
  }
  /** Tor (weiter) offen halten. */
  want(s = 0.6) { this.hold = Math.max(this.hold, s); }
  get open() { return this.k > 0.92; }
  private place() {
    const e = this.k * this.k * (3 - 2 * this.k);
    this.leaves.forEach((m, i) => { m.position.y = (i / LEAVES + e) * GATE_H; });
    if (this.dark) { this.dark.scale.set(GATE_W - 0.4, Math.max(0.01, 3.4 * e), 0.08); this.dark.position.y = 3.4 - 1.7 * e; }
  }
  /** true, sobald das Tor wieder zu ist. */
  update(dt: number): boolean {
    this.hold -= dt;
    if (this.dark) this.furnish();
    this.k = Math.max(0, Math.min(1, this.k + ((this.hold > 0 ? 1 : -1) * dt) / GATE_TIME));
    this.place();
    return this.hold <= 0 && this.k === 0;
  }
  dispose() { this.scene.remove(this.group); if (!this.dark) this.hole(false); }
}
