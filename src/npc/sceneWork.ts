import * as THREE from 'three';
import { gearGeometry, gearMesh } from '../traffic/gearModels';
import { ownRandom } from '../ownRandom';
import type { Vehicle } from '../vehicles/vehicle';
import type { Human } from './human';
import { pose, type Arm } from './pose';
import { TrunkLid, axes } from './spikeCrew';

/**
 * Tatortarbeit der Sonderkommission (`taskForce.ts`): Die Spurensicherung holt den Koffer aus dem Wagen, klappt ihn auf, stellt
 * nummerierte Tafeln auf, pinselt Spuren ein und bringt Beweisbeutel zum Koffer. Der Fotograf stellt den Laserscanner auf und
 * fotografiert dann Tafel für Tafel. Der Einsatzleiter arbeitet am Tablet und telefoniert, der Ermittler zeigt die Dienstmarke und
 * schreibt mit. Zum Schluss wird alles wieder eingepackt. Jede Rolle ist ein Ablauf (Generator, ein `yield` je Bild).
 * Modelle: `scripts/blender/spurensicherung.py` in `traffic/gear.bin`; ohne sie stehen einfache Quader.
 */
export type Task = Generator<void, void, number>;
export interface Actor { h: Human }
/** Schritt zum Punkt mit Blick auf (fx, fz); true am Ziel. */
export type StepTo<A extends Actor> = (m: A, x: number, z: number, fx: number, fz: number, dt: number) => boolean;

/** Spurentafeln um das Opfer (Versatz in m). */
export const MARKS = [[0.9, 0.4], [-0.7, 1.2], [-1.3, -0.5], [0.5, -1.4], [1.7, -0.2]] as const;
/** Platz des Koffers und des Scanners (Versatz zum Opfer). */
const CASE_AT = [2.3, -1.9], SCAN_AT = [-2.5, 2.3];
const LID_OPEN = -1.95, SCAN_SPEED = 0.55, HEAD_Y = 1.36;

const CAMERA_R: Arm = [-1.171, 0.115, -2.014, 0.487], CAMERA_L: Arm = [-0.965, 0.167, -1.934, 0.609];
const PAD_L: Arm = [0.009, 0.134, -1.721, 0.404], PEN_R: Arm = [-0.429, -0.009, -1.636, 0.706], BADGE_R: Arm = [-1.027, 0.06, -1.242, 0.414];
const REACH: Arm = [-1.0, 0.12, -0.45], POINT: Arm = [-1.35, 0.25, -0.1];
type Place = readonly [pos: readonly [number, number, number], rot: readonly [number, number, number]];
/** Lage der Gegenstände in der Hand, passend zu den Armhaltungen. */
const IN_HAND = {
  camera: [[-0.077, -0.067, -0.03], [-3.01, 0.279, -0.419]], pad: [[0.026, -0.109, 0.036], [0.81, -0.145, -0.4]], pen: [[-0.015, -0.044, -0.008], [2.684, 0.393, -1.102]],
  tablet: [[0.07, -0.123, 0.044], [0.738, -0.052, -0.287]], badge: [[0.026, -0.055, 0.039], [2.325, 0.258, -0.333]],
  brush: [[-0.01, -0.06, 0.01], [0, 0, 0]], bag: [[0, -0.03, 0.02], [0, 0, 0]], marker: [[0, -0.24, 0.02], [0, 0, 0]], tripod: [[0.06, -0.62, 0.02], [0, 0, 0]],
} as const satisfies Record<string, Place>;

const boxes = new Map<string, THREE.BoxGeometry>(), plain = ownRandom(() => new THREE.MeshLambertMaterial({ color: 0xb8bec6 }));
/** Modell oder (solange es fehlt) ein einfacher Quader gleicher Größe. */
const prop = (name: string, w: number, h: number, d: number) => gearMesh(name, () => {
  const key = `${w}|${h}|${d}`;
  let g = boxes.get(key);
  if (!g) { g = ownRandom(() => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)); boxes.set(key, g); }
  return new THREE.Mesh(g, plain);
});
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const set = (o: THREE.Object3D, p: Place) => { o.position.set(p[0][0], p[0][1], p[0][2]); o.rotation.set(p[1][0], p[1][1], p[1][2]); return o; };

