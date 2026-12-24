/**
 * Zug und Bauwerk der Ringbahn (nachgeladen): Deck, Schienen, Stützen und vier Bahnsteige in Abschnitten, die nur in der
 * Nähe gezeichnet werden, dazu zwei Züge aus je drei Wagen, die einander gegenüber im Kreis fahren und an jeder Haltestelle halten.
 * Verlauf und Höhen kommen aus `world/ringLine.ts`.
 */
import * as THREE from 'three';
import { NearSwap, type NearItem } from '../world/nearSwap';
import { Mesher } from '../render/mesher';
import { railMaterial, RAIL_SHADOW } from '../world/railScene';
import { nameTexture } from '../world/stationFixtures';
import { buildSector, buildStation, mastSpacing, pillar, platformSide, ringCatenary } from './viaduct';
import { RING_STEP, pathAt, pillarSpots, ringLine, type Path, type RingStation } from '../world/ringLine';
import { GROUND_EAST, SPUR_Z, ringSpur, spurPillars } from '../world/ringSpur';
import { CLOSE_LEAD, DECK_SIDE, HUB, RAIL_I0, RAIL_I1, RING_TRACK, STATIONS, gapX, mergeRailState, railState, stationX } from '../world/rail';
import { signalSpeed, type SignalBox } from './signalBox';
import { CELL } from '../world/dims';
import type { SignalTrain } from '../world/railSignals';
import type { Vehicle } from '../vehicles/vehicle';
import { LOOK_AHEAD, blockerRoom, obstacleSpeed, type Blocker } from './obstacles';
import { terrainHeight } from '../world/terrain';
import { nightUniform } from '../render/daynight';
import { DestSign } from './destSign';
import { HeadBeam } from './headBeam';
import { QUICK_DWELL, QUICK_FAR } from './train';
import { buildCar, setDoorOpen, showDriver, type Livery } from './train';

export const RING_SPEED = 30;
const ACCEL = 1.6, BRAKE = 1.4, DWELL = 18;
const LENGTHS = [15, 14, 15], GAP = 0.6, WIDTH = 3;
/** Zuglänge (m). */
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0) + GAP * (LENGTHS.length - 1);
/** So kurz vor der Abfahrt am Hauptbahnhof (s) schließt der Übergang davor; so nah (m) liegt er vor der Spitze. */
const LEAVE_CLOSE = 7, LEAVE_GAP = 26;
const LIVERY: Livery = { stripe: 0x1f9e6a };
/** Hier übernimmt die Rampe Gleis 2: am Ostrand des letzten Bahnübergangs. */
const RAMP_X0 = (RAIL_I1 + 1) * CELL + DECK_SIDE;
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
  /** Türstellung 0..1. */
  readonly doors?: number;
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

/** Tempolimit (m/s) nach Höhe: am Boden (Stadt, Bahnübergänge) langsam, auf den Rampen mittel, auf der Hochbahn volle Fahrt. */
export function speedCap(y: number): number { return y < 2 ? 18 : y < 6 ? 24 : RING_SPEED; }
/** Tempolimit am Streckenmeter `s` mit Vorausschau: so schnell, dass der Zug rechtzeitig unter die Grenzen voraus kommt. */
function cappedSpeed(path: Path, s: number): number {
  let v = speedCap(pathAt(path, s).y);
  for (const d of [40, 100, 180, 280]) v = Math.min(v, Math.sqrt(speedCap(pathAt(path, s + d).y) ** 2 + 2 * 0.9 * BRAKE * d));
  return v;
}
/** Bis zu diesem Abstand (m) steht die Ausstattung der Bahnsteige als Modell aus Blender da. */
const STATION_NEAR = 22;
const nearMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

