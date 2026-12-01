import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { BLOCK, CELL, ROAD } from '../world/dims';
import { RAIL_H, RAIL_I0, RAIL_I1, RAIL_Z, STATIONS, STOP_LINE, gapX, railState, stationX } from '../world/rail';
import type { Vehicle } from '../vehicles/vehicle';

/** Wagenlängen: Endwagen mit Führerstand, Mittelwagen. Zusammen 45 m, passt in einen Bahnsteigblock (48 m). */
const LENGTHS = [15, 14, 15];
const GAP = 0.6;
const HALF_SPAN = (LENGTHS.reduce((a, b) => a + b, 0) + GAP * 2) / 2;
const WIDTH = 3.0;
export const TRAIN_SPEED = 28;
const ACCEL = 1.1, BRAKE = 1.3, DWELL = 25;

/** Alles, was die Kamera und das Mitfahren an einem Fahrzeug brauchen. */
export interface TrainCar {
  x: number; z: number; heading: number; speed: number; wrecked: false;
  group: THREE.Group;
  spec: { name: string; length: number; width: number; kind: 'train' };
  index: number;
  /** Fahrgast-Silhouetten an den Fenstern (je Halt zufällig besetzt) */
  pax: THREE.Object3D[];
}

const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
const M = {
  body: mat(0xe6e8ec), stripe: mat(0x2a5fa8), roof: mat(0x5a5f66), under: mat(0x2b2e33), cab: mat(0xc1272d), door: mat(0xb9c0c8), wheel: mat(0x16181b),
  metal: mat(0x7c8288),
};
const windowMat = new THREE.MeshBasicMaterial({ color: 0x1d2733 });
const lampEast = new THREE.MeshBasicMaterial({ color: 0xfff6cc }), lampWest = new THREE.MeshBasicMaterial({ color: 0xd01818 });
const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
  const mesh = ownGeometry(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  mesh.position.set(x, y, z);
  return mesh;
};
const SKIN = [0xd9a47c, 0xb97a56, 0xf0c8a0, 0x8a5a3a].map((c) => mat(c)), CLOTH = [0x2d3a4a, 0x6a2f2f, 0x3d5a3a, 0x555555, 0xcfa32a, 0x2a5fa8].map((c) => mat(c));
const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 12).rotateZ(Math.PI / 2);

