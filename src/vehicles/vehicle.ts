import { farGeometry } from './farGeo';
import { buildShell, farShell, midShell, shellOf } from './bodyShell';
import { BodyDamage, limitOf, strikeLoad, type BodyHit, type Lost } from './bodyDamage';
import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { carWear, patchCarPaint, patchGloss, type CarWear } from '../render/materials';
import { type Tune, emptyTune, tunedStats } from '../gameplay/tuning';
import { applyTuneLook } from './tuneLook';
import { Drivetrain, type EngineKind, driveProfile } from './drivetrain';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHUNK_SIZE, deckNear, groundHeight } from '../world/city';
import { railGround } from '../world/rail';
import { overpassHeight } from '../world/overpass';
import { buriedInRamp } from '../world/rampSolid';
import { SEA_LEVEL, isCityChunk, pierDeckAt, terrainHeight } from '../world/terrain';
import { RAMP_H, RAMP_LEN, rampAt } from '../world/ramps';

/** Schwerkraft in der Flugphase (etwas über 9,81, damit Sprünge knackig wirken). */
export const AIR_GRAVITY = 14;
/** Ab dieser Sinkgeschwindigkeit (m/s) zählt eine Landung als Aufprall (`lastImpact`). */
export const HARD_LANDING = 9;
/** Weitester Winkel der Hecktüren (rad): schwingen nach hinten außen und stehen dann schräg an den Seitenwänden. */
const GATE_SWING = 2.6;
/** Fahrzeuge länger als so (m) fahren immer durch weiche Hindernisse. */
const SOFT_ALWAYS_LENGTH = 6.5;
/** Ab diesem Tempo (m/s) fährt ein Wagen durch Leitkegel und Schildermasten hindurch; jedes umgeworfene Teil kostet `SOFT_DRAG` des Tempos. */
export const SOFT_MIN_SPEED = 2, SOFT_DRAG = 0.94;
import type { ChunkManager } from '../world/chunkManager';
import type { Collider } from '../world/city';
import { bonnFlutAt, bonnNah } from '../bonn/region';
import { BONN_TAG } from './kennzeichen';
import { carModel } from './carData';
import { blenderCar, carGeometries, carShape, hasCap, profiledCar, wheelGeometry, type CarGeometries, type WheelKind, type WheelLook } from './carBody';
import { tankGeometries, useVertexPaint } from './tankModel';
import { militaryGeometry } from './militaryModel';
import { riderMeshes } from './riderModel';
import { BUMP_HEIGHT, BUMP_TIME, KNOCK_DRAG, KNOCK_SPEED, makeDowned, stepDowned, type Downed } from './bikeFall';
import { ownRandom } from '../ownRandom';
import { busShape } from './heavyBody';
import { busGeometries, busSeats, cabGeometries, cabShape, armorParts, vanGeometries, type ServiceGeometries } from './serviceBody';

/** Eigener Aufbau eines Zweirads: Netze des Fahrers und Bewegung je Bild (Tempo in m/s, Lenkwinkel, ferne Fassung). */
export interface Zweirad { rider: THREE.Mesh[]; tritt(dt: number, tempo: number, lenk: number, far: boolean): void }

export interface VehicleSpec {
  name: string;
  maxSpeed: number; // m/s
  accel: number;
  brake: number;
  steerMax: number; // rad
  grip: number;
  length: number;
  width: number;
  color: number;
  bodyH: number;
  cabinLen: number;
  cabinH: number;
  cabinZ: number;
  glass: boolean;
  /** Motorart für Getriebe und Drehmomentkurve; ohne Angabe aus Bauart und Tempo abgeleitet (`engineOf`). */
  engine?: EngineKind;
  /** Sonderkarosserie: Motorrad mit Fahrer oder Linienbus. */
  kind?: 'bike' | 'bus' | 'tank' | 'boat';
  /** Fahrrad: kein Motor, kein Tank, geht nicht kaputt. */
  muskel?: boolean;
  /** Eigener Aufbau eines Zweirads (Bonner Fahrräder, `bonn/radModell.ts`) statt Motorrad oder Roller. */
  zweirad?: (lean: THREE.Group, lack: THREE.Material) => Zweirad;
  /** Dienst, zu dem der Wagen gehört, wenn der Name es nicht sagt (Streifen, Bonner Dienstwagen). */
  dienst?: 'police' | 'ambulance' | 'fire' | 'garbage';
  /** Abweichende Dienstkleidung der Besatzung (Bonn), siehe `npc/driverLook.ts`. */
  tracht?: Partial<import('../npc/human').HumanOpts>;
  /** Spezialeinheit im Wagen (Bonn) und wie viele aussteigen (sonst zwei). */
  kraft?: import('../npc/ortsKraefte').KraftArt; besatzung?: number;
  /** Panzer mit Blaulicht (Polizei und Armee). */
  beacon?: boolean;
  /** Eigenes Modell statt der Pkw-Karosserie (militaryModel.ts). */
  model?: 'jeep' | 'apc' | 'truck';
  /** Faktor auf jeden Schaden (Panzerung): kleiner = widerstandsfähiger. */
  tough?: number;
  /** Dachschild (Taxi). */
  roofSign?: boolean;
  /** Faktor auf Aufprallschaden (Motorrad > 1, Bus < 1). */
  fragile?: number;
  /** Lackfarbe darf der Verkehr nicht zufällig überschreiben (Taxi, Bus). */
  fixedColor?: boolean;
  /** Zivilfahrzeug mit verdecktem Blaulicht hinter Front- und Heckscheibe statt Dachbalken (nur beim Einsatz an). */
  hiddenBeacon?: boolean;
  /** Bauart der Feuerwehr (Stil `fire`): Löschfahrzeug (ohne Angabe), Drehleiter, Tanklöschfahrzeug, Rüstwagen. */
  fireKind?: 'pump' | 'ladder' | 'tanker' | 'rescue';
  /** Zusatzausstattung der Karosserie: Pritsche, Müllaufbau, Blaulicht usw. */
  style?: 'pickup' | 'ambulance' | 'police' | 'garbage' | 'wagon' | 'muscle' | 'cabrio' | 'limo' | 'truck' | 'fire' | 'camper' | 'armored' | 'hearse' | 'flatbed' | 'stadtbus';
}

export const VEHICLE_SPECS = {
  sedan: { name: 'Limousine', maxSpeed: 38, accel: 12, brake: 24, steerMax: 0.55, grip: 6, length: 4.4, width: 1.85, color: 0x2f6fb5, bodyH: 0.55, cabinLen: 0.5, cabinH: 0.5, cabinZ: -0.05, glass: true },
  sport: { name: 'Sportwagen', maxSpeed: 55, accel: 20, brake: 30, steerMax: 0.5, grip: 7.5, length: 4.2, width: 1.9, color: 0xc9302c, bodyH: 0.45, cabinLen: 0.38, cabinH: 0.4, cabinZ: -0.08, glass: true },
  van: { name: 'Lieferwagen', engine: 'diesel', maxSpeed: 28, accel: 7, brake: 18, steerMax: 0.5, grip: 5, length: 5.2, width: 2.1, color: 0xe3d9b8, bodyH: 0.6, cabinLen: 0.72, cabinH: 1.0, cabinZ: -0.12, glass: false },
  taxi: { name: 'Taxi', maxSpeed: 40, accel: 13, brake: 24, steerMax: 0.55, grip: 6, length: 4.4, width: 1.85, color: 0xf2c200, bodyH: 0.55, cabinLen: 0.5, cabinH: 0.5, cabinZ: -0.05, glass: true, roofSign: true, fixedColor: true },
  hatch: { name: 'Kleinwagen', maxSpeed: 33, accel: 10, brake: 22, steerMax: 0.6, grip: 6, length: 3.6, width: 1.7, color: 0x3c8d4f, bodyH: 0.55, cabinLen: 0.62, cabinH: 0.52, cabinZ: -0.1, glass: true },
  wagon: { name: 'Kombi', maxSpeed: 36, accel: 11, brake: 23, steerMax: 0.55, grip: 6, length: 4.8, width: 1.85, color: 0x8a6a3c, bodyH: 0.55, cabinLen: 0.72, cabinH: 0.5, cabinZ: -0.12, glass: true, style: 'wagon' },
  suv: { name: 'Geländewagen', maxSpeed: 35, accel: 11, brake: 22, steerMax: 0.5, grip: 5.5, length: 4.6, width: 2.0, color: 0x39424a, bodyH: 0.75, cabinLen: 0.62, cabinH: 0.55, cabinZ: -0.12, glass: true, fragile: 0.85 },
  pickup: { name: 'Pickup', maxSpeed: 34, accel: 11, brake: 21, steerMax: 0.5, grip: 5.5, length: 5.2, width: 2.0, color: 0xb5651d, bodyH: 0.7, cabinLen: 0.34, cabinH: 0.5, cabinZ: 0.14, glass: true, style: 'pickup', fragile: 0.9 },
  ambulance: { name: 'Krankenwagen', maxSpeed: 36, accel: 11, brake: 22, steerMax: 0.5, grip: 5, length: 5.4, width: 2.1, color: 0xf2f2f2, bodyH: 0.7, cabinLen: 0.7, cabinH: 0.95, cabinZ: -0.1, glass: false, style: 'ambulance', fixedColor: true, fragile: 0.8 },
  bigAmbulance: { name: 'Großraum-Rettungswagen', engine: 'diesel', maxSpeed: 31, accel: 8, brake: 20, steerMax: 0.48, grip: 5, length: 8.4, width: 2.5, color: 0xf2f2f2, bodyH: 0.77, cabinLen: 0.75, cabinH: 1.95, cabinZ: -0.1, glass: false, style: 'ambulance', fixedColor: true, fragile: 0.6 },
  hearse: { name: 'Leichenwagen', maxSpeed: 32, accel: 9, brake: 22, steerMax: 0.5, grip: 5.5, length: 5.7, width: 1.95, color: 0x101114, bodyH: 0.58, cabinLen: 0.76, cabinH: 0.62, cabinZ: -0.1, glass: true, style: 'hearse', fixedColor: true },
  garbage: { name: 'Müllwagen', maxSpeed: 22, accel: 5.5, brake: 17, steerMax: 0.45, grip: 4.8, length: 7.2, width: 2.4, color: 0x3c8d4f, bodyH: 1.3, cabinLen: 0.28, cabinH: 0.7, cabinZ: 0.36, glass: true, style: 'garbage', fixedColor: true, fragile: 0.6 },
  scooter: { name: 'Roller', maxSpeed: 27, accel: 12, brake: 18, steerMax: 0.75, grip: 8, length: 1.8, width: 0.7, color: 0xe58aa8, bodyH: 0.35, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bike', fragile: 1.8 },
  bike: { name: 'Motorrad', maxSpeed: 50, accel: 24, brake: 26, steerMax: 0.7, grip: 9, length: 2.2, width: 0.8, color: 0x1f6fd0, bodyH: 0.4, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bike', fragile: 1.7 },
  muscle: { name: 'Muscle Car', maxSpeed: 48, accel: 17, brake: 28, steerMax: 0.5, grip: 6.5, length: 4.8, width: 1.95, color: 0xe0a000, bodyH: 0.5, cabinLen: 0.38, cabinH: 0.4, cabinZ: -0.15, glass: true, style: 'muscle' },
  cabrio: { name: 'Cabrio', maxSpeed: 42, accel: 14, brake: 25, steerMax: 0.55, grip: 6.5, length: 4.1, width: 1.8, color: 0x2fb5a8, bodyH: 0.5, cabinLen: 0.12, cabinH: 0.3, cabinZ: 0.1, glass: true, style: 'cabrio', fragile: 1.1 },
  limo: { name: 'Stretchlimousine', maxSpeed: 36, accel: 8, brake: 20, steerMax: 0.4, grip: 5.5, length: 7.6, width: 1.9, color: 0x101114, bodyH: 0.55, cabinLen: 0.7, cabinH: 0.45, cabinZ: -0.08, glass: true, style: 'limo', fixedColor: true, fragile: 0.9 },
  truck: { name: 'LKW', maxSpeed: 24, accel: 5, brake: 16, steerMax: 0.42, grip: 4.8, length: 9.0, width: 2.5, color: 0x2f5f9a, bodyH: 0.9, cabinLen: 0.24, cabinH: 0.95, cabinZ: 0.38, glass: true, style: 'truck', fragile: 0.5 },
  /** Großer Abschleppwagen mit Kippladefläche (Aufbau: `traffic/flatbedModel.ts`, `attachFlatbed`); im Autohaus kaufbar. */
  flatbed: { name: 'Abschleppwagen', maxSpeed: 24, accel: 5, brake: 16, steerMax: 0.42, grip: 4.8, length: 9.2, width: 2.5, color: 0xf2c200, bodyH: 1.0, cabinLen: 0.24, cabinH: 0.95, cabinZ: 0.38, glass: true, style: 'flatbed', fixedColor: true, fragile: 0.5 },
  firetruck: { name: 'Feuerwehr', maxSpeed: 30, accel: 7, brake: 18, steerMax: 0.42, grip: 5, length: 8.2, width: 2.4, color: 0xc8161d, bodyH: 1.0, cabinLen: 0.28, cabinH: 0.85, cabinZ: 0.36, glass: true, style: 'fire', fixedColor: true, fragile: 0.6 },
  camper: { name: 'Wohnmobil', maxSpeed: 30, accel: 7, brake: 19, steerMax: 0.45, grip: 5, length: 6.6, width: 2.3, color: 0xf0efe8, bodyH: 0.8, cabinLen: 0.3, cabinH: 0.8, cabinZ: 0.35, glass: true, style: 'camper', fixedColor: true, fragile: 0.7 },
  boat: { name: 'Motorboot', maxSpeed: 26, accel: 7, brake: 9, steerMax: 0.6, grip: 1.4, length: 5.8, width: 2.2, color: 0xf2f2f2, bodyH: 0.6, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'boat', fragile: 1, fixedColor: true },
  tank: { name: 'Kampfpanzer', maxSpeed: 17, accel: 6.5, brake: 14, steerMax: 0.5, grip: 5, length: 6.6, width: 3.2, color: 0x4a5a3a, bodyH: 1.1, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'tank', tough: 0.1, fragile: 0.1, fixedColor: true },
  jeep: { name: 'Militärjeep', model: 'jeep', maxSpeed: 36, accel: 12, brake: 22, steerMax: 0.5, grip: 5.8, length: 4.5, width: 1.95, color: 0x56653d, bodyH: 0.72, cabinLen: 0.55, cabinH: 0.5, cabinZ: -0.1, glass: true, fixedColor: true, tough: 0.55, fragile: 0.7 },
  apc: { name: 'Radpanzer', model: 'apc', maxSpeed: 24, accel: 7, brake: 18, steerMax: 0.42, grip: 5, length: 6.2, width: 2.6, color: 0x56653d, bodyH: 1.0, cabinLen: 0.5, cabinH: 0.6, cabinZ: 0, glass: true, style: 'armored', fixedColor: true, tough: 0.18, fragile: 0.25 },
  armytruck: { name: 'Truppentransporter', model: 'truck', maxSpeed: 26, accel: 6, brake: 17, steerMax: 0.4, grip: 4.9, length: 9.2, width: 2.6, color: 0x56653d, bodyH: 1.0, cabinLen: 0.3, cabinH: 0.6, cabinZ: 0.3, glass: true, fixedColor: true, tough: 0.35, fragile: 0.4 },
  bus: { name: 'Linienbus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 10, width: 2.6, color: 0xc8312b, bodyH: 1.9, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.55, fixedColor: true },
  coach: { name: 'Reisebus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 11, width: 2.6, color: 0x1f4e8c, bodyH: 2.2, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.55, fixedColor: true },
  shuttle: { name: 'Shuttlebus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 7.5, width: 2.4, color: 0xe8e8e4, bodyH: 1.8, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.65, fixedColor: true },
} satisfies Record<string, VehicleSpec>;

/** Fahrbahnzustand: grip 1 = trocken, kleiner = nass (Regen). Wird von main.ts gesetzt. */
export const roadConditions = { grip: 1 };

/** `gears`: Spielersteuerung mit Getriebe und Drehmomentkurve (`drivetrain.ts`); der KI-Verkehr fährt ohne. */
export interface DriveInput { throttle: number; steer: number; handbrake: boolean; gears?: boolean; /** Realistisches Fahrverhalten (nachgeladen, `realDrive.ts`): übernimmt Antrieb, Lenkung und Reifen */ real?: { step(v: Vehicle, input: DriveInput, pull: number, dt: number): void } | null }

const WHEEL_R = 0.35;
/** Unter diesem Tempo (m/s längs) wirkt die Handbremse ohne Drift: volle Seitenhaftung. */
export const HANDBRAKE_DRIFT_MIN = 3;
const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
/** Runder Scheinwerfer der Militärfahrzeuge. */
const lampGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12).rotateX(Math.PI / 2);
/** Senkrechtes Auspuffrohr hinter dem Fahrerhaus. */
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x151515 });
const paxMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const crewMats = new Map<number, THREE.MeshLambertMaterial>();
/** Besatzung, Zierstreifen: je Farbe ein geteiltes, nie verändertes Material (wird wie die übrigen geteilten Materialien zusammengefasst). */
const crewMat = (c: number) => { let m = crewMats.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); crewMats.set(c, m); SHARED_MATS.add(m); SHARED_NAMES.set(m, 'crew' + c.toString(16)); if (BUS_INNEN.includes(c)) m.emissive.set(c); } return m; };
/** Innenraum der Bonner Busse (`scripts/blender/bonn_busse.py`): Stoff, Boden und Wände leuchten nachts in ihrer Farbe. */
const BUS_INNEN = [0x2a4a87, 0x4a5059, 0xc9ccd1];
const glassMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x1a2430, specular: 0x8a9aaa, shininess: 120 }), 0.12, 'glass');
/** Pkw-Scheiben: durchsichtig mit Blick auf Innenraum und Fahrer, im flachen Blick spiegeln sie (`patchGloss`); ab `CRACK_HP` mit Sprüngen. */
const cabinGlassMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x16242e, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.55, depthWrite: false }), 0.07, 'cabin');
export const crackedGlassMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x16242e, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.55, depthWrite: false }), 0.07, 'crack');
const CRACK_HP = 55;
const headMat = new THREE.MeshBasicMaterial({ color: 0xe6ebe8 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xa81414 });
/** Bremslicht: heller und etwas größer als das Schlusslicht, nur beim Bremsen sichtbar (je Fahrzeug ein Paar Quader). */
const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
const LIGHT_BASE = [[headMat, new THREE.Color(0xe6ebe8)], [tailMat, new THREE.Color(0xa81414)], [brakeMat, new THREE.Color(0xff3a2a)]] as const;
/**
 * Fahrzeuglichter nachts über 1 heben (HDR): mit den Lichteffekten leuchten Scheinwerfer, Schluss- und Bremslichter dann sichtbar.
 * Tagsüber bleiben die Farben wie gebaut. Einmal je Bild aus main.ts (`applyAtmosphere`).
 */