/** Etwas in die linke Hand geben (`null`: Hand leeren). */
function holdLeft(h: Human, o: THREE.Object3D | null) {
  const hand = h.group.getObjectByName('handL');
  if (!hand) return;
  const old = hand.getObjectByName('linksGehalten');
  if (old) hand.remove(old);
  if (o) { o.name = 'linksGehalten'; hand.add(o); }
}

/** Zwischenpunkt, wenn der gerade Weg von `a` nach `b` über das Opfer in `c` führte (Tuch 0,7 × 1,8 m längs z), sonst null. */
export function detour(a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }): { x: number; z: number } | null {
  // Tuch auf einen Kreis stauchen, dann Abstand der Strecke zur Mitte
  const ax = (a.x - c.x) / 0.65, az = (a.z - c.z) / 1.15, dx = (b.x - c.x) / 0.65 - ax, dz = (b.z - c.z) / 1.15 - az, l2 = dx * dx + dz * dz;
  if (l2 < 0.01) return null;
  const t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / l2)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(qx, qz);
  if (d >= 1 || t < 0.05 || t > 0.95) return null;
  const n = Math.sqrt(l2), ux = d > 0.05 ? qx / d : -dz / n, uz = d > 0.05 ? qz / d : dx / n;
  return { x: c.x + ux * 1.35 * 0.65, z: c.z + uz * 1.35 * 1.15 };
}

export class SceneWork<A extends Actor> {
  /** Aufgestellte Tafeln, der offene Koffer und der Scanner. */
  readonly markers: THREE.Mesh[] = [];
  readonly kit = new THREE.Group();
  readonly scan = new THREE.Group();
  private lid = new THREE.Group();
  private head = new THREE.Group();
  private legs: THREE.Object3D;
  private fan: THREE.Mesh;
  private bags = 0;
  private lidK = 0;
  private scanning = false;
  private tasks = new Map<A, Task>();
  private flashT = 0;
  /** Kofferraumklappe des Wagens der Spurensicherung. */
  private trunkLid: TrunkLid | null = null;
  private trunkOf: Vehicle | null = null;
  private trunkK = 0;
  private trunkT = 0;