/** Ein Wagen mit der Längsachse z; cab: -1 Führerstand am -z-Ende, 1 am +z-Ende, 0 keiner. */
function buildCar(len: number, cab: -1 | 0 | 1): THREE.Group {
  const g = new THREE.Group();
  const pax: THREE.Object3D[] = [];
  g.userData.pax = pax;
  g.add(box(WIDTH * 0.92, 0.5, len * 0.97, M.under, 0, 0.7, 0));
  g.add(box(WIDTH, 2.5, len, M.body, 0, 2.2, 0));
  g.add(box(WIDTH + 0.02, 0.45, len * 0.995, M.stripe, 0, 1.25, 0));
  g.add(box(WIDTH * 0.86, 0.3, len * 0.97, M.roof, 0, 3.6, 0));
  for (const s of [-1, 1]) {
    const n = Math.floor((len - 5) / 2.6);
    for (let k = 0; k < n; k++) g.add(box(0.05, 0.95, 1.7, windowMat, s * (WIDTH / 2 + 0.01), 2.55, (k - (n - 1) / 2) * 2.6));
    for (const t of [-1, 1]) g.add(box(0.06, 2.0, 1.15, M.door, s * (WIDTH / 2 + 0.015), 1.95, t * (len / 2 - 1.9)));
    for (let k = 0; k < n; k++) { // Fahrgäste hinter dem Fensterglas
      const wz = (k - (n - 1) / 2) * 2.6, grp = new THREE.Group();
      grp.add(box(0.04, 0.3, 0.32, SKIN[(k + len) % SKIN.length], s * (WIDTH / 2 + 0.045), 2.85, wz), box(0.04, 0.42, 0.62, CLOTH[(k * 3 + len) % CLOTH.length], s * (WIDTH / 2 + 0.045), 2.45, wz));
      grp.visible = false;
      g.add(grp);
      pax.push(grp);
    }
  }
  g.add(box(1.1, 0.35, 1.0, M.metal, 0, 3.95, len * 0.2), box(1.1, 0.35, 1.0, M.metal, 0, 3.95, -len * 0.2)); // Klimaanlagen
  for (const t of [-0.3, 0.3]) for (const s of [-1, 1]) { // Drehgestelle mit Rädern
    const bz = t * len * 1.1;
    g.add(box(2.4, 0.4, 3.4, M.under, 0, 0.55, bz));
    for (const az of [-1.1, 1.1]) { const w = new THREE.Mesh(wheelGeo, M.wheel); w.position.set(s * 0.72, 0.46, bz + az); g.add(w); }
  }
  if (cab !== 0) {
    const e = cab * (len / 2);
    g.add(box(WIDTH + 0.04, 2.5, 1.6, M.cab, 0, 2.2, e - cab * 0.8)); // Kopf in Rot
    g.add(box(WIDTH * 0.8, 1.0, 0.06, windowMat, 0, 2.85, e + cab * 0.02)); // Frontscheibe
    for (const s of [-1, 1]) g.add(box(0.34, 0.2, 0.06, cab > 0 ? lampEast : lampWest, s * 1.1, 1.45, e + cab * 0.03));
    g.add(box(0.12, 0.12, 1.6, M.metal, 0, 4.2, e - cab * 3), box(1.6, 0.08, 0.1, M.metal, 0, 4.9, e - cab * 3.0)); // Stromabnehmer
    g.add(box(0.1, 0.9, 0.1, M.metal, 0.2, 4.4, e - cab * 3), box(0.1, 0.9, 0.1, M.metal, -0.2, 4.4, e - cab * 3));
  } else {
    for (const s of [-1, 1]) g.add(box(1.2, 2.3, 0.1, M.under, 0, 2.2, s * len / 2)); // Übergang
  }
  return g;
}

interface Crossing { k: number; arms: THREE.Group[]; lamps: THREE.Mesh[]; angle: number }
const armMat = mat(0xf4f0e4), armRed = mat(0xc4281c), lampOn = new THREE.MeshBasicMaterial({ color: 0xff2a1a }), lampOff = new THREE.MeshBasicMaterial({ color: 0x401010 });

function buildCrossing(k: number): Crossing {
  const xc = gapX(k), arms: THREE.Group[] = [], lamps: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(xc + s * (ROAD / 2 + 0.6), RAIL_H + 1.0, RAIL_Z + s * (STOP_LINE - 1.8));
    const len = ROAD - 1.0;
    for (let n = 0; n < 6; n++) {
      const seg = box(len / 6, 0.13, 0.13, n % 2 ? armMat : armRed, -s * (n + 0.5) * (len / 6), 0, 0);
      pivot.add(seg);
    }
    arms.push(pivot);
    for (const t of [-0.5, 0.5]) {
      const lamp = box(0.3, 0.3, 0.3, lampOff, xc + s * (ROAD / 2 + 0.6), RAIL_H + 2.7 + 0, RAIL_Z + s * (STOP_LINE - 1.8) + t * 0.6);
      lamps.push(lamp);
    }
  }
  return { k, arms, lamps, angle: 1.35 };
}

/**
 * Zug auf der Bahnstrecke (Reihe RAIL_J): fährt zwischen den Bahnhöfen hin und her, hält 25 s am Bahnsteig, schließt die
 * Schranken an den Bahnübergängen und trennt Fahrzeuge und Spieler vom Gleis.
 */