export function vehicleLightGlow(night: number) {
  const k = [1 + 1.6 * night, 1 + 1.4 * night, 1 + 2 * night];
  LIGHT_BASE.forEach(([m, c], i) => m.color.copy(c).multiplyScalar(k[i]));
  for (const c of BUS_INNEN) { const m = crewMats.get(c); if (m) m.emissiveIntensity = night * 0.85; }
}
const trimMat = new THREE.MeshLambertMaterial({ color: 0x23262b });
const plateMat = new THREE.MeshLambertMaterial({ color: 0xf1f1ea });
const signMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8 });
const hubMat =new THREE.MeshLambertMaterial({ color: 0xb9bec4 });
const chromeMat = hubMat;
const armorMat = new THREE.MeshLambertMaterial({ color: 0x2a2d31 });
const whiteBoxMat = new THREE.MeshLambertMaterial({ color: 0xe9ecef });
const blackMat = new THREE.MeshLambertMaterial({ color: 0x0c0d0f });
/** Ereignisse des öffentlichen Verkehrs für den Ton (main.ts hängt sich ein): Bus öffnet (`true`) oder schließt (`false`) seine Türen bei (x, z). */
export const transitEvents = { busDoors: null as ((open: boolean, x: number, z: number) => void) | null };
/** Blinker (aufleuchtend im Takt, nur bei Bedarf gebaut). */
const blinkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.6, 1.25, 0.03) }); // über 1 (HDR): strahlt auch am Tag, orange bleibt orange
export interface LampSpot { x: number; y: number; z: number }
const NO_LAMPS: readonly LampSpot[] = [];
const blinkCache = new WeakMap<THREE.BufferGeometry, LampSpot[]>();
/** Mitte der vorderen und der hinteren Blinkleuchte eines Netzes (je Netz einmal gerechnet). */
function blinkSpots(g: THREE.BufferGeometry): LampSpot[] {
  let out = blinkCache.get(g);
  if (!out) {
    const p = g.attributes.position, box = [new THREE.Box3(), new THREE.Box3()], v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); box[v.z > 0 ? 0 : 1].expandByPoint(v); }
    blinkCache.set(g, out = box.filter((b) => !b.isEmpty()).map((b) => { const c = b.getCenter(new THREE.Vector3()); return { x: c.x, y: c.y, z: c.z > 0 ? b.max.z : b.min.z }; }));
  }
  return out;
}
/** Zielanzeige und Blinker (Bus, LKW). */
const displayMat = new THREE.MeshBasicMaterial({ color: 0xffa02e });

/** Reifen und Nabe als ein Mesh (Vertexfarben), je Seite und Nabe ja/nein einmal gebaut: ein Rad kostet einen Draw-Call statt zwei. */
const wheelHubMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const wheelGeoCache = new Map<string, THREE.BufferGeometry>();
function paintedClone(g: THREE.BufferGeometry, color: number, dx = 0) {
  const c = g.clone();
  if (dx) c.translate(dx, 0, 0);
  const col = new THREE.Color(color), n = c.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
  c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return c;
}
export function wheelWithHub(side: number, hub: boolean, kind: WheelKind, look: WheelLook = 'full', capless = false) {
  const key = `${side}|${hub}|${kind}|${look}|${capless}`;
  let g = wheelGeoCache.get(key);
  if (!g) {
    g = wheelGeometry(side, hub, paintedClone, kind, look, capless);
    wheelGeoCache.set(key, g);
  }
  return g;
}

/** Materialien, die alle Fahrzeuge gemeinsam nutzen (und die nie einzeln verändert werden): ihre Teile lassen sich zusammenfassen. */
const SHARED_MATS = new Set<THREE.Material>([wheelMat, glassMat, cabinGlassMat, headMat, tailMat, trimMat, plateMat, signMat, hubMat, armorMat, whiteBoxMat, blackMat, displayMat]);
const mergedCache = new Map<string, THREE.BufferGeometry>();
const SHARED_NAMES = new Map<THREE.Material, string>([[wheelMat, 'wheel'], [glassMat, 'glass'], [cabinGlassMat, 'cabin'], [headMat, 'head'], [tailMat, 'tail'], [trimMat, 'trim'], [plateMat, 'plate'], [signMat, 'sign'], [hubMat, 'hub'], [armorMat, 'armor'], [whiteBoxMat, 'white'], [blackMat, 'black'], [displayMat, 'display']]);

/** Leuchte, die nur blau blitzt: Die Einsatzdienste schalten überall Rot und Blau, hier wird beides zu Blau (`blaulicht`). */
function blaulicht() { const m = new THREE.MeshBasicMaterial({ color: 0x0b2a78 }), set = m.color.setHex.bind(m.color); m.color.setHex = (h) => set((h >> 16) > 0x90 || (h & 255) > 0x90 ? 0x3a6bff : 0x0b2a78); return m; }