  constructor(private root: THREE.Group, private c: { x: number; z: number; y: number }, private ground: (x: number, z: number) => number, private step: StepTo<A>, private car: (m: A) => Vehicle | undefined, /** Wagen, dessen Klappe schon die Absperrung bewegt. */ private taken: () => Vehicle | null | undefined, private flash: THREE.Object3D) {
    this.kit.name = 'spurenkoffer'; this.scan.name = 'laserscanner';
    this.kit.add(prop('Spurenkoffer', 0.48, 0.115, 0.34), this.lid);
    this.lid.position.set(0, 0.115, -0.17);
    const cover = prop('Spurenkoffer-Deckel', 0.48, 0.05, 0.34);
    if (!gearGeometry('Spurenkoffer-Deckel')) cover.position.z = 0.17;
    this.lid.add(cover);
    this.legs = prop('Scanner-Stativ', 0.12, HEAD_Y, 0.12);
    this.head.position.y = HEAD_Y; this.head.add(prop('Scanner-Kopf', 0.24, 0.3, 0.14));
    // Laserfächer: senkrechte, nach außen auslaufende Fläche
    this.fan = ownRandom(() => {
      const g = new THREE.BufferGeometry(), v: number[] = [], col: number[] = [];
      for (let i = 0; i < 10; i++) { const a = -0.95 + i * 0.17, b = a + 0.17; v.push(0, 0.17, 0, 0, 0.17 + Math.sin(a) * 7, Math.cos(a) * 7, 0, 0.17 + Math.sin(b) * 7, Math.cos(b) * 7); col.push(0.1, 0.8, 0.35, 0, 0, 0, 0, 0, 0); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
    });
    this.fan.visible = false;
    this.head.add(this.fan);
    this.scan.add(this.legs, this.head);
  }

  /** Bilder zwischen den Schritten: Koffermechanik, drehender Scanner, Blitz. */
  update(dt: number) {
    this.lid.rotation.x += (LID_OPEN * this.lidK - this.lid.rotation.x) * Math.min(1, dt * 5);
    this.fan.visible = this.scanning;
    if (this.scanning) this.head.rotation.y += SCAN_SPEED * dt;
    this.flashT = Math.max(0, this.flashT - dt);
    this.flash.visible = this.flashT > 0;
    this.trunkT = Math.max(0, this.trunkT - dt);
    if (this.trunkOf) {
      this.trunkLid ??= new TrunkLid(this.trunkOf);
      this.trunkK = Math.max(0, Math.min(1, this.trunkK + (this.trunkT > 0 ? 1 : -1) * dt * 2.6)); this.trunkLid.set(smooth(0, 1, this.trunkK));
      if (this.trunkT === 0 && this.trunkK === 0) this.closeTrunk();
    }
  }
  private closeTrunk() { this.trunkLid?.dispose(); this.trunkLid = null; this.trunkOf = null; this.trunkK = 0; }

  /** Ablauf einer Figur einen Schritt weiterführen; false, wenn er zu Ende ist. */
  run(m: A, dt: number, start: () => Task): boolean {
    let t = this.tasks.get(m);
    if (!t) { t = start(); this.tasks.set(m, t); t.next(dt); }
    return !t.next(dt).done;
  }
  /** Laufenden Ablauf abbrechen, Hände leeren, aufstehen. */
  stop(m: A) { this.tasks.delete(m); this.empty(m); }
  private empty(m: A) { m.h.hold(null); holdLeft(m.h, null); m.h.aid(0); m.h.crouch(0); m.h.phone(false); m.h.wave(false); }

  // ---------- Bausteine ----------

  private *go(m: A, x: number, z: number, fx: number, fz: number): Task {
    const by = detour(m.h.group.position, { x, z }, this.c);
    if (by) for (let t = 0; t < 6;) { const dt = yield; t += dt; this.step(m, by.x, by.z, fx, fz, dt); const p = m.h.group.position; if (Math.hypot(p.x - by.x, p.z - by.z) < 0.35) break; }
    for (let t = 0; t < 14;) { const dt = yield; t += dt; if (this.step(m, x, z, fx, fz, dt)) return; }
  }
  /** `f` je Bild mit dem Anteil 0..1; die Figur steht dabei auf der Stelle. */
  private *act(m: A, dur: number, f: (k: number, dt: number) => void, after?: (k: number) => void): Task {
    for (let t = 0; t < dur;) { const dt = yield; t += dt; const k = Math.min(1, t / dur); f(k, dt); m.h.animate(0, dt); after?.(k); }
  }
  private face(m: A, x: number, z: number, dt: number) {
    const g = m.h.group; let d = Math.atan2(x - g.position.x, z - g.position.z) - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y += d * Math.min(1, dt * 8);
  }
  /** Etwas aus dem Kofferraum nehmen (oder hineinlegen): hinter den Wagen treten und über die Kante beugen. */
  private *trunk(m: A, side: number, swap: () => void): Task {
    const v = this.car(m);
    if (!v) { swap(); return; }
    const a = axes(v.heading), g = m.h.group.position, L = v.spec.length / 2, W = v.spec.width / 2 + 0.75;
    const at = (s: number, back: number) => ({ x: v.x + a.rx * s - a.fx * back, z: v.z + a.rz * s - a.fz * back });
    const corner = (p: { x: number; z: number }) => at(Math.sign((p.x - v.x) * a.rx + (p.z - v.z) * a.rz || 1) * W, L + 0.9); // um die Heckecke, nicht durch den Wagen
    const c0 = corner(g), t0 = at(side * 0.42, L + 1);
    if ((g.x - v.x) * a.fx + (g.z - v.z) * a.fz > -L - 0.5) yield* this.go(m, c0.x, c0.z, t0.x, t0.z);
    yield* this.go(m, t0.x, t0.z, v.x, v.z);
    let done = false;
    yield* this.act(m, 1.1, (k, dt) => {
      if (v !== this.taken()) { if (this.trunkOf !== v) this.closeTrunk(); this.trunkOf = v; this.trunkT = 0.3; }
      this.face(m, v.x, v.z, dt); m.h.crouch(0.32 * Math.sin(k * Math.PI)); if (k > 0.5 && !done) { done = true; swap(); } }, (k) => pose(m.h, REACH, Math.sin(k * Math.PI)));
    if (!done) swap();
    m.h.crouch(0);
    if ((this.c.x - v.x) * a.fx + (this.c.z - v.z) * a.fz > -L) { const c1 = corner(this.c); yield* this.go(m, c1.x, c1.z, this.c.x, this.c.z); }
  }
  private inHand(m: A, o: THREE.Object3D, p: Place) { m.h.hold(set(o, p)); return o; }
  /** Koffer am Griff tragen. */
  private carryKit(m: A) {
    this.lidK = 0; this.lid.rotation.x = 0;
    this.kit.position.set(-0.05, -0.24, 0); this.kit.rotation.set(0, 0, 0);
    this.kit.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
    m.h.hold(this.kit);
  }
  /** Stativ zusammengelegt tragen. */
  private carryScan(m: A) { this.scanning = false; this.legs.scale.set(0.3, 1, 0.3); this.inHand(m, this.scan, IN_HAND.tripod); }
  private ground3(o: THREE.Object3D, dx: number, dz: number, ry: number) { const x = this.c.x + dx, z = this.c.z + dz; o.position.set(x, this.ground(x, z), z); o.rotation.set(0, ry, 0); this.root.add(o); }

  // ---------- Rollen ----------

  *forensics(m: A): Task {
    const { x, z } = this.c, h = m.h, kx = x + CASE_AT[0], kz = z + CASE_AT[1];
    yield* this.trunk(m, 1, () => this.carryKit(m));
    yield* this.go(m, kx + 0.55, kz + 0.35, kx, kz);
    yield* this.act(m, 0.9, (k, dt) => { this.face(m, kx, kz, dt); h.crouch(0.9 * Math.sin(k * Math.PI)); if (k > 0.5 && this.kit.parent !== this.root) { h.hold(null); this.ground3(this.kit, CASE_AT[0], CASE_AT[1], 0.9); } });
    h.crouch(0);
    yield* this.act(m, 1.4, (k) => { h.aid(smooth(0, 0.35, k)); if (k > 0.45) this.lidK = 1; });
    for (let i = 0; i < MARKS.length; i++) {
      const [ox, oz] = MARKS[i], tx = x + ox, tz = z + oz, len = Math.hypot(ox, oz), sx = tx + (ox / len) * 0.62, sz = tz + (oz / len) * 0.62;
      const tent = prop(`Spurentafel-${i + 1}`, 0.19, 0.21, 0.14);
      this.inHand(m, tent, IN_HAND.marker);
      yield* this.act(m, 0.45, (k) => h.aid(1 - smooth(0, 1, k)));
      yield* this.go(m, sx, sz, tx, tz);
      yield* this.act(m, 1.3, (k, dt) => {
        this.face(m, tx, tz, dt); h.aid(smooth(0, 0.6, k));
        if (k > 0.75 && this.markers[i] !== tent) { h.hold(null); this.markers[i] = tent; this.ground3(tent, ox, oz, Math.atan2(ox, oz)); }
      });
      if (i % 2) continue;
      // Spur einpinseln, Fundstück eintüten, zum Koffer bringen
      this.inHand(m, prop('Spurenpinsel', 0.03, 0.18, 0.03), IN_HAND.brush);
      yield* this.act(m, 2.6, () => h.aid(1), (k) => { const a = h.group.getObjectByName('elbowR'); if (a) { a.rotation.x += Math.sin(k * 42) * 0.09; a.rotation.z = Math.sin(k * 21) * 0.07; } });
      const el = h.group.getObjectByName('elbowR'); if (el) el.rotation.z = 0;
      this.inHand(m, prop('Beweisbeutel', 0.12, 0.17, 0.03), IN_HAND.bag);
      yield* this.act(m, 1.1, (k) => h.aid(1 - smooth(0.45, 1, k)));
      yield* this.go(m, kx + 0.55, kz + 0.35, kx, kz);
      yield* this.act(m, 0.9, (k, dt) => {
        this.face(m, kx, kz, dt); h.aid(smooth(0, 0.8, k));
      });
      h.hold(null);
      const bag = prop('Beweisbeutel', 0.12, 0.17, 0.03); // liegt flach im Koffer
      bag.position.set(0.1 - this.bags * 0.1, 0.135 + this.bags * 0.012, 0.09); bag.rotation.set(-Math.PI / 2, 0, 0.25 * (this.bags - 1)); this.kit.add(bag); this.bags++;
    }
    yield* this.act(m, 0.5, (k) => h.aid(1 - smooth(0, 1, k)));
    for (;;) { // danach das Opfer untersuchen und mitschreiben
      yield* this.go(m, x + 1.15, z + 0.75, x, z);
      yield* this.act(m, 5, (k, dt) => { this.face(m, x, z, dt); h.aid(smooth(0, 0.15, k) * (1 - smooth(0.88, 1, k))); });
      h.aid(0);
      yield* this.write(m, 4, x, z);
    }
  }

  *photo(m: A): Task {
    const { x, z } = this.c, h = m.h, px = x + SCAN_AT[0], pz = z + SCAN_AT[1], out = Math.hypot(SCAN_AT[0], SCAN_AT[1]), sx = px + (SCAN_AT[0] / out) * 0.75, sz = pz + (SCAN_AT[1] / out) * 0.75;
    yield* this.trunk(m, -1, () => this.carryScan(m));
    yield* this.go(m, sx, sz, px, pz);
    yield* this.act(m, 1.7, (k, dt) => {
      this.face(m, px, pz, dt); h.crouch(0.45 * Math.sin(k * Math.PI));
      if (k > 0.3 && this.scan.parent !== this.root) { h.hold(null); this.ground3(this.scan, SCAN_AT[0], SCAN_AT[1], 0); }
      const open = 0.3 + 0.7 * smooth(0.35, 0.9, k); this.legs.scale.set(open, 1, open); // Beine ausklappen
    }, (k) => pose(h, REACH, Math.sin(k * Math.PI)));
    h.crouch(0);
    yield* this.act(m, 1.2, () => {}, (k) => { pose(h, REACH, Math.sin(k * Math.PI), 'R'); if (k > 0.5) this.scanning = true; });
    this.inHand(m, prop('Fotokamera', 0.16, 0.11, 0.1), IN_HAND.camera);
    const eye = (k: number) => { pose(h, CAMERA_R, k, 'R'); pose(h, CAMERA_L, k, 'L'); };
    for (let n = 0; ; n++) { // reihum: Übersicht, dann jede aufgestellte Tafel, abwechselnd im Stehen und in der Hocke
      const at = n % 3 === 0 || !this.markers.length ? { x, z } : this.markers[(n - Math.ceil(n / 3)) % this.markers.length].position;
      const a = n * 1.3 + 0.6, dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz), r = d < 0.1 ? 2.4 : 1.35;
      const ux = d < 0.1 ? Math.sin(a) : dx / d, uz = d < 0.1 ? Math.cos(a) : dz / d, low = d < 0.1 ? 0 : n % 2 ? 0.85 : 0.35;
      yield* this.go(m, at.x + ux * r, at.z + uz * r, at.x, at.z);
      let shots = 0;
      yield* this.act(m, 2.8, (k, dt) => {
        this.face(m, at.x, at.z, dt); h.crouch(low * smooth(0, 0.2, k) * (1 - smooth(0.88, 1, k)));
        if (k > 0.45 + shots * 0.25 && shots < 2) {
          shots++; this.flashT = 0.1;
          const g = h.group; this.flash.position.set(g.position.x + Math.sin(g.rotation.y) * 0.35, g.position.y + 1.6 - low * 0.42, g.position.z + Math.cos(g.rotation.y) * 0.35);
        }
      }, (k) => eye(smooth(0, 0.22, k) * (1 - smooth(0.88, 1, k))));
      h.crouch(0);
    }
  }