export class TrainSystem {
  readonly group = new THREE.Group();
  readonly cars: TrainCar[] = [];
  /** Mitte des Zuges (x), Fahrtrichtung (+1 Osten, -1 Westen), Tempo (m/s, vorzeichenlos). */
  x: number;
  dir: 1 | -1 = 1;
  speed = 0;
  /** Index in STATIONS, zu dem der Zug fährt (oder an dem er steht). */
  target = 1;
  dwell = 8;
  /** Zugführer-Modus: der Spieler fährt selbst (Gas/Bremse über `input` -1..1). */
  manual = false;
  input = 0;
  /** Durchsagen (Abfahrt, nächster Halt, Ankunft). */
  onAnnounce: ((text: string) => void) | null = null;
  private announcedNear = false;
  private crossings = new Map<number, Crossing>();
  private blink = 0;
  /** Beim Anfahren eines Bahnübergangs: Hupe (vom Spiel verdrahtet). */
  onHorn: (() => void) | null = null;
  private hornCd = 0;

  constructor(private scene: THREE.Scene) {
    this.x = stationX(STATIONS[1]);
    LENGTHS.forEach((len, index) => {
      const g = buildCar(len, index === 0 ? -1 : index === LENGTHS.length - 1 ? 1 : 0);
      g.position.y = RAIL_H;
      g.rotation.y = Math.PI / 2;
      this.group.add(g);
      this.cars.push({ x: 0, z: RAIL_Z, heading: Math.PI / 2, speed: 0, wrecked: false, group: g, spec: { name: 'Zug', length: len, width: WIDTH, kind: 'train' }, index, pax: g.userData.pax as THREE.Object3D[] });
    });
    scene.add(this.group);
    this.placeCars();
  }

  /** Wagenmitten entlang x. */
  private placeCars() {
    let cursor = this.x - HALF_SPAN;
    for (const car of this.cars) {
      const len = car.spec.length;
      car.x = cursor + len / 2;
      car.z = RAIL_Z;
      car.heading = this.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      car.speed = this.speed;
      car.group.position.x = car.x;
      car.group.position.z = RAIL_Z;
      cursor += len + GAP;
    }
  }

  /** Steht am Bahnsteig (Türen offen), sonst null. */
  get atStation() {
    if (this.manual) return this.speed < 0.3 ? STATIONS.find((s) => Math.abs(stationX(s) - this.x) < 6) ?? null : null;
    return this.speed < 0.3 && this.dwell > 0 ? STATIONS[this.target] : null;
  }

  /** Nächster Halt und Entfernung dorthin. */
  get nextStop() {
    if (this.manual) { // nächster Bahnhof in Fahrtrichtung
      const ahead = STATIONS.filter((s) => (stationX(s) - this.x) * this.dir > -6).sort((a, b) => Math.abs(stationX(a) - this.x) - Math.abs(stationX(b) - this.x))[0] ?? STATIONS[this.target];
      return { name: ahead.name, dist: Math.abs(stationX(ahead) - this.x) };
    }
    const s = STATIONS[this.target];
    return { name: s.name, dist: Math.abs(stationX(s) - this.x) };
  }

  /** Besetzung der Fenster neu würfeln (nach jedem Halt). */
  private shuffleOccupants() {
    for (const c of this.cars) for (const p of c.pax) p.visible = Math.random() < 0.4;
  }

  /** Fahrtrichtung wechseln (nur im Stand, Zugführer-Modus). */
  reverse() { if (this.speed < 0.3) this.dir = (this.dir * -1) as 1 | -1; }

  /** Zugführer-Modus beenden: der Zug folgt wieder dem Fahrplan (am nächsten Bahnhof). */
  releaseManual() {
    this.manual = false;
    let best = 0;
    STATIONS.forEach((s, i) => { if (Math.abs(stationX(s) - this.x) < Math.abs(stationX(STATIONS[best]) - this.x)) best = i; });
    this.target = best;
    if (Math.abs(stationX(STATIONS[best]) - this.x) < 6) { this.x = stationX(STATIONS[best]); this.speed = 0; this.dwell = 10; }
    else { this.dwell = 0; this.dir = (Math.sign(stationX(STATIONS[best]) - this.x) || 1) as 1 | -1; }
  }

