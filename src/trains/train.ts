import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGloss } from '../render/materials';
import { DestSign, signPlane } from './destSign';
import { HeadBeam } from './headBeam';
import { CLEAR_AFTER, CLEAR_WRECK_AFTER, LOOK_AHEAD, blockerAhead, obstacleSpeed, type Blocker } from './obstacles';
import { signalSpeed, type SignalBox } from './signalBox';
import type { SignalTrain } from '../world/railSignals';
import { ownGeometry } from '../render/autoDispose';
import { merge, vbox, type Geo } from '../render/vcGeo';
import { ownRandom } from '../ownRandom';
import { farGeometry } from '../vehicles/farGeo';
import { driverGeos, insideMaterial, modelGeos, seatHash, sitterGeos, tintEmissive } from './carParts';
import { CELL, ROAD } from '../world/dims';
import type { Collider } from '../world/city';
import { CrossingGate } from './crossing';
/** Schranken entstehen im Umkreis `CROSSING_BUILD` (m) um den Spieler und fallen jenseits `CROSSING_KEEP` wieder weg (Draw-Calls: jeder Übergang kostet rund 14). */
const CROSSING_BUILD = 190, CROSSING_KEEP = 230;
import { CLOSE_LEAD, arrivalTime, boardSide, laneAt, GATE_DZ, crossingTracks, RAIL_H, RAIL_I0, RAIL_I1, RAIL_TOP, RAIL_Z, RAIL2_DZ, SERVICES, STATIONS, nextOnService, serviceDest, type Service, gapX, mergeRailState, railState, stationX } from '../world/rail';
import type { Vehicle } from '../vehicles/vehicle';

/** Wagenlängen: Endwagen mit Führerstand, Mittelwagen. Zusammen 45 m, passt in einen Bahnsteigblock (48 m). */
const LENGTHS = [15, 14, 15];
const GAP = 0.6;
const HALF_SPAN = (LENGTHS.reduce((a, b) => a + b, 0) + GAP * 2) / 2;
const WIDTH = 3.0;
export const TRAIN_SPEED = 28;
const ACCEL = 1.1, BRAKE = 1.3, DWELL = 25;
/** Fern vom Spieler (kein Fahrgast, niemand am Bahnsteig) hält der Zug nur kurz; so sinken die Wartezeiten der Linie. */
export const QUICK_DWELL = 9, QUICK_FAR = 180;
/** Nachts hellt ein schwacher Eigenlicht-Anteil den Lack auf, sonst sind die Wagen bei Regen und Dunkelheit fast schwarz. */
export function nightLift(m: THREE.MeshLambertMaterial | THREE.MeshPhongMaterial, night: number) {
  const k = Math.max(0, Math.min(1, (night - 0.2) / 0.6));
  m.emissive.setRGB(0.16 * k, 0.17 * k, 0.2 * k); // mal Vertexfarbe (`tintEmissive`), sonst bleicht der Lack aus
}
/** Ruck (m/s³): Beschleunigung wird weich auf- und abgebaut, der Zug ruckt nicht mehr an und hält ohne Stoß. */
const JERK = 0.9;
/** Planverzögerung vor dem Halt: kleiner als BRAKE, damit der Ruck-Verzug nicht über den Bahnsteigpunkt hinausschießt. */
const PLAN_BRAKE = 0.95;
/** Sicherheitsabstand (m) zum Zug voraus und Spurtoleranz (m): Gleise liegen 9 m auseinander. */
export const SAFE_GAP = 30, LANE_TOL = 4;
/** Höchsttempo (m/s), mit dem ein Zug noch rechtzeitig `SAFE_GAP` vor einem Hindernis in `room` m zum Stehen kommt. */
export function safeSpeed(room: number): number { return Number.isFinite(room) ? Math.sqrt(2 * PLAN_BRAKE * Math.max(0, room - SAFE_GAP)) : Infinity; }
/** Sekunden vor der Abfahrt, in denen das Türschließsignal ertönt. */
const CLOSE_WARN = 4;

/** Alles, was die Kamera und das Mitfahren an einem Fahrzeug brauchen. */
export interface TrainCar {
  x: number; z: number; heading: number; speed: number; wrecked: false;
  /** Gleis (0 = erstes, 1 = zweites): zu welchem `TrainSystem` der Wagen gehört */
  track: number;
  group: THREE.Group;
  spec: { name: string; length: number; width: number; kind: 'train' };
  index: number;
  /** Fahrgast-Silhouetten an den Fenstern (je Halt zufällig besetzt) */
  /** Fahrgäste hinter den Fenstern (nur Wagen aus `buildCar`). */
  pax?: Seats;
}

/** Sitzplätze eines Wagens: ein Mesh für alle, `show` fragt je Platz und zeichnet nur die besetzten. */
export interface Seats { count: number; mesh: THREE.Mesh; show(taken: () => boolean): void }