export class RingTrain implements RingLike {
  readonly label = 'Ringbahn';
  /** Der Ring selbst oder der Kurs mit Abstecher in den Hauptbahnhof (Spitzkehre am Prellbock, `ringSpur`). */
  private readonly detour: boolean;
  get stations(): readonly RingStation[] { return this.detour ? ringSpur().route.stations : ringLine().stations; }
  get path(): Path { return this.detour ? ringSpur().route : ringLine(); }
  readonly cars: RingCar[] = [];
  private readonly beam = new HeadBeam();
  readonly sign = new DestSign();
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
  private shut = 0;
  /** Gegenüber auf dem Ring (zweiter Zug ohne eigenes Bauwerk, fährt immer nur den Ring); der erste Zug bewegt ihn mit. */
  readonly twin: RingTrain | null = null;
  get doors() { return this.doorK; }
  /** Dauer des laufenden Halts (s), rotes Signal voraus (m), Ausfahrt am Hauptbahnhof gesperrt. */
  private halt = 1e9;
  signalRoom = Infinity;
  private held = false;
  /** Je Bild vor `update`: die Signale der Bodenstrecke (Gleis 2) beachten. */
  obey(box: SignalBox) {
    this.signalRoom = Infinity; this.held = false;
    const g = this.groundTrain();
    if (!g) return;
    if (g.stopAt === HUB) { this.held = box.exitBlock(RING_TRACK, 1, HUB).blocked && this.dwell > 4; return; }
    const room = box.ahead(RING_TRACK, g.dir, g.front, g.dir < 0 ? stationX(STATIONS[HUB]) : undefined).room;
    if (this.speed < 1 || (this.speed * this.speed) / (2 * BRAKE) <= room) this.signalRoom = room;
  }
  /** Wagenseite (lokal x = ±1) ohne Bahnsteig: dort bleiben die Türen zu. */
  private closedSide(): number {
    const st = this.stations[this.target], p = pathAt(this.path, st.s), h = this.cars[1].heading;
    const inner = (st.ex - p.x) * Math.cos(h) - (st.ez - p.z) * Math.sin(h);
    return this.detour && this.target === this.stations.length - 1 ? (Math.sin(h) > 0 ? -1 : 1) : inner >= 0 ? -1 : 1; // am Hauptbahnhof liegt der Mittelbahnsteig nördlich von Gleis 2
  }
  private sectors: { mesh: THREE.Mesh; x: number; z: number; swap?: NearSwap }[] = [];

