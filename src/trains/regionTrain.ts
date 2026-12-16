/**
 * Regionalzüge (nachgeladen): je Linie aus `world/railLines.ts` ein Zug aus drei Wagen, der zwischen Anfangs- und Endhaltestelle
 * pendelt, an jeder Haltestelle hält und am Ende wendet. Das Bauwerk (Deck, Schienen, Stützen, Bahnsteige, Weichen) liegt in
 * Abschnitten, die nur in der Nähe gezeichnet werden. Deck, Bahnsteig und Wagen kommen aus `ringTrain.ts` und `train.ts`.
 */
import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import { merge, vbox, type Geo } from '../render/vcGeo';
import { linePillars, regionLines, type RegionLine } from '../world/railLines';
import { pathAt, RING_HALF, type RingPoint } from '../world/ringLine';
import { buildSector, buildStation, type RingCar, type RingLike } from './ringTrain';
import { nightUniform } from '../render/daynight';
import { RAIL_I0, RAIL_I1, gapX, mergeRailState, railState } from '../world/rail';
import { buildCar, setDoorOpen, QUICK_DWELL, QUICK_FAR, nightLift, type Livery } from './train';

export const REGION_SPEED = 28;
const ACCEL = 1.6, BRAKE = 1.4, DWELL = 16, TURN_DWELL = 28;
const LENGTHS = [15, 14, 15], GAP = 0.6, WIDTH = 3;
const SECTOR_LEN = 300, REACH = 800;
/** Gleis der Hauptbahn (Index in `railState.parts`), auf dem die Bodenstrecke der Fernlinie liegt (Gleis 3). */
const GROUND_TRACK = 2;
/** Wagen mit Höhe unter dieser Grenze fahren am Boden im Gleisfeld (Schranken, Kollision), sonst auf der Hochbahn. */
const GROUND_Y = 1.5;
const STEEL = 0x6a6e74, DARK = 0x54585e, CONCRETE = 0xa8abae;

/** Weiche: Verbindungsstück zwischen zwei Gleisen mit Schienen, Weichenantrieb und Lichtsignal. */
function buildSwitch(a: RingPoint, b: RingPoint, color: number): Geo[] {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), heading = Math.atan2(dx, dz), pitch = Math.atan2(b.y - a.y, len);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  const local: Geo[] = [
    vbox(RING_HALF * 1.6, 0.4, len, 0, -0.5, 0, CONCRETE),
    vbox(0.12, 0.18, len, -0.75, -0.2, 0, STEEL), vbox(0.12, 0.18, len, 0.75, -0.2, 0, STEEL), // Schienen
    vbox(0.5, 0.5, 0.9, 1.9, 0.0, -len / 2 + 2, DARK), // Weichenantrieb am Zungenende
    vbox(0.12, 2.6, 0.12, -1.9, 1.0, -len / 2 + 1, DARK), vbox(0.34, 0.34, 0.14, -1.9, 2.4, -len / 2 + 1, 0x2aa84a), // Signalmast mit grünem Licht
    vbox(0.1, 0.1, 6, -0.75, -0.08, -len / 2 + 3, 0xc3c7cc), // Zungenschiene
    vbox(0.4, 0.3, 0.7, 0, -0.1, len / 2 - 2, color), // Herzstück in Linienfarbe
  ];
  for (const g of local) { g.rotateX(-pitch); g.rotateY(heading); g.translate(mid.x, mid.y, mid.z); }
  return local;
}

