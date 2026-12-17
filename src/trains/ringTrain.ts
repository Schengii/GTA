/**
 * Zug und Bauwerk der Ringbahn (nachgeladen): Deck, Schienen, Stützen und vier Bahnsteige in Abschnitten, die nur in der
 * Nähe gezeichnet werden, dazu zwei Züge aus je drei Wagen, die einander gegenüber im Kreis fahren und an jeder Haltestelle halten.
 * Verlauf und Höhen kommen aus `world/ringLine.ts`.
 */
import * as THREE from 'three';
import { merge, vbox, type Geo } from '../render/vcGeo';
import { PLATFORM_HALF, RING_HALF, RING_STEP, pathAt, pillarSpots, ringLine, type Path, type RingStation } from '../world/ringLine';
import { GROUND_EAST, SPUR_Z, ringSpur, spurPillars } from '../world/ringSpur';
import { RAIL_I0, RAIL_I1, RING_TRACK, gapX, mergeRailState, railState } from '../world/rail';
import type { Vehicle } from '../vehicles/vehicle';
import { LOOK_AHEAD, blockerRoom, obstacleSpeed, type Blocker } from './obstacles';
import { terrainHeight } from '../world/terrain';
import { nightUniform } from '../render/daynight';
import { HeadBeam } from './headBeam';
import { QUICK_DWELL, QUICK_FAR, nightLift } from './train';
import { buildCar, setDoorOpen, type Livery } from './train';

export const RING_SPEED = 30;
const ACCEL = 1.6, BRAKE = 1.4, DWELL = 18;
const LENGTHS = [15, 14, 15], GAP = 0.6, WIDTH = 3;
const LIVERY: Livery = { body: 0xe6e8ec, stripe: 0x1f9e6a, front: 0x1f9e6a };
const CONCRETE = 0xa8abae, DARK = 0x54585e, STEEL = 0x6a6e74, EDGE = 0xf2c230, ROOF = 0x1f9e6a;
/** Abschnitte je Ring; einer wird gezeichnet, wenn seine Mitte näher als `REACH` liegt. */
const SECTORS = 24, REACH = 800;

/** Was Mitfahren, Ansagen und Haltestellenhinweis von einem Ringbahnzug brauchen. */
export interface RingLike {
  readonly cars: RingCar[];
  readonly label: string;
  readonly speed: number;
  readonly stations: readonly { name: string; ex: number; ez: number; s: number }[];
  /** Gleisverlauf (für Bahnsteigfiguren). */
  readonly path: Path;
  readonly atStation: { name: string; ex: number; ez: number } | null;
  readonly nextStop: { name: string; dist: number };
  waitingAt(i: number): RingLike | null;
  eta(i: number): number;
}

/** Ein Wagen der Ringbahn: genug für Kamera und Mitfahren (wie `TrainCar`). */
export interface RingCar {
  ring: true;
  /** Zug, zu dem der Wagen gehört. */
  train: RingLike;
  x: number; z: number; heading: number; speed: number; wrecked: false;
  group: THREE.Group;
  spec: { name: string; length: number; width: number; kind: 'train' };
}

/** Quader längs der Strecke: Mitte (seitlich `side`, Höhe `up` über dem Deck) beim Streckenmeter s. */
export function along(path: Path, s: number, len: number, w: number, h: number, side: number, up: number, color: number): Geo {
  const a = pathAt(path, s - len / 2), b = pathAt(path, s + len / 2), p = pathAt(path, s);
  const heading = Math.atan2(b.x - a.x, b.z - a.z), flat = Math.hypot(b.x - a.x, b.z - a.z);
  const g = vbox(w, h, flat + 0.15, 0, 0, 0, color);
  g.rotateX(-Math.atan2(b.y - a.y, flat));
  g.rotateY(heading);
  g.translate(p.x + Math.cos(heading) * side, p.y + up, p.z - Math.sin(heading) * side);
  return g;
}

export function buildSector(path: Path, from: number, to: number): Geo[] {
  const out: Geo[] = [], STEP = 12;
  for (let s = from; s < to - 0.1; s += STEP) {
    const len = Math.min(STEP, to - s), mid = s + len / 2;
    out.push(along(path, mid, len, RING_HALF * 2, 0.5, 0, -0.55, CONCRETE));
    for (const side of [-0.75, 0.75]) out.push(along(path, mid, len, 0.12, 0.18, side, -0.2, STEEL));
    for (const side of [-RING_HALF, RING_HALF]) out.push(along(path, mid, len, 0.18, 0.55, side, -0.15, DARK));
  }
  return out;
}