  /** Nächster Wagen im Umkreis von r um den Punkt (Tür-Reichweite) oder null. */
  carNear(px: number, pz: number, r: number): TrainCar | null {
    let best: TrainCar | null = null, bd = r;
    for (const c of this.cars) {
      const dx = Math.max(0, Math.abs(px - c.x) - c.spec.length / 2), dz = Math.max(0, Math.abs(pz - RAIL_Z) - WIDTH / 2);
      const d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  private closedFor(k: number): boolean {
    const xc = gapX(k), front = this.dir > 0 ? this.x + HALF_SPAN : this.x - HALF_SPAN, rear = this.dir > 0 ? this.x - HALF_SPAN : this.x + HALF_SPAN;
    const ahead = (xc - front) * this.dir, behind = (xc - rear) * this.dir;
    return ahead < 6 + this.speed * 5 && behind > -4;
  }

  update(dt: number, px: number, pz: number, night: number) {
    // Fahrplan: Halt, dann zum nächsten Bahnhof; an den Endbahnhöfen wenden
    const tx = stationX(STATIONS[this.target]);
    const remaining = (tx - this.x) * this.dir;
    if (this.manual) {
      if (this.input > 0) this.speed = Math.min(TRAIN_SPEED, this.speed + ACCEL * dt);
      else if (this.input < 0) this.speed = Math.max(0, this.speed - BRAKE * 1.4 * dt);
      else this.speed = Math.max(0, this.speed - 0.15 * dt);
      this.x += this.dir * this.speed * dt;
      const lo = RAIL_I0 * CELL + HALF_SPAN + 3, hi = stationX(STATIONS[STATIONS.length - 1]) + 0.5;
      if (this.x < lo || this.x > hi) { this.x = Math.min(hi, Math.max(lo, this.x)); this.speed = 0; } // Prellbock
    } else if (this.dwell > 0) {
      this.speed = Math.max(0, this.speed - BRAKE * dt);
      if (this.speed < 0.3) { this.speed = 0; this.dwell -= dt; }
      if (this.dwell <= 0) {
        let next = this.target + (this.dir > 0 ? 1 : -1);
        if (next >= STATIONS.length || next < 0) { this.dir = (this.dir * -1) as 1 | -1; next = this.target + this.dir; }
        this.target = next;
        this.dir = Math.sign(stationX(STATIONS[next]) - this.x) as 1 | -1 || 1;
        this.hornCd = 0;
        this.announcedNear = false;
        this.shuffleOccupants();
        this.onAnnounce?.(`ABFAHRT – NÄCHSTER HALT ${STATIONS[next].name.toUpperCase()}`);
      }
    } else {
      const desired = Math.min(TRAIN_SPEED, Math.sqrt(Math.max(0, 2 * BRAKE * Math.max(0, remaining - 0.4))));
      this.speed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, desired - this.speed));
      this.x += this.dir * this.speed * dt;
      if (!this.announcedNear && remaining < 400) { this.announcedNear = true; this.onAnnounce?.(`NÄCHSTER HALT ${STATIONS[this.target].name.toUpperCase()}`); }
      if (remaining < 0.35 && this.speed < 1.2) { this.x = tx; this.speed = 0; this.dwell = DWELL; this.onAnnounce?.(`ANKUNFT ${STATIONS[this.target].name.toUpperCase()}`); }
    }
    this.placeCars();
    railState.cars = this.cars.map((c) => ({ x: c.x, hl: c.spec.length / 2 }));
    railState.speed = this.speed;
    railState.dir = this.dir;
    windowMat.color.setHex(night > 0.35 ? 0xffe6a0 : 0x1d2733);
    lampEast.color.setHex(this.dir > 0 ? 0xfff6cc : 0xd01818);
    lampWest.color.setHex(this.dir > 0 ? 0xd01818 : 0xfff6cc);

    // Bahnübergänge: geschlossen, solange der Zug nah ist; Bauteile nur in der Nähe des Spielers
    railState.closed.clear();
    for (let k = RAIL_I0; k < RAIL_I1; k++) if (this.closedFor(k)) railState.closed.add(k);
    this.blink += dt;
    for (const [k, c] of this.crossings) {
      if (Math.abs(gapX(k) - px) > 320 || Math.abs(RAIL_Z - pz) > 320) { this.scene.remove(...c.arms, ...c.lamps); this.crossings.delete(k); }
    }
    const k0 = Math.round((px - gapX(0)) / CELL);
    for (let k = k0 - 5; k <= k0 + 5; k++) {
      if (k < RAIL_I0 || k >= RAIL_I1 || this.crossings.has(k) || Math.abs(RAIL_Z - pz) > 320) continue;
      const c = buildCrossing(k);
      this.scene.add(...c.arms, ...c.lamps);
      this.crossings.set(k, c);
    }
    for (const c of this.crossings.values()) {
      const closed = railState.closed.has(c.k);
      c.angle += ((closed ? 0 : 1.35) - c.angle) * Math.min(1, dt * 1.6);
      c.arms.forEach((a, n) => { a.rotation.z = (n === 0 ? 1 : -1) * c.angle; });
      c.lamps.forEach((l, n) => { l.material = closed && (Math.floor(this.blink * 2) + n) % 2 === 0 ? lampOn : lampOff; });
    }
    // Hupe vor dem nächsten Übergang
    this.hornCd -= dt;
    if (this.speed > 8 && this.hornCd <= 0) {
      for (let k = RAIL_I0; k < RAIL_I1; k++) {
        const d = (gapX(k) - (this.dir > 0 ? this.x + HALF_SPAN : this.x - HALF_SPAN)) * this.dir;
        if (d > 60 && d < 110 && Math.abs(gapX(k) - px) < 250) { this.onHorn?.(); this.hornCd = 12; break; }
      }
    }
  }