/** Ein Mesh für alle Plätze (je Platz gleich viele Ecken); gezeichnet wird, was `show` besetzt. */
function seats(figures: Geo[]): Seats {
  const count = figures.length, each = figures[0].attributes.position.count, mesh = ownGeometry(new THREE.Mesh(merge(figures), insideMat));
  const index = new THREE.BufferAttribute(new Uint16Array(count * each), 1);
  mesh.geometry.setIndex(index);
  mesh.visible = false;
  return {
    count, mesh,
    show(taken) {
      let n = 0;
      for (let s = 0; s < count; s++) {
        if (!taken()) continue;
        for (let k = 0; k < each; k++) index.array[n++] = s * each + k;
      }
      index.needsUpdate = true;
      mesh.geometry.setDrawRange(0, n);
      mesh.visible = n > 0;
    },
  };
}

const windowMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x16242e, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.4, depthWrite: false }), 0.07, 'cabin');
const lampEast = new THREE.MeshBasicMaterial({ color: 0xfff6cc, vertexColors: true }), lampWest = new THREE.MeshBasicMaterial({ color: 0xd01818, vertexColors: true });
const bodyMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1c1c, shininess: 40 }), 0.03, 'zuglack-nacht', 0.08);
tintEmissive(bodyMat);
/** Innenraum und Fahrgäste, nachts beleuchtet (`TrainSystem.update`). */
const insideMat = insideMaterial();

/** Lage der Doppeltüren (z = ±), Fußboden; ab `FAR` m zeichnet `THREE.LOD` die grobe Fassung (`farGeo.ts`). */
export const DOOR_Z = 3.9, FLOOR = 1;
const FAR = 70;
/** Augenpunkt für den Fensterblick (lokal): zwischen zwei gegenüberliegenden Sitzen vor dem Fenster, Höhe über Schienenoberkante. */
export const VIEW_Z = -1.65, VIEW_Y = 2.42;
/** Doppelsitze je Seite (z, Blickrichtung) wie `seats` in `scripts/blender/zug.py`; Wagen mit Führerstand in +z ohne die letzten zwei. */
export const CAR_SEATS: readonly [number, number][] = [[-6.45, 1], [-5.2, -1], [-2.3, 1], [-1.0, -1], [-0.35, 1], [0.95, -1], [1.6, 1], [5.2, 1], [6.45, -1]];

/** Linienfarbe: Streifen, Front und Türen. */
export interface Livery { stripe: number }
const LIVERIES: Livery[] = [{ stripe: 0xe07a1f }];

/** Ziffer aus sieben Strichen an der Wagenseite `s` (Höhe y, Mitte z): Wagennummer ohne eigene Textur. */
const SEGMENTS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
function digit(d: string, s: number, y: number, z: number, color: number): Geo[] {
  const x = s * 1.507, w = 0.1, h = 0.1, r = -s; // `r`: rechts aus Sicht des Betrachters
  const at: Record<string, [number, number, number, number]> = { a: [0, h, w, 0.022], g: [0, 0, w, 0.022], d: [0, -h, w, 0.022], b: [r * w / 2, h / 2, 0.022, h], c: [r * w / 2, -h / 2, 0.022, h], f: [-r * w / 2, h / 2, 0.022, h], e: [-r * w / 2, -h / 2, 0.022, h] };
  return [...(SEGMENTS[d] ?? '')].map((k) => vbox(0.012, at[k][3], at[k][2], x, y + at[k][1], z + at[k][0], color));
}

/** Türblatt eines Wagens: Seite (local x) und Schieberichtung (local z). */
export interface DoorLeaf { mesh: THREE.Mesh; s: number; f: number }
/**
 * Türen eines Wagens öffnen: `k` 0 = zu, 1 = ganz offen. Die Blätter treten erst leicht aus der Wand, dann gleiten sie zur Seite.
 * `closedSide`: Wagenseite (local x = ±1), die geschlossen bleibt (kein Bahnsteig); 0 = beide.
 */
export function setDoorOpen(g: THREE.Group, k: number, closedSide = 0) {
  const leaves = g.userData.leaves as DoorLeaf[] | undefined;
  if (!leaves) return;
  for (const l of leaves) {
    const o = l.s === closedSide ? 0 : k;
    l.mesh.position.set(l.s * 0.09 * Math.min(1, o * 3), 0, l.f * 0.74 * o);
  }
}

/** Geteilte Teile eines Wagens (je Bauart und Linienfarbe einmal). */
const parts = new Map<string, { near: [Geo, THREE.Material][]; far: [Geo, THREE.Material][]; lamp: Geo | null; frame: Geo; pane: Geo }>();
function carGeos(cab: -1 | 0 | 1, L: Livery) {
  const key = `${cab}|${L.stripe}`;
  let hit = parts.get(key);
  if (!hit) {
    const m = modelGeos(cab ? 'Zug-ende' : 'Zug-mitte', cab < 0, L as unknown as Record<string, number>), door = modelGeos('Zug-tuer', false, L as unknown as Record<string, number>);
    const near: [Geo, THREE.Material][] = [[m.body, bodyMat], [merge(m.inside), insideMat], [m.glass!, windowMat]];
    parts.set(key, hit = { near, far: near.map(([g, mat]) => [farGeometry(g), mat]), lamp: m.glow, frame: door.body, pane: door.glass! });
  }
  return hit;
}