  /** Einsatzleiter: Lage am Tablet, Anweisung geben, telefonieren. */
  *chief(m: A): Task {
    const { x, z } = this.c, h = m.h;
    for (;;) {
      yield* this.go(m, x + 2.8, z + 2.8, x, z);
      holdLeft(h, set(prop('Lagetablet', 0.18, 0.25, 0.012), IN_HAND.tablet));
      yield* this.act(m, 6, (_k, dt) => this.face(m, x, z, dt), (k) => {
        const on = smooth(0, 0.08, k) * (1 - smooth(0.93, 1, k)), tap = Math.max(0, Math.sin(k * 26)) * 0.16;
        pose(h, PAD_L, on, 'L'); pose(h, [PEN_R[0], PEN_R[1], PEN_R[2] + tap, PEN_R[3]], on, 'R'); // tippt mit dem Finger
        this.look(h, 0.42 * on);
      });
      yield* this.act(m, 1.8, () => {}, (k) => { pose(h, PAD_L, 1, 'L'); pose(h, POINT, Math.sin(k * Math.PI), 'R'); }); // zeigt den Kollegen etwas
      holdLeft(h, null);
      h.phone(true);
      yield* this.act(m, 5, () => {});
      h.phone(false);
    }
  }

  /** Dienstmarke vorzeigen, dann mitschreiben, solange `asking` läuft. */
  *question(m: A, w: { x: number; z: number }): Task {
    const h = m.h;
    this.inHand(m, prop('Dienstmarke', 0.075, 0.16, 0.012), IN_HAND.badge);
    yield* this.act(m, 1.8, (_k, dt) => this.face(m, w.x, w.z, dt), (k) => pose(h, BADGE_R, smooth(0, 0.2, k) * (1 - smooth(0.85, 1, k)), 'R'));
    for (;;) yield* this.write(m, 3, w.x, w.z);
  }

