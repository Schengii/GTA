import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { patchGloss } from '../render/materials';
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
/** Ab diesem Tempo (m/s) fährt ein Wagen durch Leitkegel und Schildermasten hindurch; jedes umgeworfene Teil kostet `SOFT_DRAG` des Tempos. */
export const SOFT_MIN_SPEED = 2, SOFT_DRAG = 0.94;
import type { ChunkManager } from '../world/chunkManager';
import type { Collider } from '../world/city';
import { carGeometries, carShape, profiledCar, wheelGeometry } from './carBody';
import { tankGeometries, useVertexPaint } from './tankModel';
import { militaryGeometry } from './militaryModel';
import { riderMeshes } from './riderModel';
import { BUMP_HEIGHT, BUMP_TIME, KNOCK_DRAG, KNOCK_SPEED, makeDowned, stepDowned, type Downed } from './bikeFall';
import { busGeometries, busShape, roundedBoxGeo, tankGeo, truckDeflector, vanGeometries, vanShape } from './heavyBody';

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
  /** Panzer mit Blaulicht (Polizei und Armee). */
  beacon?: boolean;
  /** Eigenes Modell statt der Pkw-Karosserie (militaryModel.ts). */
  model?: 'jeep' | 'apc';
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
  style?: 'pickup' | 'ambulance' | 'police' | 'garbage' | 'wagon' | 'muscle' | 'cabrio' | 'limo' | 'truck' | 'fire' | 'camper' | 'armored' | 'hearse' | 'flatbed';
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
  bus: { name: 'Linienbus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 10, width: 2.6, color: 0xc8312b, bodyH: 1.9, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.55, fixedColor: true },
  coach: { name: 'Reisebus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 11, width: 2.6, color: 0x1f4e8c, bodyH: 2.2, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.55, fixedColor: true },
  shuttle: { name: 'Shuttlebus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 7.5, width: 2.4, color: 0xe8e8e4, bodyH: 1.8, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.65, fixedColor: true },
} satisfies Record<string, VehicleSpec>;

/** Fahrbahnzustand: grip 1 = trocken, kleiner = nass (Regen). Wird von main.ts gesetzt. */
export const roadConditions = { grip: 1 };

/** `gears`: Spielersteuerung mit Getriebe und Drehmomentkurve (`drivetrain.ts`); der KI-Verkehr fährt ohne. */
export interface DriveInput { throttle: number; steer: number; handbrake: boolean; gears?: boolean }

const WHEEL_R = 0.35;
/** Unter diesem Tempo (m/s längs) wirkt die Handbremse ohne Drift: volle Seitenhaftung. */
export const HANDBRAKE_DRIFT_MIN = 3;
const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x151515 });
const paxMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const crewMats = new Map<number, THREE.MeshLambertMaterial>();
/** Besatzung, Zierstreifen: je Farbe ein geteiltes, nie verändertes Material (wird wie die übrigen geteilten Materialien zusammengefasst). */
const crewMat = (c: number) => { let m = crewMats.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); crewMats.set(c, m); SHARED_MATS.add(m); SHARED_NAMES.set(m, 'crew' + c.toString(16)); } return m; };
const glassMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x1a2430, specular: 0x8a9aaa, shininess: 120 }), 0.12, 'glass');
/** Taxi: durchsichtige Scheiben, damit man den Fahrgast auf dem Rücksitz sieht (nicht in SHARED_MATS: wird nicht verschmolzen). */
const taxiGlassMat = new THREE.MeshLambertMaterial({ color: 0x2a3a4a, transparent: true, opacity: 0.4, depthWrite: false });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xd01818 });
/** Bremslicht: heller und etwas größer als das Schlusslicht, nur beim Bremsen sichtbar (je Fahrzeug ein Paar Quader). */
const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
const LIGHT_BASE = [[headMat, new THREE.Color(0xfff3c0)], [tailMat, new THREE.Color(0xd01818)], [brakeMat, new THREE.Color(0xff3a2a)]] as const;
/**
 * Fahrzeuglichter nachts über 1 heben (HDR): mit den Lichteffekten leuchten Scheinwerfer, Schluss- und Bremslichter dann sichtbar.
 * Tagsüber bleiben die Farben wie gebaut. Einmal je Bild aus main.ts (`applyAtmosphere`).
 */