/** Ein Wagen mit der Längsachse z; `sign`: Zielanzeige an Front und Seiten; `number`: Wagennummer an der Seite; cab: -1 Führerstand am -z-Ende, 1 am +z-Ende, 0 keiner. */
export const buildCar = (...args: Parameters<typeof makeCar>) => ownRandom(() => makeCar(...args)); // Kennungen der Geometrien verschieben sonst den Zufallsstrom
function makeCar(len: number, cab: -1 | 0 | 1, L: Livery, headLamp?: THREE.Material, sign?: DestSign, number = ''): THREE.Group {
  const g = new THREE.Group(), hl = len / 2, geos = carGeos(cab, L);
  const near = new THREE.Group(), far = new THREE.Group(), lod = new THREE.LOD();
  for (const [to, list] of [[near, geos.near], [far, geos.far]] as const) for (const [geo, mat] of list) { const m = new THREE.Mesh(geo, mat); m.castShadow = mat === bodyMat; to.add(m); }
  const digits: Geo[] = [];
  for (const s of [-1, 1]) [...number].forEach((d, i) => digits.push(...digit(d, s, 1.12, s * (-(number.length - 1) / 2 + i) * -0.17, 0x2a2f35)));
  if (digits.length) near.add(ownGeometry(new THREE.Mesh(merge(digits), bodyMat)));
  lod.addLevel(near, 0); lod.addLevel(far, FAR, 0.05);
  g.add(lod);
  // Türflügel: je Seite und Schieberichtung einer für beide Türen, damit sie beim Halt aufgleiten (`setDoorOpen`)
  const leaves: DoorLeaf[] = [];
  for (const s of [-1, 1]) for (const f of [-1, 1]) {
    const at = (geo: Geo) => merge([-DOOR_Z, DOOR_Z].map((z) => geo.clone().translate(s * (WIDTH / 2), 0, z + f * 0.375)));
    const m = ownGeometry(new THREE.Mesh(at(geos.frame), bodyMat)), pane = new THREE.LOD();
    pane.addLevel(ownGeometry(new THREE.Mesh(at(geos.pane), windowMat)), 0); pane.addLevel(new THREE.Object3D(), FAR, 0.05);
    m.add(pane); g.add(m); leaves.push({ mesh: m, s, f });
  }
  g.userData.leaves = leaves;
  g.userData.view = { y: VIEW_Y, z: VIEW_Z * (cab < 0 ? -1 : 1), side: 0.8 };
  const turn = cab < 0 ? -1 : 1, seed = len * 7 + Number(number || 0), figures: Geo[] = [];
  for (const s of [-1, 1]) (cab ? CAR_SEATS.slice(0, -2) : CAR_SEATS).forEach(([z, face], i) => {
    const h = seatHash(seed, i * 2 + (s > 0 ? 1 : 0));
    figures.push(merge(sitterGeos(h, s * (WIDTH / 2 - 0.6 + (h & 64 ? 0.23 : -0.23)), FLOOR + 0.56, z * turn, face * turn)));
  });
  const pax = seats(figures); near.add(pax.mesh); g.userData.pax = pax;
  if (cab) { const d = ownGeometry(new THREE.Mesh(merge(driverGeos(seed, 0, FLOOR + 0.66, cab * (hl - 1.98), cab)), insideMat)); near.add(d); g.userData.driver = d; }
  if (sign) { // Zielanzeigen: an der Front über der schrägen Scheibe, seitlich in Wagenmitte unter der Dachkante
    const faces: THREE.BufferGeometry[] = [];
    if (cab) faces.push(signPlane(0, 0, 0, 1.4, 0.27, 0, 0).rotateX(-0.74).translate(0, 3.16, hl - 1.17).rotateY(cab > 0 ? 0 : Math.PI));
    for (const s of [-1, 1]) faces.push(signPlane(s * 1.468, 3.14, 0, 1.9, 0.27, (s * Math.PI) / 2, 1));
    g.add(ownGeometry(new THREE.Mesh(mergeGeometries(faces)!, sign.material)));
  }
  if (geos.lamp) g.add(new THREE.Mesh(geos.lamp, headLamp ?? (cab > 0 ? lampEast : lampWest)));
  return g;
}
/** Zugführer nur im vorderen Führerstand. */
export function showDriver(cars: readonly { group: THREE.Group }[], lead: { group: THREE.Group }) {
  for (const c of cars) { const d = c.group.userData.driver as THREE.Object3D | undefined; if (d) d.visible = c === lead; }
}

/**
 * Zug auf der Bahnstrecke (Reihe RAIL_J): fährt zwischen den Bahnhöfen hin und her, hält 25 s am Bahnsteig, schließt die
 * Schranken an den Bahnübergängen und trennt Fahrzeuge und Spieler vom Gleis.
 */
