/**
 * Zug und Bauwerk der Ringbahn (nachgeladen): Deck, Schienen, Stützen und vier Bahnsteige in Abschnitten, die nur in der
 * Nähe gezeichnet werden, dazu zwei Züge aus je drei Wagen, die einander gegenüber im Kreis fahren und an jeder Haltestelle halten.
 * Verlauf und Höhen kommen aus `world/ringLine.ts`.
 */
import * as THREE from 'three';
import { merge, vbox, type Geo } from '../render/vcGeo';
import { PLATFORM_HALF, RING_HALF, pathAt, pillarSpots, ringAt, ringLine, type Path } from '../world/ringLine';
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

/** Was Mitfahren, Ansagen und Haltestellenhinweis von einem Zug der Ring- oder Regionalbahn brauchen. */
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

export class RingTrain implements RingLike {
  readonly label = 'Ringbahn';
  get stations() { return ringLine().stations; }
  get path(): Path { return ringLine(); }
  readonly cars: RingCar[] = [];
  private readonly beam = new HeadBeam();
  /** Streckenmeter der Zugmitte, Tempo (m/s), Restzeit am Bahnsteig, Index der angesteuerten Haltestelle. */
  s: number;
  speed = 0;
  dwell = DWELL;
  target = 0;
  onAnnounce: ((text: string, from: RingTrain) => void) | null = null;
  /** Türsignal am Halt (`open` bei Ankunft, sonst kurz vor der Abfahrt), für den Ton. */
  onDoors: ((open: boolean, x: number, z: number) => void) | null = null;
  private closeWarned = true;
  private doorK = 0;
  /** Gegenüber auf dem Ring (zweiter Zug ohne eigenes Bauwerk); der erste Zug bewegt ihn mit. */
  readonly twin: RingTrain | null = null;
  private sectors: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  private material = new THREE.MeshLambertMaterial({ vertexColors: true });

  constructor(scene: THREE.Scene, start = 0) {
    const { stations } = ringLine();
    if (!start) this.build(scene);
    const front = new THREE.MeshBasicMaterial({ color: 0xfff6cc, vertexColors: true }), rear = new THREE.MeshBasicMaterial({ color: 0xd01818, vertexColors: true });
    LENGTHS.forEach((len, k) => {
      const cab = k === 0 ? -1 : k === LENGTHS.length - 1 ? 1 : 0;
      const g = buildCar(len, cab, LIVERY, cab > 0 ? front : rear);
      g.rotation.order = 'YXZ';
      scene.add(g);
      this.cars.push({ ring: true, train: this, x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: 'Ringbahn', length: len, width: WIDTH, kind: 'train' } });
    });
    this.target = start;
    this.s = stations[start].s;
    this.place();
    if (!start) this.twin = new RingTrain(scene, stations.length / 2);
  }

  /** Deck, Stützen und Bahnsteige, abschnittsweise. */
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
      const c = ringAt(((i + 0.5) / SECTORS) * length);
      scene.add(mesh);
      this.sectors.push({ mesh, x: c.x, z: c.z });
    });
  }

  /** Haltestelle, an der der Zug steht (Türen offen), sonst null. */
  get atStation() { return this.speed === 0 && this.dwell > 0 ? ringLine().stations[this.target] : null; }

  /** Nächster Halt und Strecke dorthin. */
  get nextStop() {
    const { stations, length } = ringLine(), st = stations[this.target];
    return { name: st.name, dist: this.atStation ? 0 : (((st.s - this.s) % length) + length) % length };
  }

  /** Der Zug, der gerade an Haltestelle `i` steht, sonst null. */
  waitingAt(i: number): RingLike | null {
    return this.atStation && this.target === i ? this : this.twin?.waitingAt(i) ?? null;
  }

  /** Ungefähre Sekunden, bis der nächste Zug an Haltestelle `i` ankommt (0 = steht dort). */
  eta(i: number): number {
    return Math.min(this.ownEta(i), this.twin ? this.twin.ownEta(i) : Infinity);
  }

  private ownEta(i: number) {
    const { stations, length } = ringLine();
    if (this.atStation && this.target === i) return 0;
    const dist = (((stations[i].s - this.s) % length) + length) % length;
    const stops = (i - this.target + stations.length) % stations.length;
    return dist / RING_SPEED + stops * (DWELL + RING_SPEED / ACCEL) + (this.atStation ? this.dwell : 0);
  }

  private place() {
    const total = LENGTHS.reduce((a, b) => a + b, 0) + GAP * (LENGTHS.length - 1);
    let cursor = this.s - total / 2;
    this.cars.forEach((car) => {
      const len = car.spec.length, a = ringAt(cursor + 2), b = ringAt(cursor + len - 2), p = ringAt(cursor + len / 2);
      car.x = p.x; car.z = p.z; car.speed = this.speed;
      car.heading = Math.atan2(b.x - a.x, b.z - a.z);
      car.group.position.set(p.x, p.y, p.z);
      car.group.rotation.set(-Math.atan2(b.y - a.y, len - 4), car.heading, 0);
      cursor += len + GAP;
    });
  }

  update(dt: number, px: number, pz: number) {
    nightLift(this.material, nightUniform.value);
    { const lead = this.cars[this.cars.length - 1]; this.beam.update(lead.group, lead.spec.length, 1, nightUniform.value); }
    const { stations, length } = ringLine();
    if (this.dwell > 0) {
      this.dwell -= dt;
      if (this.dwell < 4 && !this.closeWarned) { this.closeWarned = true; this.onDoors?.(false, this.cars[0].x, this.cars[0].z); }
      if (this.dwell <= 0) {
        this.target = (this.target + 1) % stations.length;
        this.onAnnounce?.(`ABFAHRT – NÄCHSTER HALT ${stations[this.target].name.toUpperCase()}`, this);
      }
    } else {
      const left = this.nextStop.dist;
      this.speed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, Math.min(RING_SPEED, Math.sqrt(2 * BRAKE * 0.75 * Math.max(0, left)) + 0.15 * Math.min(1, left)) - this.speed)); // weich bis zum Halt
      if (left <= Math.max(0.08, this.speed * dt)) {
        this.s = stations[this.target].s; this.speed = 0; this.dwell = Math.hypot(this.cars[0].x - px, this.cars[0].z - pz) > QUICK_FAR ? QUICK_DWELL : DWELL; this.closeWarned = false; this.onDoors?.(true, this.cars[0].x, this.cars[0].z);
        this.onAnnounce?.(`ANKUNFT ${stations[this.target].name.toUpperCase()}`, this);
      } else this.s = (this.s + this.speed * dt) % length;
    }
    this.place();
    {
      const open = this.speed === 0 && this.dwell > 3.2 && this.dwell < DWELL - 0.8, k = Math.max(0, Math.min(1, this.doorK + (open ? 1 : -1) * dt * 0.65));
      if (k !== this.doorK) { this.doorK = k; for (const c of this.cars) setDoorOpen(c.group, k); }
    }
    for (const sec of this.sectors) sec.mesh.visible = Math.hypot(sec.x - px, sec.z - pz) < REACH;
    for (const car of this.cars) car.group.visible = Math.hypot(car.x - px, car.z - pz) < REACH;
    if (this.twin) { this.twin.onAnnounce = this.onAnnounce; this.twin.onDoors = this.onDoors; this.twin.update(dt, px, pz); }
  }
}