  /**
   * Fahrzeuge und Figuren vom Zug fernhalten: wer in den Wagenkasten gerät, wird zur Seite geschoben, Fahrzeuge bekommen Aufprallstärke.
   * `onPlayer(deadly)`: die Spielfigur zu Fuß wurde getroffen.
   */
  collide(vehicles: Vehicle[], foot: { x: number; z: number } | null, onPlayer: (deadly: boolean) => void) {
    const trainV = this.speed * this.dir;
    for (const v of vehicles) {
      if (Math.abs(v.z - RAIL_Z) > 8 || Math.abs(v.x - this.x) > HALF_SPAN + 8) continue;
      const hw = WIDTH / 2 + v.spec.width / 2 * 0.9;
      for (const c of this.cars) {
        if (Math.abs(v.x - c.x) < c.spec.length / 2 + v.spec.length / 2 * 0.5 && Math.abs(v.z - RAIL_Z) < hw) {
          const side = v.z >= RAIL_Z ? 1 : -1;
          v.z = RAIL_Z + side * (hw + 0.05);
          const rel = Math.hypot(v.vx - trainV, v.vz);
          if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (this.speed > 2 ? 8 : 0));
          v.vz = side * Math.abs(v.vz) * 0.2;
          v.vx += (trainV - v.vx) * 0.3;
          break;
        }
      }
    }
    if (foot) {
      for (const c of this.cars) {
        if (Math.abs(foot.x - c.x) < c.spec.length / 2 + 0.3 && Math.abs(foot.z - RAIL_Z) < WIDTH / 2 + 0.3) {
          const side = foot.z >= RAIL_Z ? 1 : -1;
          foot.z = RAIL_Z + side * (WIDTH / 2 + 0.4);
          onPlayer(this.speed > 2);
          break;
        }
      }
    }
  }
}