export class TrainSystem {
  readonly group = new THREE.Group();
  readonly cars: TrainCar[] = [];
  private readonly beam = new HeadBeam();
  readonly sign = new DestSign();
  /** Mitte des Zuges (x), Fahrtrichtung (+1 Osten, -1 Westen), Tempo (m/s, vorzeichenlos). */
  x: number;
  dir: 1 | -1 = 1;
  speed = 0;
  /** Index in STATIONS, zu dem der Zug fährt (oder an dem er steht). */
  target = 1;
  dwell = 8;
  /** z der Gleismitte dieses Zuges und Gleisnummer. */
  readonly trackZ: number;
  readonly track: number;
  /** Linie dieses Gleises (Halte, Ziele). */
  readonly service: Service;
  /** Zugführer-Modus: der Spieler fährt selbst (Gas/Bremse über `input` -1..1). */
  manual = false;
  input = 0;
  /** Durchsagen (Abfahrt, nächster Halt, Ankunft). */
  onAnnounce: ((text: string) => void) | null = null;
  /** Türsignal am Halt: `open` bei Ankunft, sonst kurz vor der Abfahrt (für den Ton). */
  onDoors: ((open: boolean, x: number, z: number) => void) | null = null;
  /** Beschleunigung (m/s², mit Vorzeichen), Türsignal zum Schließen schon gegeben. */
  private acc = 0;
  private swayT = Math.random() * 100;
  /** Türstellung 0..1 (zu..offen). */
  private doorK = 0;
  get doors() { return this.doorK; }
  private closeWarned = true;
  private announcedNear = false;
  private crossings = new Map<number, CrossingGate>();
  private blink = 0;
  /** Beim Anfahren eines Bahnübergangs: Hupe (vom Spiel verdrahtet). */
  /** Hupe vor einem Übergang, mit der Lage der Zugspitze (für die Lautstärke). */
  onHorn: ((x: number, z: number) => void) | null = null;
  private hornCd = 0;

  /**
   * @param track 0 = erstes Gleis (RAIL_Z), jedes weitere RAIL2_DZ weiter südlich
   * @param start Bahnhof, an dem der Zug anfängt (Zug 2 startet am anderen Ende und fährt entgegen)
   */
  constructor(private scene: THREE.Scene, track = 0, start = 1, private extra: Collider[] = []) {
    this.track = track; this.trackZ = RAIL_Z + track * RAIL2_DZ;
    this.service = SERVICES[track] ?? SERVICES[0];
    const stops = this.service.stops;
    if (!stops.includes(start)) start = stops.reduce((a, b) => (Math.abs(b - start) < Math.abs(a - start) ? b : a));
    this.target = start; this.dir = start === stops[stops.length - 1] ? -1 : 1;
    this.x = stationX(STATIONS[start]); this.doorSide = boardSide(start); this.halt = 1e9; // steht schon länger: Türen gleich auf
    LENGTHS.forEach((len, index) => {
      const g = buildCar(len, index === 0 ? -1 : index === LENGTHS.length - 1 ? 1 : 0, LIVERIES[track], undefined, this.sign, `42${track + 1}0${index + 1}`);
      g.position.y = RAIL_H + RAIL_TOP; // Räder auf den Schienenköpfen
      g.rotation.y = Math.PI / 2;
      g.rotation.order = 'YXZ'; // z = Wiegen um die Längsachse, x = Nicken (für `sway`)
      this.group.add(g);
      this.cars.push({ track: this.track, x: 0, z: this.trackZ, heading: Math.PI / 2, speed: 0, wrecked: false, group: g, spec: { name: 'Zug', length: len, width: WIDTH, kind: 'train' }, index, pax: g.userData.pax as Seats | undefined });
    });
    scene.add(this.group);
    this.placeCars();
  }

  /** Wagenmitten entlang x. */
  /** Fahrtrichtung der letzten Fahrt (bestimmt, welche Weiche S1 nimmt); ändert sich erst, wenn der Zug rollt. */
  private routeDir: 1 | -1 = 1;
  private placeCars() {
    if (this.speed > 0.3) this.routeDir = this.dir;
    let cursor = this.x - HALF_SPAN;
    for (const car of this.cars) {
      const len = car.spec.length;
      car.x = cursor + len / 2;
      const lane = laneAt(this.track, car.x, this.routeDir);
      car.z = lane.z;
      car.heading = (this.dir > 0 ? Math.PI / 2 : -Math.PI / 2) - Math.atan(lane.slope) * this.dir;
      car.speed = this.speed;
      car.group.position.x = car.x;
      car.group.position.z = lane.z;
      car.group.rotation.y = Math.PI / 2 - Math.atan(lane.slope);
      cursor += len + GAP;
    }
  }