  private *write(m: A, dur: number, x: number, z: number): Task {
    const h = m.h;
    holdLeft(h, set(prop('Notizblock', 0.1, 0.15, 0.012), IN_HAND.pad)); this.inHand(m, prop('Kugelschreiber', 0.01, 0.13, 0.01), IN_HAND.pen);
    yield* this.act(m, dur, (_k, dt) => this.face(m, x, z, dt), (k) => {
      pose(h, PAD_L, 1, 'L'); pose(h, [PEN_R[0], PEN_R[1] + Math.sin(k * dur * 5) * 0.03, PEN_R[2] + Math.sin(k * dur * 17) * 0.035, PEN_R[3]], 1, 'R');
      this.look(h, k % 0.5 < 0.33 ? 0.4 : 0); // schreibt, schaut zwischendurch auf
    });
    holdLeft(h, null); h.hold(null);
  }
  private look(h: Human, down: number) { const j = h.group.getObjectByName('head'); if (j) j.rotation.x += down; }

  /** Einpacken: Tafeln einsammeln, Koffer schließen und zum Wagen tragen. */
  *packForensics(m: A): Task {
    const { x, z } = this.c, h = m.h, kx = x + CASE_AT[0], kz = z + CASE_AT[1];
    for (const t of this.markers) {
      if (t.parent !== this.root) continue;
      const g = h.group.position, dx = g.x - t.position.x, dz = g.z - t.position.z, d = Math.hypot(dx, dz) || 1;
      yield* this.go(m, t.position.x + (dx / d) * 0.6, t.position.z + (dz / d) * 0.6, t.position.x, t.position.z);
      yield* this.act(m, 0.6, (k) => { h.crouch(0.8 * Math.sin(k * Math.PI)); if (k > 0.5 && t.parent === this.root) this.inHand(m, t, IN_HAND.marker); });
      h.crouch(0);
    }
    if (this.kit.parent !== this.root) return;
    yield* this.go(m, kx + 0.55, kz + 0.35, kx, kz);
    this.lidK = 0; h.hold(null);
    yield* this.act(m, 1.1, (k) => { h.crouch(0.85 * Math.sin(k * Math.PI)); if (k > 0.6 && this.kit.parent === this.root) this.carryKit(m); });
    yield* this.trunk(m, 1, () => h.hold(null));
  }
  *packPhoto(m: A): Task {
    const h = m.h, px = this.c.x + SCAN_AT[0], pz = this.c.z + SCAN_AT[1];
    h.hold(null);
    if (this.scan.parent !== this.root) return;
    const g = h.group.position, d = Math.hypot(g.x - px, g.z - pz) || 1;
    yield* this.go(m, px + ((g.x - px) / d) * 0.75, pz + ((g.z - pz) / d) * 0.75, px, pz);
    this.scanning = false;
    yield* this.act(m, 1.1, (k) => { h.crouch(0.4 * Math.sin(k * Math.PI)); const s = 1 - 0.7 * smooth(0.1, 0.6, k); this.legs.scale.set(s, 1, s); if (k > 0.65 && this.scan.parent === this.root) this.carryScan(m); }, (k) => pose(h, REACH, Math.sin(k * Math.PI)));
    yield* this.trunk(m, -1, () => h.hold(null));
  }

  dispose() { this.closeTrunk(); this.fan.geometry.dispose(); (this.fan.material as THREE.Material).dispose(); this.scanning = false; }
}