/** Bahnsteig auf der Stadtseite mit Dach, Aufzugturm bis zum Boden. */
export function buildStation(path: Path, s: number, ex: number, ez: number): Geo[] {
  const out: Geo[] = [], p = pathAt(path, s);
  // Stadtseite: das Vorzeichen, das zum Aufgang zeigt
  const inner = (ex - p.x) * Math.cos(p.heading) - (ez - p.z) * Math.sin(p.heading) >= 0 ? 1 : -1;
  for (let k = -PLATFORM_HALF; k < PLATFORM_HALF; k += 8) {
    out.push(along(path, s + k + 4, 8, 2.4, 0.3, inner * 3, 0.45, CONCRETE), along(path, s + k + 4, 8, 0.15, 0.04, inner * 1.9, 0.62, EDGE));
    out.push(along(path, s + k + 4, 8, 3, 0.18, inner * 3, 3.7, ROOF));
  }
  for (let k = -PLATFORM_HALF + 2; k <= PLATFORM_HALF - 2; k += 11) out.push(along(path, s + k, 0.2, 0.16, 3.1, inner * 4, 2.1, DARK));
  const g = terrainHeight(ex, ez), h = p.y + 3.7 - g;
  out.push(vbox(2.6, h, 2.6, ex, g + h / 2, ez, DARK), vbox(3, 0.25, 3, ex, g + h + 0.1, ez, ROOF));
  out.push(vbox(2.7, 2.3, 2.7, ex, g + 1.15, ez, 0x9fd0e8), vbox(2.9, 0.3, 2.9, ex, g + 2.5, ez, EDGE)); // Eingang unten
  const bx = (ex + p.x) / 2, bz = (ez + p.z) / 2, bl = Math.hypot(p.x - ex, p.z - ez) - 2.6; // Steg zum Bahnsteig
  if (bl > 0.5) { const b = vbox(1.8, 0.25, bl, 0, 0, 0, CONCRETE); b.rotateY(Math.atan2(p.x - ex, p.z - ez)); b.translate(bx, p.y + 0.45, bz); out.push(b); }
  return out;
}

/** Tempolimit (m/s) nach Höhe: am Boden (Stadt, Bahnübergänge) langsam, auf den Rampen mittel, auf der Hochbahn volle Fahrt. */
export function speedCap(y: number): number { return y < 2 ? 18 : y < 6 ? 24 : RING_SPEED; }
/** Tempolimit am Streckenmeter `s` mit Vorausschau: so schnell, dass der Zug rechtzeitig unter die Grenzen voraus kommt. */
function cappedSpeed(path: Path, s: number): number {
  let v = speedCap(pathAt(path, s).y);
  for (const d of [40, 100, 180, 280]) v = Math.min(v, Math.sqrt(speedCap(pathAt(path, s + d).y) ** 2 + 2 * 0.9 * BRAKE * d));
  return v;
}

export class RingTrain implements RingLike {
  readonly label = 'Ringbahn';
  /** Der Ring selbst oder der Kurs mit Abstecher in den Hauptbahnhof (Spitzkehre am Prellbock, `ringSpur`). */
  private readonly detour: boolean;
  get stations(): readonly RingStation[] { return this.detour ? ringSpur().route.stations : ringLine().stations; }
  get path(): Path { return this.detour ? ringSpur().route : ringLine(); }
  readonly cars: RingCar[] = [];
  private readonly beam = new HeadBeam();
  private readonly front = new THREE.MeshBasicMaterial({ color: 0xfff6cc, vertexColors: true });
  private readonly rear = new THREE.MeshBasicMaterial({ color: 0xd01818, vertexColors: true });
  /** Streckenmeter der Zugmitte, Tempo (m/s), Restzeit am Bahnsteig, Index der angesteuerten Haltestelle. */
  s: number;
  speed = 0;
  dwell = DWELL;
  target = 0;
  /** Nach der Spitzkehre im Hauptbahnhof fährt der Zug mit dem anderen Ende voran (Wagenreihenfolge und Beleuchtung gedreht). */
  flipped = false;
  onAnnounce: ((text: string, from: RingTrain) => void) | null = null;
  /** Türsignal am Halt (`open` bei Ankunft, sonst kurz vor der Abfahrt), für den Ton. */
  onDoors: ((open: boolean, x: number, z: number) => void) | null = null;
  private closeWarned = true;
  private doorK = 0;
  /** Gegenüber auf dem Ring (zweiter Zug ohne eigenes Bauwerk, fährt immer nur den Ring); der erste Zug bewegt ihn mit. */
  readonly twin: RingTrain | null = null;
  private sectors: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  private material = new THREE.MeshLambertMaterial({ vertexColors: true });