  /** Richtung der nächsten Abfahrt (am Linienende kehrt der Zug um), unterwegs die Fahrtrichtung. */
  get departDir(): 1 | -1 {
    if (this.manual || this.dwell <= 0) return this.dir;
    return (Math.sign(stationX(STATIONS[nextOnService(this.service, this.target, this.dir).next]) - this.x) || 1) as 1 | -1;
  }
  /** Spitze des Zuges in Richtung `d` (x). */
  front(d: 1 | -1 = this.dir) { return this.x + d * HALF_SPAN; }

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

  /** Wiegen und Nicken: Fahrtwind und Gleislage lassen die Wagen leicht schwanken, Bremsen senkt die Nase, Anfahren hebt sie. */
  private sway(dt: number) {
    this.swayT += dt;
    const k = Math.min(1, this.speed / 18), t = this.swayT;
    const pitch = (Math.max(0, -this.acc) * 0.004 - Math.max(0, this.acc) * 0.0022) * this.dir;
    this.cars.forEach((c, i) => {
      c.group.rotation.z = k * (Math.sin(t * 2.3 + i * 2.1) * 0.0045 + Math.sin(t * 5.1 + i * 0.7) * 0.0018);
      c.group.rotation.x = pitch + k * Math.sin(t * 1.3 + i * 1.7) * 0.0012;
    });
  }

  /** Türen: gehen kurz nach der Ankunft auf und kurz nach dem Warnsignal zu, nur auf der Bahnsteigseite (`boardSide`; lokal +x zeigt nach Norden). */
  private updateDoors(dt: number) {
    const open = !this.manual && this.speed === 0 && this.dwell > CLOSE_WARN - 0.8 && this.dwell < this.halt - 0.8;
    const k = Math.max(0, Math.min(1, this.doorK + (open ? 1 : -1) * dt * 0.65));
    if (k === this.doorK) return;
    this.doorK = k;
    for (const c of this.cars) setDoorOpen(c.group, k, this.doorSide);
  }

  /** Bahnsteigseite (z) des Bahnhofs, an dem der Zug steht oder zuletzt stand. */
  private doorSide: 1 | -1 = 1;
  /** Dauer des laufenden Halts (s). */
  private halt = DWELL;

  /** Besetzung der Fenster neu würfeln (nach jedem Halt). */
  private shuffleOccupants() {
    for (const c of this.cars) ownRandom(() => c.pax?.show(() => Math.random() < 0.4));
  }

  /** Fahrtrichtung wechseln (nur im Stand, Zugführer-Modus). */
  reverse() { if (this.speed < 0.3) this.dir = (this.dir * -1) as 1 | -1; }

  /** Zugführer-Modus beenden: der Zug folgt wieder dem Fahrplan (am nächsten Bahnhof). */
  releaseManual() {
    this.manual = false;
    let best = this.service.stops[0];
    for (const i of this.service.stops) if (Math.abs(stationX(STATIONS[i]) - this.x) < Math.abs(stationX(STATIONS[best]) - this.x)) best = i;
    this.target = best;
    if (Math.abs(stationX(STATIONS[best]) - this.x) < 6) { this.x = stationX(STATIONS[best]); this.speed = 0; this.acc = 0; this.dwell = 10; this.closeWarned = false; }
    else { this.dwell = 0; this.dir = (Math.sign(stationX(STATIONS[best]) - this.x) || 1) as 1 | -1; }
  }