  /** `detour`: Kurs mit Abstecher in den Hauptbahnhof (der erste Zug); sonst der reine Ring. `start`: Index der ersten Haltestelle. */
  constructor(scene: THREE.Scene, start = -1, detour = true) {
    this.detour = detour;
    const { stations } = this;
    if (start < 0) start = detour ? ringSpur().hubStation - 1 : 0; // der Abstecherzug beginnt am Bahnsteig Ost und fährt gleich in den Hauptbahnhof
    if (detour) this.build(scene);
    LENGTHS.forEach((len, k) => {
      const cab = k === 0 ? -1 : k === LENGTHS.length - 1 ? 1 : 0;
      const g = buildCar(len, cab, LIVERY, cab > 0 ? this.front : this.rear, this.sign, `48${detour ? 1 : 2}0${k + 1}`);
      g.rotation.order = 'YXZ';
      scene.add(g);
      this.cars.push({ ring: true, train: this, x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: 'Ringbahn', length: len, width: WIDTH, kind: 'train' } });
    });
    this.target = start;
    this.s = stations[start].s;
    this.place();
    if (detour) this.twin = new RingTrain(scene, ringLine().stations.length / 2, false);
  }

  /** Bauwerk abschnittsweise: Ring mit Pfeilern, Oberleitung und Bahnsteigen, dazu die Rampen ab dem Bahnübergang am Stadtrand. */
  private build(scene: THREE.Scene) {
    const ring = ringLine(), { length, stations } = ring, spur = ringSpur(), step = length / SECTORS;
    const finish = (m: Mesher, name: string, c: { x: number; z: number }, items: NearItem[] = []) => {
      const mesh = new THREE.Mesh(m.build(), railMaterial());
      mesh.name = name; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      this.sectors.push({ mesh, x: c.x, z: c.z, swap: items.length ? new NearSwap(mesh, items, STATION_NEAR, nearMat, glowMat) : undefined });
    };
    const sideOf = platformSide(ring, stations[0].s, stations[0].ex, stations[0].ez), outer = -sideOf as 1 | -1; // Masten auf der Landseite
    const pillars = pillarSpots(), ringIndex = new Map(ring.pts.map((p, k) => [`${p.x},${p.z}`, k]));
    for (let i = 0; i < SECTORS; i++) {
      const m = new Mesher(), items: NearItem[] = [], from = i * step, to = (i + 1) * step, inside = (s: number) => s >= from && s < to;
      buildSector(m, ring, from, to, [spur.out, spur.in]);
      ringCatenary(m, ring, from, to, outer, mastSpacing(ring), [spur.out, spur.in]);
      for (const st of stations) if (inside(st.s)) buildStation(m, ring, st.s, st.ex, st.ez, items);
      for (const p of pillars) { const k = ringIndex.get(`${p.x},${p.z}`)!; if (inside((k / ring.pts.length) * length)) pillar(m, p.x, p.z, p.ground, p.top, ring.pts[k].heading); }
      finish(m, 'ringbahn', pathAt(ring, from + step / 2), items);
    }
    // Rampen in Stücken von rund 200 m; die Bodenstrecke bis zum Übergang gehört zu `world/railScene.ts`
    const spots = spurPillars();
    for (const path of [spur.out, spur.in]) {
      const others = [ring, path === spur.out ? spur.in : spur.out], west = path.pts[0].x < path.pts[path.pts.length - 1].x; // beginnt am Prellbock?
      const k = path.pts.findIndex((_, n) => n > 0 && (path.pts[n - 1].x - RAMP_X0) * (path.pts[n].x - RAMP_X0) <= 0 && Math.abs(path.pts[n].z - SPUR_Z) < 4);
      const foot = (k - 1 + (RAMP_X0 - path.pts[k - 1].x) / (path.pts[k].x - path.pts[k - 1].x)) * RING_STEP;
      const lo = west ? foot : 0, hi = west ? path.length : foot, n = Math.max(1, Math.round((hi - lo) / 200));
      for (let i = 0; i < n; i++) {
        const m = new Mesher(), a = lo + ((hi - lo) * i) / n, b = lo + ((hi - lo) * (i + 1)) / n;
        buildSector(m, path, a, b, others, path === spur.out ? 0.012 : 0.024);
        ringCatenary(m, path, a, b, west ? -1 : 1, mastSpacing(path), others, west ? i === 0 : i === n - 1);
        for (const p of spots) {
          const q = path.pts.findIndex((v) => v.x === p.x && v.z === p.z);
          if (q >= 0 && q * RING_STEP >= a && q * RING_STEP < b) pillar(m, p.x, p.z, p.ground, p.top, path.pts[q].heading);
        }
        finish(m, 'ringbahn-rampe', pathAt(path, (a + b) / 2));
      }
    }
    if (typeof document === 'undefined') return; // Schilder brauchen eine Zeichenfläche (nicht in Node-Tests)
    for (const st of stations) {
      const p = pathAt(ring, st.s), o = platformSide(ring, st.s, st.ex, st.ez), mat = new THREE.MeshBasicMaterial({ map: nameTexture(st.name, '#1a7a55') });
      const side = new THREE.Vector3(Math.cos(p.heading), 0, -Math.sin(p.heading)).multiplyScalar(o), along = new THREE.Vector3(Math.sin(p.heading), 0, Math.cos(p.heading));
      const put = (at: THREE.Vector3, look: THREE.Vector3, w: number) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.1875), mat); q.position.copy(at); q.rotation.y = Math.atan2(look.x, look.z); scene.add(q); this.sectors.push({ mesh: q, x: at.x, z: at.z }); };
      const c = new THREE.Vector3(p.x, p.y + 2.95, p.z);
      for (const d of [-12, 12]) put(c.clone().addScaledVector(side, 4.66).addScaledVector(along, d), side.clone().negate(), 3); // an den Dachstützen, zum Gleis
      const e = new THREE.Vector3(st.ex, terrainHeight(st.ex, st.ez) + 2.95, st.ez), to = new THREE.Vector3(st.ex - p.x, 0, st.ez - p.z).normalize();
      put(e.addScaledVector(to, 1.3), to, 2.5); // über dem Eingang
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
    const total = TOTAL, path = this.path, sign = this.flipped ? -1 : 1;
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
    // Schranken: auch Wagen auf dem unteren Ende der Rampe zählen, sonst schlösse der Übergang am Stadtrand erst, wenn der Zug schon darauf steht
    const low = this.cars.filter((c) => c.group.position.y < 5 && Math.abs(c.z - SPUR_Z) < 16 && c.x < GROUND_EAST + 170);
    for (const c of low) for (let k = RAIL_I0; k <= RAIL_I1; k++) {
      const ahead = (gapX(k) - c.x) * dir, behind = (gapX(k) - c.x) * -dir;
      if (ahead > -(c.spec.length / 2 + 4) && ahead < c.spec.length / 2 + 6 + Math.min(this.speed * CLOSE_LEAD, this.signalRoom < 200 ? this.signalRoom + 6 : Infinity) && behind < c.spec.length / 2 + 4) closed.add(k);
    }
    if (this.atStation && this.target === this.stations.length - 1 && !this.held && this.dwell < LEAVE_CLOSE) { // gleich Abfahrt nach Osten
      const front = Math.max(...this.cars.map((c) => c.x)) + LENGTHS[0] / 2;
      for (let k = RAIL_I0; k <= RAIL_I1; k++) if (gapX(k) > front - 4 && gapX(k) < front + LEAVE_GAP) closed.add(k);
    }
    railState.parts[RING_TRACK] = { cars: cars.map((c) => ({ x: c.x, z: c.z, hl: c.spec.length / 2, speed: this.speed, dir })), speed: cars.length ? this.speed : 0, dir, closed };
    mergeRailState();
  }

  /** Lage auf Gleis 2 für die Signale (Einfahrt nach Westen, Ausfahrt nach Osten), sonst null. */
  groundTrain(): SignalTrain | null {
    if (!this.detour) return null;
    const hub = this.stations.length - 1, halted = this.atStation && this.target === hub;
    const dir: 1 | -1 = halted || this.flipped ? 1 : -1, order = this.ordered(), lead = halted ? order[0] : order[order.length - 1];
    if (lead.group.position.y > 5 || Math.abs(lead.z - SPUR_Z) > 16) return null;
    return { track: RING_TRACK, dir, front: lead.x + (dir * lead.spec.length) / 2, rear: lead.x + dir * (lead.spec.length / 2 - TOTAL), stopAt: halted ? HUB : -1, dwell: this.dwell };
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
    { const order = this.ordered(), lead = order[order.length - 1]; this.beam.update(lead.group, lead.spec.length, this.flipped ? -1 : 1, nightUniform.value); showDriver(order, lead); }
    const { stations } = this, { length } = this.path;
    this.sign.set('R', this.detour && this.target === stations.length - 1 ? 'Hauptbahnhof' : 'Ringbahn', stations[this.target].name.replace('Ringbahn ', ''));
    if (this.dwell > 0) {
      this.dwell = this.held ? Math.max(4.5, this.dwell - dt) : this.dwell - dt; // Ausfahrt gesperrt: mit offenen Türen warten
      if (this.dwell < 4 && !this.closeWarned) { this.closeWarned = true; this.onDoors?.(false, this.cars[0].x, this.cars[0].z); }
      if (this.dwell <= 0) {
        if (this.detour && this.target === stations.length - 1) this.reverse(); // Hauptbahnhof ist der letzte Halt des Kurses: hier wendet der Zug
        this.target = (this.target + 1) % stations.length;
        this.onAnnounce?.(`ABFAHRT – NÄCHSTER HALT ${stations[this.target].name.toUpperCase()}`, this);
      }
    } else {
      this.waited = this.speed < 0.3 && this.blockRoom < 30 ? this.waited + dt : 0;
      const left = this.nextStop.dist, cap = Math.min(signalSpeed(this.signalRoom), obstacleSpeed(this.blockRoom, this.waited), this.detour ? cappedSpeed(this.path, this.s) : RING_SPEED);
      this.speed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, Math.min(cap, Math.sqrt(2 * BRAKE * 0.75 * Math.max(0, left)) + 0.15 * Math.min(1, left)) - this.speed)); // weich bis zum Halt
      if (left <= Math.max(0.08, this.speed * dt)) {
        this.s = stations[this.target].s; this.speed = 0; this.dwell = this.halt = Math.hypot(this.cars[0].x - px, this.cars[0].z - pz) > QUICK_FAR ? QUICK_DWELL : DWELL; this.closeWarned = false; this.onDoors?.(true, this.cars[0].x, this.cars[0].z);
        this.onAnnounce?.(`ANKUNFT ${stations[this.target].name.toUpperCase()}`, this);
      } else this.s = (this.s + this.speed * dt) % length;
    }
    this.blockHornCd -= dt;
    if (this.blockRoom < 140 && this.speed > 0.5 && this.blockHornCd <= 0) { this.onHorn?.(this.cars[0].x, this.cars[0].z); this.blockHornCd = 3.5; }
    this.place();
    if (this.detour) this.groundState();
    {
      const open = this.speed === 0 && this.dwell > 3.2 && this.dwell < this.halt - 0.8, k = Math.max(0, Math.min(1, this.doorK + (open ? 1 : -1) * dt * 0.65));
      if (k !== this.doorK) { if (open) this.shut = this.closedSide(); this.doorK = k; for (const c of this.cars) setDoorOpen(c.group, k, this.shut); }
    }
    for (const sec of this.sectors) { const d = Math.hypot(sec.x - px, sec.z - pz); sec.mesh.visible = d < REACH; if (sec.mesh.visible) sec.swap?.update(px, pz); sec.mesh.castShadow = d < RAIL_SHADOW + 160; }
    for (const car of this.cars) car.group.visible = Math.hypot(car.x - px, car.z - pz) < REACH;
    if (this.twin) { this.twin.onAnnounce = this.onAnnounce; this.twin.onDoors = this.onDoors; this.twin.update(dt, px, pz); }
  }
}