export function vehicleLightGlow(night: number) {
  const k = [1 + 1.6 * night, 1 + 1.4 * night, 1 + 2 * night];
  LIGHT_BASE.forEach(([m, c], i) => m.color.copy(c).multiplyScalar(k[i]));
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
const blinkMat = new THREE.MeshBasicMaterial({ color: 0xffa800 });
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
function wheelWithHub(side: number, hub: boolean) {
  const key = `${side}|${hub}`;
  let g = wheelGeoCache.get(key);
  if (!g) {
    g = wheelGeometry(side, hub, paintedClone);
    wheelGeoCache.set(key, g);
  }
  return g;
}

/** Materialien, die alle Fahrzeuge gemeinsam nutzen (und die nie einzeln verändert werden): ihre Teile lassen sich zusammenfassen. */
const SHARED_MATS = new Set<THREE.Material>([wheelMat, glassMat, headMat, tailMat, trimMat, plateMat, signMat, hubMat, armorMat, whiteBoxMat, blackMat, displayMat]);
const mergedCache = new Map<string, THREE.BufferGeometry>();
const SHARED_NAMES = new Map<THREE.Material, string>([[wheelMat, 'wheel'], [glassMat, 'glass'], [headMat, 'head'], [tailMat, 'tail'], [trimMat, 'trim'], [plateMat, 'plate'], [signMat, 'sign'], [hubMat, 'hub'], [armorMat, 'armor'], [whiteBoxMat, 'white'], [blackMat, 'black'], [displayMat, 'display']]);

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const m = new THREE.Mesh(bodyGeo, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/** Schaden an der Karosserie aus Aufprallgeschwindigkeit (m/s); kleine Rempler sind harmlos. */
export function impactDamage(impact: number) {
  return impact <= 6 ? 0 : Math.min(45, (impact - 6) * 1.7);
}

const bows = new Map<string, THREE.BufferGeometry>();
/** Bootsbug: Grundriss als Spitzbogen, 0,46 m hoch, beginnt bei z = 0 mit Breite W (geteilt, nie freigeben). */
function bowGeo(W: number, L: number) {
  const key = `${W}|${L}`;
  let g = bows.get(key);
  if (!g) {
    const w = W / 2, len = L * 0.38;
    const shape = new THREE.Shape(); // Shape-y zeigt nach der Drehung nach -z
    shape.moveTo(-w, 0); shape.quadraticCurveTo(-w * 0.9, -len * 0.7, 0, -len); shape.quadraticCurveTo(w * 0.9, -len * 0.7, w, 0); shape.closePath();
    g = new THREE.ExtrudeGeometry(shape, { depth: 0.46, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2);
    bows.set(key, g);
  }
  return g;
}

export class Vehicle {
  hp = 100;
  /** Sekunden, die die Reifen noch platt sind (Nagelband): langsamer, zieht zur Seite, weniger Halt. */
  flat = 0;
  /** Aktuelle Lackfarbe (pro Fahrzeug, die Spezifikation bleibt unverändert). */
  paint: number;
  wrecked = false;
  /** Umgeworfenes Zweirad (siehe bikeFall.ts); `knocked` meldet den Sturz einmal an das Spiel (Fahrer fliegt ab). */
  downed: Downed | null = null;
  knocked = false;
  private rider: THREE.Object3D[] = [];
  private bumpT = 0;
  private lifted = 0;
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
  /** Tuning (nur für eigene Fahrzeuge mit eigener Spezifikation, siehe setTune). */
  tune: Tune = emptyTune();
  /** Getriebe, sobald der Spieler fährt (`DriveInput.gears`). */
  gearbox: Drivetrain | null = null;
  private baseStats: { maxSpeed: number; accel: number; grip: number; brake: number; tough: number };
  /** Polizei-Lichtbalken: Materialien des roten und blauen Lichts (zum Blinken), sonst null. */
  beacon: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial; x: number; y: number; z: number } | null = null;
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
  /** Darf entfernt werden, wenn weit weg und ohne Fahrer. */
  disposable = false;
  /** Hängt am Abschleppwagen: wird von dessen Animation geführt, Zusammenstöße schieben nur die anderen (und nie den Abschleppwagen). */
  towedBy: Vehicle | null = null;
  /** Steht im Einsatz fest (Rettungswagen bei der Behandlung, Streife an der Absperrung, Abschleppwagen beim Einhängen): Zusammenstöße schieben nur die anderen. */
  anchored = false;
  /** Wird beim Aus- oder Einrücken an der Wache geführt (`traffic/stationRuns.ts`): keine Physik, keine Fahr-KI. */
  staged = false;
  /** Einsatzfahrer (Rettung, Feuerwehr, Abschleppdienst, Streife am Unfallort): fährt vorsichtig, drängt Passanten nur zur Seite statt sie anzufahren. */
  careful = false;
  private frontPivots: THREE.Group[] = [];
  /** Blinker links und rechts (entstehen erst beim ersten Blinken). */
  private blinkers: THREE.Mesh[] | null = null;
  /** Flügel der Bustüren (rechts): Mesh, Grundlage z, Schieberichtung; Türstellung 0..1. */
  private busWings: { mesh: THREE.Mesh; z: number; dir: number; x: number }[] = [];
  private busDoorK = 0;
  /** Fahrertür (nur Pkw-Karosserien): Gelenk an der vorderen Kante, sonst null. */
  private doorPivot: THREE.Group | null = null;
  /** Taxi: Kabine und Dach lassen sich durchsichtig schalten (Fahrgast an Bord). */
  private paxView = false;
  private taxiView: { cab: THREE.MeshLambertMaterial; roofBody: THREE.Mesh; roofGlass: THREE.Mesh } | null = null;
  /** Boote: Zeit für das Schaukeln auf den Wellen. */
  private bobT = 0;
  private spinners: THREE.Mesh[] = [];
  /** Fernstufe: ohne Räder gezeichnet (spart je Wagen vier Draw-Calls; aus der Ferne unter der Karosserie kaum zu sehen). */
  private far = false;
  /** Scheinwerfer- und Rücklichtflächen (geteilte Lichtmaterialien); tagsüber in der Ferne nicht gezeichnet (Draw-Calls). */
  private lamps: THREE.Mesh[] | null = null;
  private lampsOff = false;
  setFar(far: boolean, daylight = false) {
    const off = far && daylight;
    if (off !== this.lampsOff) {
      this.lampsOff = off;
      this.lamps ??= (() => { const l: THREE.Mesh[] = []; this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material === headMat || m.material === tailMat)) l.push(m); }); return l; })();
      for (const m of this.lamps) m.visible = !off;
    }
    if (far === this.far) return;
    this.far = far;
    for (const w of this.spinners) w.visible = !far;
  }
  get isFar() { return this.far; }
  /** Panzer: drehbarer Turm mit Rohr (zeigt zum Ziel), sonst null. */
  turret: THREE.Group | null = null;
  /** Panzer: Bezugspunkt an der Rohrmündung (im Turm), sonst null. */
  muzzle: THREE.Object3D | null = null;
  /** Motorrad: Gruppe, die sich in Kurven in die Schräglage legt. */
  private lean: THREE.Group | null = null;

  constructor(readonly spec: VehicleSpec, x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.paint = spec.color;
    this.baseStats = { maxSpeed: spec.maxSpeed, accel: spec.accel, grip: spec.grip, brake: spec.brake, tough: spec.tough ?? 1 };
    const bodyMat = this.bodyMat = patchGloss(new THREE.MeshPhongMaterial({ color: spec.color, specular: 0x5a5a5a, shininess: 70 }), 0.04, 'paint'); // Klarlack spiegelt Himmel und Sonne
    if (spec.kind === 'bike') this.buildBike(spec, bodyMat);
    else if (spec.kind === 'bus') this.buildBus(spec, bodyMat);
    else if (spec.kind === 'tank') this.buildTank(spec, bodyMat);
    else if (spec.kind === 'boat') this.buildBoat(spec, bodyMat);
    else if (spec.model) this.buildMilitary(spec, bodyMat);
    else this.buildCar(spec, bodyMat);
    if (spec.kind !== 'bike') this.mergeStatic(spec, bodyMat);
    this.sync();
  }

  /** Fahrertür öffnen (0 = zu, 1 = ganz offen, schwingt nach außen). Fahrzeuge ohne Tür ignorieren das. */
  /** Taxi: durchsichtige Scheiben und Glasdach, solange ein Fahrgast an Bord ist; sonst normale Blechkabine. */
  setPassengerView(on: boolean) {
    const t = this.taxiView;
    if (!t || this.paxView === on) return;
    this.paxView = on;
    t.cab.transparent = on; t.cab.opacity = on ? 0.4 : 1; t.cab.depthWrite = !on; t.cab.needsUpdate = true;
    t.roofBody.visible = !on; t.roofGlass.visible = on;
  }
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
      this.blinkers = [1, -1].map((sx) => { // links = +x, rechts = -x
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
    for (const w of this.busWings) w.mesh.position.set(w.x - 0.07 * Math.min(1, k * 3), w.mesh.position.y, w.z + w.dir * 0.5 * k * this.busWingW);
  }
  private busWingW = 0;

  setDoor(k: number) {
    const p = this.doorPivot;
    if (!p) return;
    p.rotation.y = -Math.max(0, Math.min(1, k)) * 1.05;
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
  get hasDoor() { return !!this.doorPivot; }
  /** Längsposition der Fahrertür (Mitte, in Fahrtrichtung vom Fahrzeugmittelpunkt): Lieferwagen und Lkw haben sie weit vorn, Pkw nahe der Mitte. 0 ohne Tür. */
  get doorZ() { const p = this.doorPivot; return p ? p.position.z + (p.children[0]?.position.z ?? 0) : 0; }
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
      const flatColor = m !== bodyMat && m instanceof THREE.MeshLambertMaterial && !m.vertexColors && !m.transparent && !m.map;
      const key = `${flatColor ? 'flat' : m === bodyMat ? 'body' : mi}|${c.castShadow}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { mat: m, cast: c.castShadow, meshes: [] });
      b.meshes.push(c);
    }
    const specKey = JSON.stringify({ ...spec, color: 0 });
    for (const [key, b] of buckets) {
      if (b.meshes.length < 2) continue;
      const flatColor = key.startsWith('flat');
      const colors = () => b.meshes.map((m) => (m.material as THREE.MeshLambertMaterial).color.getHexString()).join();
      const cacheKey = `${specKey}|${key}|${flatColor ? colors() : b.mat === bodyMat ? 'body' : SHARED_NAMES.get(b.mat)}`;
      let geo = mergedCache.get(cacheKey);
      if (!geo) {
        const flat = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k); return n; };
        geo = mergeGeometries(b.meshes.map((m) => {
          m.updateMatrix();
          const g = flat(m.geometry).applyMatrix4(m.matrix);
          if (!flatColor) return g;
          g.deleteAttribute('uv'); // ohne Textur; manche Teile haben gar keine, dann ließen sie sich nicht zusammenfassen
          const { r, g: green, b: blue } = (m.material as THREE.MeshLambertMaterial).color, col = new Float32Array(g.attributes.position.count * 3);
          for (let i = 0; i < col.length; i += 3) col.set([r, green, blue], i);
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          return g;
        }))!;
        mergedCache.set(cacheKey, geo);
      }
      for (const m of b.meshes) this.group.remove(m);
      const merged = new THREE.Mesh(geo, flatColor ? wheelHubMat : b.mat);
      merged.castShadow = b.cast;
      this.group.add(merged);
    }
  }

  /** Festes Zierteil mit geteiltem Material, das `mergeStatic` je Material zu einem Mesh zusammenfasst. */
  private addTrim(m: THREE.Mesh) {
    m.userData.merge = true;
    this.group.add(m);
  }

  private addWheel(parent: THREE.Object3D, x: number, y: number, z: number, scale: number, steered: boolean, thin = 1) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const wheel = new THREE.Mesh(wheelWithHub(Math.sign(x) || 1, thin === 1), wheelHubMat);
    wheel.scale.set(thin, scale, scale);
    wheel.castShadow = false; // unter der Karosserie kaum sichtbar, spart den Schattendurchgang
    pivot.add(wheel);
    parent.add(pivot);
    this.spinners.push(wheel);
    if (steered) this.frontPivots.push(pivot);
  }

  private buildBike(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const lean = this.lean = new THREE.Group();
    this.group.add(lean);
    const L = spec.length;
    const helmet = new THREE.MeshLambertMaterial({ color: 0xe8e8e8 });
    const scooter = spec.name === 'Roller';
    if (scooter) { // Roller: Trittbrett, Beinschild, Sitzbank, Heckverkleidung und Topcase
      lean.add(box(0.36, 0.07, 0.75, bodyMat, 0, 0.3, 0.12)); // Trittbrett
      lean.add(box(0.38, 0.62, 0.1, bodyMat, 0, 0.66, L * 0.3)); // Beinschild
      lean.add(box(0.3, 0.12, 0.62, trimMat, 0, 0.8, -0.4)); // Sitz
      lean.add(box(0.34, 0.4, 0.55, bodyMat, 0, 0.55, -0.55)); // Heckverkleidung über dem Motor
      lean.add(box(0.36, 0.3, 0.36, bodyMat, 0, 1.02, -0.85)); // Topcase
      lean.add(box(0.1, 0.4, 0.1, trimMat, 0, 0.7, L * 0.38, false));
      lean.add(box(0.62, 0.07, 0.07, trimMat, 0, 1.08, L * 0.32, false)); // Lenker
      lean.add(box(0.3, 0.1, 0.12, bodyMat, 0, 1.0, L * 0.34)); // Lenkerverkleidung
      lean.add(box(0.22, 0.16, 0.08, headMat, 0, 0.92, L * 0.42, false));
      lean.add(box(0.2, 0.06, 0.05, tailMat, 0, 0.62, -L * 0.5, false));
      lean.add(box(0.12, 0.05, 0.42, bodyMat, 0, 0.66, L * 0.38, false)); // Vorderradschutz
      lean.add(box(0.06, 0.07, 0.4, chromeMat, 0.16, 0.34, -0.5, false)); // Auspuff
    } else {
      lean.add(box(0.22, 0.28, L * 0.55, trimMat, 0, 0.55, 0));
      lean.add(box(0.34, 0.26, 0.6, bodyMat, 0, 0.82, 0.25)); // Tank
      lean.add(box(0.3, 0.12, 0.7, trimMat, 0, 0.82, -0.4)); // Sitz
      lean.add(box(0.3, 0.1, 0.5, bodyMat, 0, 0.7, -0.95)); // Heck
      lean.add(box(0.1, 0.4, 0.1, trimMat, 0, 0.7, L * 0.38, false)); // Gabel (statisch, Rad lenkt)
      lean.add(box(0.7, 0.07, 0.07, trimMat, 0, 1.06, L * 0.3, false)); // Lenker
      lean.add(box(0.2, 0.16, 0.08, headMat, 0, 0.92, L * 0.47, false));
      lean.add(box(0.2, 0.1, 0.05, tailMat, 0, 0.82, -L * 0.5, false));
      lean.add(box(0.28, 0.28, 0.42, blackMat, 0, 0.5, 0.05, false)); // Motorblock
      lean.add(box(0.07, 0.08, 0.9, chromeMat, 0.18, 0.38, -0.5, false)); // Auspuff
      lean.add(box(0.1, 0.1, 0.3, chromeMat, 0.18, 0.4, -1.0, false)); // Endtopf
      lean.add(box(0.14, 0.05, 0.5, bodyMat, 0, 0.62, L * 0.38, false)); // Vorderradschutz
      lean.add(box(0.36, 0.24, 0.22, bodyMat, 0, 0.98, L * 0.4, false)); // Frontverkleidung
      lean.add(box(0.3, 0.2, 0.03, glassMat, 0, 1.16, L * 0.36, false)); // Windschild
      lean.add(box(0.3, 0.03, 0.05, trimMat, 0, 0.42, -0.2, false)); // Fußrasten
    }
    for (const sx of [-1, 1]) { // Spiegel an den Lenkerenden
      lean.add(box(0.02, 0.14, 0.02, trimMat, sx * 0.32, 1.14, L * 0.3, false));
      lean.add(box(0.1, 0.06, 0.02, blackMat, sx * 0.32, 1.22, L * 0.3, false));
    }
    for (const m of riderMeshes(helmet, glassMat)) { lean.add(m); this.rider.push(m); }
    this.addWheel(lean, 0, WHEEL_R, L * 0.38, 1, true, 0.55);
    this.addWheel(lean, 0, WHEEL_R, -L * 0.38, 1, false, 0.7);
  }

  /** Besatzung hinter der Seitenscheibe: Schultern und Kopf als flache Silhouette an der Außenfläche (Einsatzfahrzeuge). */
  private addCrew(sides: number[], x: number, y: number, z: number, shirt: number, skin = 0xd9a47c) {
    for (const sx of sides) {
      this.group.add(box(0.04, 0.3, 0.5, crewMat(shirt), sx * x, y, z, false));
      this.group.add(box(0.04, 0.24, 0.26, crewMat(skin), sx * x, y + 0.27, z, false));
    }
  }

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

  /** Niederflur-Linienbus: gerundete Karosserie, Fensterband mit Holmen, Glastüren rechts, Klimaanlage, Rammhörner. */
  private buildBus(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec;
    const sh = busShape(spec), geos = busGeometries(spec), { top, bot, winLo, winHi } = sh;
    const fz = L / 2, rz = -L / 2, sideX = W / 2 + 0.02;
    this.part(geos.body, bodyMat);
    this.part(geos.glass, glassMat, false);
    // Fensterholme an beiden Seiten (nicht über den Türen)
    for (const sx of [-1, 1]) for (let z = rz + 1.2; z < fz - 1.5; z += 1.3) {
      if (sx < 0 && sh.doors.some((d) => Math.abs(z - d.z) < d.w / 2 + 0.1)) continue;
      this.group.add(box(0.03, winHi - winLo, 0.11, blackMat, sx * sideX, (winLo + winHi) / 2, z, false));
    }
    // Zierstreifen unter den Fenstern, Rammschutzleiste
    for (const sx of [-1, 1]) {
      // auf der Türseite zwischen den Türen unterbrochen
      const cuts = sx < 0 ? [...sh.doors].sort((a, b) => a.z - b.z).flatMap((d) => [d.z - d.w / 2 - 0.05, d.z + d.w / 2 + 0.05]) : [];
      const edges = [rz + 0.35, ...cuts, fz - 0.6];
      for (let k = 0; k + 1 < edges.length; k += 2) {
        const z0 = edges[k], z1 = edges[k + 1];
        if (z1 - z0 < 0.2) continue;
        this.group.add(box(0.03, 0.12, z1 - z0, whiteBoxMat, sx * (W / 2 + 0.005), winLo - 0.14, (z0 + z1) / 2, false));
        this.group.add(box(0.04, 0.1, z1 - z0, trimMat, sx * (W / 2 + 0.01), bot + 0.32, (z0 + z1) / 2, false));
      }
    }
    // Doppeltüren rechts (-x): Glasflügel mit schwarzem Rahmen und Mittelfuge
    for (const d of sh.doors) {
      const h = winHi - bot - 0.1, y = bot + 0.06 + h / 2;
      this.busWingW = d.w;
      for (const dir of [-1, 1]) { // zwei Flügel, die beim Öffnen zur Seite gleiten (eigene Geometrie: bleibt aus dem Zusammenfassen heraus)
        const wing = ownGeometry(new THREE.Mesh(bodyGeo.clone(), glassMat));
        wing.scale.set(0.03, h, d.w / 2 - 0.02);
        wing.position.set(-sideX - 0.005, y, d.z + dir * (d.w / 4));
        this.group.add(wing);
        this.busWings.push({ mesh: wing, z: d.z + dir * (d.w / 4), dir, x: -sideX - 0.005 });
      }
      for (const dz of [-d.w / 2, 0, d.w / 2]) this.group.add(box(0.05, h, dz === 0 ? 0.05 : 0.08, blackMat, -sideX - 0.01, y, d.z + dz, false));
      this.group.add(box(0.05, 0.08, d.w, blackMat, -sideX - 0.01, bot + 0.06 + h, d.z, false));
      this.group.add(box(0.05, 0.08, d.w, blackMat, -sideX - 0.01, bot + 0.1, d.z, false));
    }
    // Fahrgäste hinter dem Fensterband: Kopf und Schultern als Silhouetten (zufällig besetzte Sitzplätze)
    const skin = [0xd9a47c, 0xb97a56, 0xf0c8a0, 0x8a5a3a];
    const cloth = [0x2d3a4a, 0x6a2f2f, 0x3d5a3a, 0x555555, 0xcfa32a];
    const pax: THREE.BufferGeometry[] = [];
    const paxBox = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) => { // Vertexfarben: alle Fahrgäste ein einziges Mesh
      const g = bodyGeo.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d)));
      const c = new THREE.Color(color), n = g.getAttribute('position').count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      pax.push(g);
    };
    for (const sx of [-1, 1]) for (let z = -L * 0.38; z <= L * 0.3; z += 1.05) {
      if (Math.random() < 0.55) continue;
      const px = sx * (W / 2 + 0.025), by = winLo + 0.2;
      paxBox(0.04, 0.34, 0.5, cloth[Math.floor(Math.random() * cloth.length)], px, by, z);
      paxBox(0.04, 0.26, 0.26, skin[Math.floor(Math.random() * skin.length)], px, by + 0.3, z);
    }
    if (pax.length) { const pm = ownGeometry(new THREE.Mesh(mergeGeometries(pax)!, paxMat)); this.group.add(pm); pax.forEach((g) => g.dispose()); }
    // Front: schwarzes Band mit Zielanzeige, Scheinwerfer, Stoßfänger, Kennzeichen, Rammhörner mit Spiegeln
    this.group.add(box(W * 0.9, 0.3, 0.05, blackMat, 0, top - 0.3, fz - 0.03, false));
    this.group.add(box(W * 0.62, 0.17, 0.05, displayMat, 0, top - 0.3, fz - 0.005, false));
    this.group.add(box(W * 1.0, 0.26, 0.12, trimMat, 0, bot + 0.13, fz + 0.02, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, bot + 0.36, fz + 0.03, false));
    for (const sx of [-1, 1]) {
      this.group.add(box(0.36, 0.14, 0.05, headMat, sx * W * 0.34, bot + 0.45, fz + 0.01, false));
      this.group.add(box(0.12, 0.08, 0.05, displayMat, sx * W * 0.45, bot + 0.45, fz + 0.01, false)); // Blinker
      this.group.add(box(0.06, 0.06, 0.55, trimMat, sx * (W / 2 - 0.08), top - 0.12, fz + 0.2, false));
      this.group.add(box(0.06, 0.4, 0.06, trimMat, sx * (W / 2 - 0.08), top - 0.32, fz + 0.45, false));
      this.group.add(box(0.14, 0.36, 0.06, blackMat, sx * (W / 2 - 0.08), top - 0.62, fz + 0.45, false));
    }
    // Heck: Scheibe, Motorgitter, senkrechte Leuchten, Stoßfänger, Bremslichter
    this.group.add(box(W * 0.78, winHi - winLo - 0.1, 0.04, glassMat, 0, (winLo + winHi) / 2, rz - 0.01, false));
    for (let k = 0; k < 4; k++) this.group.add(box(W * 0.6, 0.05, 0.04, trimMat, 0, bot + 0.5 + k * 0.14, rz - 0.01, false));
    this.group.add(box(W * 1.0, 0.26, 0.12, trimMat, 0, bot + 0.13, rz - 0.02, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, bot + 0.36, rz - 0.03, false));
    const brake: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      this.group.add(box(0.2, 0.55, 0.05, tailMat, sx * (W / 2 - 0.16), bot + 0.75, rz - 0.01, false));
      brake.push(new THREE.BoxGeometry(0.24, 0.24, 0.06).translate(sx * (W / 2 - 0.16), bot + 0.6, rz - 0.03));
    }
    this.addBrakeLights(brake);
    // Dach: Klimaanlage und Lüftungsklappe
    this.group.add(box(W * 0.62, 0.26, 2.6, whiteBoxMat, 0, top + 0.13, -L * 0.08));
    this.group.add(box(W * 0.5, 0.06, 0.8, trimMat, 0, top + 0.03, L * 0.25, false));
    // Radkästen innen dunkel, Unterboden
    for (const az of sh.axles) this.group.add(box(W * 0.76, 0.5, 1.1, blackMat, 0, 0.62, az, false));
    this.group.add(box(W * 0.9, 0.06, L * 0.9, blackMat, 0, 0.3, 0, false));
    for (const sx of [-1, 1]) for (const [i, az] of sh.axles.entries()) this.addWheel(this.group, sx * (W / 2 - 0.14), sh.wheelY, az, 1.28, i === 0);
  }

  /**
   * Frontlenker (LKW, Feuerwehr, Müllwagen): gemeinsames Fahrerhaus mit Grill, Spiegeln, Fahrertür, Rädern und Bremslichtern;
   * dahinter je Bauart Kofferaufbau, Feuerwehr-Geräteaufbau mit Drehleiter oder Pressaufbau.
   */
  private buildCabOver(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec, st = spec.style;
    const cabL = st === 'fire' ? 2.9 : 2.1, cabT = st === 'garbage' ? 2.8 : 3.0;
    const cabF = L / 2 - 0.05, cabZ = cabF - cabL / 2, cabB = 0.75, cabR = cabF - cabL;
    const axles = [cabF - 1.15, ...(st === 'truck' ? [-L * 0.245, -L * 0.37] : [-L * 0.22, -L * 0.36])], wy = 0.46;
    const dl = 1.15, doorZ = cabF - 0.2 - dl / 2;
    const backY = st === 'truck' ? 0.85 : 1.0; // Höhe der Heckleuchten
    // Fahrgestell, Fahrerhaus
    this.group.add(box(W * 0.62, 0.3, L * 0.92, trimMat, 0, 0.78, -0.1));
    this.part(roundedBoxGeo(W, cabT - cabB, cabL), bodyMat).position.set(0, (cabB + cabT) / 2, cabZ);
    // Frontscheibe (oben leicht nach hinten geneigt), Seitenfenster rechts, Kühlergrill mit Chromleisten, Scheinwerfer, Stoßfänger
    const ws = box(W * 0.86, 0.95, 0.06, glassMat, 0, cabT - 0.68, cabF + 0.01, false);
    ws.rotation.x = -0.08;
    this.group.add(ws);
    this.group.add(box(0.04, 0.72, dl * 0.85, glassMat, -(W / 2 + 0.005), cabT - 0.7, doorZ, false));
    this.group.add(box(W * 0.72, 0.6, 0.05, blackMat, 0, cabB + 0.62, cabF + 0.01, false));
    for (let k = 0; k < 3; k++) this.group.add(box(W * 0.7, 0.05, 0.04, chromeMat, 0, cabB + 0.42 + k * 0.2, cabF + 0.04, false));
    this.group.add(box(W * 1.02, 0.32, 0.26, trimMat, 0, cabB, cabF + 0.06, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, cabB + 0.02, cabF + 0.2, false));
    for (const sx of [-1, 1]) {
      this.group.add(box(0.4, 0.16, 0.05, headMat, sx * W * 0.36, cabB + 0.3, cabF + 0.02, false));
      this.group.add(box(0.12, 0.1, 0.05, displayMat, sx * (W / 2 - 0.08), cabB + 0.3, cabF + 0.02, false));
      // Spiegel am Ausleger, Trittstufe, Kotflügel über dem Vorderrad, Schmutzfänger hinten
      this.group.add(box(0.35, 0.05, 0.05, trimMat, sx * (W / 2 + 0.15), cabT - 0.5, cabF - 0.15, false));
      this.group.add(box(0.08, 0.5, 0.2, blackMat, sx * (W / 2 + 0.3), cabT - 0.75, cabF - 0.15, false));
      this.group.add(box(0.3, 0.06, 0.5, trimMat, sx * (W / 2 - 0.12), 0.62, doorZ, false));
      this.group.add(box(0.36, 0.08, 1.15, blackMat, sx * (W / 2 - 0.16), wy + 0.55, axles[0], false));
      this.group.add(box(0.4, 0.5, 0.03, blackMat, sx * (W / 2 - 0.2), 0.45, axles[axles.length - 1] - 0.6, false));
    }
    for (let k = -2; k <= 2; k++) this.group.add(box(0.1, 0.07, 0.08, displayMat, k * 0.28, cabT + 0.04, cabF - 0.2, false)); // orange Positionsleuchten auf dem Dach
    for (let k = 0; k < 8; k++) this.group.add(box(W * 0.9 / 8, 0.1, 0.02, k % 2 ? plateMat : tailMat, -W * 0.45 + (k + 0.5) * W * 0.9 / 8, 0.55, -L / 2 - 0.14, false)); // rot-weiße Warnstreifen am Heck
    // Heck: Unterfahrschutz, Kennzeichen, Leuchten, Bremslichter
    this.group.add(box(W * 0.9, 0.12, 0.1, trimMat, 0, 0.55, -L / 2 - 0.08, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, backY - 0.05, -L / 2 - 0.04, false));
    const brake: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      this.group.add(box(0.36, 0.14, 0.05, tailMat, sx * W * 0.36, backY, -L / 2 - 0.03, false));
      brake.push(new THREE.BoxGeometry(0.44, 0.2, 0.06).translate(sx * W * 0.36, backY, -L / 2 - 0.05));
    }
    this.addBrakeLights(brake);
    { // Fahrertür links (+x) mit Fenster, drehbar an der Vorderkante
      const pivot = new THREE.Group();
      pivot.position.set(W / 2 + 0.03, 0, cabF - 0.2);
      pivot.add(box(0.06, 1.3, dl, bodyMat, 0, cabB + 0.95, -dl / 2, false));
      pivot.add(box(0.06, 0.72, dl * 0.85, glassMat, 0.005, cabT - 0.7, -dl / 2, false));
      this.group.add(pivot);
      this.doorPivot = pivot;
      this.addDoorHole(W / 2 + 0.02, cabB + 0.95, cabF - 0.2 - dl / 2, 1.3, dl);
    }
    for (const sx of [-1, 1]) for (const [i, az] of axles.entries()) this.addWheel(this.group, sx * (W / 2 - 0.16), wy, az, 1.3, i === 0);

    const bodyF = cabR - (st === 'fire' ? 0.1 : 0.25), bodyR = -L / 2;
    if (st === 'truck') this.addBoxBody(W, cabF, cabR, cabT, bodyF, bodyR, axles, bodyMat);
    else if (st === 'fire') this.addFireBody(W, cabT, cabR, bodyF, bodyR, doorZ, bodyMat, this.spec.fireKind ?? 'pump');
    else if (st === 'flatbed') { /* nur Fahrgestell: die Ladefläche hängt `traffic/flatbedModel.ts` nach */ }
    else this.addGarbageBody(W, cabT, cabZ, bodyF, bodyR, bodyMat);
  }

  /** LKW: Windleitblech, Sonnenblende, Auspuff, Tank, Seitenschutz und Kofferaufbau mit Rippen und Hecktüren. */
  private addBoxBody(W: number, cabF: number, cabR: number, cabT: number, boxF: number, boxR: number, axles: number[], bodyMat: THREE.Material) {
    const boxZ = (boxF + boxR) / 2, boxLen = boxF - boxR, boxB = 1.05, boxT = 3.7;
    this.part(truckDeflector(cabF - 0.55, cabR + 0.05, cabT - 0.02, boxT - cabT - 0.12, W * 0.86), bodyMat);
    this.group.add(box(W * 0.9, 0.08, 0.32, trimMat, 0, cabT - 0.12, cabF + 0.1, false));
    for (const sx of [-1, 1]) {
      this.group.add(box(0.14, 2.0, 0.14, chromeMat, sx * (W / 2 - 0.2), cabT - 0.4, cabR - 0.12, false));
      this.part(tankGeo, chromeMat, false).position.set(sx * (W / 2 - 0.3), 0.72, (axles[0] + axles[1]) / 2 + 0.6);
      for (const y of [0.55, 0.85]) this.group.add(box(0.05, 0.08, (axles[0] - axles[1]) * 0.4, trimMat, sx * (W / 2 - 0.04), y, axles[1] + (axles[0] - axles[1]) * 0.32, false));
    }
    this.group.add(box(W * 0.98, boxT - boxB, boxLen, this.spec.fixedColor ? bodyMat : whiteBoxMat, 0, (boxB + boxT) / 2, boxZ));
    for (const sx of [-1, 1]) {
      for (let z = boxR + 0.5; z < boxF - 0.3; z += 0.92) this.group.add(box(0.03, boxT - boxB - 0.2, 0.06, chromeMat, sx * (W * 0.49 + 0.015), (boxB + boxT) / 2, z, false));
      this.group.add(box(0.04, 0.55, boxLen * 0.96, bodyMat, sx * (W * 0.49 + 0.02), boxB + 1.35, boxZ, false));
      this.group.add(box(0.05, 0.1, boxLen, trimMat, sx * (W * 0.49 + 0.02), boxB + 0.05, boxZ, false));
      this.group.add(box(0.05, 0.08, boxLen, trimMat, sx * (W * 0.49 + 0.02), boxT - 0.04, boxZ, false));
    }
    this.group.add(box(0.04, boxT - boxB - 0.1, 0.03, trimMat, 0, (boxB + boxT) / 2, boxR - 0.02, false));
    for (const x of [-0.75, -0.3, 0.3, 0.75]) this.group.add(box(0.04, boxT - boxB - 0.3, 0.05, chromeMat, x, (boxB + boxT) / 2, boxR - 0.03, false));
    this.group.add(box(W * 0.98, 0.1, 0.05, trimMat, 0, boxT - 0.05, boxR - 0.02, false));
  }

  /** Feuerwehr: Mannschaftskabine mit zweiter Fensterreihe und Besatzung, Geräteaufbau mit Rolltoren, Warnstreifen, Drehleiter, Blaulichtbalken. */
  private addFireBody(W: number, cabT: number, cabR: number, bF: number, bR: number, doorZ: number, bodyMat: THREE.Material, kind: 'pump' | 'ladder' | 'tanker' | 'rescue' = 'pump') {
    const bB = 1.0, bT = 2.85, bZ = (bF + bR) / 2, bLen = bF - bR;
    // zweite Fensterreihe der Mannschaftskabine
    for (const sx of [-1, 1]) this.group.add(box(0.04, 0.6, 0.85, glassMat, sx * (W / 2 + 0.005), cabT - 0.72, cabR + 0.6, false));
    this.addCrew([-1, 1], W / 2 + 0.03, cabT - 0.78, doorZ, 0xe0b400); // Fahrer und Beifahrer in gelber Jacke
    this.addCrew([-1, 1], W / 2 + 0.03, cabT - 0.8, cabR + 0.6, 0x2a3442); // Trupp hinten
    this.group.add(box(W * 0.98, bT - bB, bLen, bodyMat, 0, (bB + bT) / 2, bZ));
    // Rolltore: drei Felder je Seite, aluminiumfarben mit Lamellen
    const n = 3, fl = (bLen - 0.4) / n;
    for (const sx of [-1, 1]) for (let k = 0; k < n; k++) {
      const z = bR + 0.2 + fl * (k + 0.5), x = sx * (W * 0.49 + 0.015);
      this.group.add(box(0.03, bT - bB - 0.5, fl - 0.12, chromeMat, x, (bB + bT) / 2 + 0.05, z, false));
      for (let j = 1; j < 6; j++) this.group.add(box(0.035, 0.02, fl - 0.14, trimMat, x, bB + 0.3 + j * 0.22, z, false));
    }
    // Warnstreifen (weiß) unten und oben, Rolltor hinten
    for (const sx of [-1, 1]) for (const y of [bB + 0.12, bT - 0.1]) this.group.add(box(0.04, 0.1, bLen + 0.02, whiteBoxMat, sx * (W * 0.49 + 0.02), y, bZ, false));
    this.group.add(box(W * 0.8, bT - bB - 0.4, 0.03, chromeMat, 0, (bB + bT) / 2 + 0.1, bR - 0.02, false));
    const lt = bT + 0.55, l0 = bR + 0.9, l1 = cabR + 1.6, lz = (l0 + l1) / 2;
    if (kind === 'ladder') { // Drehleiter: Drehkranz, Leiter auf eigenem Gelenk (hebt und schiebt sich beim Einsatz aus), Stützen seitlich
      this.group.add(box(1.4, 0.5, 1.4, armorMat, 0, bT + 0.25, bR + 1.0));
      const lad = new THREE.Group();
      lad.position.set(0, bT + 0.55, bR + 1.0);
      const len = l1 - l0 + 1.4;
      for (const sx of [-1, 1]) lad.add(box(0.12, 0.18, len, whiteBoxMat, sx * 0.42, 0, len / 2 - 0.4, false));
      for (let z = -0.2; z < len - 0.6; z += 0.36) lad.add(box(0.84, 0.06, 0.06, chromeMat, 0, 0.02, z, false));
      lad.add(box(0.9, 0.5, 0.9, whiteBoxMat, 0, 0.3, len - 0.5, false)); // Korb
      this.group.add(lad);
      this.ladder = lad;
      for (const sx of [-1, 1]) for (const z of [bR + 0.6, bF - 0.5]) this.group.add(box(0.5, 0.12, 0.5, armorMat, sx * (W / 2 + 0.28), 0.3, z, false)); // Stützteller
    } else if (kind === 'tanker') { // Tanklöschfahrzeug: großer liegender Wassertank, Dachmonitor
      const tl = bLen - 0.5;
      this.part(new THREE.CylinderGeometry(1.0, 1.0, tl, 18).rotateX(Math.PI / 2), bodyMat).position.set(0, bT + 0.55, bZ);
      for (const z of [bZ - tl * 0.3, bZ, bZ + tl * 0.3]) this.group.add(box(W * 0.9, 0.12, 0.2, whiteBoxMat, 0, bT + 0.12, z, false));
      this.group.add(box(0.2, 0.5, 0.2, chromeMat, 0, bT + 1.7, bZ + tl * 0.3, false), box(0.12, 0.12, 0.7, chromeMat, 0, bT + 2.0, bZ + tl * 0.3 + 0.25, false));
    } else if (kind === 'rescue') { // Rüstwagen: Dachträger mit Gerätekisten, Kranarm hinten, Seilwinde vorn
      this.group.add(box(W * 0.9, 0.12, bLen * 0.8, chromeMat, 0, bT + 0.1, bZ, false));
      for (const z of [bZ - bLen * 0.25, bZ + bLen * 0.1]) this.group.add(box(W * 0.7, 0.5, 0.9, whiteBoxMat, 0, bT + 0.4, z, false));
      this.group.add(box(0.25, 1.3, 0.25, armorMat, 0, bT + 0.75, bR + 0.5, false), box(0.2, 0.2, 2.0, armorMat, 0, bT + 1.4, bR - 0.3, false));
      this.group.add(box(W * 0.95, 0.25, 0.3, armorMat, 0, 0.55, bF + 0.9));
    } else {
    // Drehleiter: Drehkranz hinten, weiße Holme bis über das Fahrerhaus, Sprossen, Auflage
    this.group.add(box(1.3, 0.45, 1.3, armorMat, 0, bT + 0.22, bR + 0.9));
    for (const sx of [-1, 1]) this.group.add(box(0.12, 0.16, l1 - l0, whiteBoxMat, sx * 0.42, lt, lz, false));
    for (let z = l0 + 0.2; z < l1 - 0.1; z += 0.38) this.group.add(box(0.84, 0.06, 0.06, chromeMat, 0, lt, z, false));
    for (const sx of [-1, 1]) this.group.add(box(0.1, lt - cabT, 0.1, whiteBoxMat, sx * 0.42, (lt + cabT) / 2, l1 - 0.3, false));
    }
    // Blaulichtbalken auf dem Fahrerhaus (Blinken über `beacon`)
    const by = cabT + 0.1, bz = cabR + 2.3;
    const fred = new THREE.MeshBasicMaterial({ color: 0x400000 }), fblue = new THREE.MeshBasicMaterial({ color: 0x000a40 });
    this.group.add(box(0.8, 0.14, 0.3, fred, -0.45, by, bz, false), box(0.8, 0.14, 0.3, fblue, 0.45, by, bz, false));
    this.beacon = { red: fred, blue: fblue, x: 0, y: by + 0.1, z: bz };
  }

  /** Müllwagen: gerundeter Pressaufbau, dunkle Schüttung hinten mit Tonnenlifter, Trittbretter und Haltegriffe, Rundumlicht, Warnstreifen. */
  private addGarbageBody(W: number, cabT: number, cabZ: number, bF: number, bR: number, bodyMat: THREE.Material) {
    const hopL = 1.5, pF = bF, pR = bR + hopL, pB = 1.0, pT = 3.1;
    this.part(roundedBoxGeo(W * 0.98, pT - pB, pF - pR, 0.35), bodyMat).position.set(0, (pB + pT) / 2, (pF + pR) / 2);
    for (const sx of [-1, 1]) {
      this.group.add(box(0.03, 0.12, (pF - pR) * 0.9, whiteBoxMat, sx * (W * 0.49 + 0.01), pB + 0.45, (pF + pR) / 2, false));
      for (let z = pR + 0.6; z < pF - 0.4; z += 1.1) this.group.add(box(0.03, pT - pB - 0.6, 0.08, trimMat, sx * (W * 0.49 + 0.012), (pB + pT) / 2 + 0.1, z, false));
    }
    // Schüttung: schräg nach hinten abfallend, dunkelgrau, mit Öffnung und Tonnenlifter
    const hop = this.part(roundedBoxGeo(W * 0.96, pT - pB - 0.3, hopL, 0.2), armorMat);
    hop.position.set(0, (pB + pT) / 2 - 0.15, pR - hopL / 2 + 0.05);
    hop.rotation.x = 0.12;
    this.group.add(box(W * 0.8, 0.6, 0.05, blackMat, 0, pB + 0.55, bR - 0.02, false));
    for (const sx of [-1, 1]) this.group.add(box(0.06, 0.9, 0.06, chromeMat, sx * 0.6, pB + 0.25, bR - 0.12, false));
    this.group.add(box(1.3, 0.06, 0.06, chromeMat, 0, pB + 0.68, bR - 0.12, false));
    // Trittbretter und Haltegriffe für die Lader, rot-weiße Warnstreifen
    for (const sx of [-1, 1]) {
      this.group.add(box(0.55, 0.05, 0.4, chromeMat, sx * (W / 2 - 0.3), 0.55, bR - 0.15, false));
      this.group.add(box(0.05, 0.9, 0.05, chromeMat, sx * (W / 2 - 0.08), pB + 0.9, bR - 0.05, false));
      for (let k = 0; k < 3; k++) this.group.add(box(0.14, 0.5, 0.03, k % 2 ? whiteBoxMat : tailMat, sx * (W / 2 - 0.12 - k * 0.14), pB + 1.5, bR - 0.02, false));
    }
    this.group.add(box(0.5, 0.12, 0.28, displayMat, 0, cabT + 0.08, cabZ, false)); // Rundumlicht
  }

  /**
   * Kastenwagen (Lieferwagen und Abwandlungen, Rettungswagen): Seitenlinie mit kurzer Haube, schräger Frontscheibe und hohem Dach,
   * Schiebetür rechts, Hecktüren, große Spiegel. Der Rettungswagen bekommt Blaulichtbalken, Warnstreifen, Kreuze und Besatzung.
   */
  private buildVan(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec;
    const sh = vanShape(spec), geos = vanGeometries(spec), { bot, top: t, roof: R } = sh;
    const fz = L / 2, rz = -L / 2, sx0 = W / 2 + 0.02;
    this.part(geos.body, bodyMat);
    this.part(geos.glass, glassMat, false);
    for (const az of sh.axles) this.group.add(box(W * 0.72, 0.42, 0.95, blackMat, 0, 0.56, az, false)); // Radkästen innen
    this.group.add(box(W * 0.9, 0.06, L * 0.86, blackMat, 0, 0.3, 0, false)); // Unterboden
    // Front: Scheinwerfer, Blinker, Grill mit Streben, Stoßfänger, Kennzeichen
    const nose = t - 0.3;
    for (const sx of [-1, 1]) {
      this.group.add(box(0.42, 0.16, 0.1, headMat, sx * W * 0.33, nose, fz - 0.02, false));
      this.group.add(box(0.12, 0.08, 0.1, displayMat, sx * W * 0.46, nose - 0.08, fz - 0.03, false));
    }
    this.group.add(box(W * 0.42, 0.24, 0.06, blackMat, 0, nose - 0.04, fz + 0.01, false));
    for (const k of [-1, 0, 1]) this.group.add(box(W * 0.42, 0.02, 0.07, chromeMat, 0, nose - 0.04 + k * 0.07, fz + 0.015, false));
    this.group.add(box(W * 1.0, 0.22, 0.16, trimMat, 0, bot + 0.13, fz + 0.03, false));
    this.group.add(box(0.52, 0.12, 0.03, plateMat, 0, bot + 0.16, fz + 0.12, false));
    // Seiten: große Spiegel, Scheuerleiste, Schiebetür rechts (-x) mit Fuge, Schiene und Griff
    for (const sx of [-1, 1]) {
      this.group.add(box(0.06, 0.06, 0.2, trimMat, sx * (W / 2 + 0.08), t + 0.3, sh.zWin - 0.1, false));
      this.group.add(box(0.06, 0.34, 0.14, blackMat, sx * (W / 2 + 0.16), t + 0.38, sh.zWin - 0.14, false));
      this.group.add(box(0.04, 0.1, L * 0.86, trimMat, sx * sx0, bot + 0.3, 0, false));
    }
    const dz0 = sh.zCab - 0.08, dz1 = dz0 - 1.35;
    for (const z of [dz0, dz1]) this.group.add(box(0.03, R - bot - 0.25, 0.03, trimMat, -sx0, (R + bot) / 2 - 0.03, z, false));
    this.group.add(box(0.03, 0.04, dz0 - dz1 + 0.5, trimMat, -sx0, t + 0.62, (dz0 + dz1) / 2 - 0.25, false)); // Laufschiene
    this.group.add(box(0.05, 0.05, 0.16, chromeMat, -sx0 - 0.01, t - 0.05, dz0 - 0.2, false));
    // Heck: Türfuge, Fenster, senkrechte Leuchten, Stoßfänger, Kennzeichen, Bremslichter
    this.group.add(box(0.03, R - bot - 0.2, 0.03, trimMat, 0, (R + bot) / 2, rz - 0.01, false));
    for (const sx of [-1, 1]) {
      this.group.add(box(W * 0.3, 0.38, 0.03, glassMat, sx * W * 0.22, R - 0.42, rz - 0.01, false));
      this.group.add(box(0.05, 0.05, 0.14, chromeMat, sx * 0.1, t - 0.05, rz - 0.03, false));
    }
    this.group.add(box(W * 1.0, 0.22, 0.16, trimMat, 0, bot + 0.13, rz - 0.03, false));
    this.group.add(box(0.52, 0.12, 0.03, plateMat, 0, bot + 0.32, rz - 0.04, false));
    const brake: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      this.group.add(box(0.14, 0.5, 0.05, tailMat, sx * (W / 2 - 0.1), t - 0.1, rz - 0.01, false));
      brake.push(new THREE.BoxGeometry(0.17, 0.2, 0.06).translate(sx * (W / 2 - 0.1), t - 0.25, rz - 0.04));
    }
    this.addBrakeLights(brake);
    { // Fahrertür (+x): liegt geschlossen in der Seitenwand, schwenkt beim Aussteigen auf
      const dl = sh.zWin - sh.zCab - 0.05, pivot = new THREE.Group();
      pivot.position.set(W / 2 + 0.03, 0, sh.zWin - 0.02);
      const door = box(0.04, t - 0.38, dl, bodyMat, 0, (t + 0.38) / 2, -dl / 2, false);
      const win = box(0.04, R - t - 0.2, dl * 0.8, glassMat, 0, (R + t) / 2 - 0.05, -dl * 0.55, false);
      door.visible = false; win.visible = false;
      pivot.add(door, win);
      this.group.add(pivot);
      this.doorPivot = pivot;
      this.doorHides = true;
      this.addDoorHole(W / 2 + 0.02, (t + 0.38) / 2, sh.zWin - 0.02 - dl / 2, t - 0.38, dl);
    }
    if (spec.style === 'ambulance') {
      const red = crewMat(0xd01818), yellow = crewMat(0xf2c200);
      { // Blaulichtbalken über der Frontscheibe, blinkt im Einsatz
        const y = R + 0.1, z = sh.zRoof - 0.15, fr = new THREE.MeshBasicMaterial({ color: 0x400000 }), fb = new THREE.MeshBasicMaterial({ color: 0x000a40 });
        this.group.add(box(0.6, 0.12, 0.28, fr, -0.34, y, z, false), box(0.6, 0.12, 0.28, fb, 0.34, y, z, false));
        this.group.add(box(1.5, 0.05, 0.34, trimMat, 0, R + 0.02, z, false));
        this.beacon = { red: fr, blue: fb, x: 0, y: y + 0.1, z };
      }
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 + 0.012);
        this.group.add(box(0.03, 0.14, L * 0.82, red, x, t - 0.05, -0.15, false)); // roter Streifen
        for (let k = 0; k < 8; k++) this.group.add(box(0.032, 0.16, 0.3, k % 2 ? red : yellow, x, t + 0.12, rz + 0.35 + k * 0.32, false)); // Warnmuster hinten
        this.group.add(box(0.03, 0.5, 0.14, red, x, R - 0.42, -L * 0.12, false)); // Kreuz
        this.group.add(box(0.03, 0.14, 0.5, red, x, R - 0.42, -L * 0.12, false));
      }
      for (let k = 0; k < 6; k++) this.group.add(box(0.3, 0.16, 0.03, k % 2 ? red : yellow, -W * 0.42 + k * W * 0.168, bot + 0.45, rz - 0.02, false)); // Warnmuster am Heck
      this.addCrew([1], W / 2 + 0.035, t + 0.3, sh.zCab + 0.35, 0xe0401c); // Fahrer in roter Rettungsjacke (wie die ausgestiegene Besatzung)
    }
    for (const az of sh.axles) for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - 0.08), WHEEL_R, az, 1, az === sh.axles[0]);
  }

  private buildCar(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    if (profiledCar(spec)) { this.buildProfiledCar(spec, bodyMat); return; }
    if (spec.style === 'truck' || spec.style === 'fire' || spec.style === 'garbage' || spec.style === 'flatbed') { this.buildCabOver(spec, bodyMat); return; }
    if (!spec.glass) { this.buildVan(spec, bodyMat); return; } // Lieferwagen, Transporter, Rettungswagen
    const { length: L, width: W } = spec;
    const bodyY = 0.35 + spec.bodyH / 2;
    this.group.add(box(W, spec.bodyH, L, bodyMat, 0, bodyY, 0));
    const cabY = 0.35 + spec.bodyH + spec.cabinH / 2;
    const taxiCab = spec.roofSign ? new THREE.MeshLambertMaterial({ color: 0x1d2733 }) : null; // eigene Kabinenfarbe, damit sie sich durchsichtig schalten lässt
    const cabMat = spec.glass ? (taxiCab ?? glassMat) : bodyMat;
    this.group.add(box(W * 0.92, spec.cabinH, L * spec.cabinLen, cabMat, 0, cabY, L * spec.cabinZ));
    if (spec.glass) {
      const roofBody = box(W * 0.94, 0.06, L * spec.cabinLen * 0.92, bodyMat, 0, cabY + spec.cabinH / 2, L * spec.cabinZ);
      this.group.add(roofBody);
      if (taxiCab) { // Taxi: zweites Dach aus Glas, nur sichtbar mit Fahrgast
        const roofGlass = box(W * 0.94, 0.06, L * spec.cabinLen * 0.92, taxiGlassMat, 0, cabY + spec.cabinH / 2, L * spec.cabinZ);
        roofGlass.visible = false;
        this.group.add(roofGlass);
        this.taxiView = { cab: taxiCab, roofBody, roofGlass };
      }
    }
    const brakeParts: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      this.group.add(box(0.3, 0.14, 0.05, headMat, sx * W * 0.32, bodyY + 0.05, L / 2, false));
      this.group.add(box(0.3, 0.14, 0.05, tailMat, sx * W * 0.32, bodyY + 0.05, -L / 2, false));
      brakeParts.push(new THREE.BoxGeometry(0.42, 0.2, 0.06).translate(sx * W * 0.32, bodyY + 0.05, -L / 2 - 0.03));
      if (spec.glass) { // Außenspiegel an der Windschutzscheibe
        this.group.add(box(0.14, 0.1, 0.22, bodyMat, sx * (W / 2 + 0.1), cabY - spec.cabinH / 2 + 0.08, L * spec.cabinZ + (L * spec.cabinLen) / 2 - 0.1, false));
      }
    }
    { // beide Bremslichter als ein Mesh (ein Zeichenaufruf), nur beim Bremsen sichtbar
      const bm = ownGeometry(new THREE.Mesh(mergeGeometries(brakeParts)!, brakeMat));
      brakeParts.forEach((g) => g.dispose());
      bm.visible = false;
      this.group.add(bm);
      this.brakeLights.push(bm);
    }
    // Stoßstangen, Kühlergrill, Kennzeichen
    this.group.add(box(W * 1.02, 0.16, 0.14, trimMat, 0, 0.5, L / 2 + 0.02, false));
    this.group.add(box(W * 1.02, 0.16, 0.14, trimMat, 0, 0.5, -L / 2 - 0.02, false));
    this.group.add(box(W * 0.45, 0.14, 0.05, trimMat, 0, bodyY + 0.08, L / 2 + 0.01, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, 0.5, L / 2 + 0.1, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, 0.5, -L / 2 - 0.1, false));
    { // Fahrertür auf der linken Seite (+x): unteres Blech und oberes Fenster, drehbar an der Vorderkante
      const dl = Math.max(0.75, Math.min(1.2, L * spec.cabinLen * 0.75)), cabMatD = spec.glass ? (taxiCab ?? glassMat) : bodyMat;
      const pivot = new THREE.Group();
      pivot.position.set(W / 2 + 0.04, 0, L * spec.cabinZ + (L * spec.cabinLen) / 2 - 0.08);
      pivot.add(box(0.07, spec.bodyH * 0.96, dl, bodyMat, 0, bodyY, -dl / 2, false));
      pivot.add(box(0.07, spec.cabinH * 0.8, dl * 0.9, cabMatD, -W * 0.04, cabY, -dl * 0.5, false));
      this.group.add(pivot);
      this.doorPivot = pivot;
      this.addDoorHole(W / 2 + 0.012, bodyY, L * spec.cabinZ + (L * spec.cabinLen) / 2 - 0.08 - dl / 2, spec.bodyH * 0.96, dl);
    }
    if (spec.roofSign) { // Taxi: Dachschild und schwarzer Zierstreifen
      this.group.add(box(0.7, 0.16, 0.3, signMat, 0, cabY + spec.cabinH / 2 + 0.12, L * spec.cabinZ, false));
      this.group.add(box(W * 1.01, 0.07, L * 0.9, trimMat, 0, bodyY + 0.02, 0, false));
    }
    this.buildExtras(spec, bodyMat, bodyY, cabY);
    for (const sz of [1, -1]) {
      for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - 0.05), WHEEL_R, sz * L * 0.32, 1, sz === 1);
    }
    if (spec.style === 'limo') { // zusätzliche Achse
      for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - 0.05), WHEEL_R, -L * 0.08, 1, false);
    }
  }

  /** Pkw mit Seitenlinie (siehe carBody.ts): Karosserie, Glaskabine mit Dach und Säulen, Radkästen, flache Leuchten, Stoßfänger. */
  private buildProfiledCar(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec;
    const sh = carShape(spec), geos = carGeometries(spec);
    const part = (g: THREE.BufferGeometry, mat: THREE.Material, cast = true) => { const m = new THREE.Mesh(g, mat); m.userData.merge = true; m.castShadow = cast; this.group.add(m); return m; };
    const bodyY = 0.35 + spec.bodyH / 2, cabY = 0.35 + spec.bodyH + spec.cabinH / 2, t = sh.top;
    part(geos.body, bodyMat);
    const taxiCab = spec.roofSign ? new THREE.MeshLambertMaterial({ color: 0x1d2733 }) : null;
    const glass = new THREE.Mesh(geos.glass, taxiCab ?? glassMat);
    if (!taxiCab) glass.userData.merge = true;
    this.group.add(glass);
    if (geos.roof) {
      const roofBody = part(geos.roof, bodyMat);
      if (taxiCab) {
        roofBody.userData.merge = false;
        const roofGlass = new THREE.Mesh(geos.roof, taxiGlassMat);
        roofGlass.visible = false;
        this.group.add(roofGlass);
        this.taxiView = { cab: taxiCab, roofBody, roofGlass };
      }
    }
    // Radkästen: dunkle Innenschale hinter den Rädern (die Bögen sind über die ganze Breite ausgeschnitten)
    for (const az of sh.axles) this.group.add(box(W * 0.72, 0.42, 0.95, blackMat, 0, 0.56, az, false));
    // Unterboden (Schatten der Karosserie bis knapp über die Straße)
    this.group.add(box(W * 0.9, 0.06, L * 0.86, blackMat, 0, 0.3, 0, false));
    const nose = t - (spec.style === 'muscle' || spec.name === 'Sportwagen' ? 0.16 : 0.09) - 0.11;
    const brakeParts: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      // Scheinwerfer: Klarglas mit Chromrahmen, schräg in die Nase gesetzt; Rückleuchten breit in der Heckklappe
      this.group.add(box(0.46, 0.13, 0.12, headMat, sx * W * 0.31, nose, L / 2 - 0.02, false));
      this.group.add(box(0.5, 0.17, 0.1, chromeMat, sx * W * 0.31, nose, L / 2 - 0.05, false));
      this.group.add(box(0.48, 0.15, 0.08, tailMat, sx * W * 0.32, t - 0.16, -L / 2 - 0.02, false));
      brakeParts.push(new THREE.BoxGeometry(0.5, 0.17, 0.06).translate(sx * W * 0.32, t - 0.16, -L / 2 - 0.07));
      // Blinker vorn (orange) als Teil der Leiste
      this.group.add(box(0.12, 0.06, 0.1, headMat, sx * W * 0.44, nose - 0.13, L / 2 - 0.02, false));
      // Außenspiegel am Fuß der A-Säule
      this.group.add(box(0.16, 0.11, 0.2, bodyMat, sx * (W / 2 + 0.06), t + 0.13, sh.zWinFoot - 0.18));
      // Türgriffe und Seitenschweller
      this.group.add(box(0.03, 0.04, 0.18, chromeMat, sx * (W / 2 + 0.05), t - 0.1, (sh.zWinFoot + sh.zRoofRear) / 2 + 0.25, false));
      this.group.add(box(0.03, 0.04, 0.18, chromeMat, sx * (W / 2 + 0.05), t - 0.1, (sh.zRoofRear + sh.zRearFoot) / 2 - 0.05, false));
      this.group.add(box(0.06, 0.1, L * 0.5, trimMat, sx * (W / 2 + 0.03), 0.38, (sh.axles[0] + sh.axles[sh.axles.length - 1]) / 2, false));
    }
    {
      const bm = ownGeometry(new THREE.Mesh(mergeGeometries(brakeParts)!, brakeMat));
      brakeParts.forEach((g) => g.dispose());
      bm.visible = false;
      this.group.add(bm);
      this.brakeLights.push(bm);
    }
    // Stoßfänger, Kühlergrill mit Querstreben, Kennzeichen
    this.group.add(box(W * 0.98, 0.18, 0.16, trimMat, 0, 0.46, L / 2 + 0.03, false));
    this.group.add(box(W * 0.98, 0.18, 0.16, trimMat, 0, 0.46, -L / 2 - 0.03, false));
    this.group.add(box(W * 0.36, 0.16, 0.06, blackMat, 0, nose - 0.02, L / 2 + 0.02, false));
    for (const k of [-1, 0, 1]) this.group.add(box(W * 0.36, 0.015, 0.07, chromeMat, 0, nose - 0.02 + k * 0.05, L / 2 + 0.025, false));
    this.group.add(box(0.52, 0.12, 0.03, plateMat, 0, 0.48, L / 2 + 0.12, false));
    this.group.add(box(0.52, 0.12, 0.03, plateMat, 0, t - 0.32, -L / 2 - 0.06, false));
    { // Fahrertür (+x): dünnes Blech in der Seitenwand, beim Aussteigen schwenkt es auf
      const dz0 = sh.zWinFoot - 0.05, dl = Math.max(0.8, Math.min(1.25, dz0 - (sh.zRoofFront + sh.zRoofRear) / 2 + 0.3));
      const pivot = new THREE.Group();
      pivot.position.set(W / 2 + 0.03, 0, dz0);
      const door = box(0.04, t - 0.38, dl, bodyMat, 0, (t + 0.38) / 2, -dl / 2, false);
      door.visible = false; // geschlossen liegt die Tür in der Karosserie
      pivot.add(door);
      this.group.add(pivot);
      this.doorPivot = pivot;
      this.doorHides = true;
      this.addDoorHole(W / 2 + 0.02, (t + 0.38) / 2, dz0 - dl / 2, t - 0.38, dl);
    }
    { // Feinheiten: Türfugen, Scheibenwischer, Antenne, Auspuff, Nebel- und Rückfahrlicht, Lufteinlass
      const dz0 = sh.zWinFoot - 0.05, dl = Math.max(0.8, Math.min(1.25, dz0 - (sh.zRoofFront + sh.zRoofRear) / 2 + 0.3)), sport = spec.style === 'muscle' || spec.name === 'Sportwagen';
      const wy = t + 0.1 * (sh.roofY - t) / Math.max(0.3, sh.zWinFoot - sh.zRoofFront);
      for (const sx of [-1, 1]) {
        for (const z of [dz0, dz0 - dl, dz0 - dl - 0.62]) this.group.add(box(0.016, t - 0.42, 0.014, blackMat, sx * (W / 2 + 0.012), (t + 0.38) / 2, z, false));
        this.group.add(box(0.1, 0.07, 0.03, headMat, sx * W * 0.39, 0.45, L / 2 + 0.125, false)); // Nebelscheinwerfer
        this.group.add(box(0.09, 0.05, 0.03, plateMat, sx * W * 0.37, 0.5, -L / 2 - 0.115, false)); // Rückfahrlicht
        this.group.add(box(0.1, 0.04, 0.03, tailMat, sx * W * 0.44, 0.4, -L / 2 - 0.115, false)); // Rückstrahler
        this.group.add(box(0.5, 0.014, 0.03, blackMat, sx * W * 0.2, wy, sh.zWinFoot - 0.1, false)); // Wischerblatt
        if (sport) this.group.add(box(0.1, 0.09, 0.14, chromeMat, sx * W * 0.3, 0.4, -L / 2 - 0.1, false));
      }
      if (!sport) this.group.add(box(0.1, 0.09, 0.14, chromeMat, -W * 0.3, 0.4, -L / 2 - 0.1, false));
      this.group.add(box(W * 0.5, 0.07, 0.03, blackMat, 0, 0.44, L / 2 + 0.125, false)); // unterer Lufteinlass
      if (!spec.roofSign && spec.style !== 'police' && spec.style !== 'cabrio') this.group.add(box(0.014, 0.5, 0.014, blackMat, W * 0.36, sh.roofY + 0.25, sh.zRoofRear - 0.1, false)); // Antenne
    }
    if (spec.roofSign) { // Taxi: Dachschild mit Sockel, Schachbrett-Streifen
      this.group.add(box(0.74, 0.18, 0.32, signMat, 0, sh.roofY + 0.13, (sh.zRoofFront + sh.zRoofRear) / 2, false));
      this.group.add(box(0.8, 0.04, 0.36, trimMat, 0, sh.roofY + 0.04, (sh.zRoofFront + sh.zRoofRear) / 2, false));
      for (let k = 0; k < 10; k++) for (const sx of [-1, 1]) this.group.add(box(0.03, 0.06, 0.18, k % 2 ? plateMat : trimMat, sx * (W / 2 + 0.05), t - 0.2, -L * 0.3 + k * L * 0.06, false));
    }
    this.buildExtras(spec, bodyMat, bodyY, cabY);
    for (const az of sh.axles) for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - 0.08), WHEEL_R, az, 1, az === sh.axles[0]);
  }

  /** Motorboot: weißer Rumpf mit spitzem Bug, blauer Streifen, Windschutz, Sitzbank und Außenborder. Ursprung auf der Wasserlinie. */
  private buildBoat(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const { length: L, width: W } = spec;
    const hull = new THREE.MeshLambertMaterial({ color: 0x1f4f8a });
    this.group.add(box(W * 0.92, 0.35, L * 0.78, hull, 0, -0.1, -L * 0.05)); // Unterwasserschiff
    this.group.add(box(W, 0.5, L * 0.66, bodyMat, 0, 0.3, -L * 0.12)); // Rumpf
    this.part(bowGeo(W, L), bodyMat).position.set(0, 0.07, L * 0.21 - 0.01); // spitz zulaufender Bug
    const deck = new THREE.MeshLambertMaterial({ color: 0xc9b28a }); // helles Teakdeck
    this.part(bowGeo(W * 0.9, L * 0.9), deck).position.set(0, 0.5, L * 0.21 - 0.01); // Vordeck
    this.group.add(box(W * 1.01, 0.1, L * 0.66, hull, 0, 0.5, -L * 0.12, false)); // Zierstreifen
    this.group.add(box(W * 0.9, 0.06, L * 0.72, deck, 0, 0.58, -L * 0.1, false)); // Deck
    this.group.add(box(W * 0.84, 0.46, 0.08, glassMat, 0, 0.88, L * 0.08, false)); // Windschutz
    this.group.add(box(0.1, 0.46, 0.1, trimMat, -W * 0.42, 0.88, L * 0.08, false), box(0.1, 0.46, 0.1, trimMat, W * 0.42, 0.88, L * 0.08, false));
    this.group.add(box(W * 0.7, 0.3, 0.7, whiteBoxMat, 0, 0.78, -L * 0.14)); // Sitzbank
    this.group.add(box(0.5, 0.5, 0.3, trimMat, 0, 0.8, -L * 0.5 - 0.1)); // Außenborder
    this.group.add(box(0.12, 0.5, 0.12, armorMat, 0, 0.3, -L * 0.5 - 0.1, false));
    this.group.add(box(0.3, 0.12, 0.05, headMat, 0, 0.55, L * 0.52, false));
    this.group.add(box(0.2, 0.1, 0.05, tailMat, W * 0.35, 0.6, -L * 0.5, false));
    // Ausstattung: Steuerstand mit Lenkrad, zwei Einzelsitze, Windschutzrahmen, Reling, Klampen, Positionslichter, Heckleiter, Fender
    this.group.add(box(W * 0.6, 0.36, 0.32, trimMat, 0, 0.8, L * 0.0)); // Steuerpult
    this.group.add(box(0.26, 0.03, 0.26, blackMat, 0, 1.0, -0.06, false).rotateX(0.5)); // Lenkrad
    for (const sx of [-1, 1]) {
      this.group.add(box(0.34, 0.12, 0.36, blackMat, sx * W * 0.2, 0.76, -L * 0.1, false), box(0.34, 0.34, 0.08, blackMat, sx * W * 0.2, 0.96, -L * 0.1 - 0.2, false)); // Sitze
      this.group.add(box(0.05, 0.05, L * 0.55, chromeMat, sx * (W / 2 - 0.04), 0.78, L * 0.02, false)); // Reling
      this.group.add(box(0.05, 0.2, 0.05, chromeMat, sx * (W / 2 - 0.04), 0.68, L * 0.26, false), box(0.05, 0.2, 0.05, chromeMat, sx * (W / 2 - 0.04), 0.68, -L * 0.24, false));
      this.group.add(box(0.14, 0.05, 0.05, chromeMat, sx * W * 0.3, 0.64, L * 0.3, false)); // Klampen
      this.group.add(box(0.1, 0.08, 0.06, sx > 0 ? tailMat : new THREE.MeshBasicMaterial({ color: 0x20c040 }), sx * W * 0.3, 0.72, L * 0.34, false)); // Positionslichter (links rot, rechts grün)
      this.group.add(box(0.16, 0.28, 0.16, whiteBoxMat, sx * (W / 2 + 0.06), 0.42, -L * 0.3, false)); // Fender
    }
    this.group.add(box(W * 0.88, 0.05, 0.05, chromeMat, 0, 1.12, L * 0.08, false)); // Rahmenoberkante der Scheibe
    this.group.add(box(0.05, 0.4, 0.05, chromeMat, 0.4, 0.4, -L * 0.5 + 0.02, false), box(0.05, 0.4, 0.05, chromeMat, 0.2, 0.4, -L * 0.5 + 0.02, false)); // Badeleiter
    this.group.add(box(0.2, 0.05, 0.05, chromeMat, 0.3, 0.5, -L * 0.5 + 0.02, false));
  }

  /** Militärjeep und Radpanzer: ein Mesh mit Lack-Faktoren, dazu Räder, Lichter und Bremslichter. */
  private buildMilitary(spec: VehicleSpec, bodyMat: THREE.MeshPhongMaterial) {
    const g = militaryGeometry(spec.model!, spec.length, spec.width);
    useVertexPaint(bodyMat);
    bodyMat.shininess = 12; bodyMat.specular.setHex(0x202020); // matter Tarnlack
    const body = new THREE.Mesh(g.body, bodyMat);
    body.castShadow = true; body.receiveShadow = true;
    this.group.add(body);
    for (const sx of [-1, 1]) {
      const h = box(0.22, 0.14, 0.05, headMat, sx * g.head.x, g.head.y, g.head.z + 0.02, false), t = box(0.14, 0.12, 0.05, tailMat, sx * g.tail.x, g.tail.y, g.tail.z - 0.07, false);
      h.userData.merge = t.userData.merge = true;
      this.group.add(h, t);
      for (const [i, z] of g.axles.entries()) this.addWheel(this.group, sx * g.track, WHEEL_R * g.wheelScale, z, g.wheelScale, i === 0);
    }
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
      case 'pickup': { // offene Ladefläche hinter der Kabine
        const bz = -L * 0.3, bl = L * 0.36;
        this.group.add(box(W * 0.96, 0.08, bl, trimMat, 0, top + 0.02, bz));
        this.group.add(box(0.08, 0.45, bl, bodyMat, -W / 2 + 0.06, top + 0.25, bz));
        this.group.add(box(0.08, 0.45, bl, bodyMat, W / 2 - 0.06, top + 0.25, bz));
        this.group.add(box(W * 0.96, 0.45, 0.08, bodyMat, 0, top + 0.25, bz - bl / 2 + 0.04));
        break;
      }
      case 'wagon': // Dachreling
        for (const sx of [-1, 1]) this.group.add(box(0.05, 0.06, L * 0.6, trimMat, sx * W * 0.4, cabY + spec.cabinH / 2 + 0.09, -L * 0.1, false));
        break;
      case 'hearse': { // vorn helle Gardinen, hinten geschlossene Seitenwand mit Chrom-Zierbügel (Landau), Chromleiste am Dach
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
        const by = cabY + spec.cabinH / 2 + 0.12, bz = L * spec.cabinZ;
        const red = new THREE.MeshBasicMaterial({ color: 0x400000 }), blue = new THREE.MeshBasicMaterial({ color: 0x000a40 });
        this.group.add(box(0.7, 0.16, 0.32, red, -0.38, by, bz, false));
        this.group.add(box(0.7, 0.16, 0.32, blue, 0.38, by, bz, false));
        this.addTrim(box(1.6, 0.06, 0.4, trimMat, 0, by - 0.1, bz, false));
        this.beacon = { red, blue, x: 0, y: by + 0.1, z: bz };
        this.addCrew([-1, 1], W * 0.46 + 0.03, cabY - 0.02, L * spec.cabinZ + L * spec.cabinLen * 0.12, 0x2a3f6a); // zwei Beamte
        const stripe = crewMat(0x2a6bff);
        for (const sx of [-1, 1]) {
          this.addTrim(box(0.05, spec.bodyH * 0.8, L * 0.36, whiteBoxMat, sx * (W / 2 + 0.01), bodyY, -0.1, false)); // weiße Türen
          this.addTrim(box(0.055, 0.07, L * 0.36, stripe, sx * (W / 2 + 0.012), bodyY + 0.05, -0.1, false)); // blauer Streifen
        }
        this.addTrim(box(W * 0.5, 0.03, L * 0.18, whiteBoxMat, 0, 0.35 + spec.bodyH + 0.011, L * 0.3, false)); // weißer Fleck auf der Motorhaube
        break;
      }
      case 'armored': { // Gepanzerter SUV: Rammschutz, Seitenpanzerung, Fensterblenden, Dachlicht
        this.group.add(box(W * 1.06, 0.55, 0.3, armorMat, 0, 0.72, L / 2 + 0.12));
        for (const sx of [-1, 1]) this.group.add(box(0.14, 0.55, L * 0.72, armorMat, sx * (W / 2 + 0.07), 0.78, -0.05));
        this.group.add(box(W * 0.97, 0.2, L * spec.cabinLen * 0.95, armorMat, 0, cabY - 0.05, L * spec.cabinZ, false));
        this.group.add(box(0.9, 0.28, 0.9, armorMat, 0, cabY + spec.cabinH / 2 + 0.2, -L * 0.18));
        const by = cabY + spec.cabinH / 2 + 0.12, bz = L * spec.cabinZ + 0.5;
        if (spec.hiddenBeacon) { // Zivil: je zwei Leuchten hinter der Windschutz- und Heckscheibe, im Ruhezustand unsichtbar dunkel
          const red = new THREE.MeshBasicMaterial({ color: 0x0c0e12 }), blue = new THREE.MeshBasicMaterial({ color: 0x0c0e12 });
          const ly = cabY + spec.cabinH / 2 - 0.2, zf = L * (spec.cabinZ + spec.cabinLen / 2) - 0.3, zr = L * (spec.cabinZ - spec.cabinLen / 2) + 0.3;
          for (const z of [zf, zr]) this.group.add(box(0.5, 0.1, 0.06, red, -0.45, ly, z, false), box(0.5, 0.1, 0.06, blue, 0.45, ly, z, false));
          this.beacon = { red, blue, x: 0, y: ly, z: zf };
        } else {
        const red = new THREE.MeshBasicMaterial({ color: 0x400000 }), blue = new THREE.MeshBasicMaterial({ color: 0x000a40 });
        this.group.add(box(0.7, 0.16, 0.32, red, -0.38, by, bz, false), box(0.7, 0.16, 0.32, blue, 0.38, by, bz, false));
        this.beacon = { red, blue, x: 0, y: by + 0.1, z: bz };
        }
        for (const sx of [-1, 1]) this.group.add(box(0.04, 0.2, L * 0.3, whiteBoxMat, sx * (W / 2 + 0.16), bodyY + 0.2, -0.05, false));
        break;
      }
      case 'muscle': { // Rennstreifen, Lufthutze, Heckspoiler
        const top2 = top + 0.01;
        for (const sx of [-0.22, 0.22]) this.group.add(box(0.2, 0.02, L * 0.98, blackMat, sx, top2, 0, false));
        this.group.add(box(0.5, 0.13, 0.9, blackMat, 0, top + 0.06, L * 0.28, false));
        this.group.add(box(W * 0.9, 0.06, 0.34, blackMat, 0, top + 0.32, -L / 2 + 0.2, false));
        for (const sx of [-1, 1]) this.group.add(box(0.06, 0.28, 0.06, blackMat, sx * W * 0.35, top + 0.17, -L / 2 + 0.2, false));
        break;
      }
      case 'cabrio': { // offenes Verdeck: Sitze, Kopfstützen, Überrollbügel
        for (const sx of [-1, 1]) {
          this.group.add(box(0.5, 0.3, 0.5, armorMat, sx * 0.42, top + 0.12, -L * 0.1, false));
          this.group.add(box(0.5, 0.4, 0.1, armorMat, sx * 0.42, top + 0.35, -L * 0.1 - 0.28, false));
          this.group.add(box(0.12, 0.45, 0.12, chromeMat, sx * 0.5, top + 0.4, -L * 0.3, false));
        }
        this.group.add(box(W * 0.8, 0.08, 0.1, chromeMat, 0, top + 0.62, -L * 0.3, false));
        break;
      }
      case 'limo': { // Chromleisten, Dachfenster
        for (const sx of [-1, 1]) this.group.add(box(0.04, 0.05, L * 0.94, chromeMat, sx * (W / 2 + 0.01), bodyY + 0.05, 0, false));
        this.group.add(box(0.8, 0.02, L * 0.4, glassMat, 0, cabY + spec.cabinH / 2 + 0.05, -L * 0.1, false));
        this.group.add(box(0.2, 0.12, 0.06, chromeMat, 0, bodyY + 0.12, L / 2 + 0.02, false));
        break;
      }
      case 'camper': { // gerundeter Wohnaufbau mit Alkoven, Zierstreifen, gerahmten Fenstern, Eingangstür, Dachluke, Heckleiter
        const bR = -L / 2, bF = L * spec.cabinZ - (L * spec.cabinLen) / 2 + 0.05, bB = top - 0.05, bT = top + 1.55;
        const bLen = bF - bR, bz = (bF + bR) / 2;
        this.part(roundedBoxGeo(W * 0.98, bT - bB, bLen, 0.18), bodyMat).position.set(0, (bB + bT) / 2, bz);
        const cabTop = top + spec.cabinH, aR = bF - 0.4, aF = L * spec.cabinZ + (L * spec.cabinLen) / 2 - 0.1;
        this.part(roundedBoxGeo(W * 0.96, bT - cabTop, aF - aR, 0.25), bodyMat).position.set(0, (bT + cabTop) / 2, (aF + aR) / 2);
        this.group.add(box(W * 0.5, 0.22, 0.04, glassMat, 0, (bT + cabTop) / 2, aF + 0.01, false)); // Alkovenfenster
        const band = crewMat(0x2f5f9a);
        for (const sx of [-1, 1]) {
          const x = sx * (W * 0.49 + 0.012);
          this.group.add(box(0.03, 0.18, bLen * 0.97 + (aF - bF), band, x, top + 0.35, (bR + aF) / 2, false));
          this.group.add(box(0.03, 0.05, bLen * 0.97, chromeMat, x, top + 0.52, bz, false));
          for (const k of [-0.28, 0.12]) { // Fenster mit dunklem Rahmen
            this.group.add(box(0.03, 0.62, 1.0, blackMat, x, top + 1.0, bz + k * bLen, false));
            this.group.add(box(0.035, 0.5, 0.88, glassMat, x, top + 1.0, bz + k * bLen, false));
          }
        }
        // Eingangstür rechts (-x) mit kleinem Fenster und Griff, Trittstufe
        const dz = bR + 1.1, dx = -(W * 0.49 + 0.014);
        for (const z of [dz - 0.32, dz + 0.32]) this.group.add(box(0.03, 1.55, 0.04, trimMat, dx, top + 0.7, z, false));
        this.group.add(box(0.03, 0.04, 0.64, trimMat, dx, top + 1.47, dz, false));
        this.group.add(box(0.035, 0.32, 0.36, glassMat, dx, top + 1.15, dz, false));
        this.group.add(box(0.05, 0.05, 0.12, chromeMat, dx - 0.01, top + 0.75, dz + 0.22, false));
        this.group.add(box(0.3, 0.05, 0.6, trimMat, -(W / 2 - 0.1), 0.4, dz, false));
        // Heck: Fenster, Leiter; Dach: Klimagerät und Dachluke
        this.group.add(box(W * 0.45, 0.45, 0.04, glassMat, -W * 0.15, top + 1.05, bR - 0.01, false));
        for (const x of [W * 0.28, W * 0.4]) this.group.add(box(0.04, bT - top, 0.04, chromeMat, x, (top + bT) / 2, bR - 0.08, false));
        for (let y = top + 0.2; y < bT - 0.1; y += 0.3) this.group.add(box(W * 0.12 + 0.04, 0.03, 0.03, chromeMat, W * 0.34, y, bR - 0.08, false));
        // Sonnensegel eingerollt über der Tür, Staufachklappen, Gasflasche, Ersatzrad hinten, große Außenspiegel an der Fahrerkabine
        this.group.add(box(0.14, 0.14, bLen * 0.55, band, -(W * 0.49 + 0.07), top + 1.62, bz - bLen * 0.1, false));
        for (const sx of [-1, 1]) {
          for (const k of [0.3, 0.46]) this.group.add(box(0.03, 0.42, 0.66, trimMat, sx * (W * 0.49 + 0.014), top + 0.38, bz - bLen * 0.5 + k * bLen * 0.5 + 0.1, false)); // Klappen
          this.group.add(box(0.03, 0.04, 0.1, chromeMat, sx * (W * 0.49 + 0.025), top + 0.4, bz - bLen * 0.5 + 0.5 * bLen * 0.46 + 0.35, false));
          this.group.add(box(0.05, 0.3, 0.05, trimMat, sx * (W / 2 + 0.12), top + 1.0, L * spec.cabinZ + L * spec.cabinLen * 0.35, false)); // Spiegelarm
          this.group.add(box(0.09, 0.3, 0.2, blackMat, sx * (W / 2 + 0.2), top + 1.0, L * spec.cabinZ + L * spec.cabinLen * 0.35, false));
        }
        this.part(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 14).rotateX(Math.PI / 2), wheelMat, false).position.set(W * 0.12, top + 0.75, bR - 0.15); // Ersatzrad
        this.group.add(box(0.2, 0.2, 0.3, whiteBoxMat, -W * 0.35, 0.5, bR + 1.9, false)); // Gasflaschenkasten
        this.group.add(box(0.9, 0.28, 1.0, whiteBoxMat, 0, bT + 0.14, bz + 0.5));
        this.group.add(box(0.6, 0.08, 0.6, glassMat, 0, bT + 0.04, bz - 1.0, false));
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
    if (this.wrecked || amount <= 0) return false;
    amount *= this.spec.tough ?? 1;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp > 0) {
      // Karosserie dunkelt mit dem Schaden nach
      this.bodyMat.color.setHex(this.paint).multiplyScalar(0.45 + 0.55 * (this.hp / 100));
      return false;
    }
    this.wrecked = true;
    this.burn = 10;
    this.bodyMat.color.setHex(0x1a1a1a);
    return true;
  }

  /** Karosserie instand setzen (Werkstatt); Wracks sind nicht mehr zu retten. */
  repair(): boolean {
    if (this.wrecked) return false;
    this.hp = 100;
    this.bodyMat.color.setHex(this.paint);
    return true;
  }

  /** Neue Lackfarbe (Werkstatt). */
  recolor(color: number) {
    this.paint = color;
    this.bodyMat.color.setHex(color).multiplyScalar(0.45 + 0.55 * (this.hp / 100));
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
      const cap = spec.maxSpeed * 0.45;
      if (fs > cap) fs -= (fs - cap) * Math.min(1, dt * 2.5);
      this.heading += 0.3 * Math.min(1, Math.abs(fs) / 10) * dt; // zieht zur Seite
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
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.lastImpact = 0;
    if (world) this.collideWorld(world);
    this.sync(dt);
  }

  /** Ist an (x, z) offenes Wasser (kein Land, kein Steg)? */
  static waterAt(x: number, z: number) { return terrainHeight(x, z) < SEA_LEVEL - 0.25 && pierDeckAt(x, z) === null; }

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
    const soft = Math.hypot(this.vx, this.vz) > SOFT_MIN_SPEED ? this.softHits : undefined, had = this.softHits.size;
    for (const off of [this.spec.length * 0.3, 0, -this.spec.length * 0.3]) {
      const push = world.pushOutCircle(this.x + s * off, this.z + c * off, r, this.group.position.y, soft);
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

  private prevFwd = 0; private accLP = 0; private dynPitch = 0; private dynRoll = 0;
  /** Mesh an Zustand anpassen. */
  sync(dt = 0) {
    const k = dt ? Math.min(1, dt * 15) : 1;
    if (this.spec.kind === 'boat') { // auf der Wasserfläche schaukeln, vorn hoch bei Fahrt, in Kurven zur Seite geneigt
      const f = this.forwardSpeed, r = Math.min(1, Math.abs(f) / this.spec.maxSpeed);
      this.group.rotation.order = 'YXZ';
      this.group.position.set(this.x, SEA_LEVEL + 0.15 + Math.sin(this.bobT * 1.7) * 0.06, this.z);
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
        if (-this.vy > HARD_LANDING) this.lastImpact = Math.max(this.lastImpact, -this.vy - HARD_LANDING);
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
      const tp = Math.max(-0.035, Math.min(0.045, -this.accLP * 0.004 * tall)), tr = this.steer * Math.min(1, Math.abs(this.forwardSpeed) / 18) * 0.04 * tall;
      this.dynPitch += (tp - this.dynPitch) * Math.min(1, dt * 7); this.dynRoll += (tr - this.dynRoll) * Math.min(1, dt * 7);
      if (this.spec.kind === 'tank' || this.anchored || this.staged) { this.dynPitch = 0; this.dynRoll = 0; }
      pitch += this.dynPitch; roll += this.dynRoll;
    }
    this.prevFwd = this.forwardSpeed;
    this.group.rotation.order = 'YXZ';
    if (this.bumpT > 0) this.bumpT -= dt;
    const lift = this.downY + (this.bumpT > 0 ? Math.sin((this.bumpT / BUMP_TIME) * Math.PI) * BUMP_HEIGHT : 0);
    this.group.position.set(this.x, y + lift, this.z);
    this.lifted = lift;
    this.group.rotation.y = this.heading;
    this.group.rotation.x += (pitch - this.group.rotation.x) * k;
    this.group.rotation.z += (roll - this.group.rotation.z) * k;
    const steerVis = this.steer * this.spec.steerMax;
    for (const p of this.frontPivots) p.rotation.y = steerVis;
    if (this.downed) this.lean!.rotation.z = this.downLean;
    else if (this.lean) { // Schräglage in Kurven, nur bei Fahrt
      const target = -this.steer * Math.min(1, this.speed / 12) * 0.45;
      this.lean.rotation.z += (target - this.lean.rotation.z) * (dt ? Math.min(1, dt * 8) : 1);
    }
    const spin = (this.forwardSpeed * dt) / WHEEL_R;
    for (const w of this.spinners) w.rotation.x += spin;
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
        a.lastImpact = Math.max(a.lastImpact, -rel);
        b.lastImpact = Math.max(b.lastImpact, -rel);
      }
    }
  }
}