  /** `detour`: Kurs mit Abstecher in den Hauptbahnhof (der erste Zug); sonst der reine Ring. `start`: Index der ersten Haltestelle. */
  constructor(scene: THREE.Scene, start = -1, detour = true) {
    this.detour = detour;
    const { stations } = this;
    if (start < 0) start = detour ? ringSpur().hubStation - 1 : 0; // der Abstecherzug beginnt am Bahnsteig Ost und fährt gleich in den Hauptbahnhof
    if (detour) this.build(scene);
    LENGTHS.forEach((len, k) => {
      const cab = k === 0 ? -1 : k === LENGTHS.length - 1 ? 1 : 0;
      const g = buildCar(len, cab, LIVERY, cab > 0 ? this.front : this.rear);
      g.rotation.order = 'YXZ';
      scene.add(g);
      this.cars.push({ ring: true, train: this, x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: 'Ringbahn', length: len, width: WIDTH, kind: 'train' } });
    });
    this.target = start;
    this.s = stations[start].s;
    this.place();
    if (detour) this.twin = new RingTrain(scene, ringLine().stations.length / 2, false);
  }

  /** Deck, Stützen und Bahnsteige, abschnittsweise; beim Abstecherzug auch die Rampen zum Hauptbahnhof. */
  private build(scene: THREE.Scene) {
    const { length, stations } = ringLine(), pillars = pillarSpots();
    const parts: Geo[][] = Array.from({ length: SECTORS }, (_, i) => buildSector(ringLine(), (i / SECTORS) * length, ((i + 1) / SECTORS) * length));
    const sectorAt = (s: number) => Math.min(SECTORS - 1, Math.floor((s / length) * SECTORS));
    for (const st of stations) parts[sectorAt(st.s)].push(...buildStation(ringLine(), st.s, st.ex, st.ez));
    for (const p of pillars) {
      const h = p.top - 0.8 - p.ground, i = ringLine().pts.findIndex((q) => q.x === p.x && q.z === p.z);
      parts[sectorAt((i / ringLine().pts.length) * length)].push(vbox(1, h, 1, p.x, p.ground + h / 2, p.z, CONCRETE), vbox(2.6, 0.35, 2.6, p.x, p.ground + h - 0.05, p.z, DARK));
    }
    parts.forEach((list, i) => {
      const mesh = new THREE.Mesh(merge(list), this.material);
      mesh.name = 'ringbahn';
      mesh.castShadow = true;
      const c = pathAt(ringLine(), ((i + 0.5) / SECTORS) * length);
      scene.add(mesh);
      this.sectors.push({ mesh, x: c.x, z: c.z });
    });
    // Rampen: ab dem Ostende der Bodenstrecke in Stücken von rund 300 m (nur im Umkreis gezeichnet); die Bodenstrecke selbst baut carveRail
    const spur = ringSpur(), spurPillarSpots = spurPillars();
    for (const path of [spur.out, spur.in]) {
      const first = path.pts.findIndex((p) => p.x > GROUND_EAST - 14), last = path.pts.length - 1 - [...path.pts].reverse().findIndex((p) => p.x > GROUND_EAST - 14);
      const lo = path === spur.out ? 0 : first, hi = path === spur.out ? last : path.pts.length - 1; // Bogen am Ring bleibt, die Bodenstrecke westlich des Rampenfußes nicht
      const piece = 300 / RING_STEP;
      for (let a = lo; a < hi; a += piece) {
        const b = Math.min(hi, a + piece), list = buildSector(path, a * RING_STEP, b * RING_STEP);
        for (const p of spurPillarSpots) {
          const k = path.pts.findIndex((q) => q.x === p.x && q.z === p.z);
          if (k >= a && k < b) { const h = p.top - 0.8 - p.ground; list.push(vbox(1, h, 1, p.x, p.ground + h / 2, p.z, CONCRETE), vbox(2.6, 0.35, 2.6, p.x, p.ground + h - 0.05, p.z, DARK)); }
        }
        const mesh = new THREE.Mesh(merge(list), this.material);
        mesh.name = 'ringbahn-rampe'; mesh.castShadow = true;
        const c = path.pts[Math.floor((a + b) / 2)];
        scene.add(mesh);
        this.sectors.push({ mesh, x: c.x, z: c.z });
      }
    }
  }

  /** Haltestelle, an der der Zug steht (Türen offen), sonst null. */
  get atStation() { return this.speed === 0 && this.dwell > 0 ? this.stations[this.target] : null; }

  /** Nächster Halt und Strecke dorthin. */
  get nextStop() {
    const { length } = this.path, st = this.stations[this.target];
    return { name: st.name, dist: this.atStation ? 0 : (((st.s - this.s) % length) + length) % length };
  }

  /** Dieser Zug, wenn er gerade an Haltestelle `i` (Index in `stations`) steht, sonst null. */
  waitingAt(i: number): RingLike | null {
    return this.atStation && this.target === i ? this : null;
  }

  /** Ungefähre Sekunden, bis dieser Zug an Haltestelle `i` ankommt (0 = steht dort). */
  eta(i: number): number {
    const { stations } = this, { length } = this.path;
    if (this.atStation && this.target === i) return 0;
    const dist = (((stations[i].s - this.s) % length) + length) % length;
    const stops = (i - this.target + stations.length) % stations.length;
    return dist / RING_SPEED + stops * (DWELL + RING_SPEED / ACCEL) + (this.atStation ? this.dwell : 0);
  }

  /** Wagen in Fahrtrichtung der Reihe nach (nach der Spitzkehre in umgekehrter Reihenfolge). */
  private ordered() { return this.flipped ? [...this.cars].reverse() : this.cars; }

  private place() {
    const total = LENGTHS.reduce((a, b) => a + b, 0) + GAP * (LENGTHS.length - 1), path = this.path, sign = this.flipped ? -1 : 1;
    let cursor = this.s - total / 2;
    this.ordered().forEach((car) => {
      const len = car.spec.length, a = pathAt(path, cursor + 2), b = pathAt(path, cursor + len - 2), p = pathAt(path, cursor + len / 2);
      car.x = p.x; car.z = p.z; car.speed = this.speed;
      car.heading = Math.atan2(b.x - a.x, b.z - a.z) + (this.flipped ? Math.PI : 0);
      car.group.position.set(p.x, p.y, p.z);
      car.group.rotation.set(-sign * Math.atan2(b.y - a.y, len - 4), car.heading, 0);
      cursor += len + GAP;
    });
  }

  /** Spitzkehre im Hauptbahnhof: gleiche Lage, anderes Ende voran; die Beleuchtung wechselt mit. */
  private reverse() {
    const { length } = this.path;
    this.s = length - this.s;
    this.flipped = !this.flipped;
    const c = this.front.color.getHex(); this.front.color.copy(this.rear.color); this.rear.color.setHex(c);
  }

  /** Bodenstrecke (Gleis 2 in der Stadt): Wagen für Fußgänger und Verkehr melden und die Bahnübergänge schließen (wie `TrainSystem`). */
  private groundState() {
    const cars = this.cars.filter((c) => c.group.position.y < 2 && c.z > SPUR_Z - 3 && c.z < SPUR_Z + 3 && c.x < GROUND_EAST);
    const dir = this.flipped ? 1 : -1; // die Bodenstrecke geht vom Ring aus westwärts, nach der Spitzkehre ostwärts
    const closed = new Set<number>();
    for (const c of cars) for (let k = RAIL_I0; k < RAIL_I1; k++) {
      const ahead = (gapX(k) - c.x) * dir, behind = (gapX(k) - c.x) * -dir;
      if (ahead > -(c.spec.length / 2 + 4) && ahead < c.spec.length / 2 + 6 + this.speed * 5 && behind < c.spec.length / 2 + 4) closed.add(k);
    }
    railState.parts[RING_TRACK] = { cars: cars.map((c) => ({ x: c.x, z: c.z, hl: c.spec.length / 2, speed: this.speed, dir })), speed: cars.length ? this.speed : 0, dir, closed };
    mergeRailState();
  }

  /** Freie Strecke bis zum nächsten Hindernis auf der Bodenstrecke voraus und die Wartezeit davor (wie `TrainSystem.watch`). */
  blockRoom = Infinity;
  private waited = 0;
  private blockHornCd = 0;
  onHorn: ((x: number, z: number) => void) | null = null;
  watch(vehicles: readonly Vehicle[], foot: { x: number; z: number } | null) {
    const order = this.ordered(), lead = order[order.length - 1], dir = this.flipped ? 1 : -1; // am Boden fährt der Kurs westwärts, nach der Spitzkehre ostwärts
    if (!this.detour || lead.group.position.y > 2 || this.speed === 0 && this.atStation) { this.blockRoom = Infinity; return; }
    const front = lead.x + dir * lead.spec.length / 2, items: Blocker[] = [];
    for (const v of vehicles) if (!v.staged && Math.abs(v.z - SPUR_Z) < 12 && Math.abs(v.x - front) < LOOK_AHEAD + 20) items.push({ x: v.x, z: v.z, hl: v.spec.length / 2, hw: v.spec.width / 2, speed: Math.abs(v.speed) });
    if (foot) items.push({ x: foot.x, z: foot.z, hl: 0.3, hw: 0.3, speed: Infinity });
    this.blockRoom = blockerRoom(front, dir, SPUR_Z, items, WIDTH / 2);
  }

  /** Fahrzeuge und Spieler zu Fuß aus dem Wagenkasten schieben (nur die Bodenstrecke). */
  collide(vehicles: Vehicle[], foot: { x: number; z: number } | null, onPlayer: (deadly: boolean) => void) {
    const ground = this.cars.filter((c) => c.group.position.y < 2);
    if (!ground.length) return;
    const trainV = this.speed * (this.flipped ? 1 : -1);
    for (const v of vehicles) {
      if (Math.abs(v.z - SPUR_Z) > 17) continue;
      const hw = WIDTH / 2 + v.spec.width / 2 * 0.9;
      for (const c of ground) {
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
      for (const c of ground) {
        if (Math.abs(foot.x - c.x) < c.spec.length / 2 + 0.3 && Math.abs(foot.z - c.z) < WIDTH / 2 + 0.3) {
          const side = foot.z >= c.z ? 1 : -1;
          foot.z = c.z + side * (WIDTH / 2 + 0.4);
          onPlayer(this.speed > 2);
          break;
        }
      }
    }
  }

  update(dt: number, px: number, pz: number) {
    nightLift(this.material, nightUniform.value);
    { const order = this.ordered(), lead = order[order.length - 1]; this.beam.update(lead.group, lead.spec.length, this.flipped ? -1 : 1, nightUniform.value); }
    const { stations } = this, { length } = this.path;
    if (this.dwell > 0) {
      this.dwell -= dt;
      if (this.dwell < 4 && !this.closeWarned) { this.closeWarned = true; this.onDoors?.(false, this.cars[0].x, this.cars[0].z); }
      if (this.dwell <= 0) {
        if (this.detour && this.target === stations.length - 1) this.reverse(); // Hauptbahnhof ist der letzte Halt des Kurses: hier wendet der Zug
        this.target = (this.target + 1) % stations.length;
        this.onAnnounce?.(`ABFAHRT – NÄCHSTER HALT ${stations[this.target].name.toUpperCase()}`, this);
      }
    } else {
      this.waited = this.speed < 0.3 && this.blockRoom < 30 ? this.waited + dt : 0;
      const left = this.nextStop.dist, cap = Math.min(obstacleSpeed(this.blockRoom, this.waited), this.detour ? cappedSpeed(this.path, this.s) : RING_SPEED);
      this.speed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, Math.min(cap, Math.sqrt(2 * BRAKE * 0.75 * Math.max(0, left)) + 0.15 * Math.min(1, left)) - this.speed)); // weich bis zum Halt
      if (left <= Math.max(0.08, this.speed * dt)) {
        this.s = stations[this.target].s; this.speed = 0; this.dwell = Math.hypot(this.cars[0].x - px, this.cars[0].z - pz) > QUICK_FAR ? QUICK_DWELL : DWELL; this.closeWarned = false; this.onDoors?.(true, this.cars[0].x, this.cars[0].z);
        this.onAnnounce?.(`ANKUNFT ${stations[this.target].name.toUpperCase()}`, this);
      } else this.s = (this.s + this.speed * dt) % length;
    }
    this.blockHornCd -= dt;
    if (this.blockRoom < 140 && this.speed > 0.5 && this.blockHornCd <= 0) { this.onHorn?.(this.cars[0].x, this.cars[0].z); this.blockHornCd = 3.5; }
    this.place();
    if (this.detour) this.groundState();
    {
      const open = this.speed === 0 && this.dwell > 3.2 && this.dwell < DWELL - 0.8, k = Math.max(0, Math.min(1, this.doorK + (open ? 1 : -1) * dt * 0.65));
      if (k !== this.doorK) { this.doorK = k; for (const c of this.cars) setDoorOpen(c.group, k); }
    }
    for (const sec of this.sectors) sec.mesh.visible = Math.hypot(sec.x - px, sec.z - pz) < REACH;
    for (const car of this.cars) car.group.visible = Math.hypot(car.x - px, car.z - pz) < REACH;
    if (this.twin) { this.twin.onAnnounce = this.onAnnounce; this.twin.onDoors = this.onDoors; this.twin.update(dt, px, pz); }
  }
}