/** Zug einer Regionallinie samt Bauwerk. */
export class RegionTrain implements RingLike {
  readonly cars: RingCar[] = [];
  readonly label: string;
  readonly stations: RegionLine['stations'];
  s: number;
  speed = 0;
  dwell = DWELL;
  target = 0;
  dir: 1 | -1 = 1;
  onAnnounce: ((text: string, from: RingLike) => void) | null = null;
  onDoors: ((open: boolean, x: number, z: number) => void) | null = null;
  private closeWarned = true;
  private doorK = 0;
  private sectors: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  private material = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(scene: THREE.Scene, readonly line: RegionLine, start = 0) {
    this.label = `${line.code} → ${line.dest}`;
    this.stations = line.stations;
    this.build(scene);
    const livery: Livery = { body: 0xe6e8ec, stripe: line.color, front: line.color };
    const front = new THREE.MeshBasicMaterial({ color: 0xfff6cc, vertexColors: true }), rear = new THREE.MeshBasicMaterial({ color: 0xd01818, vertexColors: true });
    LENGTHS.forEach((len, k) => {
      const cab = k === 0 ? -1 : k === LENGTHS.length - 1 ? 1 : 0;
      const g = buildCar(len, cab, livery, cab > 0 ? front : rear);
      g.rotation.order = 'YXZ';
      scene.add(g);
      this.cars.push({ ring: true, train: this, x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: this.label, length: len, width: WIDTH, kind: 'train' } });
    });
    this.target = Math.max(0, Math.min(this.stations.length - 1, start));
    this.dir = this.target === this.stations.length - 1 ? -1 : 1;
    this.s = this.stations[this.target].s;
    this.place();
  }

  private build(scene: THREE.Scene) {
    const { line } = this, n = Math.max(1, Math.ceil(line.length / SECTOR_LEN));
    // Bodenstrecke (Fernlinie im Gleisfeld der Hauptbahn): Gleise, Bahnsteige und Dächer gibt es schon, hier wird erst ab `groundS` gebaut
    const parts: Geo[][] = Array.from({ length: n }, (_, i) => buildSector(line, Math.max(line.groundS, (i / n) * line.length), ((i + 1) / n) * line.length));
    const sectorAt = (s: number) => Math.max(0, Math.min(n - 1, Math.floor((s / line.length) * n)));
    for (const st of line.stations) if (!st.ground) parts[sectorAt(st.s)].push(...buildStation(line, st.s, st.ex, st.ez));
    for (const p of linePillars(line)) {
      const h = p.top - 0.8 - p.ground;
      if (h > 0.3) parts[sectorAt(p.k * (line.length / (line.pts.length - 1)))].push(vbox(1, h, 1, p.x, p.ground + h / 2, p.z, CONCRETE), vbox(2.6, 0.35, 2.6, p.x, p.ground + h - 0.05, p.z, DARK));
    }
    if (line.code !== 'R2') for (const sw of line.switches) {
      const km = line.pts.findIndex((q) => Math.hypot(q.x - sw.a.x, q.z - sw.a.z) < 8);
      parts[sectorAt(km >= 0 ? km * (line.length / (line.pts.length - 1)) : 0)].push(...buildSwitch(sw.a, sw.b, line.color));
    }
    parts.forEach((list, i) => {
      const mesh = new THREE.Mesh(merge(list), this.material);
      mesh.name = 'regionbahn';
      mesh.castShadow = true;
      const c = pathAt(line, ((i + 0.5) / n) * line.length);
      scene.add(mesh);
      this.sectors.push({ mesh, x: c.x, z: c.z });
    });
  }

  get atStation() { return this.speed === 0 && this.dwell > 0 ? this.stations[this.target] : null; }
  get nextStop() {
    const st = this.stations[this.target];
    return { name: st.name, dist: this.atStation ? 0 : Math.max(0, (st.s - this.s) * this.dir) };
  }
  waitingAt(i: number): RingLike | null { return this.atStation && this.target === i ? this : null; }
  eta(i: number): number {
    if (this.atStation && this.target === i) return 0;
    const sameWay = (this.stations[i].s - this.s) * this.dir >= 0 && (i - this.target) * this.dir >= 0;
    const stops = Math.abs(i - this.target);
    const dist = sameWay ? Math.abs(this.stations[i].s - this.s) : Math.abs(this.line.length - this.s) + Math.abs(this.line.length - this.stations[i].s);
    return dist / REGION_SPEED + stops * (DWELL + REGION_SPEED / ACCEL) + (this.atStation ? this.dwell : 0);
  }

  /** Wagen, die gerade am Boden im Gleisfeld fahren. */
  private groundCars() { return this.line.groundS > 0 ? this.cars.filter((c) => c.group.position.y < GROUND_Y) : []; }

  /** Bodenstrecke: Wagen für Fußgänger und Verkehr melden, Bahnübergänge schließen (wie `TrainSystem`). */
  private groundState() {
    const cars = this.groundCars();
    const closed = new Set<number>();
    if (cars.length) {
      const xs = cars.map((c) => c.x), front = this.dir > 0 ? Math.max(...xs) + 8 : Math.min(...xs) - 8, rear = this.dir > 0 ? Math.min(...xs) - 8 : Math.max(...xs) + 8;
      for (let k = RAIL_I0; k < RAIL_I1; k++) {
        const xc = gapX(k), ahead = (xc - front) * this.dir, behind = (xc - rear) * this.dir;
        if (ahead < 6 + this.speed * 5 && behind > -4) closed.add(k);
      }
    }
    railState.parts[GROUND_TRACK] = { cars: cars.map((c) => ({ x: c.x, z: c.z, hl: c.spec.length / 2, speed: this.speed, dir: this.dir })), speed: cars.length ? this.speed : 0, dir: this.dir, closed };
    mergeRailState();
  }

  /** Fahrzeuge und Figur vom Wagenkasten fernhalten (nur Bodenstrecke), wie `TrainSystem.collide`. */
  collide(vehicles: Vehicle[], foot: { x: number; z: number } | null, onPlayer: (deadly: boolean) => void) {
    const cars = this.groundCars();
    if (!cars.length) return;
    const trainV = this.speed * this.dir;
    for (const v of vehicles) {
      const hw = WIDTH / 2 + v.spec.width / 2 * 0.9;
      for (const c of cars) {
        if (Math.abs(v.x - c.x) < c.spec.length / 2 + v.spec.length / 2 * 0.5 && Math.abs(v.z - c.z) < hw) {
          const side = v.z >= c.z ? 1 : -1;
          v.z = c.z + side * (hw + 0.05);
          const rel = Math.hypot(v.vx - trainV, v.vz);
          if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (this.speed > 2 ? 8 : 0));
          v.vz = side * Math.abs(v.vz) * 0.2;
          v.vx += (trainV - v.vx) * 0.3;
          break;
        }
      }
    }
    if (foot) {
      for (const c of cars) {
        if (Math.abs(foot.x - c.x) < c.spec.length / 2 + 0.3 && Math.abs(foot.z - c.z) < WIDTH / 2 + 0.3) {
          const side = foot.z >= c.z ? 1 : -1;
          foot.z = c.z + side * (WIDTH / 2 + 0.4);
          onPlayer(this.speed > 2);
          break;
        }
      }
    }
  }

  private place() {
    const total = LENGTHS.reduce((a, b) => a + b, 0) + GAP * (LENGTHS.length - 1);
    let cursor = this.s - total / 2;
    const order = this.dir > 0 ? this.cars : [...this.cars].reverse(); // beim Rückweg liegt der Kopfwagen vorn (kleinstes s)
    order.forEach((car) => {
      const len = car.spec.length;
      const a = pathAt(this.line, this.dir > 0 ? cursor + 2 : cursor + len - 2), b = pathAt(this.line, this.dir > 0 ? cursor + len - 2 : cursor + 2), p = pathAt(this.line, cursor + len / 2);
      car.x = p.x; car.z = p.z; car.speed = this.speed;
      car.heading = Math.atan2(b.x - a.x, b.z - a.z);
      car.group.position.set(p.x, p.y, p.z);
      car.group.rotation.set(-Math.atan2(b.y - a.y, len - 4), car.heading, 0);
      cursor += len + GAP;
    });
  }

  update(dt: number, px: number, pz: number) {
    nightLift(this.material, nightUniform.value);
    const { stations } = this;
    if (this.dwell > 0) {
      this.dwell -= dt;
      if (this.dwell < 4 && !this.closeWarned) { this.closeWarned = true; this.onDoors?.(false, this.cars[0].x, this.cars[0].z); }
      if (this.dwell <= 0) {
        let next = this.target + this.dir;
        if (next < 0 || next >= stations.length) { this.dir = (this.dir * -1) as 1 | -1; next = this.target + this.dir; }
        this.target = next;
        this.onAnnounce?.(`${this.label} · ABFAHRT – NÄCHSTER HALT ${stations[this.target].name.toUpperCase()}`, this);
      }
    } else {
      const left = this.nextStop.dist;
      this.speed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, Math.min(REGION_SPEED, Math.sqrt(2 * BRAKE * 0.75 * Math.max(0, left)) + 0.15 * Math.min(1, left)) - this.speed));
      if (left <= Math.max(0.08, this.speed * dt)) {
        const end = this.target === 0 || this.target === stations.length - 1;
        this.s = stations[this.target].s; this.speed = 0; this.dwell = Math.hypot(this.cars[0].x - px, this.cars[0].z - pz) > QUICK_FAR ? QUICK_DWELL : end ? TURN_DWELL : DWELL; this.closeWarned = false;
        this.onDoors?.(true, this.cars[0].x, this.cars[0].z);
        this.onAnnounce?.(`${end ? 'ENDHALT' : 'ANKUNFT'} ${stations[this.target].name.toUpperCase()}`, this);
      } else this.s += this.dir * this.speed * dt;
    }
    this.place();
    if (this.line.groundS > 0) this.groundState();
    const open = this.speed === 0 && this.dwell > 3.2 && this.dwell < DWELL - 0.8 + (this.target === 0 || this.target === stations.length - 1 ? TURN_DWELL - DWELL : 0);
    const k = Math.max(0, Math.min(1, this.doorK + (open ? 1 : -1) * dt * 0.65));
    if (k !== this.doorK) { this.doorK = k; for (const c of this.cars) setDoorOpen(c.group, k); }
    for (const sec of this.sectors) sec.mesh.visible = Math.hypot(sec.x - px, sec.z - pz) < REACH;
    for (const car of this.cars) car.group.visible = Math.hypot(car.x - px, car.z - pz) < REACH;
  }
}

/** Alle Regionalzüge (je Linie einer; jede zweite Linie startet am Ende, damit nicht alle gleichzeitig abfahren). */
export function createRegionTrains(scene: THREE.Scene): RegionTrain[] {
  return regionLines().map((line, i) => new RegionTrain(scene, line, i % 2 ? line.stations.length - 1 : 0));
}