  /** Nächster Wagen im Umkreis von r um den Punkt (Tür-Reichweite) oder null. */
  carNear(px: number, pz: number, r: number): TrainCar | null {
    let best: TrainCar | null = null, bd = r;
    for (const c of this.cars) {
      const dx = Math.max(0, Math.abs(px - c.x) - c.spec.length / 2), dz = Math.max(0, Math.abs(pz - c.z) - WIDTH / 2);
      const d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Andere Züge, die dieser beachten muss (Hauptbahn: beide Systeme); leer, solange niemand sie setzt. */
  peers: readonly TrainSystem[] = [];
  /** Freie Strecke (m) von der Spitze bis zum nächsten Wagen eines anderen Zuges voraus auf derselben Spur, sonst unendlich. */
  roomAhead(): number {
    const lead = this.cars[this.dir > 0 ? this.cars.length - 1 : 0], front = lead.x + this.dir * lead.spec.length / 2;
    let room = Infinity;
    for (const o of this.peers) {
      if (o === this) continue;
      for (const c of o.cars) {
        if (Math.abs(c.z - lead.z) > LANE_TOL) continue;
        const d = (c.x - this.dir * c.spec.length / 2 - front) * this.dir; // Abstand zur nahen Wagenkante
        if (d > -1 && d < room) room = d;
      }
    }
    return room;
  }

  /** Freie Strecke bis zum nächsten Hindernis im Fahrschlauch (Auto, Spielfigur) und wie lange der Zug schon davor wartet. */
  blockRoom = Infinity;
  private waited = 0;
  private blocker: Vehicle | null = null;
  /** Fahrzeug, vor dem der Zug seit `CLEAR_AFTER` s steht: das Spiel räumt es von den Gleisen. */
  get stuckBlocker(): Vehicle | null {
    const v = this.blocker ?? this.signalBlock;
    return v && !v.staged && this.waited > (v.wrecked ? CLEAR_WRECK_AFTER : CLEAR_AFTER) ? v : null; // am Unfallort dürfen Feuerwehr und Abschleppdienst erst arbeiten
  }
  /** Strecke (m) bis zum nächsten roten Signal, das der Zug beachten muss (sonst unendlich), und das Fahrzeug, das den Abschnitt sperrt. */
  signalRoom = Infinity;
  private signalBlock: Vehicle | null = null;
  /** Der Zug steht am Bahnsteig fest, weil der Abschnitt hinter dem Ausfahrsignal belegt ist. */
  private held = false;
  private heldSaid = false;
  /** Meldung an das Stellwerk: Lage und Richtung der laufenden bzw. nächsten Fahrt. */
  signalTrain(): SignalTrain {
    const dir = this.departDir, st = this.manual ? null : this.atStation;
    return { track: this.track, dir, front: this.front(dir), rear: this.front(-dir as 1 | -1), stopAt: st ? STATIONS.indexOf(st) : -1, dwell: this.dwell };
  }
  /** Je Bild vor `update`: Stellung der Signale beachten. */
  obey(box: SignalBox) {
    this.signalRoom = Infinity; this.signalBlock = null; this.held = false;
    const vehicle = (b: { ref?: unknown } | null) => (b?.ref && (b.ref as Vehicle).spec ? (b.ref as Vehicle) : null);
    if (this.dwell > 0 && !this.manual) {
      const st = this.atStation;
      if (!st) return;
      const { blocked, block } = box.exitBlock(this.track, this.departDir, STATIONS.indexOf(st));
      this.held = blocked && this.dwell > CLOSE_WARN;
      if (this.held) this.signalBlock = vehicle(block);
      return;
    }
    const { room, block } = box.ahead(this.track, this.dir, this.front(), this.manual ? undefined : stationX(STATIONS[this.target]) + this.dir * 2);
    // springt das Signal erst dicht vor dem Zug auf Rot, reicht der Bremsweg nicht: dann zählt das Hindernis selbst (`blockRoom`)
    if (this.speed > 1 && (this.speed * this.speed) / (2 * BRAKE) > room) return;
    this.signalRoom = room; this.signalBlock = vehicle(block);
  }
  private blockHornCd = 0;
  /** Je Bild vor `update`: Fahrzeuge und Spielfigur zu Fuß im Schlauch voraus suchen. */
  watch(vehicles: readonly Vehicle[], foot: { x: number; z: number } | null) {
    this.seen = vehicles;
    const lead = this.cars[this.dir > 0 ? this.cars.length - 1 : 0], front = lead.x + this.dir * lead.spec.length / 2;
    const items: Blocker[] = [];
    for (const v of vehicles) if (!v.staged && Math.abs(v.z - this.trackZ) < 12 && Math.abs(v.x - front) < LOOK_AHEAD + 20) items.push({ x: v.x, z: v.z, hl: v.spec.length / 2, hw: v.spec.width / 2, speed: Math.abs(v.speed), ref: v });
    if (foot) items.push({ x: foot.x, z: foot.z, hl: 0.3, hw: 0.3, speed: Infinity });
    const ahead = blockerAhead(front, this.dir, this.trackZ, items, WIDTH / 2);
    this.blockRoom = ahead.room;
    this.blocker = (ahead.item?.ref as Vehicle | undefined) ?? null;
  }

  private seen: readonly Vehicle[] = [];
  /** Steht ein Fahrzeug im Übergang (zwischen den Schranken)? Dann bleiben die Ausfahrt-Schranken offen. */
  private vehiclesIn(k: number): boolean {
    const xc = gapX(k), ts = crossingTracks(k);
    if (!ts.length) return false;
    return this.seen.some((v) => !v.staged && Math.abs(v.x - xc) < ROAD / 2 + v.spec.width && v.z > ts[0] - GATE_DZ - v.spec.length / 2 && v.z < ts[ts.length - 1] + GATE_DZ + v.spec.length / 2);
  }

  private closedFor(k: number): boolean {
    const xc = gapX(k), front = this.dir > 0 ? this.x + HALF_SPAN : this.x - HALF_SPAN, rear = this.dir > 0 ? this.x - HALF_SPAN : this.x + HALF_SPAN;
    const ahead = (xc - front) * this.dir, behind = (xc - rear) * this.dir;
    if (!this.manual && this.dwell > 0 && this.speed === 0) { // am Bahnsteig: der Übergang in Abfahrtsrichtung schließt rechtzeitig vor der Abfahrt
      const d = this.departDir, gap = d > 0 ? xc - this.x - HALF_SPAN : this.x - HALF_SPAN - xc;
      return !this.held && gap > -4 && this.dwell + arrivalTime(gap - 4, 0, ACCEL * 0.8, TRAIN_SPEED) < CLOSE_LEAD;
    }
    if (behind <= -4) return false; // vorbei
    if (ahead < 6) return true; // der Zug steht darauf oder unmittelbar davor
    // Übergänge hinter dem nächsten Halt oder hinter einem roten Signal bleiben offen, bis der Zug wirklich weiterfährt
    if (!this.manual && ahead > (stationX(STATIONS[this.target]) - this.x) * this.dir + 3) return false;
    if (ahead > this.signalRoom + 1) return false;
    return arrivalTime(ahead - 6, this.speed, this.acc, TRAIN_SPEED) < CLOSE_LEAD;
  }

  update(dt: number, px: number, pz: number, night: number) {
    // Fahrplan: Halt, dann zum nächsten Bahnhof; an den Endbahnhöfen wenden
    const tx = stationX(STATIONS[this.target]);
    const remaining = (tx - this.x) * this.dir;
    this.sign.set(this.service.code, serviceDest(this.service, this.departDir), STATIONS[this.target].name === serviceDest(this.service, this.departDir) || this.dwell > 0 ? '' : `über ${STATIONS[this.target].name}`);
    if (this.manual) {
      if (this.input > 0) this.speed = Math.min(TRAIN_SPEED, this.speed + ACCEL * dt);
      else if (this.input < 0) this.speed = Math.max(0, this.speed - BRAKE * 1.4 * dt);
      else this.speed = Math.max(0, this.speed - 0.15 * dt);
      const cap = signalSpeed(this.signalRoom); // Zwangsbremsung vor einem roten Signal
      if (this.speed > cap) this.speed = Math.max(cap, this.speed - BRAKE * 1.4 * dt);
      this.x += this.dir * this.speed * dt;
      const lo = RAIL_I0 * CELL + HALF_SPAN + 3, hi = stationX(STATIONS[STATIONS.length - 1]) + 0.5;
      if (this.x < lo || this.x > hi) { this.x = Math.min(hi, Math.max(lo, this.x)); this.speed = 0; } // Prellbock
    } else if (this.dwell > 0) {
      this.speed = Math.max(0, this.speed - BRAKE * dt);
      this.waited = this.held ? this.waited + dt : 0;
      if (this.speed < 0.3) { this.speed = 0; this.dwell = this.held ? Math.max(CLOSE_WARN + 0.5, this.dwell - dt) : this.dwell - dt; } // Ausfahrt gesperrt: mit offenen Türen warten
      if (!this.held) this.heldSaid = false;
      else if (this.dwell < CLOSE_WARN + 1 && !this.heldSaid) { this.heldSaid = true; this.onAnnounce?.('SIGNAL ROT – ABFAHRT VERZÖGERT SICH'); }
      if (this.dwell < CLOSE_WARN && !this.closeWarned) { this.closeWarned = true; this.onDoors?.(false, this.x, this.trackZ); }
      if (this.dwell <= 0) {
        const { next } = nextOnService(this.service, this.target, this.dir);
        this.target = next;
        this.dir = Math.sign(stationX(STATIONS[next]) - this.x) as 1 | -1 || 1;
        this.hornCd = 0;
        this.announcedNear = false;
        this.shuffleOccupants();
        this.onAnnounce?.(`${this.service.code} → ${serviceDest(this.service, this.dir).toUpperCase()} · ABFAHRT – NÄCHSTER HALT ${STATIONS[next].name.toUpperCase()}`);
      }
    } else {
      // Wunschtempo aus der Reststrecke (Bremsparabel), Beschleunigung folgt ihm mit begrenztem Ruck
      // (der Verzug beim Aufbauen der Bremsung kostet Strecke: halbe Anlaufzeit mal Tempo), die letzten Meter rollt er langsam heran
      const lag = 0.7 * this.speed * PLAN_BRAKE / JERK;
      const brakeCurve = Math.sqrt(Math.max(0, 2 * PLAN_BRAKE * (remaining - lag - 0.05)));
      // Blocksicherung: nie schneller, als der Bremsweg bis `SAFE_GAP` vor dem nächsten Zug auf demselben Gleis reicht
      const atSignal = this.signalRoom < 12;
      this.waited = this.speed < 0.3 && (this.blockRoom < 30 || atSignal) ? this.waited + dt : 0;
      if (this.speed < 0.3 && atSignal && !this.heldSaid) { this.heldSaid = true; this.onAnnounce?.('HALT VOR ROTEM SIGNAL – GLEIS BLOCKIERT'); }
      if (!atSignal) this.heldSaid = false;
      const desired = Math.min(signalSpeed(this.signalRoom), safeSpeed(this.roomAhead()), obstacleSpeed(this.blockRoom, this.waited), TRAIN_SPEED, Math.max(brakeCurve, Math.min(0.4, 0.8 * Math.max(0, remaining))));
      const want = Math.max(-BRAKE, Math.min(ACCEL, (desired - this.speed) / 0.8));
      this.acc += Math.max(-JERK * dt, Math.min(JERK * dt, want - this.acc));
      this.speed = Math.max(0, this.speed + this.acc * dt);
      this.x += this.dir * this.speed * dt;
      if (!this.announcedNear && remaining < 400) { this.announcedNear = true; this.onAnnounce?.(`NÄCHSTER HALT ${STATIONS[this.target].name.toUpperCase()}`); }
      if (Math.abs(remaining) < 0.8 && this.speed < 0.01) { this.speed = 0; this.acc = 0; this.dwell = this.halt = Math.hypot(this.x - px, this.trackZ - pz) > QUICK_FAR ? QUICK_DWELL : DWELL; this.doorSide = boardSide(this.target); this.closeWarned = false; this.onDoors?.(true, this.x, this.trackZ); this.onAnnounce?.(`ANKUNFT ${STATIONS[this.target].name.toUpperCase()}`); }
    }
    this.placeCars();
    this.updateDoors(dt);
    this.sway(dt);
    railState.parts[this.track] = { cars: this.cars.map((c) => ({ x: c.x, z: c.z, hl: c.spec.length / 2, speed: this.speed, dir: this.dir })), speed: this.speed, dir: this.dir, closed: new Set<number>() };
    insideMat.emissive.setHex(0xffe6bc).multiplyScalar(0.12 + Math.min(1, night * 1.1) * 0.75);
    nightLift(bodyMat, night);
    { const lead = this.cars[this.dir > 0 ? this.cars.length - 1 : 0]; this.beam.update(lead.group, lead.spec.length, this.dir, night); showDriver(this.cars, lead); }
    lampEast.color.setHex(this.dir > 0 ? 0xfff6cc : 0xd01818);
    lampWest.color.setHex(this.dir > 0 ? 0xd01818 : 0xfff6cc);

    // Bahnübergänge: geschlossen, solange der Zug nah ist; Bauteile nur in der Nähe des Spielers
    for (let k = RAIL_I0; k < RAIL_I1; k++) if (this.closedFor(k)) railState.parts[this.track].closed.add(k);
    mergeRailState();
    this.blink += dt;
    for (const [k, c] of this.crossings) {
      if (Math.abs(gapX(k) - px) > CROSSING_KEEP || Math.abs(RAIL_Z - pz) > CROSSING_KEEP) { c.dispose(); this.crossings.delete(k); }
    }
    const k0 = Math.round((px - gapX(0)) / CELL);
    for (let k = k0 - 4; k <= k0 + 4; k++) {
      if (this.track !== 0 || k < RAIL_I0 || k > RAIL_I1 || this.crossings.has(k) || Math.abs(RAIL_Z - pz) > CROSSING_BUILD || Math.abs(gapX(k) - px) > CROSSING_BUILD) continue;
      this.crossings.set(k, new CrossingGate(k, this.scene, this.extra)); // Index RAIL_I1: dort quert nur noch die Ringbahn (Gleis 2)
    }
    for (const c of this.crossings.values()) c.update(dt, railState.closed.has(c.k), this.blink, this.vehiclesIn(c.k));
    // Hinderniswarnung: Dauerton, solange ein Hindernis voraus den Zug bremst oder festhält
    this.blockHornCd -= dt;
    if (this.blockRoom < 140 && this.speed > 0.5 && this.blockHornCd <= 0) { this.onHorn?.(this.x + this.dir * HALF_SPAN, this.trackZ); this.blockHornCd = 3.5; }
    // Hupe vor dem nächsten Übergang
    this.hornCd -= dt;
    if (this.speed > 8 && this.hornCd <= 0) {
      for (let k = RAIL_I0; k < RAIL_I1; k++) {
        const d = (gapX(k) - (this.dir > 0 ? this.x + HALF_SPAN : this.x - HALF_SPAN)) * this.dir;
        if (d > 60 && d < 110 && Math.hypot(gapX(k) - px, RAIL_Z - pz) < 250) { this.onHorn?.(this.x + this.dir * HALF_SPAN, this.trackZ); this.hornCd = 12; break; }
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
      if (Math.abs(v.z - this.trackZ) > 17 || Math.abs(v.x - this.x) > HALF_SPAN + 8) continue;
      const hw = WIDTH / 2 + v.spec.width / 2 * 0.9;
      for (const c of this.cars) {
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
      for (const c of this.cars) {
        if (Math.abs(foot.x - c.x) < c.spec.length / 2 + 0.3 && Math.abs(foot.z - c.z) < WIDTH / 2 + 0.3) {
          const side = foot.z >= c.z ? 1 : -1;
          foot.z = c.z + side * (WIDTH / 2 + 0.4);
          onPlayer(this.speed > 2);
          break;
        }
      }
    }
  }
}

/** Wagen zum Einsteigen: der nächste in Türreichweite über alle haltenden Züge (am Mittelbahnsteig stehen zwei zur Wahl). */
export function boardableCar(trains: readonly TrainSystem[], px: number, pz: number): TrainCar | null {
  let best: TrainCar | null = null;
  for (const t of trains) {
    const c = t.atStation ? t.carNear(px, pz, 5) : null;
    if (c && (!best || Math.abs(pz - c.z) < Math.abs(pz - best.z))) best = c;
  }
  return best;
}