/** Felge je Bauart: Stahlrad mit Kappe für Alltag und Dienst, dunkle Sportfelge, Geländereifen. */
const wheelKindOf = (s: VehicleSpec): WheelKind => s.style === 'police' || s.roofSign || s.name === 'Kleinwagen' ? 'steel' : s.name === 'Sportwagen' || s.style === 'muscle' ? 'sport' : s.name === 'Geländewagen' || s.style === 'pickup' || s.style === 'armored' ? 'offroad' : 'car';
/** Rasterweite (m) der Räder in mittlerer Entfernung. */
const WHEEL_MID = 0.04;

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const m = new THREE.Mesh(bodyGeo, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/** Militärfahrzeuge tragen matten Tarnlack. */
const military = (s: VehicleSpec) => !!s.model || s.kind === 'tank' || s.name.includes('Militär');

/** Schaden an der Karosserie aus Aufprallgeschwindigkeit (m/s); kleine Rempler sind harmlos. */
export function impactDamage(impact: number) {
  return impact <= 6 ? 0 : Math.min(45, (impact - 6) * 1.7);
}

const sootGeo = new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2);
const sootMat = [0.34, 0.3].map((o) => new THREE.MeshBasicMaterial({ color: 0x0b0a09, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
/** Reifen eines Wracks: so viel von der Höhe bleibt */
const WRECK_TIRE = 0.72;
/** Platter Reifen: Rest der Höhe, und wie lange (s) die Luft fehlt, bevor der Wagen wieder rollt */
const FLAT_TIRE = 0.55, FLAT_TIME = 20;
/** Radius (Anteil des heilen Rades) je Zustand: platter Reifen, blanke Felge, nur noch die Bremsscheibe */
const LOOK_R: Partial<Record<WheelLook, number>> = { flat: 0.72, rim: 0.677, hub: 0.48 };
/** So weit (m) hält ein platter Reifen, dann fliegt er von der Felge. */
export const FLAT_RUN = 320;
/** Zug zur Seite je Rad: ein fehlendes Rad zieht stärker als ein platter Reifen. */
const LOOK_PULL: Partial<Record<WheelLook, number>> = { rim: 1.3, hub: 1.6 };
/** Dauer (s) des Totalschaden-Hüpfers; danach liegt die Wrackhaltung fest */
export const WRECK_SETTLE = 1.4;
/**
 * Haltung eines Wracks über die Zeit seit dem Totalschaden: erst springt der Wagen von der Druckwelle hoch, setzt hart auf,
 * federt zweimal aus und bleibt eingesunken (Reifen platt) und leicht schief stehen; die Schieflage hängt von der Wagennummer ab.
 */
export function wreckPose(t: number, tag: number) {
  const side = (tag & 1 ? 1 : -1) * (0.045 + 0.02 * ((tag >> 1) % 3)), nose = 0.02 + 0.012 * ((tag >> 3) % 3);
  const sink = -0.1;
  if (t >= WRECK_SETTLE) return { y: sink, pitch: nose, roll: side };
  const up = t < 0.38 ? Math.sin((t / 0.38) * Math.PI * 0.5) : 1; // Steigen
  const air = t < 0.38 ? 0.75 * up : 0.75 * Math.max(0, 1 - ((t - 0.38) / 0.32) ** 2); // Fallen bis zum Aufsetzen (t = 0,7)
  const bounce = t > 0.7 ? 0.1 * Math.exp(-(t - 0.7) * 4) * Math.abs(Math.sin((t - 0.7) * 9)) : 0;
  const k = Math.min(1, t / 0.7);
  return { y: sink * Math.min(1, t / 0.7) + air + bounce, pitch: nose * k - 0.06 * Math.sin(Math.min(1, t / 0.7) * Math.PI), roll: side * k + 0.05 * Math.sin(k * Math.PI) * (side > 0 ? 1 : -1) };
}

export class Vehicle {
  hp = 100;
  /** Sekunden, die die Reifen noch platt sind (Nagelband): langsamer, zieht zur Seite, weniger Halt. */
  flat = 0;
  /** Welche Räder (Reihenfolge von `spinners`) platt sind, und wie weit die Luft schon raus ist (0 voll … 1 platt) */
  private tireHit: boolean[] = [];
  private tireK: number[] = [];
  private tireBase: { y: number; z: number; py: number }[] | null = null;
  /** Aktuelle Lackfarbe (pro Fahrzeug, die Spezifikation bleibt unverändert). */
  paint: number;
  wrecked = false;
  /** Sekunden seit dem Totalschaden (Absacken, Aufsetzen, Ausfedern, siehe WRECK_SETTLE); danach dauerhafte Wrackhaltung */
  wreckT = 99;
  /** Umgeworfenes Zweirad (siehe bikeFall.ts); `knocked` meldet den Sturz einmal an das Spiel (Fahrer fliegt ab). */
  downed: Downed | null = null;
  knocked = false;
  private rider: THREE.Object3D[] = [];
  private bumpT = 0;
  private lifted = 0;
  /** Wrack hüpft oder setzt noch auf: muss weiter bewegt werden, auch wenn es nicht mehr rollt. */
  get settling() { return this.wrecked && this.wreckT < WRECK_SETTLE && this.spec.kind !== 'boat'; }
  private downLean = 0;
  private downY = 0;
  /** Tankinhalt in Prozent (0 = Motor aus). */
  fuel = 100;
  /** Sekunden, die ein Wrack noch brennt (Rauch). */
  burn = 0;
  /** Unsichtbarer Platzhalter für einen Gebäudebrand (der Einsatzdienst behandelt ihn wie ein brennendes Wrack, schleppt ihn aber nicht ab). */
  site = false;
  /** Höhe des brennenden Gebäudes (nur Platzhalter `site`). */
  siteH = 0;
  /** Drehleiter: Leiterstellung 0 (abgelegt) bis 1 (steil aufgerichtet und ausgefahren). */
  ladderK = 0;
  private ladder: THREE.Group | null = null;
  /** Leiter auf das Ziel `to` (0 oder 1) fahren (Drehleiter). */
  ladderTo(to: number, dt: number) {
    if (!this.ladder) return;
    const d = to - this.ladderK;
    this.ladderK += Math.sign(d) * Math.min(Math.abs(d), dt * 0.35);
    const k = this.ladderK * this.ladderK * (3 - 2 * this.ladderK);
    this.ladder.rotation.x = -k * 0.95;
    this.ladder.scale.z = 1 + k * 0.55;
  }
  private bodyMat: THREE.MeshPhongMaterial;
  /** Lack des Wagens und das gemeinsame Material der einfarbigen Teile (für `cockpit.ts`, das beide Netze ohne altes Innenleben nachzeichnet). */
  get lackMat(): THREE.Material { return this.bodyMat; }
  get innenMat(): THREE.Material { return wheelHubMat; }
  /** Auge des Fahrers in der Ego-Ansicht mit eingebautem Fahrerplatz (`cockpit.ts`), sonst `null`: dann gilt `egoEye`. `nick`: Neigung des Blicks beim Fahren. */
  augen: { x: number; y: number; z: number; nick: number } | null = null;
  /** Tuning (nur für eigene Fahrzeuge mit eigener Spezifikation, siehe setTune). */
  tune: Tune = emptyTune();
  /** Getriebe, sobald der Spieler fährt (`DriveInput.gears`). */
  gearbox: Drivetrain | null = null;
  private baseStats: { maxSpeed: number; accel: number; grip: number; brake: number; tough: number };
  /** Polizei-Lichtbalken: Materialien des roten und blauen Lichts (zum Blinken), sonst null. */
  beacon: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial; x: number; y: number; z: number; /** beide Leuchten blau (Bonn) */ blau?: boolean } | null = null;
  readonly group = new THREE.Group();
  x: number; z: number; heading: number;
  vx = 0; vz = 0;
  steer = 0;
  lastImpact = 0;
  /** Weiche Hindernisse (Leitkegel, Schildermasten), durch die der Wagen gerade fährt; `damageWiring` wirft sie um und leert die Menge. */
  readonly softHits = new Set<Collider>();
  /** Flugphase nach einer Rampe: senkrechte Geschwindigkeit, in der Luft, Nummer der Absprung-Rampe. */
  vy = 0;
  airborne = false;
  launchRamp: number | null = null;
  /** Rampe unter dem Wagen im letzten Bild und Steiggeschwindigkeit dort (für den Absprung). */
  private onRamp: number | null = null;
  private rampVy = 0;
  /** Wird von der Verkehrs-KI gesteuert (nicht von main.ts bewegt). */
  aiControlled = false;
  /** Beim Zerstören saß niemand darin (geparkt, gestohlen und verlassen, Besatzung draußen) oder nur der Spieler: Der Wrack-Einsatz findet dann keinen Verletzten. */
  vacant = false;
  /** Restzeit (s), in der der Wagen durch kleine feste Hindernisse fährt (KI-Ausweg aus dem Festfahren, `TrafficAI`). */
  ghostT = 0;
  /** Darf entfernt werden, wenn weit weg und ohne Fahrer. */
  disposable = false;
  /** Hängt am Abschleppwagen: wird von dessen Animation geführt, Zusammenstöße schieben nur die anderen (und nie den Abschleppwagen). */
  towedBy: Vehicle | null = null;
  /** Rußfleck unter dem Wrack; bleibt beim Abschleppen auf der Fahrbahn liegen. */
  readonly soot: THREE.Mesh[] = [];
  /** Steht im Einsatz fest (Rettungswagen bei der Behandlung, Streife an der Absperrung, Abschleppwagen beim Einhängen): Zusammenstöße schieben nur die anderen. */
  anchored = false;
  /** Wird beim Aus- oder Einrücken an der Wache geführt (`traffic/stationRuns.ts`): keine Physik, keine Fahr-KI. */
  staged = false;
  /** Einsatzfahrer (Rettung, Feuerwehr, Abschleppdienst, Streife am Unfallort): fährt vorsichtig, drängt Passanten nur zur Seite statt sie anzufahren. */
  careful = false;
  /** Nur realistisches Fahrverhalten: Schlupf der Reifen 0..1 und Querbeschleunigung (m/s²) für die Neigung des Aufbaus. */
  slip = 0; latAcc = 0;
  /** Überschlag (`realDrive.ts`): Drehung um die Längsachse, Anheben des Aufbaus, liegt auf dem Dach. */
  tumble = 0; tumbleY = 0; flipped = false;
  /** Überschlägt sich gerade (kein Aussteigen). */
  get rolling() { return this.tumble !== 0 && !this.flipped; }
  /** Auf die Räder stellen (Einsteigen im klassischen Fahrverhalten, Abschleppen). */
  upright() { this.tumble = 0; this.tumbleY = 0; this.flipped = false; }
  private frontPivots: THREE.Group[] = [];
  /** Blinker links und rechts (entstehen erst beim ersten Blinken). */
  private blinkers: THREE.Mesh[] | null = null;
  private blinkGeos: THREE.BufferGeometry[] | null = null;
  /** Fahrersitz (nur Pkw mit sichtbarem Innenraum) und Lage der Kennzeichen; beides zeichnet `vehicles/carDetail.ts` für alle Wagen gemeinsam. */
  seat: { x: number; y: number; z: number; s: number } | null = null;
  /** Ausgestiegene Beamte: zuerst der Beifahrer (`npc/police.ts`). */
  crewOut = 0;
  readonly plates: { y: number; z: number; rear: boolean }[] = [];
  /** Nummer des Wagens für Kennzeichen und Fahreraussehen (aus dem Startort, kein Zufallsstrom). */
  tag: number;
  private wear: CarWear;
  /** Richtung des letzten Aufpralls (Weltkoordinaten, zum Hindernis hin): entscheidet, welche Seite verbeult. */
  hit: { x: number; z: number; /** Berührungspunkt in der Welt */ px?: number; pz?: number } | null = null;
  /** Teile, die seit dem letzten Bild abgefallen sind; `damageWiring` holt sie ab und lässt sie fliegen. */
  readonly lost: Lost[] = [];
  /** Der Aufprall kam von einer harten Landung (Fahrwerk), nicht von einem Hindernis. */
  private landed = false;
  /** Netze der Karosserie (je Material eines) samt Brems- und Blinklicht: aus Bauteilen zusammengesetzt (`bodyShell.ts`). */
  private shellMeshes: THREE.Mesh[] = [];
  private damageState: BodyDamage | null = null;
  private glassMesh: THREE.Mesh | null = null;
  /** Flügel der Bustüren (rechts): Mesh, Grundlage z, Schieberichtung; Türstellung 0..1. */
  private busWings: { mesh: THREE.Mesh; z: number; dir: number; x: number }[] = [];
  private busDoorK = 0;
  /** Fahrertür (nur Pkw-Karosserien): Gelenk an der vorderen Kante, sonst null. */
  private doorPivot: THREE.Group | null = null;
  /** Boote: Zeit für das Schaukeln auf den Wellen. */
  private bobT = 0;
  private spinners: THREE.Mesh[] = [];
  private wheels: { side: number; hub: boolean; kind: WheelKind; look: WheelLook; capless: boolean; run: number; load: number }[] = [];
  /** Mittlere Entfernung: Räder und Karosserie ohne Feinheiten. */
  private fine = true;
  /** Fernstufe: ohne Räder gezeichnet (spart je Wagen vier Draw-Calls; aus der Ferne unter der Karosserie kaum zu sehen). */
  private far = false;
  /** Scheinwerfer- und Rücklichtflächen (geteilte Lichtmaterialien); tagsüber in der Ferne nicht gezeichnet (Draw-Calls). */
  private lamps: THREE.Mesh[] | null = null;
  private lampsOff = false;
  /** In der Fernstufe ersetzte Geometrien. */
  private nearGeo: [THREE.Mesh, THREE.BufferGeometry][] = [];
  setFar(far: boolean, daylight = false) {
    const off = (far && daylight) || this.wrecked; // Wracks sind dunkel
    if (off !== this.lampsOff) {
      this.lampsOff = off;
      this.lamps ??= (() => { const l: THREE.Mesh[] = []; this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material === headMat || m.material === tailMat)) l.push(m); }); return l; })();
      for (const m of this.lamps) m.visible = !off;
    }
    if (far === this.far) return;
    this.far = far;
    for (const w of this.spinners) w.visible = !far;
    if (far) this.damageState?.release();
    for (const m of this.shellMeshes) { const s = shellOf(m.geometry); if (s) m.geometry = far ? farShell(s, this.flush(m) ? 0 : 0.02) : s.near; }
    if (!far) this.showDetail();
    if (far) { // grobe Geometrie (`farGeo.ts`), je Teil einmal berechnet und geteilt
      this.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || m.userData.ownGeo || !m.visible || this.shellMeshes.includes(m)) return;
        const g = farGeometry(m.geometry, m.material === this.bodyMat || m.material === cabinGlassMat ? 0 : 0.02);
        if (g !== m.geometry) { this.nearGeo.push([m, m.geometry]); m.geometry = g; }
      });
    } else { for (const [m, g] of this.nearGeo) m.geometry = g; this.nearGeo.length = 0; }
  }
  get isFar() { return this.far; }
  /** Feinheiten (Nähte, Gitter, Instrumente, Profil) nur ganz nah zeichnen. */
  setFine(on: boolean) { if (on !== this.fine) { this.fine = on; if (!this.far) this.showDetail(); } }
  get isFine() { return this.fine; }
  /** Blech und Glas liegen selbst außen; alles andere sind Flicken, die in groben Fassungen etwas Abstand brauchen. */
  private flush(m: THREE.Mesh) { return m.material === this.bodyMat || m.material === cabinGlassMat || m.material === crackedGlassMat; }
  private showDetail() {
    const b = this.damageState;
    if (b && (b.damaged || b.ajar)) { if (b.dirty) b.refresh(); } else for (const m of this.shellMeshes) { const s = shellOf(m.geometry); if (s) m.geometry = this.fine ? s.near : midShell(s, this.flush(m) ? 0 : m.material === wheelHubMat ? 0.006 : 0.028); }
    this.spinners.forEach((_, i) => this.wheelShape(i));
  }
  private wheelShape(i: number) {
    const w = this.wheels[i], g = wheelWithHub(w.side, w.hub, w.kind, w.look, w.capless);
    this.spinners[i].geometry = this.fine ? g : farGeometry(g, 0, WHEEL_MID);
  }

  /** Schadensbild; entsteht erst mit dem ersten Treffer. */
  get body() {
    if (!this.damageState) {
      const s = this.spec, car = profiledCar(s);
      this.damageState = new BodyDamage(this.shellMeshes, car ? { z0: carShape(s).zWinFoot, z1: s.length / 2, y: 0.05 + s.bodyH, half: s.width / 2 } : null);
    }
    return this.damageState;
  }
  get damageLook(): BodyDamage | null { return this.damageState; }
  /** Fehlt das Bauteil (`headL`, `bumperF`, …)? */
  lacks(part: string) { return !!this.damageState?.gone.has(part); }
  /** Ist etwas kaputt, das die Werkstatt richten kann, auch wenn der Wagen noch volle Lebenspunkte hat? */
  get scarred() { return !!this.damageState && (this.damageState.damaged || this.damageState.holes.length > 0) || this.wheels.some((w) => w.look !== 'full' || w.capless); }
  /** Heile Scheinwerfer (im Wagen, vordere Mitte des Glases): Lage aus dem Modell, sonst aus den Maßen; Zweiräder haben einen. */
  headLamps(): LampSpot[] {
    const s = this.spec, bike = s.kind === 'bike';
    if (!this.lampSpots) {
      const a = bike ? undefined : this.body.parts, l = a?.get('headL'), r = a?.get('headR');
      this.lampSpots = l && r ? [l, r].map((p) => ({ x: p.x, y: p.y, z: p.z + p.hz })) : bike ? [{ x: 0, y: 0.85, z: s.length * 0.42 }] : [1, -1].map((k) => ({ x: k * s.width * 0.36, y: 0.45 + s.bodyH * 0.35, z: s.length / 2 }));
    }
    return this.lampSpots.filter((p) => bike || !this.lacks(p.x > 0 ? 'headL' : 'headR'));
  }
  private lampSpots: LampSpot[] | null = null;
  /** Gerade aufleuchtende Blinker (im Wagen, vorn und hinten), sonst leer. */
  blinkLamps(): readonly LampSpot[] {
    const i = this.blinkers ? this.blinkers.findIndex((m) => m.visible) : -1;
    if (i < 0) return NO_LAMPS;
    const side = i ? 'R' : 'L';
    return blinkSpots(this.blinkGeos?.[i] ?? this.blinkers![i].geometry).filter((p) => !this.lacks((p.z > 0 ? 'head' : 'tail') + side));
  }
  /** Netze nach einem Schaden nachziehen (je Bild, nur wenn nötig und nah). */
  refreshBody() { if (this.damageState?.dirty && !this.far) this.damageState.refresh(); }
  /** Panzer: drehbarer Turm mit Rohr (zeigt zum Ziel), sonst null. */
  turret: THREE.Group | null = null;
  /** Panzer: Bezugspunkt an der Rohrmündung (im Turm), sonst null. */
  muzzle: THREE.Object3D | null = null;
  /** Motorrad: Gruppe, die sich in Kurven in die Schräglage legt. */
  private lean: THREE.Group | null = null;
  private eigen: Zweirad | null = null;

  constructor(readonly spec: VehicleSpec, x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.paint = spec.color;
    this.baseStats = { maxSpeed: spec.maxSpeed, accel: spec.accel, grip: spec.grip, brake: spec.brake, tough: spec.tough ?? 1 };
    this.tag = Math.abs(Math.round(x * 73.1) * 31 + Math.round(z * 91.7) * 17 + Math.round(heading * 100) * 7 + spec.color % 9973) + (bonnNah(x, z) ? BONN_TAG : 0);
    this.wear = carWear(spec.length, spec.width, profiledCar(spec) ? carShape(spec).zWinFoot : !spec.kind && !spec.glass ? spec.length / 2 - 0.64 : 99, 0.35 + spec.bodyH, spec.kind === 'bike' || spec.kind === 'boat' ? 0 : ((this.tag * 0.61803) % 1) ** 2 * (spec.fixedColor ? 0.5 : 1), (this.tag * 0.377) % 10);
    const bodyMat = this.bodyMat = patchCarPaint(new THREE.MeshPhongMaterial({ color: spec.color, specular: 0x5a5a5a, shininess: 70 }), this.wear, military(spec)); // Klarlack spiegelt Himmel und Sonne
    ownRandom(() => this.build(spec, bodyMat)); // Zahl der Teile (UUIDs) verschiebt den Zufallsstrom des Spiels nicht
    this.sync();
  }

  /** Karosserie, Räder und Anbauten je Bauart, dann zusammenfassen. */
  private build(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    if (spec.kind === 'bike') this.buildBike(spec, bodyMat);
    else if (spec.kind === 'bus') this.buildBus(spec, bodyMat);
    else if (spec.kind === 'tank') this.buildTank(spec, bodyMat);
    else if (spec.kind === 'boat') this.buildBoat(spec, bodyMat);
    else if (spec.model) this.buildMilitary(spec, bodyMat);
    else this.buildCar(spec, bodyMat);
    for (const c of this.group.children) if (c instanceof THREE.Mesh && c.material === plateMat && c.scale.x >= 0.5 && c.scale.y === 0.12) this.plates.push({ y: c.position.y, z: c.position.z + Math.sign(c.position.z) * (c.scale.z / 2 + 0.004), rear: c.position.z < 0 });
    if (spec.kind !== 'bike') this.mergeStatic(spec, bodyMat);
    this.glassMesh = this.group.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh && c.material === cabinGlassMat) ?? null;
  }

  /** Fahrertür öffnen (0 = zu, 1 = ganz offen, schwingt nach außen). Fahrzeuge ohne Tür ignorieren das. */
  get hasRider() { return this.rider.length > 0 && this.rider[0].visible; }
  private setRider(on: boolean) { for (const m of this.rider) m.visible = on; }

  /** Zweirad umwerfen; (vx, vz) ist die Geschwindigkeit des Stoßes. */
  knockDown(vx: number, vz: number) {
    if (this.spec.kind !== 'bike' || this.downed) return;
    this.downed = makeDowned(this.heading, vx, vz);
    this.knocked = true;
    this.vx = vx * 0.75; this.vz = vz * 0.75;
  }

  /** Aufheben (beim Einsteigen): steht wieder, der Fahrer sitzt drauf. */
  standUp() {
    this.setRider(true);
    if (!this.downed) return;
    this.downed = null; this.knocked = false; this.downLean = 0; this.downY = 0;
    this.vx = 0; this.vz = 0;
    this.sync();
  }

  /** Die Figur vom Sattel nehmen (sie wird dann als eigene Gestalt abgeworfen). */
  dropRider() { this.setRider(false); }

  /** Kurzer Hüpfer, wenn ein Wagen über eine liegende Maschine rollt. */
  bump() { if (this.bumpT <= 0) this.bumpT = BUMP_TIME; }

  private slideDown(dt: number, world: ChunkManager | null) {
    const step = stepDowned(this.downed!, dt);
    this.x += step.dx; this.z += step.dz; this.heading += step.turn;
    if (world) this.collideWorld(world);
    this.lastImpact = 0;
    this.downLean = step.lean; this.downY = step.y;
    this.vx = step.rest ? 0 : this.downed!.vx; this.vz = step.rest ? 0 : this.downed!.vz;
    this.sync(dt);
  }

  /**
   * Blinker: -1 links, 1 rechts, 0 aus. `t` ist die laufende Zeit in Sekunden (Takt rund 1,6 Hz).
   * Die Leuchten sitzen an den vier Ecken und werden erst gebaut, wenn zum ersten Mal geblinkt wird.
   */
  setIndicator(side: -1 | 0 | 1, t: number) {
    if (this.spec.kind === 'bike' || this.spec.kind === 'boat') return;
    if (side === 0 && !this.blinkers) return;
    if (!this.blinkers) {
      const L = this.spec.length, W = this.spec.width, y = 0.42 + this.spec.bodyH * 0.3;
      this.blinkers = this.blinkGeos ? this.blinkGeos.map((g) => { const m = new THREE.Mesh(g, blinkMat); m.visible = false; this.group.add(m); if (shellOf(g)) { this.shellMeshes.push(m); if (this.damageState?.damaged) this.damageState.dirty = true; } return m; }) : [1, -1].map((sx) => { // links = +x, rechts = -x
        const parts = [1, -1].map((sz) => new THREE.BoxGeometry(0.2, 0.12, 0.08).translate(sx * (W / 2 - 0.14), y, sz * (L / 2 - 0.02)));
        const m = ownGeometry(new THREE.Mesh(mergeGeometries(parts)!, blinkMat));
        parts.forEach((g) => g.dispose());
        m.visible = false;
        this.group.add(m);
        return m;
      });
    }
    const on = side !== 0 && Math.floor(t * 3.2) % 2 === 0;
    this.blinkers[0].visible = on && side < 0;
    this.blinkers[1].visible = on && side > 0;
  }

  /** Bustüren öffnen oder schließen (gleiten, rund 1 s); löst beim Wechsel das Ereignis für den Ton aus. */
  setBusDoors(open: boolean, dt: number) {
    if (!this.busWings.length) return;
    const was = this.busDoorK, k = Math.max(0, Math.min(1, was + (open ? 1 : -1) * dt * 1.1));
    if (k === was) return;
    if (open && was === 0) transitEvents.busDoors?.(true, this.x, this.z);
    if (!open && was === 1) transitEvents.busDoors?.(false, this.x, this.z);
    this.busDoorK = k;
    if (this.spec.style === 'stadtbus') { // Innenschwenktüren: Flügel drehen sich um ihre äußere Kante in den Wagen
      const q = this.busWingW / 4, a = k * 1.45; for (const w of this.busWings) { w.mesh.rotation.y = -w.dir * a; w.mesh.position.set(w.x + q * Math.sin(a) + 0.05 * Math.min(1, k * 3), w.mesh.position.y, w.z + w.dir * q * (1 - Math.cos(a))); }
    } else for (const w of this.busWings) w.mesh.position.set(w.x - 0.07 * Math.min(1, k * 3), w.mesh.position.y, w.z + w.dir * 0.5 * k * this.busWingW);
  }
  private busWingW = 0;

  setDoor(k: number) {
    const p = this.doorPivot;
    if (!p) return;
    p.rotation.y = -Math.max(0, Math.min(1, k)) * 1.05;
    if (this.modelDoor) { this.swingDoor('doorL', p, k > 0.02); return; }
    if (this.doorHole) this.doorHole.visible = k > 0.02;
    if (this.doorHides) for (const c of p.children) c.visible = k > 0.02; // Seitenlinien-Karosserie: geschlossen liegt die Tür in der Wand
  }
  /** Dunkle Türöffnung unter der aufschwingenden Tür: verdeckt das feste Türblech der Karosserie, sonst sähe man die Tür doppelt. Eigene Gruppe, damit `mergeStatic` sie nicht einbackt. */
  private doorHole: THREE.Group | null = null;
  private addDoorHole(x: number, y: number, z: number, h: number, dl: number) {
    const g = new THREE.Group();
    g.add(box(0.012, h, dl, blackMat, x, y, z, false));
    g.visible = false;
    this.group.add(g);
    this.doorHole = g;
  }
  /** Tür nur beim Öffnen sichtbar (Pkw mit Seitenlinie). */
  private doorHides = false;
  /** Die Tür ist ein eigenes Bauteil des Modells: Beim Öffnen übernimmt das Gelenk ihre Netze, dahinter liegt der Innenraum frei. */
  private modelDoor = false;
  private doorLen = 0;
  /** Hecktüren des Rettungswagens (Bauteile `gateL`, `gateR`): Gelenke an den Außenkanten, 0 geschlossen, 1 weit offen. */
  private gates: THREE.Group[] | null = null;
  setGate(k: number) {
    const d = this.gateSpec;
    if (!d) return;
    this.gates ??= [1, -1].map((side) => { const g = new THREE.Group(); g.position.set(side * d.x, 0, -this.spec.length / 2 + 0.02); this.group.add(g); return g; });
    const u = Math.max(0, Math.min(1, k));
    this.gates.forEach((g, i) => { g.rotation.y = (i ? 1 : -1) * u * GATE_SWING; this.swingDoor(i ? 'gateR' : 'gateL', g, u > 0.01); });
  }
  /** Maße der Hecktüren und Liegeplätze im Wagen (Mitte der Auflage, im Wagen), falls das Modell welche hat. */
  get gateSpec() { return this.spec.style === 'ambulance' ? carModel(this.spec.name)?.gate : undefined; }
  get racks(): readonly [number, number, number][] { return carModel(this.spec.name)?.racks ?? []; }
  private swingDoor(part: string, p: THREE.Group, open: boolean) {
    if (!open && !this.damageState) return;
    const b = this.body;
    if (open === b.open.has(part)) return;
    const near = !this.far;
    for (const c of [...p.children]) { if (c.userData.ownGeo) (c as THREE.Mesh).geometry.dispose(); p.remove(c); }
    if (open && !b.gone.has(part)) for (const { mesh, own } of b.doorMeshes(part)) {
      mesh.position.set(-p.position.x, 0, -p.position.z);
      if (own) ownGeometry(mesh);
      p.add(mesh);
    }
    if (open) b.open.add(part); else b.open.delete(part);
    if (near) { if (b.damaged || b.ajar) b.refresh(); else this.showDetail(); } else b.dirty = b.damaged || b.ajar;
  }
  get hasDoor() { return !!this.doorPivot; }
  /** Längsposition der Fahrertür (Mitte, in Fahrtrichtung vom Fahrzeugmittelpunkt): Lieferwagen und Lkw haben sie weit vorn, Pkw nahe der Mitte. 0 ohne Tür. */
  get doorZ() { const p = this.doorPivot; return p ? p.position.z - this.doorLen / 2 : 0; }
  /** Weltpunkt neben der Fahrertür (`side` +1 links, −1 rechts) in `out` Metern Abstand von der Seitenwand. */
  doorPoint(out: number, side = 1) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), dz = this.doorZ, d = this.spec.width / 2 + out;
    return { x: this.x + side * c * d + s * dz, z: this.z - side * s * d + c * dz };
  }

  /** Setzt das Tuning und schreibt die Werte in die Spezifikation. Nur aufrufen, wenn die Spezifikation diesem Fahrzeug allein gehört (Kopie), nie bei geteilten Specs. */
  setTune(t: Tune) {
    this.tune = { ...t };
    Object.assign(this.spec, tunedStats(this.baseStats, this.tune));
    applyTuneLook(this.group, this.spec, this.tune);
  }

  /**
   * Fasst die festen Karosserieteile (direkte Kindmeshes mit Karosserie- oder gemeinsamem Material) je Material und Schattenwurf zu einem Mesh zusammen.
   * Die zusammengefasste Geometrie hängt nur von der Fahrzeugart ab und wird gecacht; Farbe und Zustand liegen weiter im Material.
   */
  private mergeStatic(spec: VehicleSpec, bodyMat: THREE.Material) {
    const buckets = new Map<string, { mat: THREE.Material; cast: boolean; meshes: THREE.Mesh[] }>();
    const mats: THREE.Material[] = [];
    for (const c of this.group.children) {
      if (!(c instanceof THREE.Mesh) || (c.geometry !== bodyGeo && !c.userData.merge)) continue;
      const m = c.material as THREE.Material;
      if (m !== bodyMat && !SHARED_MATS.has(m)) continue;
      let mi = mats.indexOf(m);
      if (mi < 0) { mi = mats.length; mats.push(m); }
      // Einfarbige, nie veränderte Teile (Zierleisten, Chrom, Kennzeichen, Besatzung) teilen sich ein Mesh: Farbe je Ecke statt je Material
      const flatColor = m !== bodyMat && m instanceof THREE.MeshLambertMaterial && !m.vertexColors && !m.transparent && !m.map && !m.emissive.getHex();
      const key = `${flatColor ? 'flat' : m === bodyMat ? 'body' : mi}|${c.castShadow}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { mat: m, cast: c.castShadow, meshes: [] });
      b.meshes.push(c);
    }
    const specKey = JSON.stringify({ ...spec, color: 0 });
    for (const [key, b] of buckets) {
      const flatColor = key.startsWith('flat');
      const colors = () => b.meshes.map((m) => (m.material as THREE.MeshLambertMaterial).color.getHexString()).join();
      const cacheKey = `${specKey}|${key}|${flatColor ? colors() : b.mat === bodyMat ? 'body' : SHARED_NAMES.get(b.mat)}`;
      let geo = mergedCache.get(cacheKey);
      if (!geo) {
        const flat = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; };
        geo = buildShell(b.meshes.map((m) => {
          m.updateMatrix();
          const g = flat(m.geometry).applyMatrix4(m.matrix);
          if (!flatColor) return { g, part: m.userData.part as string | undefined };
          const { r, g: green, b: blue } = (m.material as THREE.MeshLambertMaterial).color, col = new Float32Array(g.attributes.position.count * 3);
          for (let i = 0; i < col.length; i += 3) col.set([r, green, blue], i);
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          return { g, part: m.userData.part as string | undefined };
        })).near;
        mergedCache.set(cacheKey, geo);
      }
      for (const m of b.meshes) this.group.remove(m);
      const merged = new THREE.Mesh(geo, flatColor ? wheelHubMat : b.mat);
      merged.castShadow = b.cast;
      this.shellMeshes.push(merged);
      this.group.add(merged);
    }
  }

  private addWheel(parent: THREE.Object3D, x: number, y: number, z: number, scale: number, steered: boolean, thin = 1, kind: WheelKind = 'car') {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const wheel = new THREE.Mesh(wheelWithHub(Math.sign(x) || 1, thin === 1, kind), wheelHubMat);
    wheel.scale.set(thin, scale, scale);
    wheel.castShadow = false; // unter der Karosserie kaum sichtbar, spart den Schattendurchgang
    pivot.add(wheel);
    parent.add(pivot);
    this.spinners.push(wheel);
    this.wheels.push({ side: Math.sign(x) || 1, hub: thin === 1, kind, look: 'full', capless: false, run: 0, load: 0 });
    if (steered) this.frontPivots.push(pivot);
  }

  private buildBike(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const lean = this.lean = new THREE.Group();
    this.group.add(lean);
    if (spec.zweirad) { this.eigen = spec.zweirad(lean, bodyMat); this.rider.push(...this.eigen.rider); return; }
    const L = spec.length;
    const helmet = new THREE.MeshLambertMaterial({ color: 0xe8e8e8 });
    for (const p of carModel(spec.name)!.parts) { // Motorrad bzw. Roller aus Blender
      const m = new THREE.Mesh(p.g, this.partMaterial(p.mat, bodyMat));
      m.castShadow = p.mat === 'paint';
      lean.add(m);
    }
    for (const m of riderMeshes(helmet, glassMat)) { lean.add(m); this.rider.push(m); }
    this.addWheel(lean, 0, WHEEL_R, L * 0.38, 1, true, 0.55, 'bike');
    this.addWheel(lean, 0, WHEEL_R, -L * 0.38, 1, false, 0.7, 'bike');
  }

  /** Besatzung hinter der Seitenscheibe: Schultern und Kopf als flache Silhouette an der Außenfläche (Einsatzfahrzeuge). */
  /** Bremslichter als ein gemergtes Mesh (ein Zeichenaufruf), nur beim Bremsen sichtbar. */
  private addBrakeLights(parts: THREE.BufferGeometry[]) {
    const bm = ownGeometry(new THREE.Mesh(mergeGeometries(parts)!, brakeMat));
    parts.forEach((g) => g.dispose());
    bm.visible = false;
    this.group.add(bm);
    this.brakeLights.push(bm);
  }

  /** Teil mit eigener (gecachter, geteilter) Geometrie, das `mergeStatic` mit zusammenfasst. */
  private part(g: THREE.BufferGeometry, mat: THREE.Material, cast = true) {
    const m = new THREE.Mesh(g, mat);
    m.userData.merge = true; m.castShadow = cast;
    this.group.add(m);
    return m;
  }

  /** Einfaches Anbauteil, das mit dem Bauteil `part` abfällt. */
  private addTo(part: string, m: THREE.Mesh) { m.userData.part = part; this.group.add(m); }
  /** Karosserieteile einhängen (Lack wirft Schatten, der Rest nicht). */
  private mount(parts: CarGeometries['parts'], bodyMat: THREE.Material) {
    for (const p of parts) this.part(p.g, this.partMaterial(p.mat, bodyMat), p.mat === 'paint').userData.part = p.part;
  }
  private partMaterial(mat: CarGeometries['parts'][number]['mat'], bodyMat: THREE.Material, red = tailMat, blue = glassMat as THREE.Material) {
    const named = { sign: signMat, red, blue, blauA: this.beacon?.red ?? glassMat, blauB: this.beacon?.blue ?? glassMat, paint: bodyMat, glass: cabinGlassMat, dark: glassMat, head: headMat, tail: tailMat, amber: displayMat };
    return typeof mat === 'number' ? crewMat(mat) : named[mat];
  }
  /** Fertige Karosserie (`carBody.ts`, `serviceBody.ts`) mit Brems- und Blinklicht, Fahrersitz und Kennzeichen. */
  private mountBody(g: CarGeometries, bodyMat: THREE.Material) {
    if (g.blau) this.beacon = { red: blaulicht(), blue: blaulicht(), x: 0, y: g.blau[0], z: g.blau[1], blau: true };
    this.mount(g.parts, bodyMat);
    const bm = new THREE.Mesh(g.brake, brakeMat);
    bm.visible = false;
    this.group.add(bm);
    this.brakeLights.push(bm);
    if (shellOf(g.brake)) this.shellMeshes.push(bm);
    this.blinkGeos = g.blink;
    this.seat = g.seat;
    for (const p of g.plates) { const m = box(0.52, 0.12, 0.025, plateMat, 0, p.y, p.z, false); m.userData.part = p.rear ? 'bumperR' : 'bumperF'; this.group.add(m); }
  }
  /** Fahrertür (+x) als dünnes Blech in der Seitenwand: nur sichtbar, wenn sie beim Aussteigen aufschwingt. */
  private addHiddenDoor(d: ServiceGeometries['door'], bodyMat: THREE.Material) {
    const W = this.spec.width, h = d.y1 - d.y0, y = (d.y0 + d.y1) / 2, pivot = new THREE.Group();
    pivot.position.set(W / 2 + 0.01, 0, d.z);
    const door = box(0.04, h, d.len, bodyMat, 0, y, -d.len / 2, false);
    door.visible = false;
    pivot.add(door);
    this.group.add(pivot);
    this.doorPivot = pivot;
    this.doorHides = true;
    this.doorLen = d.len;
    this.addDoorHole(W / 2 + 0.006, y, d.z - d.len / 2, h, d.len);
  }
  /** Zwei Blaulichter auf einem Balken (Blinken über `beacon`). */
  private addLightBar(w: number, y: number, z: number) {
    const red = new THREE.MeshBasicMaterial({ color: 0x400000 }), blue = new THREE.MeshBasicMaterial({ color: 0x000a40 }), k = (w + 0.1) / 0.7;
    for (const p of carModel('Blaulichtbalken')!.parts) { const m = this.part(p.g, this.partMaterial(p.mat, red, red, blue), false); m.position.set(0, y, z); m.scale.x = k; }
    this.beacon = { red, blue, x: 0, y: y + 0.1, z };
  }

  /** Niederflur-Linienbus (`busGeometries`): Innenraum mit Sitzreihen und Fahrgästen, Glastüren rechts gleiten auf. */
  private buildBus(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec;
    const sh = busShape(spec), { bot, winLo, winHi } = sh, sideX = W / 2 + 0.02;
    this.mountBody(busGeometries(spec), bodyMat);
    // Doppeltüren rechts (-x): Glasflügel mit schwarzem Rahmen
    for (const d of sh.doors) {
      const y0 = sh.doorLo, h = winHi - y0, y = y0 + h / 2;
      this.busWingW = d.w;
      for (const dir of [-1, 1]) { // zwei Flügel, die beim Öffnen zur Seite gleiten (eigene Geometrie: bleibt aus dem Zusammenfassen heraus)
        const wing = ownGeometry(new THREE.Mesh(bodyGeo.clone(), cabinGlassMat));
        wing.scale.set(0.03, h, d.w / 2 - 0.02);
        wing.position.set(-sideX - 0.005, y, d.z + dir * (d.w / 4));
        this.group.add(wing);
        this.busWings.push({ mesh: wing, z: d.z + dir * (d.w / 4), dir, x: -sideX - 0.005 });
      }
      for (const dz of [-d.w / 2, d.w / 2]) this.group.add(box(0.05, h, 0.07, blackMat, -sideX + 0.01, y, d.z + dz, false));
      for (const yy of [y0, winHi]) this.group.add(box(0.05, 0.07, d.w, blackMat, -sideX + 0.01, yy, d.z, false));
    }
    // Fahrgäste auf zufällig besetzten Plätzen: Oberkörper, Kopf und Haar, alle ein einziges Mesh
    const skin = [0xd9a47c, 0xb97a56, 0xf0c8a0, 0x8a5a3a], cloth = [0x2d3a4a, 0x6a2f2f, 0x3d5a3a, 0x555555, 0xcfa32a], hair = [0x2a1c12, 0x0f0d0c, 0x8a8a88, 0x6a4526];
    const pax: THREE.BufferGeometry[] = [];
    const body = carModel('Fahrgast')!.parts;
    for (const [sx, z] of busSeats(spec)) {
      if (Math.random() < 0.55) continue;
      const x = sx * (W / 2 - 0.4), y = winLo - 0.06, top = Math.floor(Math.random() * cloth.length), sk = Math.floor(Math.random() * skin.length);
      const tone: Record<number, number> = { 1: cloth[top], 2: skin[sk], 3: hair[(top + sk) % hair.length], 4: cloth[(top + sk + 1) % 4] };
      for (const p of body) pax.push(paintedClone(p.g, tone[p.mat as number] ?? 0x16181b).translate(x, y, z - 0.06));
    }
    if (pax.length) { const pm = ownGeometry(new THREE.Mesh(mergeGeometries(pax)!, paxMat)); this.group.add(pm); pax.forEach((g) => g.dispose()); }
    this.group.add(box(W * 0.9, 0.06, L * 0.9, blackMat, 0, bot - 0.02, 0, false)); // Unterboden
    for (const sx of [-1, 1]) for (const [i, az] of sh.axles.entries()) this.addWheel(this.group, sx * (W / 2 - 0.2), sh.wheelY, az, 1.28, i === 0, 1, 'truck');
  }

  /** Frontlenker (LKW, Feuerwehr, Müllwagen, Abschleppwagen) aus `cabGeometries`; hier kommen Räder, Blaulicht und die bewegliche Leiter dazu. */
  private buildCabOver(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec, st = spec.style, { top: cabT, zR: cabR, axle } = cabShape(spec), g = cabGeometries(spec);
    const axles = [axle, ...(st === 'truck' ? [-L * 0.245, -L * 0.37] : [-L * 0.22, -L * 0.36])], army = spec.name.includes('Militär');
    this.mountBody(g, bodyMat);
    this.addHiddenDoor(g.door, bodyMat);
    for (const sx of [-1, 1]) for (const [i, az] of axles.entries()) this.addWheel(this.group, sx * (W / 2 - 0.2), 0.46, az, 1.3, i === 0, 1, army ? 'mil' : 'truck');
    if (st !== 'fire') return;
    if (spec.fireKind === 'ladder') this.addLadder(bodyMat);
    this.addLightBar(0.8, cabT + 0.13, cabR + 2.05);
  }

  /** Kastenwagen und Wohnmobil (`vanGeometries`); der Rettungswagen bekommt den Blaulichtbalken. */
  private buildVan(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec, camper = spec.style === 'camper', g = vanGeometries(spec), big = W > 2.4 && spec.style === 'ambulance';
    this.mountBody(g, bodyMat);
    this.addHiddenDoor(g.door, bodyMat);
    this.group.add(box(W * 0.8, 0.06, L * 0.86, blackMat, 0, 0.355, 0, false)); // Bodenplatte über Achsen und Auspuff (`unterboden.py`)
    if (big) { // Großraum-Rettungswagen: Koffer auf zwei Hinterachsen, Blaulicht an der Stirnwand des Koffers
      this.addLightBar(0.72, 3.16, L / 2 - 2.75);
      for (const [i, az] of [L / 2 - 0.92, -L / 2 + 2.32, -L / 2 + 1.32].entries()) for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - (i ? 0.2 : 0.27)), WHEEL_R, az, 1, !i, 1, 'van');
      return;
    }
    if (spec.style === 'ambulance') this.addLightBar(0.62, 0.35 + spec.bodyH + spec.cabinH + 0.14, L / 2 - 1.85);
    for (const az of [L / 2 - 0.92, -L / 2 + (camper ? 1.27 : 1.0)]) for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - (camper ? 0.24 : 0.16)), WHEEL_R, az, 1, az > 0, 1, 'van');
  }

  /** Nutzfahrzeug, dessen Modell Räder und Blaulicht selbst mitbringt (`scripts/blender/bonn_einsatz.py`). */
  private buildFertig(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial, g: ServiceGeometries) {
    this.mountBody(g, bodyMat); this.addHiddenDoor(g.door, bodyMat);
    if (g.raeder![0][4] === 'van') this.group.add(box(spec.width * 0.8, 0.06, spec.length * 0.86, blackMat, 0, 0.355, 0, false));
    for (const [i, [x, y, z, k, art]] of g.raeder!.entries()) for (const sx of [-1, 1]) this.addWheel(this.group, sx * x, y, z, k, !i, 1, art);
    if (spec.fireKind === 'ladder') this.addLadder(bodyMat);
  }
  /** Leiter auf eigenem Gelenk über dem Drehkranz: hebt und schiebt sich beim Einsatz aus. */
  private addLadder(bodyMat: THREE.Material) {
    const lad = this.ladder = new THREE.Group(); lad.position.set(0, 3.4, -this.spec.length / 2 + 1.0);
    for (const p of carModel('Drehleiter-Leiter')!.parts) lad.add(new THREE.Mesh(p.g, this.partMaterial(p.mat, bodyMat)));
    this.group.add(lad);
  }

  private buildCar(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const fertig = carModel(spec.name); if (fertig?.raeder) { this.buildFertig(spec, bodyMat, fertig as ServiceGeometries); return; }
    if (profiledCar(spec)) { this.buildProfiledCar(spec, bodyMat); return; }
    if (spec.style === 'truck' || spec.style === 'fire' || spec.style === 'garbage' || spec.style === 'flatbed') { this.buildCabOver(spec, bodyMat); return; }
    this.buildVan(spec, bodyMat); // Lieferwagen, Transporter, Rettungswagen, Wohnmobil
  }

  /** Pkw (siehe carBody.ts): gewölbte Karosserie mit Scheiben, Innenraum und Leuchten; hier kommen Tür, Dachschild und Räder dazu. */
  private buildProfiledCar(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { width: W } = spec;
    const sh = carShape(spec), t = sh.top;
    this.mountBody(carGeometries(spec), bodyMat);
    const model = blenderCar(spec);
    if (model?.door) { // Tür ist Teil des Modells
      const pivot = this.doorPivot = new THREE.Group();
      pivot.position.set(W / 2 - 0.05, 0, model.door.z);
      this.doorLen = model.door.len; this.modelDoor = true;
      this.group.add(pivot);
    }
    const dz0 = sh.zWinFoot - 0.1, dl = Math.max(0.8, Math.min(1.2, dz0 - (sh.zRoofFront + sh.zRoofRear) / 2 + 0.25));
    if (!model?.door) this.addHiddenDoor({ z: dz0, len: dl, y0: 0.41, y1: t - 0.01 }, bodyMat);
    if (spec.roofSign) { // Taxi: Dachschild mit Sockel
      for (const p of carModel('Taxischild')!.parts) this.part(p.g, this.partMaterial(p.mat, bodyMat), false).position.set(0, sh.roofY + 0.012, (sh.zRoofFront + sh.zRoofRear) / 2);
    }
    this.buildExtras(spec, bodyMat, 0.35 + spec.bodyH / 2, 0.35 + spec.bodyH + spec.cabinH / 2);
    for (const az of sh.axles) for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - 0.14), WHEEL_R, az, 1, az === sh.axles[0], 1, blenderCar(spec) ? wheelKindOf(spec) : 'car');
  }

  /** Motorboot aus Blender (weißer Rumpf, blauer Kiel und Streifen, Teakdeck). Ursprung auf der Wasserlinie. */
  private buildBoat(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    this.mount(carModel(spec.name)!.parts, bodyMat);
  }

  /** Militärjeep und Radpanzer: ein Mesh mit Lack-Faktoren, dazu Räder mit Stollenprofil, Scheiben, Lichter und Bremslichter. */
  private buildMilitary(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const g = militaryGeometry(spec.model!, spec.length, spec.width);
    useVertexPaint(bodyMat);
    bodyMat.shininess = 12; bodyMat.specular.setHex(0x202020); // matter Tarnlack
    const body = new THREE.Mesh(g.body, bodyMat);
    body.castShadow = true; body.receiveShadow = true;
    this.group.add(body);
    if (g.glass) this.part(g.glass, cabinGlassMat, false);
    this.seat = g.seat;
    for (const sx of [-1, 1]) {
      const h = this.part(lampGeo, headMat, false), t = box(0.14, 0.12, 0.05, tailMat, sx * g.tail.x, g.tail.y, g.tail.z - 0.07, false);
      h.position.set(sx * g.head.x, g.head.y, g.head.z + 0.02);
      this.group.add(t);
      for (const [i, z] of g.axles.entries()) this.addWheel(this.group, sx * g.track, WHEEL_R * g.wheelScale, z, g.wheelScale, i < g.steered, 1, 'mil');
    }
    for (const p of [{ y: g.plateY, z: spec.length / 2 + g.plateF, rear: false }, { y: g.tail.y - 0.22, z: g.tail.z - 0.08, rear: true }]) this.group.add(box(0.52, 0.12, 0.025, plateMat, 0, p.y, p.z, false));
    this.addBrakeLights([-1, 1].map((sx) => new THREE.BoxGeometry(0.15, 0.13, 0.05).translate(sx * g.tail.x, g.tail.y, g.tail.z - 0.08)));
  }

  /** Panzer: detailliertes Modell aus tankModel.ts (Wanne und Turm je ein Mesh mit Lack-Faktoren), Mündung als Bezugspunkt, Blaulicht nur bei `spec.beacon`. */
  private buildTank(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec;
    const g = tankGeometries(L, W);
    useVertexPaint(bodyMat);
    bodyMat.shininess = 12; bodyMat.specular.setHex(0x202020); // matter Tarnlack
    const hull = new THREE.Mesh(g.hull, bodyMat);
    hull.castShadow = true; hull.receiveShadow = true;
    this.group.add(hull);
    const turret = this.turret = new THREE.Group();
    turret.position.set(0, g.turretY, g.turretZ);
    const tm = new THREE.Mesh(g.turret, bodyMat);
    tm.castShadow = true;
    turret.add(tm);
    const muzzle = this.muzzle = new THREE.Object3D();
    muzzle.position.set(0, g.barrelY, g.barrelEnd);
    turret.add(muzzle);
    this.group.add(turret);
    for (const sx of [-1, 1]) { const h = box(0.24, 0.14, 0.05, headMat, sx * W * 0.28, 0.98, L * 0.42 + 0.04, false); h.userData.merge = true; this.group.add(h); }
    if (spec.beacon) {
      const red = new THREE.MeshBasicMaterial({ color: 0x400000 }), blue = new THREE.MeshBasicMaterial({ color: 0x000a40 });
      turret.add(box(0.36, 0.18, 0.28, red, -0.4, 0.95, -1.2, false), box(0.36, 0.18, 0.28, blue, 0.4, 0.95, -1.2, false));
      this.beacon = { red, blue, x: 0, y: g.turretY + 1.1, z: g.turretZ - 1.2 };
    }
  }

  /** Aufbauten je Stil (Pritsche, Müllaufbau, Blaulicht, Streifen). */
  private buildExtras(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial, bodyY: number, cabY: number) {
    const { length: L, width: W, bodyH: H } = spec;
    const top = 0.35 + H;
    switch (spec.style) {
      case 'pickup': { // offene Ladefläche hinter der Kabine (Modelle aus Blender bringen ihre eigene mit)
        if (blenderCar(spec)) break;
        const bz = -L * 0.3, bl = L * 0.36;
        this.group.add(box(W * 0.96, 0.08, bl, trimMat, 0, top + 0.02, bz));
        this.group.add(box(0.08, 0.45, bl, bodyMat, -W / 2 + 0.06, top + 0.25, bz));
        this.group.add(box(0.08, 0.45, bl, bodyMat, W / 2 - 0.06, top + 0.25, bz));
        this.group.add(box(W * 0.96, 0.45, 0.08, bodyMat, 0, top + 0.25, bz - bl / 2 + 0.04));
        break;
      }
      case 'wagon': // Dachreling (Modelle aus Blender bringen ihre eigene mit)
        if (blenderCar(spec)) break;
        for (const sx of [-1, 1]) this.group.add(box(0.05, 0.06, L * 0.6, trimMat, sx * W * 0.34, cabY + spec.cabinH / 2 + 0.07, -L * 0.1, false));
        break;
      case 'hearse': { // vorn helle Gardinen, hinten geschlossene Seitenwand mit Chrom-Zierbügel (Landau), Chromleiste am Dach
        if (blenderCar(spec)) break;
        const curtain = new THREE.MeshLambertMaterial({ color: 0xd8d2c4 }), chrome = new THREE.MeshPhongMaterial({ color: 0xd8dde2, shininess: 90 });
        const zf = L * spec.cabinZ + L * spec.cabinLen * 0.08, zm = zf - L * spec.cabinLen * 0.22, zr = zf - L * spec.cabinLen * 0.5;
        const gy = cabY + 0.02, gh = spec.cabinH * 0.6;
        for (const sx of [-1, 1]) {
          const x = sx * (W * 0.43 + 0.05); // knapp außen auf der Seitenscheibe
          this.group.add(box(0.03, gh, zf - zm, curtain, x, gy, (zf + zm) / 2));
          for (let k = 1; k < 4; k++) this.group.add(box(0.04, gh, 0.025, trimMat, x + sx * 0.006, gy, zf - (zf - zm) * k / 4)); // Falten
          this.group.add(box(0.04, gh + 0.06, zm - zr, bodyMat, x + sx * 0.004, gy, (zm + zr) / 2)); // geschlossene Seitenwand
          const lx = x + sx * 0.03, lc = (zm + zr) / 2; // Landau-Bügel: zwei Bögen und Mittelstück
          this.group.add(box(0.03, 0.05, (zm - zr) * 0.55, chrome, lx, gy + 0.02, lc));
          this.group.add(box(0.03, 0.2, 0.05, chrome, lx, gy + 0.1, lc + (zm - zr) * 0.27));
          this.group.add(box(0.03, 0.2, 0.05, chrome, lx, gy - 0.06, lc - (zm - zr) * 0.27));
          this.group.add(box(0.03, 0.05, 0.2, chrome, lx, gy + 0.19, lc + (zm - zr) * 0.27 + 0.08));
          this.group.add(box(0.03, 0.05, 0.2, chrome, lx, gy - 0.15, lc - (zm - zr) * 0.27 - 0.08));
        }
        this.group.add(box(W * 0.8, 0.03, L * spec.cabinLen * 0.7, chrome, 0, cabY + spec.cabinH / 2 + 0.03, L * spec.cabinZ - 0.2, false));
        break;
      }
      case 'police': {
        if (this.beacon) break;
        const by = cabY + spec.cabinH / 2 + 0.12, bz = L * spec.cabinZ;
        this.addLightBar(0.6, by, bz);
        break;
      }
      case 'armored': { // Gepanzerter SUV: Rammschutz, Seitenpanzerung, Fensterblenden, Dachlicht
        this.mount(armorParts(spec), bodyMat);
        const by = cabY + spec.cabinH / 2 + 0.12, bz = L * spec.cabinZ + 0.5;
        if (spec.hiddenBeacon) { // Zivil: je zwei Leuchten hinter der Windschutz- und Heckscheibe, im Ruhezustand unsichtbar dunkel
          const red = new THREE.MeshBasicMaterial({ color: 0x0c0e12 }), blue = new THREE.MeshBasicMaterial({ color: 0x0c0e12 });
          const ly = cabY + spec.cabinH / 2 - 0.2, zf = L * (spec.cabinZ + spec.cabinLen / 2) - 0.3, zr = L * (spec.cabinZ - spec.cabinLen / 2) + 0.3;
          for (const z of [zf, zr]) this.group.add(box(0.5, 0.1, 0.06, red, -0.45, ly, z, false), box(0.5, 0.1, 0.06, blue, 0.45, ly, z, false));
          this.beacon = { red, blue, x: 0, y: ly, z: zf };
        } else this.addLightBar(0.6, by, bz);
        break;
      }
      case 'muscle': { // Rennstreifen, Lufthutze, Heckspoiler (Modelle aus Blender bringen sie mit)
        if (blenderCar(spec)) break;
        this.addTo('hood', box(0.24, 0.07, 0.62, bodyMat, 0, top + 0.035, L * 0.27, false));
        this.addTo('trunk', box(W * 0.9, 0.06, 0.34, blackMat, 0, top + 0.32, -L / 2 + 0.2, false));
        for (const sx of [-1, 1]) this.addTo('trunk', box(0.06, 0.28, 0.06, blackMat, sx * W * 0.35, top + 0.17, -L / 2 + 0.2, false));
        break;
      }
      case 'cabrio': { // offenes Verdeck: Überrollbügel hinter den Sitzen (Modelle aus Blender bringen es mit)
        if (blenderCar(spec)) break;
        for (const sx of [-1, 1]) for (const k of [-0.16, 0.16]) this.group.add(box(0.05, 0.26, 0.06, chromeMat, sx * W * 0.21 + k, top + 0.13, -L * 0.19, false));
        for (const sx of [-1, 1]) this.group.add(box(0.37, 0.05, 0.06, chromeMat, sx * W * 0.21, top + 0.27, -L * 0.19, false));
        this.group.add(box(W * 0.76, 0.09, 0.3, trimMat, 0, top + 0.05, -L * 0.2 - 0.17, false)); // zusammengelegtes Verdeck
        break;
      }
      case 'limo': { // Chromleisten, Dachfenster
        if (blenderCar(spec)) break;
        for (const sx of [-1, 1]) this.group.add(box(0.04, 0.05, L * 0.94, chromeMat, sx * (W / 2 + 0.01), bodyY + 0.05, 0, false));
        this.group.add(box(0.8, 0.02, L * 0.4, glassMat, 0, cabY + spec.cabinH / 2 + 0.05, -L * 0.1, false));
        this.group.add(box(0.2, 0.12, 0.06, chromeMat, 0, bodyY + 0.12, L / 2 + 0.02, false));
        break;
      }
    }
  }

  /** Bremslichter (leer bei Fahrzeugen ohne). */
  readonly brakeLights: THREE.Mesh[] = [];
  /** Bremst das Fahrzeug gerade (Bremslicht an)? */
  get braking() { return this.brakeLights.length > 0 && this.brakeLights[0].visible; }
  get forwardSpeed() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }
  get speed() { return Math.hypot(this.vx, this.vz); }

  /** Schaden anrichten; gibt true zurück, wenn das Fahrzeug dadurch zum Wrack wurde. */
  damage(amount: number): boolean {
    if (this.wrecked || amount <= 0 || this.spec.muskel) return false;
    amount *= this.spec.tough ?? 1;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp > 0) {
      this.dent(amount);
      this.refreshPaint();
      return false;
    }
    this.wrecked = true;
    this.vacant = !this.aiControlled || (this.spec.style === 'police' && this.crewOut > 1);
    this.burn = 10;
    this.wreckT = 0;
    this.bodyMat.color.setHex(this.paint).multiplyScalar(0.5); // Lackreste für die Blasen im Wrack-Shader
    this.wear.hurt.value.set(1, 1, 1, 1);
    this.wear.wreck.value = 1;
    if (this.glassMesh) this.glassMesh.visible = false; // Scheiben sind geplatzt: man sieht in den ausgebrannten Innenraum
    this.applyTires(); // Reifen verbrannt, Felgen sacken ein
    if (this.spec.kind !== 'boat') { // Rußfleck unter dem Wrack (zwei Lagen, die innere dunkler)
      const L = this.spec.length, W = this.spec.width;
      [[1.5, 1.9], [1.15, 1.45]].forEach(([fw, fl], i) => {
        const m = new THREE.Mesh(sootGeo, sootMat[i]);
        m.scale.set(W * fw, 1, L * fl); m.position.set(0, 0.12 + i * 0.005, 0); m.renderOrder = -1; m.castShadow = false;
        this.group.add(m); this.soot.push(m);
      });
    }
    return true;
  }

  /** Weltlage eines Rades (Reihenfolge wie `spinners`): Querachse (cos, -sin), Längsachse (sin, cos) des Kurses */
  wheelWorld(i: number) {
    const p = this.spinners[i].parent!.position, s = Math.sin(this.heading), c = Math.cos(this.heading);
    return { x: this.x + p.x * c + p.z * s, z: this.z - p.x * s + p.z * c, side: Math.sign(p.x), front: Math.sign(p.z) };
  }
  get wheelCount() { return this.spinners.length; }
  /** Achsen von vorn nach hinten: Lage längs, halbe Spur und Radradius (Hubbrille und Radgurte des Abschleppers). */
  get axles() {
    const out: { z: number; x: number; r: number }[] = [];
    for (const w of this.spinners) { const p = w.parent!.position; if (!out.some((o) => Math.abs(o.z - p.z) < 0.1)) out.push({ z: p.z, x: Math.abs(p.x), r: w.scale.y * WHEEL_R }); }
    return out.sort((a, b) => b.z - a.z);
  }
  /** Räder um den Weg `d` (m, vorwärts positiv) weiterrollen, ohne Fahrphysik (geschleppt, an der Winde); `end`: nur vorn (1) oder hinten (-1). */
  rollWheels(d: number, end = 0) { for (const w of this.spinners) if (!end || Math.sign(w.parent!.position.z) === end) w.rotation.x += d / (w.scale.y * WHEEL_R); }
  /** Zustand der Räder (`full`, `flat`, `rim`, `hub`), Reihenfolge wie `spinners`. */
  wheelLook(i: number) { return this.wheels[i].look; }
  /** Wie viele Räder gerade platt sind */
  get flatCount() { return this.tireHit.filter(Boolean).length; }
  /** Zug zur Seite der platten Räder: +1 rechts (lokal +x), −1 links, 0 ausgeglichen; Betrag wächst mit der Zahl platter Räder */
  get flatPull() {
    let r = 0, l = 0;
    this.tireHit.forEach((h, i) => { if (!h || !this.spinners[i]) return; if (this.spinners[i].parent!.position.x > 0) r += LOOK_PULL[this.wheels[i].look] ?? 1; else l += LOOK_PULL[this.wheels[i].look] ?? 1; });
    return Math.max(-1, Math.min(1, (r - l) * 0.6));
  }

  /**
   * Nagelband: jedes Rad, für das `hit(x, z)` stimmt, verliert die Luft (sichtbar platt, `flat` bremst und zieht zur Seite).
   * Liefert die Zahl der getroffenen Räder; schon platte zählen nicht.
   */
  puncture(hit: (x: number, z: number) => boolean): number {
    if (this.wrecked) return 0;
    let n = 0;
    for (let i = 0; i < this.spinners.length; i++) {
      if (this.tireHit[i]) continue;
      const w = this.wheelWorld(i);
      if (hit(w.x, w.z)) { this.tireHit[i] = true; this.tireK[i] ??= 0; n++; }
    }
    if (n) { this.flat = Math.max(this.flat, FLAT_TIME); this.deflate(); }
    return n;
  }
  /** Platte Reifen zeigen (Zweiräder ohne eigenes Modell schrumpfen stattdessen, siehe `applyTires`). */
  private deflate() {
    this.wheels.forEach((w, i) => { if (this.tireHit[i] && w.look === 'full' && w.kind !== 'bike') { w.look = 'flat'; w.run = 0; this.wheelShape(i); } });
  }
  /** Panzer, Boote und Militärräder (Notlaufreifen) platzen nicht. */
  private get runFlat() { return !!this.spec.model || this.spec.kind === 'tank' || this.spec.kind === 'boat'; }
  /** Reifen `i` platzt und bleibt platt, bis die Werkstatt ihn wechselt. */
  burst(i: number): boolean {
    if (this.wrecked || this.runFlat || !this.wheels[i] || this.wheels[i].look !== 'full') return false;
    this.tireHit[i] = true; this.tireK[i] ??= 0; this.flat = Infinity;
    this.deflate();
    this.applyTires();
    return true;
  }
  private wheelLost(i: number, part: string, dx?: number, dz?: number) {
    const p = this.spinners[i].parent!.position;
    this.lost.push({ part, x: p.x, y: p.y, z: p.z, dx: dx ?? Math.sign(p.x), dz: dz ?? 0, wheel: i });
  }
  /** Radkappe springt ab. */
  popCap(i: number) { const w = this.wheels[i]; if (!hasCap(w.kind) || w.capless || w.look === 'hub') return; w.capless = true; this.wheelLost(i, 'cap'); this.wheelShape(i); }
  /** Der Reifen löst sich von der Felge: Der Wagen rollt auf blankem Metall. */
  shedTire(i: number) {
    const w = this.wheels[i];
    if (w.look !== 'flat') return;
    this.popCap(i);
    w.look = 'rim'; this.flat = Infinity;
    this.wheelLost(i, 'tire');
    this.wheelShape(i); this.applyTires();
  }
  /** Das ganze Rad reißt ab, übrig bleibt die Bremsscheibe. Zwei Räder behält jeder Wagen. */
  loseWheel(i: number, dx?: number, dz?: number): boolean {
    const w = this.wheels[i];
    if (!w || w.look === 'hub' || w.kind === 'bike' || this.runFlat || this.wheels.filter((o) => o.look === 'hub').length >= this.wheels.length - 2) return false;
    this.wheelLost(i, w.look === 'rim' ? 'rim' : 'wheel', dx, dz);
    w.look = 'hub'; this.tireHit[i] = true; this.tireK[i] ??= 0; this.flat = Infinity;
    this.wheelShape(i); this.applyTires();
    return true;
  }
  /** Radnabe oder Felge schleift über den Asphalt (Funken): Weltlage, sonst `null`. */
  get grinding() { const i = this.wheels.findIndex((w) => w.look === 'hub' || w.look === 'rim'); return i < 0 ? null : this.wheelWorld(i); }

  /** Aufprall mit `power` (m/s): Beule am Berührungspunkt, Leuchten, Spiegel, Stoßfänger, Hauben, Türen und Räder nach ihrer Belastung. */
  strike(power: number) {
    if (this.wrecked || this.spec.kind === 'bike' || this.spec.kind === 'boat' || !this.shellMeshes.length) return;
    const k = power * Math.min(1, this.spec.fragile ?? 1), L = this.spec.length / 2, W = this.spec.width / 2, load = strikeLoad(k);
    const s = Math.sin(this.heading), c = Math.cos(this.heading), h: { x: number; z: number; px?: number; pz?: number } | null = this.hit ?? (this.landed ? null : { x: s, z: c });
    this.landed = false;
    if (!h) { // harte Landung: Fahrwerk
      this.wheels.forEach((w, i) => { w.load += load * 0.45; this.strainWheel(i); });
      return;
    }
    let nx = h.x * c - h.z * s, nz = h.x * s + h.z * c; // Richtung zum Hindernis, im Wagen
    const ox = (h.px ?? this.x) - this.x, oz = (h.pz ?? this.z) - this.z, front = Math.abs(nz) > Math.abs(nx);
    let x = h.px === undefined ? nx * W : ox * c - oz * s, z = h.px === undefined ? nz * L : ox * s + oz * c;
    x = Math.max(-W, Math.min(W, x)); z = Math.max(-L, Math.min(L, z));
    if (front) { z = Math.sign(nz) * L; nx *= 0.4; } else { x = Math.sign(nx) * W; nz *= 0.4; }
    const len = Math.hypot(nx, nz) || 1;
    nx /= len; nz /= len;
    if (load > 0) this.lost.push(...this.body.strike(x, z, -nx, -nz, k));
    if (!front && power > 1.2 && this.speed > 5) this.lost.push(...this.scrape(Math.sign(nx), power)); // an der Wand entlang: Spiegel
    this.wheels.forEach((w, i) => {
      const p = this.spinners[i].parent!.position;
      if (Math.sign(p.x) !== Math.sign(x) && Math.abs(x) > 0.3) return;
      const near = Math.max(0, 1 - Math.max(0, Math.hypot(p.x - x, p.z - z) - WHEEL_R) / 0.8);
      if (near > 0 && load > 0) { w.load += load * near; this.strainWheel(i, nx, nz); }
    });
  }
  private strainWheel(i: number, dx?: number, dz?: number) {
    const w = this.wheels[i];
    if (w.load >= limitOf('cap')) this.popCap(i);
    if (w.load >= limitOf('wheel') && this.loseWheel(i, dx, dz)) return;
    if (w.load >= limitOf('tire')) this.burst(i);
  }
  /** Außenspiegel an einer Seite abfahren. */
  private scrape(side: number, power: number): Lost[] {
    const b = this.body, part = side > 0 ? 'mirrorL' : 'mirrorR';
    if (!b.stress(part, power)) return [];
    const l = b.drop(part, side * 0.4, -Math.sign(this.forwardSpeed || 1));
    return l ? [l] : [];
  }

  /** Explosion: Hauben, Türen, Stoßfänger und Scheiben fliegen weg, je nach Wagennummer auch ein Rad. */
  blow() {
    const b = this.body, t = this.tag;
    for (const p of ['hood', 'winF', 'winB', 'winL', 'winR', 'winLB', 'winRB', 'headL', 'headR', 'tailL', 'tailR', t % 2 ? 'doorL' : 'doorR', ...(t % 3 ? ['trunk'] : []), ...(t % 5 < 3 ? ['bumperF'] : ['bumperR'])]) { const l = b.drop(p); if (l) this.lost.push(l); }
    if (t % 5 < 2 && this.wheels.length) this.loseWheel(t % this.wheels.length);
  }

  /** Geschoss am Punkt (px, py, pz) mit Richtung (dx, dy, dz): sucht die Stelle auf dem Blech. `tires`: `weak` Reifen platzen erst nach mehreren Treffern (Beschuss auf den Spieler), `safe` gar nicht (Auftragswagen). */
  shot(px: number, py: number, pz: number, dx: number, dy: number, dz: number, tires: 'burst' | 'weak' | 'safe' = 'burst'): 'glass' | 'lamp' | 'tire' | 'metal' | null {
    if (this.wrecked || this.spec.kind === 'bike' || !this.shellMeshes.length) return null;
    this.group.updateMatrixWorld();
    const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert(), d = new THREE.Vector3(dx, dy, dz).transformDirection(inv), o = new THREE.Vector3(px, py, pz).applyMatrix4(inv).addScaledVector(d, -0.5);
    let hit: BodyHit | null = this.body.ray(o.x, o.y, o.z, d.x, d.y, d.z, this.spec.length + 2), wheel = -1;
    this.spinners.forEach((w, i) => { // Räder: Scheibe an der Außenseite
      const p = w.parent!.position, side = Math.sign(p.x);
      if (d.x * side >= -0.05 || this.wheels[i].look === 'hub') return;
      const t = (p.x + side * 0.12 - o.x) / d.x, r = Math.hypot(o.y + d.y * t - p.y - w.position.y, o.z + d.z * t - p.z), R = p.y * (LOOK_R[this.wheels[i].look] ?? 1);
      if (t > 0 && r < R && (!hit || t < hit.t)) { hit = { t, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, part: '', mesh: null, tire: r > R * 0.62 }; wheel = i; }
    });
    const h = hit as BodyHit | null;
    if (!h) return null;
    if (wheel >= 0) { if (!h.tire) { this.popCap(wheel); return 'metal'; } if (tires === 'weak') { const w = this.wheels[wheel]; w.load += 7; if (w.load < limitOf('tire')) return 'metal'; } return tires !== 'safe' && this.burst(wheel) ? 'tire' : 'metal'; }
    const l = this.body.shot(h);
    if (l) this.lost.push(l);
    return h.part.startsWith('win') || (h.mesh?.material as THREE.Material).transparent ? 'glass' : /^(head|tail)/.test(h.part) ? 'lamp' : 'metal';
  }

  /** Netz und Farbe eines abgefallenen Teils (gehört dem Aufrufer, wenn `own`). */
  lostGeometry(l: Lost): { geo: THREE.BufferGeometry; own: boolean } | null {
    if (l.wheel !== undefined) { const w = this.wheels[l.wheel]; return { geo: wheelWithHub(w.side, true, w.kind, l.part as WheelLook, w.capless && l.part !== 'cap'), own: false }; }
    const glass = new THREE.Color(0x7d929c), paint = new THREE.Color(this.paint).multiplyScalar(this.wrecked ? 0.25 : 0.7 + 0.3 * (this.hp / 100));
    const geo = this.body.extract(l.part, (m) => m === this.bodyMat ? paint : m === cabinGlassMat || m === crackedGlassMat ? glass : m === wheelHubMat ? null : (m as THREE.MeshBasicMaterial).color ?? glass);
    return geo && { geo, own: true };
  }

  /**
   * Reifenluft: platte Räder sinken ein (Radius schrumpft), Wracks haben verbrannte Reifen. Die Karosserie legt sich wie eine Ebene über die
   * Räder (mittlere Absenkung, Neigung zur platten Seite); jedes Rad wird dann um genau diese Abweichung gegen die Karosserie verschoben,
   * so dass seine Unterkante auf der Fahrbahn bleibt und kein Rad und keine Ecke in die Straße ragt.
   */
  private applyTires() {
    this.tireBase ??= this.spinners.map((w) => ({ y: w.scale.y, z: w.scale.z, py: w.parent!.position.y }));
    const n = this.spinners.length, drop: number[] = [];
    let sx = 0, sz = 0, sd = 0, sxd = 0, szd = 0;
    this.spinners.forEach((w, i) => {
      const b = this.tireBase![i], look = LOOK_R[this.wheels[i].look], f = this.wrecked ? (look ? 1 : 0) : (this.tireK[i] ?? 0), k = look ? 1 : (this.wrecked ? WRECK_TIRE : 1) * (1 - (1 - FLAT_TIRE) * f), r = b.py * (look ?? k);
      w.scale.set(w.scale.x, b.y * k, b.z * k);
      const d = this.wrecked ? Math.max(0, b.py - r - 0.1) : f > 0 ? (look ? b.py - r : b.py * (1 - FLAT_TIRE)) * f : 0, p = w.parent!.position;
      drop.push(d); sx += p.x * p.x; sz += p.z * p.z; sd += d; sxd += p.x * d; szd += p.z * d;
      w.position.y = r - b.py; // Unterkante am Boden (ohne Neigung, die kommt unten dazu)
    });
    // Ebene Δ(x, z) = y0 + x·roll − z·pitch (Drehreihenfolge YXZ, vorn = +z) durch die Absenkungen (−d)
    const y0 = n ? -sd / n : 0, roll = sx > 0 ? -sxd / sx : 0, pitch = sz > 0 ? szd / sz : 0;
    this.tireSag = { y: y0, roll, pitch };
    if (sd > 0 || this.tireWasSag) {
      this.spinners.forEach((w) => { const p = w.parent!.position; w.position.y -= y0 + p.x * roll - p.z * pitch; });
    }
    this.tireWasSag = sd > 0;
  }
  private tireWasSag = false;
  private tireSag = { y: 0, roll: 0, pitch: 0 };
  /** Luft entweicht langsam; läuft `flat` ab (Reifen gewechselt), sind alle Räder wieder voll. */
  private updateTires(dt: number) {
    if (!this.tireHit.some(Boolean)) return;
    let change = false;
    for (let i = 0; i < this.spinners.length; i++) {
      const goal = this.tireHit[i] && this.flat > 0 ? 1 : 0, cur = this.tireK[i] ?? 0;
      if (!goal && this.wheels[i].look === 'flat') { this.wheels[i].look = 'full'; this.wheelShape(i); change = true; }
      if (this.wheels[i].look === 'flat' && !this.wrecked && !this.airborne) { this.wheels[i].run += this.speed * dt; if (this.wheels[i].run > FLAT_RUN) { this.shedTire(i); change = true; } }
      if (cur === goal) continue;
      this.tireK[i] = goal ? Math.min(1, cur + dt * 2.5) : Math.max(0, cur - dt * 1.2);
      if (!goal && this.tireK[i] === 0) this.tireHit[i] = false;
      change = true;
    }
    if (change || this.wrecked) this.applyTires();
  }

  /** Beulen und Kratzer an der getroffenen Seite (ohne Aufprallrichtung, etwa bei Schüssen, rundum). */
  private dent(amount: number) {
    const h = this.wear.hurt.value, k = amount / 45;
    if (this.hit) {
      const s = Math.sin(this.heading), c = Math.cos(this.heading), along = this.hit.x * s + this.hit.z * c, side = this.hit.x * c - this.hit.z * s;
      if (Math.abs(along) > Math.abs(side)) { if (along > 0) h.x += k; else h.y += k; } else if (side > 0) h.z += k; else h.w += k;
    } else h.addScalar(k * 0.4);
    h.clampScalar(0, 1);
    this.hit = null;
  }
  /** Lackfarbe und Scheiben nach dem Zustand; der Schaden selbst steckt im Lack-Shader. */
  private refreshPaint() {
    this.bodyMat.color.setHex(this.paint).multiplyScalar(0.7 + 0.3 * (this.hp / 100));
    if (this.glassMesh) this.glassMesh.material = this.hp < CRACK_HP ? crackedGlassMat : cabinGlassMat;
  }

  /** Karosserie instand setzen (Werkstatt); Wracks sind nicht mehr zu retten. */
  repair(): boolean {
    if (this.wrecked) return false;
    this.hp = 100;
    this.wear.hurt.value.set(0, 0, 0, 0);
    this.wear.dirt.value.x = 0; // repariert und gewaschen
    this.damageState?.repair();
    this.wheels.forEach((w) => { w.look = 'full'; w.capless = false; w.run = w.load = 0; });
    if (this.flat === Infinity) this.flat = 0;
    if (this.tireHit.length) { this.tireHit = []; this.tireK = []; this.applyTires(); }
    if (!this.far) this.showDetail();
    this.lost.length = 0;
    this.refreshPaint();
    return true;
  }

  /** Neues Kennzeichen (Werkstatt). */
  replate() { this.tag = (this.tag * 7 + 4001) % 9999991 + (this.tag >= BONN_TAG ? BONN_TAG : 0); }
  /** Neue Lackfarbe (Werkstatt). */
  recolor(color: number) {
    this.paint = color;
    this.refreshPaint();
  }

  update(dt: number, input: DriveInput, world: ChunkManager | null) {
    if (this.staged) return;
    if (this.downed) { this.slideDown(dt, world); return; }
    if (this.wrecked) input = { throttle: 0, steer: 0, handbrake: true };
    const { spec } = this;
    if (spec.kind === 'boat') { this.updateBoat(dt, input); return; }
    if (this.airborne) { // in der Luft: kein Antrieb, keine Lenkung, Richtung und Tempo bleiben
      this.steer += (input.steer - this.steer) * Math.min(1, dt * 8);
      this.x += this.vx * dt; this.z += this.vz * dt;
      this.lastImpact = 0;
      if (world) this.collideWorld(world);
      this.sync(dt);
      return;
    }
    const brakePower = spec.brake * (0.55 + 0.45 * roadConditions.grip);
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    let fs = this.vx * sinH + this.vz * cosH;
    let ls = this.vx * -cosH + this.vz * sinH;

    const t = input.throttle;
    if (this.brakeLights.length) { // Bremslicht: Gegenschub zur Fahrtrichtung oder Handbremse
      const on = (t < -0.05 && fs > 0.3) || (t > 0.05 && fs < -0.3) || input.handbrake; // auch im Stand mit Handbremse (Ampel)
      if (this.brakeLights[0].visible !== on) for (const b of this.brakeLights) b.visible = on;
    }
    let pull = 1 - Math.max(0, fs) / spec.maxSpeed;
    if (input.gears) { // Getriebe läuft immer mit (Drehzahl für den Motorton), zieht aber nur bei Gas vorwärts
      this.gearbox ??= new Drivetrain(driveProfile(spec));
      pull = this.gearbox.step(dt, fs / spec.maxSpeed, t > 0 && fs >= -0.5 ? t : 0);
    }
    this.latAcc = 0;
    if (input.real) { this.soft = true; input.real.step(this, input, pull, dt); this.advance(dt, world); return; }
    this.soft = false;
    if (t > 0) {
      if (fs < -0.5) fs += brakePower * dt;
      else fs += spec.accel * t * dt * pull;
    } else if (t < 0) {
      if (fs > 0.5) fs -= brakePower * dt;
      else fs += spec.accel * t * dt * (1 - Math.max(0, -fs) / (spec.maxSpeed * 0.35));
    } else {
      const drag = (1.5 + 0.02 * fs * fs) * dt;
      fs -= Math.sign(fs) * Math.min(Math.abs(fs), drag);
    }
    // Nasse Straße: weniger Seitenhalt (Rutschen) und längerer Bremsweg
    let grip = spec.grip * roadConditions.grip;
    if (input.handbrake) {
      fs -= Math.sign(fs) * Math.min(Math.abs(fs), brakePower * 0.5 * dt);
      // Driften nur in Fahrt: Ein stehender Wagen mit angezogener Handbremse (geparkt, an der Ampel) rutscht nach
      // einem Rempler nicht meterweit zur Seite
      if (Math.abs(fs) > HANDBRAKE_DRIFT_MIN) grip *= 0.15;
    }
    ls *= Math.exp(-grip * dt);

    if (this.flat > 0) {
      this.flat -= dt;
      const bare = this.wheels.some((w) => w.look === 'hub'), cap = spec.maxSpeed * (bare ? 0.28 : this.wheels.some((w) => w.look === 'rim') ? 0.38 : 0.45);
      if (fs > cap) fs -= (fs - cap) * Math.min(1, dt * 2.5);
      this.heading += 0.3 * this.flatPull * Math.min(1, Math.abs(fs) / 10) * dt; // zieht zur Seite des platten Rades
      grip *= 0.7;
    }
    const target = input.steer;
    this.steer += (target - this.steer) * Math.min(1, dt * 8);
    const steerAngle = this.steer * spec.steerMax / (1 + Math.abs(fs) / 14);
    const wheelbase = spec.length * 0.6;
    this.heading += (fs * Math.tan(steerAngle) / wheelbase) * (input.handbrake ? 1.6 : 1) * dt;

    const s2 = Math.sin(this.heading), c2 = Math.cos(this.heading);
    this.vx = s2 * fs + -c2 * ls;
    this.vz = c2 * fs + s2 * ls;
    this.advance(dt, world);
  }
  /** Weicher gefedert (realistisches Fahrverhalten): Aufbau neigt sich nach der Querbeschleunigung. */
  private soft = false;
  private advance(dt: number, world: ChunkManager | null) {
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.lastImpact = 0;
    if (world) this.collideWorld(world);
    this.sync(dt);
  }

  /** Ist an (x, z) offenes Wasser (kein Land, kein Steg)? */
  static waterAt(x: number, z: number) { return terrainHeight(x, z) < (bonnFlutAt(x, z) ?? SEA_LEVEL) - 0.25 && pierDeckAt(x, z) === null; }

  /** Motorboot: Schub und Wasserwiderstand, seitliches Rutschen, Lenken nur mit Fahrt; Ufer und Steg sind Hindernisse. */
  private updateBoat(dt: number, input: DriveInput) {
    const { spec } = this;
    this.bobT += dt;
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    let fs = this.vx * sinH + this.vz * cosH;
    let ls = this.vx * -cosH + this.vz * sinH;
    const t = input.throttle;
    if (t > 0) fs += spec.accel * t * dt * (1 - Math.max(0, fs) / spec.maxSpeed) * (fs < -0.5 ? 2 : 1);
    else if (t < 0) { if (fs > 0.5) fs -= spec.brake * dt; else fs += spec.accel * t * dt * (1 - Math.max(0, -fs) / (spec.maxSpeed * 0.3)); }
    else fs -= Math.sign(fs) * Math.min(Math.abs(fs), (0.6 + 0.025 * fs * fs) * dt);
    if (input.handbrake) fs -= Math.sign(fs) * Math.min(Math.abs(fs), spec.brake * 0.8 * dt);
    ls *= Math.exp(-spec.grip * dt);
    this.steer += (input.steer - this.steer) * Math.min(1, dt * 5);
    this.heading += this.steer * 1.05 * Math.min(1, Math.abs(fs) / 4) * Math.sign(fs || 1) / (1 + Math.abs(fs) / 40) * dt;
    const s2 = Math.sin(this.heading), c2 = Math.cos(this.heading);
    this.vx = s2 * fs + -c2 * ls;
    this.vz = c2 * fs + s2 * ls;
    this.lastImpact = 0;
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, L = spec.length / 2;
    // Prüfpunkte: Mitte und der vordere Punkt in Fahrtrichtung (so kommt das Boot aus flachem Wasser auch wieder heraus)
    const sp = Math.hypot(this.vx, this.vz), ux = sp > 0.3 ? this.vx / sp : s2, uz = sp > 0.3 ? this.vz / sp : c2;
    const free = (x: number, z: number) => Vehicle.waterAt(x, z) && Vehicle.waterAt(x + ux * L, z + uz * L);
    if (free(nx, nz)) { this.x = nx; this.z = nz; }
    else if (free(nx, this.z)) { this.x = nx; this.vz *= -0.3; this.lastImpact = Math.abs(this.vz) + 1; } // am Ufer entlang
    else if (free(this.x, nz)) { this.z = nz; this.vx *= -0.3; this.lastImpact = Math.abs(this.vx) + 1; }
    else { this.lastImpact = Math.hypot(this.vx, this.vz); this.vx *= -0.25; this.vz *= -0.25; }
    this.sync(dt);
  }

  private collideWorld(world: ChunkManager) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const r = this.spec.width * 0.5;
    // Ab Schritttempo fährt der Wagen durch Leitkegel und Schildermasten hindurch (sonst schiebt er sich daran entlang)
    // KI-Wagen und lange Fahrzeuge (Busse, LKW) fahren auch langsam hindurch: sonst bleiben sie beim Anfahren und an Haltestellen an Kegeln und Schildermasten hängen
    const soft = Math.hypot(this.vx, this.vz) > SOFT_MIN_SPEED || this.aiControlled || this.spec.length > SOFT_ALWAYS_LENGTH ? this.softHits : undefined, had = this.softHits.size;
    for (const off of [this.spec.length * 0.3, 0, -this.spec.length * 0.3]) {
      const push = world.pushOutCircle(this.x + s * off, this.z + c * off, r, this.group.position.y, soft, this.ghostT > 0);
      if (!push) continue;
      this.x += push.x;
      this.z += push.z;
      const len = Math.hypot(push.x, push.z) || 1;
      const nx = push.x / len, nz = push.z / len;
      const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) {
        const fwdSpeed = this.vx * s + this.vz * c; // Fahrt vor dem Aufprall
        this.vx -= 1.25 * vn * nx;
        this.vz -= 1.25 * vn * nz;
        this.vx *= 0.92; this.vz *= 0.92;
        if (-vn >= this.lastImpact) this.hit = { x: -nx, z: -nz, px: this.x + s * off - nx * r, pz: this.z + c * off - nz * r };
        this.lastImpact = Math.max(this.lastImpact, -vn);
        // An der Wand entlanggleiten: Fahrzeug dreht bei schrägem Aufprall in Richtung der Wand, statt hängen zu bleiben
        if (Math.abs(fwdSpeed) > 1.5) {
          const dir = fwdSpeed > 0 ? 1 : -1;
          let tx = -nz, tz = nx;
          if (tx * s * dir + tz * c * dir < 0) { tx = -tx; tz = -tz; }
          let d = Math.atan2(tx, tz) - (dir > 0 ? this.heading : this.heading + Math.PI);
          d = Math.atan2(Math.sin(d), Math.cos(d));
          if (Math.abs(d) < 1.15) this.heading += d * 0.12;
        }
      }
    }
    for (let n = had; n < this.softHits.size; n++) { this.vx *= SOFT_DRAG; this.vz *= SOFT_DRAG; }
  }

  private baseRoll = 0; private springY = 0; private springV = 0;
  private prevFwd = 0; private accLP = 0; private dynPitch = 0; private dynRoll = 0;
  /** Mesh an Zustand anpassen. */
  sync(dt = 0) {
    const k = dt ? Math.min(1, dt * 15) : 1;
    if (this.spec.kind === 'boat') { // auf der Wasserfläche schaukeln, vorn hoch bei Fahrt, in Kurven zur Seite geneigt
      const f = this.forwardSpeed, r = Math.min(1, Math.abs(f) / this.spec.maxSpeed);
      this.group.rotation.order = 'YXZ';
      this.group.position.set(this.x, (bonnFlutAt(this.x, this.z) ?? SEA_LEVEL) + 0.15 + Math.sin(this.bobT * 1.7) * 0.06, this.z);
      this.group.rotation.y = this.heading;
      this.group.rotation.x += (-(0.16 * Math.sin(r * Math.PI * 0.75)) + Math.sin(this.bobT * 1.3) * 0.015 - this.group.rotation.x) * k;
      this.group.rotation.z += (-this.steer * r * 0.2 + Math.sin(this.bobT * 1.9) * 0.02 - this.group.rotation.z) * k;
      return;
    }
    let cy = this.group.position.y - this.lifted;
    if (buriedInRamp(this.x, this.z, cy)) cy = overpassHeight(this.x, this.z); // auf der Rampe erzeugt oder dorthin versetzt
    let gy = groundHeight(this.x, this.z, cy), pitch = 0, roll = 0;
    if (!isCityChunk(Math.floor(this.x / CHUNK_SIZE), Math.floor(this.z / CHUNK_SIZE)) || deckNear(this.x, this.z) || overpassHeight(this.x, this.z) >= 0 || railGround(this.x, this.z) > 0) {
      // Gelände: Neigung aus den Höhen unter Front/Heck und beiden Seiten
      const s = Math.sin(this.heading), c = Math.cos(this.heading), L = this.spec.length / 2, Wd = this.spec.width / 2;
      const hf = groundHeight(this.x + s * L, this.z + c * L, cy), hb = groundHeight(this.x - s * L, this.z - c * L, cy);
      const hr = groundHeight(this.x + c * Wd, this.z - s * Wd, cy), hl = groundHeight(this.x - c * Wd, this.z + s * Wd, cy);
      gy = (hf + hb + hr + hl) / 4;
      pitch = -Math.atan2(hf - hb, this.spec.length);
      roll = Math.atan2(hr - hl, this.spec.width);
    }
    // Flugphase: Wer eine Rampe am hohen Ende verlässt, fliegt ballistisch weiter; sync() ohne dt (Teleport) beendet den Flug.
    let y: number;
    const ramp = rampAt(this.x, this.z);
    if (dt && this.airborne) {
      this.vy -= AIR_GRAVITY * dt;
      y = cy + this.vy * dt;
      if (y <= gy) { // Landung
        y = gy;
        if (-this.vy > HARD_LANDING) { this.lastImpact = Math.max(this.lastImpact, -this.vy - HARD_LANDING); this.hit = null; this.landed = true; }
        this.springV = Math.max(-2.2, this.vy * 0.28); // federt ein
        this.airborne = false; this.vy = 0;
      } else { pitch = -Math.atan2(this.vy, Math.max(8, this.speed)) * 0.7; roll = 0; } // Nase folgt der Flugbahn
    } else if (dt && this.onRamp !== null && !ramp && cy - gy > 0.6 && this.forwardSpeed > 6) { // Absprung
      this.airborne = true; this.launchRamp = this.onRamp; this.vy = this.rampVy;
      y = cy + this.vy * dt;
      pitch = this.group.rotation.x; roll = 0;
    } else {
      if (!dt) { this.airborne = false; this.vy = 0; }
      y = THREE.MathUtils.lerp(cy, gy, k);
    }
    if (!this.airborne) {
      this.onRamp = ramp && this.forwardSpeed > 0 ? ramp.ramp.id : null;
      this.rampVy = ramp ? this.forwardSpeed * RAMP_H / RAMP_LEN : 0;
    }
    // Federung: Nase taucht beim Bremsen ein und hebt sich beim Beschleunigen, in Kurven neigt sich der Aufbau nach außen
    if (dt && !this.airborne && !this.lean && this.spec.kind !== 'bike') {
      const a = (this.forwardSpeed - this.prevFwd) / dt;
      if (Math.abs(a) < 40) this.accLP += (a - this.accLP) * Math.min(1, dt * 6);
      const tall = this.spec.kind === 'bus' || this.spec.style === 'truck' || this.spec.style === 'garbage' || this.spec.style === 'fire' ? 1.5 : 1;
      const tp = this.soft ? Math.max(-0.05, Math.min(0.065, -this.accLP * 0.0062 * tall)) : Math.max(-0.035, Math.min(0.045, -this.accLP * 0.004 * tall));
      const tr = this.soft ? Math.max(-0.12, Math.min(0.12, -this.latAcc * 0.0075 * tall)) : this.steer * Math.min(1, Math.abs(this.forwardSpeed) / 18) * 0.04 * tall;
      this.dynPitch += (tp - this.dynPitch) * Math.min(1, dt * 7); this.dynRoll += (tr - this.dynRoll) * Math.min(1, dt * 7);
      if (this.spec.kind === 'tank' || this.anchored || this.staged) { this.dynPitch = 0; this.dynRoll = 0; }
      pitch += this.dynPitch; roll += this.dynRoll;
    }
    if (this.springV || this.springY) { // Einfedern nach der Landung, schwingt gedämpft aus
      this.springV += (-160 * this.springY - 15 * this.springV) * dt; this.springY = Math.max(-0.16, this.springY + this.springV * dt);
      if (!dt || (Math.abs(this.springV) < 0.01 && Math.abs(this.springY) < 0.002)) { this.springV = 0; this.springY = 0; }
    }
    this.prevFwd = this.forwardSpeed;
    this.group.rotation.order = 'YXZ';
    if (this.bumpT > 0) this.bumpT -= dt;
    const lift = this.springY + this.tumbleY + this.downY + (this.bumpT > 0 ? Math.sin((this.bumpT / BUMP_TIME) * Math.PI) * BUMP_HEIGHT : 0);
    let wy = 0;
    if (this.wrecked) { // Wrack: hüpft beim Totalschaden, setzt schief auf und bleibt eingesunken stehen
      this.wreckT += dt;
      const w = wreckPose(this.wreckT, this.tag);
      wy = w.y; pitch += w.pitch; roll += w.roll;
    }
    if (this.tireHit.length) { this.updateTires(dt); if (!this.wrecked) { wy += this.tireSag.y; pitch += this.tireSag.pitch; roll += this.tireSag.roll; } }
    this.group.position.set(this.x, y + lift + wy, this.z);
    this.lifted = lift + wy; // ganz abziehen, sonst schaukelt sich der Versatz von Bild zu Bild auf
    this.group.rotation.y = this.heading;
    this.group.rotation.x += (pitch - this.group.rotation.x) * k;
    this.baseRoll += (roll - this.baseRoll) * k;
    this.group.rotation.z = this.baseRoll + this.tumble;
    const steerVis = this.steer * this.spec.steerMax;
    for (const p of this.frontPivots) p.rotation.y = steerVis;
    if (this.downed) this.lean!.rotation.z = this.downLean;
    else if (this.lean) { // Schräglage in Kurven, nur bei Fahrt
      const target = -this.steer * Math.min(1, this.speed / 12) * 0.45;
      this.lean.rotation.z += (target - this.lean.rotation.z) * (dt ? Math.min(1, dt * 8) : 1);
    }
    const spin = (this.forwardSpeed * dt) / WHEEL_R;
    for (const w of this.spinners) w.rotation.x += spin;
    this.eigen?.tritt(dt, this.forwardSpeed, steerVis, this.far);
  }
}

/** Zwei Fahrzeuge gegeneinander (je zwei Kreise) auseinanderschieben und Impuls austauschen. */
export function collideVehicles(a: Vehicle, b: Vehicle, ridden: Vehicle | null = null) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.spec.length + b.spec.length) / 2 + 1) return;
  if (Math.abs(a.group.position.y - b.group.position.y) > 2.5) return; // andere Ebene (Parkdeck)
  if (a.towedBy === b || b.towedBy === a || ((a.towedBy || a.anchored) && (b.towedBy || b.anchored))) return; // Wrack am Haken und sein Abschleppwagen
  const pts = (v: Vehicle) => {
    const s = Math.sin(v.heading), c = Math.cos(v.heading), o = v.spec.length * 0.25;
    const p = [[v.x + s * o, v.z + c * o], [v.x - s * o, v.z - c * o]];
    if (v.spec.length > 6) p.push([v.x, v.z], [v.x + s * o * 1.8, v.z + c * o * 1.8], [v.x - s * o * 1.8, v.z - c * o * 1.8]); // Bus: Mitte und Enden
    return p;
  };
  const ra = a.spec.width * 0.55, rb = b.spec.width * 0.55;
  // Zweirad gegen Wagen: liegende hält niemanden auf, ein kräftiger Stoß wirft stehende um (nie die des Spielers)
  const bike = a.spec.kind === 'bike' && b.spec.kind !== 'bike' ? a : b.spec.kind === 'bike' && a.spec.kind !== 'bike' ? b : null;
  if (a.downed || b.downed) {
    const car = a.downed ? b : a, lying = a.downed ? a : b;
    if (!car.downed && car.speed > 1 && Math.hypot(car.x - lying.x, car.z - lying.z) < car.spec.length / 2) car.bump();
    return;
  }
  if (bike && bike !== ridden && !bike.towedBy && !bike.anchored) {
    const car = bike === a ? b : a, gap = Math.min(...pts(car).map(([x, z]) => Math.hypot(x - bike.x, z - bike.z)));
    const d = Math.hypot(bike.x - car.x, bike.z - car.z) || 1;
    const closing = ((car.vx - bike.vx) * (bike.x - car.x) + (car.vz - bike.vz) * (bike.z - car.z)) / d;
    if (closing > KNOCK_SPEED && gap < car.spec.width * 0.55 + bike.spec.width * 0.55 + bike.spec.length * 0.25) {
      bike.knockDown(car.vx, car.vz);
      car.vx *= 1 - KNOCK_DRAG; car.vz *= 1 - KNOCK_DRAG;
      return;
    }
  }
  for (const [ax, az] of pts(a)) {
    for (const [bx, bz] of pts(b)) {
      const dx = bx - ax, dz = bz - az;
      const dist = Math.hypot(dx, dz);
      const min = ra + rb;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist, nz = dz / dist;
      // Panzer sind schwer: sie schieben Autos weg und werden selbst kaum gebremst (Anteile nach Masse)
      // Wrack am Haken: wird von der Abschlepp-Animation geführt und gilt hier als unverrückbar
      const mass = (v: Vehicle) => v.towedBy || v.anchored ? 1e6 : v.spec.kind === 'tank' ? 8 : v.spec.kind === 'bike' ? 0.35 : 1;
      const ma = mass(a), mb = mass(b), ka = 2 * mb / (ma + mb), kb = 2 * ma / (ma + mb);
      const push = (min - dist) / 2;
      a.x -= nx * push * ka; a.z -= nz * push * ka;
      b.x += nx * push * kb; b.z += nz * push * kb;
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel < 0) {
        const j = -rel * 0.9;
        a.vx -= j * nx * ka; a.vz -= j * nz * ka;
        b.vx += j * nx * kb; b.vz += j * nz * kb;
        if (-rel >= a.lastImpact) a.hit = { x: nx, z: nz, px: ax + nx * ra, pz: az + nz * ra };
        if (-rel >= b.lastImpact) b.hit = { x: -nx, z: -nz, px: bx - nx * rb, pz: bz - nz * rb };
        a.lastImpact = Math.max(a.lastImpact, -rel);
        b.lastImpact = Math.max(b.lastImpact, -rel);
      }
    }
  }
}
