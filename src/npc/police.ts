import { gelaende, MUENDUNG, type Taktik } from './gelaende';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CELL, groundHeight } from '../world/city';
import { createHuman, uniformTraits, type Human } from './human';
import { nearestNode, nodeCoord, stepToward } from './pedGraph';
import { pickHeading } from './pickHeading';
import { bonnTown, inBonn } from '../bonn/region';
import { BLOCK, CHUNK_SIZE } from '../world/dims';
import type { PoliceHeli } from './helicopter';
import { kraefteHier, type KraftArt, type OrtsKraefte, type SperrOrt } from './ortsKraefte';
/** Wartezeit (s) bis zum nächsten Polizeihubschrauber nach einem Abschuss (Armee: doppelt). */
export const HELI_RESPAWN = 60;
import { heliForStars, heliSpeedFor, HELI_FIRE_RANGE, HELI_HOLD, HELI_SIGHT } from './heliRules';

/** Hubschraubermodell: wird beim ersten Bedarf (ab 4 Sternen) nachgeladen, der Hubschrauber erscheint dann im nächsten Bild. */
let HeliCls: typeof PoliceHeli | null = null;
let heliLoad: Promise<void> | null = null;
export const loadHeli = (): Promise<void> => (heliLoad ??= import('./helicopter').then((m) => { HeliCls = m.PoliceHeli; }, (e) => { heliLoad = null; throw e; }));
import { BASE, SEA_LEVEL, WILD_ROAD_SPACING, ROAD_OFFSET, isCityChunk, terrainHeight } from '../world/terrain';
import { roadHazards } from '../traffic/obstacleAvoid';
import { SpikeStrips, onStrip, planSpiker, SPIKE_FLIGHT, SPIKE_MIN_STARS, SPIKE_MIN_SPEED } from './spikeStrips';
import { FBI_SPEC, addFbiMarkings, agentLook } from './fbiUnits';
import { SPIKE_TIMES, TrunkLid, buildRoll, throwLanding, throwNow, trunkWalk, type SpikeJob } from './spikeCrew';
import { freeParkingSpot } from '../world/parking';
import { BASE_CENTER, BASE_GATES, BASE_PAD, BASE_PATROL, BASE_SPOTS } from '../world/military';
import { DIRS, ROAD_CENTER, intersectionCenter, laneOffset, laneTo } from '../traffic/trafficAI';
import { InvestigationDesk, decor as decorKit } from './investigationDesk';
import { AIM_POSES, weaponMesh } from '../combat/models';

/** Welche Art Wagen als Nächstes kommt: 4 Sterne zwei gepanzerte SUVs, 5 Sterne drei SUVs und ein Panzer (nur mit `tankOk`), sonst Streifenwagen. */
export function copKindFor(stars: number, armored: number, tanks: number, tankOk = true): 'car' | 'armored' | 'tank' {
  if (stars >= 5 && tanks < 1 && tankOk) return 'tank';
  if (stars >= 4 && armored < stars - 2) return 'armored';
  return 'car';
}
/** Sekunden auf 5 Sternen, bevor in der Stadt ein Panzer ausrückt; `TANK_WARN` vorher kommt die Warnung. */
export const TANK_CITY_DELAY = 60, TANK_WARN = 15;
/** Darf ein Panzer ausrücken? Im Umland sofort, in der Stadt erst nach `TANK_CITY_DELAY` Sekunden auf 5 Sternen. */
export const tankAllowed = (inCity: boolean, fiveT: number) => !inCity || fiveT >= TANK_CITY_DELAY;
/** Militärfahrzeug an Sperren: olivgrün statt schwarz. */
const MIL_SPEC_COLOR = 0x56653d;
/** Stehender Fuhrpark der Militärbasis. */
const MIL_PARK = { jeep: VEHICLE_SPECS.jeep, apc: VEHICLE_SPECS.apc, truck: { ...VEHICLE_SPECS.truck, name: 'Militär-LKW', color: MIL_SPEC_COLOR, fixedColor: true, tough: 0.4 } };
/** Gepanzerter SUV des Militärs (Basis, Sperren, Verstärkung); die Polizei ruft ab 4 Sternen stattdessen die schwarzen FBI-SUVs (`fbiUnits.ts`). */
const ARMORED_SPEC: VehicleSpec = { ...VEHICLE_SPECS.suv, name: 'Gepanzerter SUV', style: 'armored', color: 0x16191d, fixedColor: true, maxSpeed: 27, accel: 8, length: 5.0, width: 2.1, bodyH: 0.85, tough: 0.3, fragile: 0.4 };
const TANK_SPEC: VehicleSpec = { ...VEHICLE_SPECS.tank, name: 'Panzer', maxSpeed: 16, accel: 6, beacon: true };
export const POLICE_SPEC: VehicleSpec = { ...VEHICLE_SPECS.sedan, name: 'Streifenwagen', style: 'police', color: 0x1b2a4a, fixedColor: true, maxSpeed: 24, accel: 7, dienst: 'police' };

let glowTex: THREE.CanvasTexture | null = null;
/** Leuchtfleck (additiv) für das Blaulicht; null ohne DOM (Tests). */
function glowSprite(color: number): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(4.2);
  s.visible = false;
  return s;
}

/** phase 0 = Lichter aus, 1 = rot leuchtet, 2 = blau leuchtet. */
function setBeacon(c: Cop, phase: 0 | 1 | 2) {
  const b = c.vehicle.beacon;
  if (b) { b.red.color.setHex(phase === 1 ? 0xff3020 : 0x400000); b.blue.color.setHex(phase === 2 ? 0x3a6bff : 0x000a40); }
  if (c.glowR) c.glowR.visible = phase === 1;
  if (c.glowB) c.glowB.visible = phase === 2;
}

import { hier, istStreife } from '../vehicles/ortsSpec';
import { findPath, type Pt } from './pathfind';
export { pickHeading };
import { laneAim, planRoute, type LaneState, capSpeed, driveRoute } from '../traffic/autodrive';
const SPIKER_DELAY = 6; // s ohne Streifenwagen voraus, bevor einer von vorn anrückt (`sendSpiker`)

export interface Cop extends LaneState {
  /** Suchpunkt auf einer Straße um den letzten bekannten Ort (nur ohne Sicht). */
  search?: { x: number; z: number; cx: number; cz: number; t: number };
  vehicle: Vehicle;
  /** Vom Militär entsandt (Panzer aus der Basis, ab 5 Sternen). */
  military?: boolean;
  reverseT: number;
  stuckT: number;
  /** Panzer: Sekunden bis zum nächsten Schuss */
  fireCd?: number;
  /** Suche am letzten bekannten Ort: Richtung und Zeit bis zur nächsten Änderung */
  searchT?: number;
  searchA?: number;
  /** Bestmögliche Entfernung zum Spieler und Sekunden ohne Annäherung (Wagen im Gelände, die hängen bleiben) */
  bestDist: number;
  lostT: number;
  /** Umweg um Wasser und Steilhänge (Wegpunkte), Alter in Sekunden und Zeit bis zur nächsten Berechnung */
  path: Pt[] | null;
  pathAge: number;
  pathT: number;
  /** Stadt: Weg über das Straßennetz zum Spieler (Kreuzungen), Ziel der Planung und Sekunden bis zur nächsten. */
  route?: { x: number; z: number }[]; routeTo?: { x: number; z: number }; routeT?: number;
  glowR: THREE.Sprite | null;
  glowB: THREE.Sprite | null;
  busted: number; /** Sekunden im Stand */ stehT?: number; /** Bonn: Näher führt keine Straße heran, oder Kollegen stehen davor */ amEnde?: boolean;
  /** Besatzung, die schon ausgestiegen ist, und Sekunden Stillstand am Ziel bis zum nächsten Aussteigen. */
  crewOut?: number; dismountT?: number;
  /** Ausweichseite im Gelände (±1, 0 = noch keine) */
  side: number;
  homeT?: number;
  /** Fahrdienst in Bonn: beim Losfahren schon ausgerichtet; Ziel, zu dem sie nach der Fahndung davonrollt */ aligned?: boolean; weg?: { x: number; z: number };
  /** Nagelband-Einsatz: der Wagen steht, ein Beamter holt das Band aus dem Kofferraum (siehe `spikeCrew.ts`) */
  spike?: SpikeJob; spikeOfficer?: Officer; spikeWay?: { x: number; z: number }[];
  /** Rückfahrt zur Wache nach der Fahndung: Stellplatz und Wachenschlüssel */
  home?: { x: number; z: number; heading: number; key: string } | null;
}

/** Gefallene Polizisten bleiben so lange (s) liegen, bevor sie verschwinden (weit weg früher). */
const OFFICER_CORPSE_STAY = 240;
export interface Officer { /** Klettern und Deckung (`npc/gelaende.ts`) */ taktik?: Taktik; /** Spezialkraft (SEK, GSG 9 in Bonn), geführt über `ortsKraefte.ts`: Waffe, laufender Feuerstoß */ kraft?: KraftArt; waffe?: 'smg' | 'rifle' | 'pistol'; salve?: number; trupp?: object; px?: number; pz?: number; /** Legt gerade ein Nagelband aus (Ablauf in `runSpike`, sonst nicht gesteuert) */ spiker?: boolean; /** Aus einem Streifenwagen gestiegen: läuft direkt zum Spieler (kein Gehwegraster); nach der Fahndung geht er zurück zu diesem Wagen (`car`) und steigt ein */ fromCar?: boolean; car?: Vehicle; backT?: number; /** Waffe in der Hand (Pistole, bei Soldaten Sturmgewehr) */ armed?: boolean; /** Ermittler am Tatort: wird von Investigations gesteuert, bleibt auch ohne Fahndung */ invest?: boolean; /** Wachsoldat der Basis (patrouilliert, greift Eindringlinge an) */ soldier?: boolean; /** Soldat der Verstärkung bei 5 Sternen */ army?: boolean; wp?: number; human: Human; hp: number; stun?: number; meleeCd?: number; punchT?: number; x: number; z: number; state: 'run' | 'down'; downT: number; /** Rettungsdienst holt den Gefallenen gerade ab (nicht wegräumen). */ taken?: boolean; shootCd: number; side: number; node: [number, number]; /** Weg durch Bonn und Zeit bis zum nächsten Suchen (`footHeading`) */ way?: { x: number; z: number }[]; wayT?: number; /** Mauer oder Haus zwischen ihm und dem Ziel, Zeit bis zur nächsten Prüfung */ walled?: boolean; wallT?: number; /** Bonn: Stelle, an der er zuletzt vorankam, und Sekunden seither */ seat?: { x: number; z: number; t: number }; /** Posten an einer Straßensperre: bleibt stehen, bis der Spieler nah kommt */ post?: boolean; /** Vom Spieler gefesselt (blieb niedergeschlagen liegen, Beute genommen) */ cuffed?: boolean; /** Wache vor einer Polizeistation: Standort (schießt auf Gesuchte in Reichweite) */ guard?: { x: number; z: number; key: string } }

/** Feuerpausen (Sekunden: Mindestwert, Zufallsanteil) und Schadensfaktor der Armee bei 5 Sternen. */
export const ARMY_HELI_CD: readonly [number, number] = [1.0, 0.9];
export const ARMY_HELI_DAMAGE = 1.4;
export const TANK_CD: readonly [number, number] = [4.5, 2];

/** Reichweite, in der Wachen vor Polizeistationen auf Gesuchte schießen. */
export const GUARD_RANGE = 26;
/** Wachen schießen erst ab zwei Sternen (bei kleineren Vergehen halten sie dich nur auf Abstand) und langsamer als Streifen. */
export const GUARD_MIN_STARS = 2, GUARD_CD: readonly [number, number] = [2.4, 1.2];
/** Richtung zu Fuß durch Bonn: über die Fußwege der Karte zum Ziel, alle zwei bis drei Sekunden neu gesucht. Ohne Karte oder Weg geradewegs. */
export function footHeading(o: Pick<Officer, 'x' | 'z' | 'way' | 'wayT'>, tx: number, tz: number, dt: number): number {
  if ((o.wayT = (o.wayT ?? 0) - dt) <= 0) { o.wayT = 2 + Math.random(); o.way = bonnTown.map?.route(o, { x: tx, z: tz }, null) ?? []; if (o.way.length > 1 && Math.hypot(o.way[0].x - o.x, o.way[0].z - o.z) < 6) o.way.shift(); } // der erste Punkt liegt neben ihm auf der Straßenmitte; aus einem Hof muss er erst dorthin
  while (o.way?.length && Math.hypot(o.way[0].x - o.x, o.way[0].z - o.z) < 1.5) o.way.shift();
  const p = o.way?.[0] ?? { x: tx, z: tz }; return Math.atan2(p.x - o.x, p.z - o.z);
}

/** Liegt (x, z) innerhalb von `r` m um eines der Hindernisfahrzeuge (z. B. Sperrwagen), das nicht `self` ist? */
export function nearCars(x: number, z: number, cars: readonly { x: number; z: number }[], r: number, self?: unknown): boolean {
  return cars.some((c) => c !== self && Math.hypot(c.x - x, c.z - z) < r);
}

/** Zahl der Polizisten zu Fuß: erst ab 2 Sternen, höchstens 4. */
export const officersForStars = (stars: number) => (stars < 1 ? 0 : Math.min(3, stars));

/** Höchstzahl verfolgender Beamter zu Fuß je Stern, Streifenwagen-Besatzungen eingerechnet (Wachen, Soldaten, Sperrenposten extra). */
export const pursuersForStars = (stars: number) => [0, 2, 3, 4, 5, 6][Math.max(0, Math.min(5, Math.floor(stars)))];
/** Wie viele Beamte zu Fuß gleichzeitig schießen: die nächsten; die übrigen zielen nur. */
export const shootersForStars = (stars: number) => [0, 1, 2, 2, 3, 4][Math.max(0, Math.min(5, Math.floor(stars)))];

/** Verhalten der Polizisten zu Fuß: 1 Stern nur Nahkampf, ab 2 Sternen zusätzlich Schüsse. */
export type OfficerMode = 'none' | 'melee' | 'armed';
/** Ohne schwere Tat (nur Diebstahl und Ähnliches) wird bis 2 Sterne nur verhaftet; bei Mord, Schüssen auf Menschen oder ab 3 Sternen wird scharf geschossen. */
export const officerMode = (stars: number, lethal = true): OfficerMode => (stars < 1 ? 'none' : stars === 1 || (stars === 2 && !lethal) ? 'melee' : 'armed');

/** Schaden eines Polizeischlags und Abstand, ab dem ein Polizist zuschlägt. */
export const OFFICER_PUNCH_DAMAGE = 3;
const OFFICER_PUNCH_RANGE = 1.7;

const OFFICER_RANGE = 22;
/** Schaden eines Polizeischusses am Spieler (Trefferwahrscheinlichkeit ergibt sich aus Zielen und Trefferkörper). */
export const OFFICER_DAMAGE = 10;
export const OFFICER_HP = 40;

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Zahl der Straßensperren je Fahndungsstufe (ab 3 Sternen). */
export const roadblocksForStars = (stars: number) => (stars < 3 ? 0 : stars - 2);

export interface RoadblockSpot { x: number; z: number; /** Richtung der Straße: 'z' = verläuft in z-Richtung */ road: 'x' | 'z'; /** Fahrtrichtung des Spielers (Einheitsvektor) */ dx: number; dz: number }
const ROAD_SNAP = (v: number) => ROAD_CENTER + Math.round((v - ROAD_CENTER) / CELL) * CELL;
const WILD_SNAP = (v: number) => ROAD_OFFSET + Math.round((v - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;

/**
 * Ort für eine Straßensperre `ahead` Meter vor dem Spieler auf seiner Straße (Stadtraster oder Landstraße),
 * oder null, wenn er nicht auf einer Straße fährt oder zu langsam ist. In der Stadt zwischen den Kreuzungen.
 */
export function roadblockSpot(px: number, pz: number, vx: number, vz: number, ahead = 170): RoadblockSpot | null {
  const sp = Math.hypot(vx, vz);
  if (sp < 6) return null;
  const dx = vx / sp, dz = vz / sp;
  const alongZ = Math.abs(dz) >= Math.abs(dx);
  const tx = px + dx * ahead, tz = pz + dz * ahead;
  const inCity = (x: number, z: number) => isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
  const wild = !inCity(tx, tz);
  const line = wild ? WILD_SNAP(alongZ ? px : pz) : ROAD_SNAP(alongZ ? px : pz);
  if (Math.abs((alongZ ? px : pz) - line) > (wild ? 6 : 9)) return null; // er fährt nicht auf der Straße
  let along = alongZ ? tz : tx;
  if (!wild) { // zwischen zwei Kreuzungen: Position im Raster auf 8..40 m des Blocks legen
    const m = ((along % CELL) + CELL) % CELL;
    along += Math.max(8, Math.min(BLOCK - 8, m)) - m;
  }
  const x = alongZ ? line : along, z = alongZ ? along : line;
  if (terrainHeight(x, z) < SEA_LEVEL + 0.8) return null;
  return { x, z, road: alongZ ? 'z' : 'x', dx, dz };
}

/**
 * Fahrtrichtung eines Streifenwagens in der Wildnis: Solange der Spieler weit weg ist, auf die nächste Landstraße
 * einlenken und ihr in Richtung Spieler folgen; nah dran oder in der Stadt direkt auf den Spieler zu.
 */
/** Unpassbar für Autos: Wasser oder steiler Hang zwischen (x, z) und dem Punkt. */
export function terrainBlocked(x: number, z: number, px: number, pz: number): boolean {
  const h0 = terrainHeight(x, z), h1 = terrainHeight(px, pz);
  if (h1 < SEA_LEVEL + 0.3) return true;
  return Math.abs(h1 - h0) / Math.max(1, Math.hypot(px - x, pz - z)) > 0.6;
}

/** Richtung mit Geländeausweichen: Voraus in 6 m und 14 m prüfen, bei Wasser/Steilhang seitlich ausweichen. */
export function terrainSteer(x: number, z: number, desired: number, side: number, blocked = terrainBlocked) {
  return pickHeading((px, pz) => blocked(x, z, x + (px - x) * 4, z + (pz - z) * 4), x, z, desired, side);
}

export function copHeading(x: number, z: number, tx: number, tz: number): number {
  const direct = Math.atan2(tx - x, tz - z), dist = Math.hypot(tx - x, tz - z);
  if (dist < 60 || isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) return direct;
  const rx = WILD_SNAP(x), rz = WILD_SNAP(z), ox = x - rx, oz = z - rz; // Abstand zur Nord-Süd- bzw. Ost-West-Straße
  const alongZ = Math.abs(ox) <= Math.abs(oz); // nächste Straße verläuft in z-Richtung
  const off = alongZ ? ox : oz;
  if (Math.abs(off) > 9) { // abseits: im flachen Winkel auf die Straße zufahren
    const ahead = alongZ ? tz - z : tx - x;
    return alongZ ? Math.atan2(-off, Math.sign(ahead || 1) * 14) : Math.atan2(Math.sign(ahead || 1) * 14, -off);
  }
  const ahead = alongZ ? tz - z : tx - x;
  if (Math.abs(ahead) < 25) return direct; // Ziel liegt quer: abbiegen
  const sgn = Math.sign(ahead);
  const side = Math.max(-1, Math.min(1, -off * 0.15)); // sanft zur Straßenmitte
  return alongZ ? Math.atan2(side, sgn) : Math.atan2(sgn, side);
}

/**
 * Verfolgung in der Stadt mit Rücksicht: Unter `CHASE_DIRECT` Metern fährt die Streife direkt auf den Spieler zu, sonst über
 * die Straßen (keine Abkürzung über Gehwege und Plätze). Höchsttempo in der Stadt `CHASE_CITY` × Höchstgeschwindigkeit, in
 * Kurven `CHASE_TURN` m/s. Vor Fußgängern und Zivilautos im Fahrweg wird gebremst und ausgewichen.
 */
/** Polizisten zu Fuß und Straßensperren sehen den Gesuchten nur aus der Nähe (m). */
export const OFFICER_SIGHT = 35, BLOCK_SIGHT = 45;
/** Spieler gilt als stehend (Tempo in m/s): Streifenwagen halten, Besatzung steigt aus und holt ihn heraus. */
export const STILL_SPEED = 3.5;
/** Besatzung steigt aus: Abstand zum stehenden Spieler, Wartezeit, Beamte je Wagen und höchstens so viele ausgestiegene gleichzeitig. */
/** So lange (s) wartet ein Streifenwagen nach der Fahndung auf seine Besatzung. */
export const BOARD_BACK_MAX = 14;
/** Ausgestiegene Beamte laufen zum Wagen zurück, wenn der Spieler so weit vom Wagen weg ist (m) oder so schnell flieht (m/s). */
export const RECALL_DIST = 48, RECALL_SPEED = 9;
export const DISMOUNT_DIST = 28, DISMOUNT_WAIT = 0.8, CREW_PER_CAR = 2;
/** Bonn: So weit (m) vom Gesuchten steigt die Besatzung aus, wenn der Wagen auf der Straße nicht näher kommt. */
export const ABGESESSEN = 95;
/** Steht er am Ende seines Wegs, steigt die Besatzung auch aus dieser Entfernung (m) aus: Der Gesuchte ist im Park, auf den Gleisen oder am Fluss. */
const AM_ENDE = 170;
/** Höchstens so viele Spezialkräfte gleichzeitig zu Fuß; Besatzung eines Wagens. */
export const KRAFT_MAX = 12;
const besatzung = (v: Vehicle) => v.spec.besatzung ?? CREW_PER_CAR;
/** Absuchen ohne Sicht: Umkreis um den letzten bekannten Ort (m), längste Zeit je Suchpunkt (s). */
export const SEARCH_R = 70, SEARCH_HOLD = 20;
export const CHASE_DIRECT = 45, CHASE_CITY = 0.85, CHASE_TURN = 10;
/** In Bonn fährt eine Streife bis auf diesen Abstand (m) auf der Fahrspur heran (`bonn/einsatzfahrt.ts`). */
const BONN_DIRECT = 30;
/** Fußgänger: Abstand (m), ab dem eine Streife vor ihnen anhält; Zivilautos: Sicherheitsabstand. */
export const PED_STOP = 3.5, CAR_GAP = 2.5;
/** Rangieren (unter `CREEP_BELOW` m/s) mit Passanten im Umkreis von `CREEP_NEAR` m: Schritttempo `CREEP` (unter der Unfallschwelle von 3 m/s). */
export const CREEP_BELOW = 6, CREEP_NEAR = 4.5, CREEP = 2.4;

/** Abstand zum nächsten Punkt im Fahrweg (Korridor der Länge `len` und halben Breite `hw` vor dem Wagen), sonst Infinity. */
export function clearAhead(x: number, z: number, heading: number, len: number, hw: number, pts: Iterable<{ x: number; z: number }>): number {
  const s = Math.sin(heading), c = Math.cos(heading);
  let best = Infinity;
  for (const p of pts) {
    const dx = p.x - x, dz = p.z - z, f = dx * s + dz * c;
    if (f <= 0 || f > len) continue;
    if (Math.abs(dx * c - dz * s) < hw && f < best) best = f;
  }
  return best;
}

/**
 * Wunschtempo einer Streife in der Stadt (m/s): Grenze für die Stadt, langsamer beim Einlenken und vor Kurven auf dem Weg,
 * Halt vor Fußgängern, Abstand zu Autos davor.
 */
export function chaseSpeedCap(maxSpeed: number, steerDelta: number, turnAhead: number, distToTurn: number, speed: number, pedDist: number, carDist: number, carLen: number, pedAround = Infinity): number {
  let cap = maxSpeed * CHASE_CITY;
  if (speed < CREEP_BELOW && pedAround < CREEP_NEAR) cap = Math.min(cap, CREEP);
  if (Math.abs(steerDelta) > 0.4) cap = Math.min(cap, CHASE_TURN);
  if (turnAhead > 0.6 && distToTurn < Math.max(14, speed * 1.6)) cap = Math.min(cap, CHASE_TURN);
  if (pedDist < Infinity) cap = Math.min(cap, Math.max(0, (pedDist - PED_STOP) * 1.3));
  if (carDist < Infinity) cap = Math.min(cap, Math.max(0, (carDist - carLen / 2 - CAR_GAP) * 1.4));
  return cap;
}

/** Wagen im Gelände, der sich nicht mehr nähert: nach `LOST_AFTER` Sekunden ohne 15 m Fortschritt gilt er als hängengeblieben. */
export const LOST_AFTER = 8;
/** Ab diesem Eigentempo (m/s) gilt ein Wagen ohne Annäherung als abgehängt, nicht als festgefahren. */
export const OUTRUN_SPEED = 6;
/** Pause (s), bevor ein abgehängter Streifenwagen ersetzt wird: sonst holt die Polizei durch Neuerzeugen auf (Gummiband). */
export const OUTRUN_RESPAWN = 12;
/** Ab diesem Tempo des Spielers kommt Verstärkung nicht mehr von vorn. */
export const AHEAD_SPAWN_MAX_SPEED = 14;
export function trackProgress(c: { bestDist: number; lostT: number }, dist: number, dt: number, speed = 0): boolean {
  if (dist < c.bestDist - 15) { c.bestDist = dist; c.lostT = 0; }
  else if (speed > OUTRUN_SPEED) { c.lostT = Math.max(0, c.lostT - dt); c.bestDist = Math.min(c.bestDist + dt * 20, dist); } // fährt flott, wird nur abgehängt: nicht festgefahren (sonst käme ein Ersatz näher am Spieler)
  else c.lostT += dt;
  return c.lostT > LOST_AFTER && dist > 60;
}

/** Zahl der Streifenwagen je Fahndungsstufe. */
/** Streifenwagen je Stern: bewusst knapp, sonst treiben die Wagen die Fahndung hoch und ein Entkommen wird unmöglich (Hubschrauber und Militär kommen separat). */
const COPS_BY_STARS = [0, 1, 1, 2, 3, 4];
export const copsForStars = (stars: number) => COPS_BY_STARS[Math.max(0, Math.min(5, Math.floor(stars)))];

const inCityAt = (x: number, z: number) => isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));

export class PoliceManager {
  readonly cops: Cop[] = [];
  readonly officers: Officer[] = [];
  /** Schuss eines Polizisten: Mündungsposition und Zielpunkt (der Spieler); das Geschoss erzeugt main.ts. */
  /** `hoch`: Höhe der Mündung über dem Boden, wenn er hinter Deckung auftaucht */
  onOfficerFire: Array<(x: number, z: number, tx: number, tz: number, army?: boolean, hoch?: number) => void> = [];
  /** Sekunden, in denen die Beamten nach einem Schuss des Spielers Deckung suchen (setzt `main.ts`). */
  unterFeuer = 0;
  private spawnTimer = 0;
  /** Tempo des Ziels im letzten Update (für die Spawnrichtung). */
  private targetSpeed = 0;
  private flash = 0;
  private stars = 0;
  /** Der Suchscheinwerfer leuchtet gerade (4-5 Sterne, Hubschrauber nah und mit freier Sicht auf den Spieler). */
  heliLit = false;
  /** Nachtstärke (0 Tag … 1 Nacht) für den Suchscheinwerfer, setzt `main.ts`. */
  night = 0;
  /** Der Spieler ist unter Dach versteckt (Tunnel, Parkhaus, Gebäude): der Hubschrauber verliert ihn (setzt main.ts). */
  playerHidden = false;
  /** Sichtlinie (Welt) von A nach B; setzt main.ts. Ohne Funktion gilt freie Sicht. */
  heliSight: ((ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean) | null = null;
  /** Sekunden, die der Spieler festgesetzt ist. */
  arrestTimer = 0;
  onBusted: Array<() => void> = [];
  /** Straßensperren: je drei Streifenwagen quer über die Straße, dahinter Polizisten. */
  readonly blocks: { x: number; z: number; cars: Cop[]; officers: Officer[]; decor: THREE.Group; strip?: { x: number; z: number; dx: number; dz: number } }[] = [];
  /** Letzter Ort, an dem die Polizei den Spieler gesehen hat; ohne Sicht suchen Wagen und Hubschrauber dort. */
  lastSeen: { x: number; z: number } | null = null;
  /** Fahndung läuft, aber die Polizei sieht den Spieler gerade nicht (sie sucht um `lastSeen`). */
  searching = false;
  /** Sekunden ohne Sicht auf den Spieler; nach 6 s schickt die Polizei keine frischen Wagen mehr. */
  private lostT = 0;
  private engaged = false;
  private sawAny = false;
  private prevStars = 0;
  /** Sichtlinie am Boden (A nach B), setzt main.ts; ohne Funktion gilt freie Sicht. */
  copLos: ((ax: number, az: number, bx: number, bz: number) => boolean) | null = null;
  /** Fahrtrichtung des Spielers (für Verstärkung von vorn und von der Seite). */
  private heading: { x: number; z: number } | null = null;
  /** Ein Fahrzeug ist in ein Nagelband gefahren. */
  onStrip: Array<(v: Vehicle) => void> = [];
  /** Von Streifenwagen geworfene Nagelbänder (ab 4 Sternen, siehe `spikeStrips.ts`). */
  readonly spikes: SpikeStrips;
  private blockTimer = 3;
  /** Polizeihubschrauber (ab 4 Sternen). */
  heli: PoliceHeli | null = null;
  /** Hubschrauber schießt: Position (x, y, z) und Ziel (x, z). */
  /** army = Kampfhubschrauber der Armee (feuert öfter und härter als der Polizeihubschrauber) */
  /** Abgeschossener Hubschrauber schlägt auf (Mitte, Armee?): Explosion und Fahndungsfolgen setzt das Spiel. */
  onHeliCrash: Array<(x: number, y: number, z: number, army: boolean) => void> = [];
  /** Wartezeit (s), bis nach einem Abschuss ein neuer Hubschrauber kommt. */
  heliCd = 0;
  armyCd = 0;
  onHeliFire: Array<(x: number, y: number, z: number, tx: number, tz: number, army?: boolean) => void> = [];
  /** Panzergranate abgefeuert (Mündung x, y, z, Ziel). */
  onTankFire: Array<(x: number, y: number, z: number, tx: number, tz: number) => void> = [];
  /** Polizist schlägt den Spieler (Schaden). */
  /** Polizist von einem Fahrzeug erfasst (killed = tot). */
  onRunOver: Array<(o: Officer, v: Vehicle, killed: boolean) => void> = [];
  onOfficerMelee: Array<(dmg: number) => void> = [];

  /** Polizeiwachen im Umkreis (setzt main.ts). An ihnen parken Streifenwagen, die bei Fahndung als Erste ausrücken. */
  stationsNear: ((x: number, z: number, r: number) => { x: number; z: number; big: boolean; bays?: { x: number; z: number; heading: number }[] }[]) | null = null;
  /** Vom Spieler gefahrenes Fahrzeug (setzt main.ts), damit ein Wachen-Streifenwagen nicht unter ihm ausrückt. */
  playerCar: Vehicle | null = null;
  /** Geparkte Streifenwagen an Wachen. */
  readonly idle: { v: Vehicle; key: string; kind: 'car' | 'tank' | 'armored' | 'parked' }[] = [];
  /** Das Militär rückt an (einmal je Fahndung). */
  onMilitary: Array<() => void> = [];
  /** In der Stadt rückt bald ein Panzer an (einmal je 5-Sterne-Phase, `TANK_WARN` Sekunden vorher). */
  onTankWarning: Array<() => void> = [];
  private milT = 0;
  /** Sekunden ununterbrochen auf 5 Sternen. */
  private fiveT = 0;
  private tankOk = true;
  private milSpawnT = 0;
  private forceKind: 'tank' | 'armored' | null = null;
  private idleTimer = 0;
  private px = 0;
  private pz = 0;

  /** Die Fahndung gilt einer schweren Tat (setzt main.ts aus Wanted.lethal). */
  lethal = true;
  /** Streife übernommen (Fahrzeug aus dem Alltagsverkehr lösen), setzt main.ts. */
  releasePatrol: ((v: Vehicle) => void) | null = null;
  /** Ein Polizist wird verletzt (schwere Tat). */
  onOfficerHurt: Array<() => void> = [];
  readonly investigations: InvestigationDesk;
  get szene() { return this.scene; }
  constructor(private scene: THREE.Scene, private vehicles: Vehicle[]) {
    this.investigations = new InvestigationDesk(this, scene, vehicles);
    this.spikes = new SpikeStrips(scene);
    this.spikes.onHit.push((v) => this.onStrip.forEach((f) => f(v)));
  }

  /** Hält an Wachen in der Nähe die vorgesehene Zahl Streifenwagen am Bordstein bereit (Hauptwache 3, kleine Wache 1). */
  private updateIdle(dt: number, px: number, pz: number) {
    for (let i = this.idle.length - 1; i >= 0; i--) { // entfernte, gefahrene oder zerstörte Wagen vergessen
      const e = this.idle[i];
      if (!this.vehicles.includes(e.v) || e.v.wrecked || e.v === this.playerCar || e.v.speed > 2) this.idle.splice(i, 1);
    }
    this.idleTimer -= dt;
    if (this.idleTimer > 0) return;
    this.idleTimer = 1.5;
    this.updateBase(px, pz);
    if (!this.stationsNear) return;
    for (const st of this.stationsNear(px, pz, 150)) {
      const key = `${Math.round(st.x)},${Math.round(st.z)}`, have = this.idle.filter((e) => e.key === key).length, want = st.big ? 3 : 1;
      for (let n = have; n < want; n++) {
        const free = (x: number, z: number) => !this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 3.2);
        const spot = st.bays ? st.bays.find((b) => free(b.x, b.z)) : freeParkingSpot(st.x + n * 6.5, st.z, free, this.curbBlocked);
        if (!spot) break;
        const v = new Vehicle(hier(POLICE_SPEC, spot.x, spot.z), spot.x, spot.z, spot.heading);
        v.disposable = true;
        this.scene.add(v.group);
        this.vehicles.push(v);
        this.idle.push({ v, key, kind: 'car' });
      }
      this.updateGuardPosts(st, key, px, pz);
    }
  }

  /** Vor jeder Wache stehen Beamte (Hauptwache 3, kleine 2); sie tauchen nur außer Sichtweite neu auf. */
  private updateGuardPosts(st: { x: number; z: number; big: boolean }, key: string, px: number, pz: number) {
    const want = st.big ? 3 : 2, have = this.officers.filter((o) => o.guard?.key === key).length;
    if (have >= want) return;
    const gz = st.z + (st.big ? 13 : 6) + 1.2;
    for (let n = have; n < want; n++) {
      const gx = st.x + (n % 2 ? 1 : -1) * (st.big ? 5 + 3 * Math.floor(n / 2) : 3);
      if (Math.hypot(gx - px, gz - pz) < 35) continue; // nicht vor den Augen des Spielers auftauchen
      const o = this.spawnOfficerAt(gx, gz, true);
      o.guard = { x: gx, z: gz, key };
      o.human.group.rotation.y = 0;
    }
  }

  /** Waffe ziehen oder wegstecken (Soldaten: Sturmgewehr, sonst Pistole); `aim`: im Anschlag. Vor `animate` aufrufen. */
  private arm(o: Officer, armed: boolean, aim: boolean) {
    const w = o.waffe ?? (o.army || o.soldier ? 'rifle' : 'pistol');
    if (!!o.armed !== armed) { o.armed = armed; o.human.hold(armed ? weaponMesh(w) : null); }
    o.human.setAim(armed && aim, AIM_POSES[w] ?? null);
  }

  /** Wache: steht am Posten, bei Fahndung und Reichweite zielt und schießt sie, sonst bleibt sie stehen. */
  private updateGuard(o: Officer, dt: number, stars: number, tx: number, tz: number, world: ChunkManager | null) {
    const g = o.human.group, dx = tx - o.x, dz = tz - o.z, dist = Math.hypot(dx, dz);
    if (dist > 260) { this.scene.remove(g); this.officers.splice(this.officers.indexOf(o), 1); return; }
    if (stars >= GUARD_MIN_STARS && dist < GUARD_RANGE) {
      g.rotation.y = Math.atan2(dx, dz);
      o.shootCd -= dt;
      if (o.shootCd <= 0 && dist < OFFICER_RANGE + 8) { o.shootCd = GUARD_CD[0] + Math.random() * GUARD_CD[1]; this.onOfficerFire.forEach((f) => f(o.x, o.z, tx, tz)); }
      this.arm(o, true, true);
    } else this.arm(o, false, false);
    o.human.animate(0, dt);
    g.position.set(o.x, groundHeight(o.x, o.z, g.position.y + 0.5), o.z);
    void world;
  }

  /** Eindringling in der Basis: main.ts erhöht die Fahndung. */
  onTrespass: Array<() => void> = [];
  /** Einsatzfreigabe des Fliegerhorsts: Wachen behandeln den Spieler nicht als Eindringling. */
  clearance = false;
  private soldierCool = 0;
  /** Passanten (vom Spiel gesetzt): Streifen bremsen und weichen ihnen aus. */
  bystanders: () => readonly { hp: number; human: { group: { position: { x: number; z: number } } } }[] = () => [];
  private trespassT = 0;

  /** Wachsoldat der Basis: patrouilliert zwischen Wegpunkten; wer die Basis betritt, wird beschossen. Gibt zurück, ob er gerade einen Eindringling bekämpft. */
  private updateSoldier(o: Officer, dt: number, tx: number, tz: number, world: ChunkManager | null): boolean {
    const g = o.human.group, dx = tx - o.x, dz = tz - o.z, dist = Math.hypot(dx, dz);
    const trespass = !this.clearance && tx > BASE.x0 - 4 && tx < BASE.x1 + 4 && tz > BASE.z0 - 4 && tz < BASE.z1 + 4;
    let speed = 0, ang = g.rotation.y;
    this.arm(o, true, trespass && dist < OFFICER_RANGE + 12);
    if (trespass && dist < 160) {
      ang = Math.atan2(dx, dz);
      speed = dist > 12 ? 5 : 0;
      o.shootCd -= dt;
      if (dist < OFFICER_RANGE + 12 && o.shootCd <= 0) { o.shootCd = 1.3 + Math.random() * 0.8; this.onOfficerFire.forEach((f) => f(o.x, o.z, tx, tz)); }
    } else {
      const w = BASE_PATROL[(o.wp ?? 0) % BASE_PATROL.length];
      if (Math.hypot(w.x - o.x, w.z - o.z) < 1.6) o.wp = ((o.wp ?? 0) + 1) % BASE_PATROL.length;
      ang = Math.atan2(w.x - o.x, w.z - o.z);
      speed = 1.9;
    }
    if (speed > 0) { o.x += Math.sin(ang) * speed * dt; o.z += Math.cos(ang) * speed * dt; }
    g.rotation.y = ang;
    g.position.set(o.x, groundHeight(o.x, o.z, g.position.y + 0.5), o.z);
    if (world) { world.resolveCollisions(g.position, 0.45); o.x = g.position.x; o.z = g.position.z; }
    o.human.animate(speed, dt);
    return trespass && dist < 160;
  }

  /** Stellt Panzer und gepanzerte SUVs auf die Stellplätze der Militärbasis und sechs Wachsoldaten auf Streife, solange der Spieler in der Nähe ist. */
  private updateBase(px: number, pz: number) {
    if (Math.hypot(px - BASE_CENTER.x, pz - BASE_CENTER.z) > 230) return;
    this.soldierCool -= 1.5;
    const guards = this.officers.filter((o) => o.soldier).length;
    if (guards < 6 && this.soldierCool <= 0) {
      const w = BASE_PATROL[guards % BASE_PATROL.length];
      const o = this.spawnOfficerAt(w.x, w.z, true, true);
      o.soldier = true; o.post = false; o.army = undefined; o.wp = guards; o.hp = OFFICER_HP * 1.5;
    }
    BASE_SPOTS.forEach((sp, n) => {
      const key = `base${n}`;
      if (this.idle.some((e) => e.key === key) || this.vehicles.some((v) => Math.hypot(v.x - sp.x, v.z - sp.z) < 4)) return;
      const v = new Vehicle(sp.kind === 'tank' ? TANK_SPEC : sp.kind === 'armored' ? ARMORED_SPEC : MIL_PARK[sp.kind], sp.x, sp.z, sp.heading);
      v.disposable = true;
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.idle.push({ v, key, kind: sp.kind === 'tank' || sp.kind === 'armored' ? sp.kind : 'parked' }); // der übrige Fuhrpark rückt nicht aus
    });
  }

  /** Nächster geparkter Wagen der Art `kind`, der ausrücken kann (35 bis 420 m, Panzer bis 700 m vom Ziel). */
  /** Aus- und Einrücken an der Wache (von `main.ts` gesetzt, nachgeladen: `traffic/stationRuns.ts`). */
  stationHook?: { stage: (v: Vehicle, tx: number, tz: number) => boolean; walkIn: (v: Vehicle) => void };

  isIdle(v: Vehicle) { return this.idle.some((e) => e.v === v && e.kind === 'car' && v !== this.playerCar); }
  removeIdle(v: Vehicle) { const i = this.idle.findIndex((e) => e.v === v); if (i >= 0) this.idle.splice(i, 1); }
  /** Heimgekehrten Streifenwagen wieder als geparkten Wagen der Wache bei (x, z) führen. */
  parkIdle(v: Vehicle, x: number, z: number) {
    this.removeIdle(v);
    this.idle.push({ v, key: `${Math.round(x)},${Math.round(z)}`, kind: 'car' });
  }

  private takeIdle(px: number, pz: number, kind: 'car' | 'tank' | 'armored' = 'car'): Vehicle | null {
    let best = -1, bd = kind === 'car' ? 420 : 700;
    this.idle.forEach((e, i) => {
      const d = Math.hypot(e.v.x - px, e.v.z - pz);
      if (e.kind === kind && d > 35 && d < bd && e.v !== this.playerCar && e.v.speed < 0.5 && !e.v.wrecked) { best = i; bd = d; }
    });
    return best < 0 ? null : this.idle.splice(best, 1)[0].v;
  }

  get count() { return this.cops.length; }
  get officerCount() { return this.officers.filter((o) => o.state === 'run' && !o.post && !o.soldier && !o.army && !o.invest && !o.guard && !o.kraft).length; }
  private get kraftCount() { return this.officers.filter((o) => o.kraft && o.state === 'run').length; }
  /** Kräfte der Stadt, in der die Fahndung läuft (Bonn), sonst null. */
  private orts: OrtsKraefte | null = null;

  /** Schaden an einem Polizisten. 'killed', wenn er dadurch zu Boden geht. */
  damageOfficer(o: Officer, amount: number, opts: { stun?: number; npc?: boolean } = {}): 'hit' | 'killed' {
    if (o.state !== 'run') return 'hit';
    if (!opts.npc) this.onOfficerHurt.forEach((fn) => fn()); // npc: Unfall, Strafe regelt onRunOver (nur Spielerwagen)
    o.hp -= amount;
    if (o.hp > 0 && !opts.stun) return 'hit';
    o.state = 'down';
    o.downT = 0;
    o.stun = o.hp > 0 ? opts.stun : 0;
    return o.hp > 0 ? 'hit' : 'killed';
  }

  /** Niedergeschlagenen (noch lebenden) Polizisten oder Soldaten fesseln und ausnehmen; Beute in Dollar, 0 wenn nicht möglich. */
  cuff(o: Officer): number {
    if (o.state !== 'down' || o.hp <= 0 || o.cuffed) return 0;
    o.cuffed = true;
    return (o.army || o.soldier ? 250 : 120) + Math.floor(Math.random() * 180);
  }

  /** Nächster niedergeschlagener, noch lebender, nicht gefesselter Beamter in Reichweite. */
  cuffable(x: number, z: number, reach = 2.2): Officer | null {
    let best: Officer | null = null, bd = reach;
    for (const o of this.officers) {
      if (o.state !== 'down' || o.hp <= 0 || o.cuffed) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bd) { best = o; bd = d; }
    }
    return best;
  }

  private spawnOfficer(px: number, pz: number) {
    const ang = Math.random() * Math.PI * 2, dist = 45 + Math.random() * 25;
    this.spawnOfficerAt(px + Math.cos(ang) * dist, pz + Math.sin(ang) * dist, false);
  }

  spawnOfficerAt(x: number, z: number, post: boolean, army = false, y = Infinity, fbi = false, kraft?: KraftArt): Officer { // y: Höhe, aus der er kommt (unter oder auf einer Brücke)
    const [ni, nj] = post ? [0, 0] as [number, number] : nearestNode(x, z), weg = !post && inBonn(x, z) ? bonnTown.walk?.point(x, z) ?? { x, z } : null; // Streife startet auf dem Gehweg, Posten genau am Platz
    const sx = weg ? weg.x : post ? x : nodeCoord(ni), sz = weg ? weg.z : post ? z : nodeCoord(nj);
    const K = kraft && kraefteHier(sx, sz), human = K ? K.figur(kraft!, sx * 0.0137 + sz * 0.0731) : createHuman({ ...(fbi ? agentLook(sx * 0.0137 + sz * 0.0731 + 0.2) : army ? { shirt: 0x4a5a3a, pants: 0x3a4630, skin: 0xe8be96, scale: 1.1, hair: 0x2a2218, hairStyle: 3, top: 2, accent: 0x3a4630, vest: 0x333d28 } : { shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4, vest: 0x181c22, ...hier(POLICE_SPEC, sx, sz).tracht }), ...uniformTraits(sx * 0.0137 + sz * 0.0731) });
    human.group.position.set(sx, groundHeight(sx, sz, y), sz);
    this.scene.add(human.group);
    const o: Officer = { human, hp: OFFICER_HP, x: sx, z: sz, state: 'run', downT: 0, shootCd: 1 + Math.random(), side: 0, node: post ? nearestNode(sx, sz) : [ni, nj], post, army: army || undefined };
    if (K) { o.kraft = kraft; o.waffe = kraft === 'gsg9' ? 'rifle' : 'smg'; o.hp = OFFICER_HP * (kraft === 'gsg9' ? 2.2 : 1.9); }
    this.officers.push(o);
    return o;
  }

  /** Nagelband-Einsatz beenden: Klappe weg, Beamter steigt wieder ein (oder bleibt liegen, wenn er gefallen ist); Pause bis zum nächsten Einsatz. */
  private endSpike(c: Cop, rest = 8) {
    if (!c.spike) return;
    c.spike.lid?.dispose();
    const o = c.spikeOfficer;
    if (o && o.state === 'run') { o.human.hold(null); this.scene.remove(o.human.group); const k = this.officers.indexOf(o); if (k >= 0) this.officers.splice(k, 1); }
    else if (o) o.spiker = false;
    c.spike = undefined; c.spikeOfficer = undefined; c.spikeWay = undefined;
    this.spikes.rest(rest);
  }

  /** Ein Schritt des Beamten Richtung `to` (3,2 m/s); wahr, wenn er angekommen ist. */
  private walkTo(o: Officer, to: { x: number; z: number }, dt: number, world: ChunkManager | null) {
    const g = o.human.group, bx = to.x - o.x, bz = to.z - o.z, bd = Math.hypot(bx, bz);
    if (bd < 0.25) { o.human.animate(0, dt); return true; }
    const st = Math.min(bd, 3.2 * dt);
    o.x += (bx / bd) * st; o.z += (bz / bd) * st;
    g.rotation.y = Math.atan2(bx, bz); g.position.set(o.x, groundHeight(o.x, o.z, g.position.y + 0.5), o.z);
    if (world) { world.resolveCollisions(g.position, 0.4); o.x = g.position.x; o.z = g.position.z; }
    o.human.animate(3.2, dt);
    return false;
  }

  /**
   * Nagelband-Einsatz eines Streifenwagens weit vor dem Spieler: bremsen bis zum Stand, Beamter steigt links aus, geht um die Heckecke
   * zum Kofferraum, öffnet ihn, nimmt das Band, schließt, wartet auf den Spieler und wirft es aus der Hand quer über die Fahrbahn,
   * danach geht er zurück und steigt wieder ein. Wahr, wenn der Wagen in diesem Bild schon bewegt wurde.
   */
  private runSpike(c: Cop, dt: number, stars: number, tx: number, tz: number, targetSpeed: number, world: ChunkManager | null): boolean {
    const j = c.spike!, v = c.vehicle, T = SPIKE_TIMES, o = c.spikeOfficer;
    j.t += dt;
    if (stars < 4 && j.phase !== 'back') { if (!o) { this.endSpike(c, 2); return false; } j.phase = 'back'; j.t = 0; c.spikeWay = undefined; } // neuer Weg zur Tür: Der alte ist am Kofferraum schon zu Ende gegangen
    if (o && (o.state !== 'run' || o.hp <= 0)) { this.endSpike(c, 12); return false; } // Beamter gefallen: Einsatz vorbei
    const hold = () => v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
    const way = trunkWalk(v);
    if (j.phase === 'brake') {
      v.update(dt, { throttle: v.speed > 2 ? -1 : 0, steer: 0, handbrake: v.speed < 4 }, world);
      if (Math.abs(v.speed) < 0.6) {
        const to = way.door, ox = this.spawnOfficerAt(to.x, to.z, true, false, v.group.position.y + 0.5);
        ox.post = false; ox.spiker = true; c.spikeOfficer = ox; c.spikeWay = [way.corner, way.trunk];
        j.phase = 'walk'; j.t = 0;
      } else if (j.t > T.brakeMax) this.endSpike(c, 4);
      return true;
    }
    hold();
    if (!o) { this.endSpike(c, 4); return true; }
    const g = o.human.group;
    switch (j.phase) {
      case 'walk': {
        const wp = c.spikeWay![0];
        if (this.walkTo(o, wp, dt, world)) c.spikeWay!.shift();
        if (!c.spikeWay!.length) { j.phase = 'open'; j.t = 0; j.lid = new TrunkLid(v); }
        else if (j.t > 10) this.endSpike(c, 4);
        break;
      }
      case 'open': {
        g.rotation.y = v.heading; const k = Math.min(1, j.t / T.open);
        j.lid?.set(k * k * (3 - 2 * k)); o.human.animate(0, dt);
        if (j.t >= T.open) { j.phase = 'take'; j.t = 0; }
        break;
      }
      case 'take': {
        g.rotation.y = v.heading; const k = Math.min(1, j.t / T.take);
        o.human.crouch(0.5 * Math.sin(Math.PI * k)); o.human.animate(0, dt);
        if (k > 0.5 && !j.roll) { j.roll = buildRoll(); o.human.hold(j.roll); }
        if (j.t >= T.take) { o.human.crouch(0); j.phase = 'wait'; j.t = 0; }
        break;
      }
      case 'wait': {
        if (j.lid) { const k = Math.max(0, 1 - j.t / 0.6); j.lid.set(k * k * (3 - 2 * k)); if (k === 0) { j.lid.dispose(); j.lid = null; } }
        const dir = this.heading ?? this.lastHeading, land = dir ? throwLanding(o, { x: tx, z: tz }, dir) : null;
        g.rotation.y = Math.atan2(tx - o.x, tz - o.z); o.human.animate(0, dt);
        if (!land || j.t > T.waitMax) { j.phase = 'back'; j.t = 0; c.spikeWay = [way.corner, way.door]; }
        else if (j.t > 0.6 && targetSpeed > 5 && throwNow(land.along, targetSpeed, SPIKE_FLIGHT)) { j.aim = land; j.phase = 'throw'; j.t = 0; j.stepped = false; }
        break;
      }
      case 'throw': {
        const a = j.aim!;
        g.rotation.y = Math.atan2(a.x - o.x, a.z - o.z);
        o.human.punch(Math.min(1, j.t / T.throw), 0); o.human.animate(0, dt);
        if (j.t >= T.release && !j.stepped) {
          j.stepped = true; o.human.hold(null); j.roll = null;
          this.spikes.throwFrom({ x: o.x, z: o.z, y: g.position.y + 1.5 }, a);
        }
        if (j.t >= T.throw + 0.35) { j.phase = 'back'; j.t = 0; c.spikeWay = [way.corner, way.door]; }
        break;
      }
      case 'back': {
        c.spikeWay ??= [way.corner, way.door];
        o.human.punch(0, 0);
        if (this.walkTo(o, c.spikeWay[0], dt, world)) c.spikeWay.shift();
        if (!c.spikeWay.length || j.t > 12) this.endSpike(c, j.stepped ? 0 : 6);
        break;
      }
    }
    return true;
  }

  /** Ein Beamter ist wieder eingestiegen. */
  private board(c: Cop) {
    c.crewOut = Math.max(0, (c.crewOut ?? 0) - 1); c.vehicle.crewOut = c.crewOut;
    c.dismountT = 0;
  }

  /** Beide Beamten sind ausgestiegen und keiner kommt zurück: der Wagen bleibt ohne Fahrer stehen (wegräumbar). */
  private abandon(i: number, c: Cop) {
    setBeacon(c, 0);
    c.glowR?.removeFromParent(); c.glowB?.removeFromParent();
    c.vehicle.aiControlled = false; c.vehicle.disposable = true;
    this.cops.splice(i, 1);
  }

  /** Streifenwagen steht beim stehenden Spieler: Beamte steigen links und rechts aus und laufen zu ihm. */
  private dismount(c: Cop, dt: number) {
    c.dismountT = (c.dismountT ?? 0) + dt;
    if (c.dismountT < DISMOUNT_WAIT * ((c.crewOut ?? 0) + 1)) return;
    const v = c.vehicle, kraft = v.spec.kraft, n = c.crewOut ?? 0, side = n % 2 ? 1 : -1, off = v.spec.width / 2 + 0.7, zurueck = 0.4 + (n > 1 ? 1.5 : 0);
    if (kraft ? this.kraftCount >= KRAFT_MAX : this.officerCount >= pursuersForStars(this.stars)) return;
    const o = this.spawnOfficerAt(v.x + Math.cos(v.heading) * off * side - Math.sin(v.heading) * zurueck, v.z - Math.sin(v.heading) * off * side - Math.cos(v.heading) * zurueck, true, false, v.group.position.y + 0.5, v.spec === FBI_SPEC, kraft);
    o.post = false; o.fromCar = true; o.car = v;
    c.crewOut = (c.crewOut ?? 0) + 1; c.vehicle.crewOut = c.crewOut;
  }

  private updateOfficers(dt: number, stars: number, tx: number, tz: number, targetSpeed: number, world: ChunkManager | null): boolean {
    const want = officersForStars(stars);
    const mode = officerMode(stars, this.lethal);
    let arresting = false; const K = this.orts, G = gelaende.an; this.unterFeuer = Math.max(0, this.unterFeuer - dt);
    const near = (o: Officer) => Math.hypot(tx - o.x, tz - o.z);
    const shooters = new Set(this.officers.filter((o) => o.state === 'run' && !o.invest && !o.guard && !o.soldier && near(o) < OFFICER_RANGE && (!K || K.schiesst(o))).sort((a, b) => near(a) - near(b)).slice(0, shootersForStars(stars)));
    if (this.officerCount < want && Math.random() < dt * 0.8 && (!this.engaged || this.lostT < 6 || this.sawAny)) this.spawnOfficer(this.searching && this.lastSeen ? this.lastSeen.x : tx, this.searching && this.lastSeen ? this.lastSeen.z : tz); // nach dem Abhängen keine frischen Polizisten; ohne Sicht nur am letzten bekannten Ort
    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i], g = o.human.group;
      const dx = tx - o.x, dz = tz - o.z, dist = Math.hypot(dx, dz);
      if (o.state === 'down') {
        if (o.taktik) { o.taktik = undefined; o.human.crouch(0); o.human.handsUp(0); g.position.y = groundHeight(o.x, o.z, g.position.y + 0.5); } // fällt von der Mauer
        o.downT += dt;
        o.human.fall(Math.min(1, o.downT / 0.35));
        if (o.cuffed) { if (o.downT > 20) { this.scene.remove(g); this.officers.splice(i, 1); } continue; } // gefesselt: bleibt liegen
        if (o.hp > 0) { // niedergeschlagen: steht wieder auf
          if (o.downT > (o.stun ?? 2)) { o.state = 'run'; o.human.fall(0); }
        } else if (!o.taken && (o.downT > OFFICER_CORPSE_STAY || (o.downT > 6 && dist > 160))) { if (o.soldier) this.soldierCool = 25; this.scene.remove(g); this.officers.splice(i, 1); }
        continue;
      }
      if (o.state === 'run') { // überfahren
        for (const v of this.vehicles) { // auch Streifenwagen der Kollegen (nur nie der eigene)
          if (Math.abs(v.speed) < 3 || v.wrecked || v === o.car || v.staged || Math.abs(v.group.position.y - g.position.y) > 2.2) continue;
          const vx = o.x - v.x, vz = o.z - v.z;
          if (Math.abs(vx) > 6 || Math.abs(vz) > 6) continue;
          const sn = Math.sin(v.heading), cs = Math.cos(v.heading);
          const lx = vx * -cs + vz * sn, lz = vx * sn + vz * cs;
          if (Math.abs(lx) < v.spec.width / 2 + 0.3 && Math.abs(lz) < v.spec.length / 2 + 0.3) {
            if (this.orts && v !== this.playerCar && this.cops.some((c) => c.vehicle === v)) { const s = (lx < 0 ? -1 : 1) * 4 * dt; o.x -= cs * s; o.z += sn * s; continue; } // Kollege am Steuer: Er tritt zur Seite
            const res = this.damageOfficer(o, Math.abs(v.speed) * 5, { stun: 2.5, npc: true }); // Strafe nur für den Spielerwagen, über onRunOver
            this.onRunOver.forEach((f) => f(o, v, res === 'killed'));
            break;
          }
        }
        if ((o.state as string) === 'down') continue;
      }
      if (o.spiker) { if (!this.cops.some((k) => k.spikeOfficer === o)) { this.scene.remove(g); this.officers.splice(i, 1); } continue; } // Nagelband-Einsatz: gesteuert von `runSpike`
      if (o.invest) continue; // Ermittler: Bewegung in Investigations
      if (o.guard) { this.updateGuard(o, dt, stars, tx, tz, world); continue; }
      if (o.soldier) {
        if (this.updateSoldier(o, dt, tx, tz, world)) { this.trespassT -= dt; if (this.trespassT <= 0) { this.trespassT = 2; this.onTrespass.forEach((f) => f()); } }
        else if (dist > 400) { this.scene.remove(g); this.officers.splice(i, 1); }
        continue;
      }
      const own = o.fromCar && o.car ? this.cops.find((k) => k.vehicle === o.car) : undefined; // gestohlene oder zerstörte Wagen zählen nicht
      const recall = !!own && !own.vehicle.wrecked && (stars < 1 || targetSpeed > RECALL_SPEED || Math.hypot(own.vehicle.x - tx, own.vehicle.z - tz) > (this.orts ? (own.amEnde ? AM_ENDE : ABGESESSEN) + 15 : RECALL_DIST));
      if (!recall) o.backT = 0;
      if (recall && o.car) { // Fahndung vorbei oder Spieler fort: zurück zum Streifenwagen und einsteigen
        o.backT = (o.backT ?? 0) + dt;
        const bx = o.car.x - o.x, bz = o.car.z - o.z, bd = Math.hypot(bx, bz);
        if (bd < 1.8 || o.backT >= BOARD_BACK_MAX) { this.board(own!); this.scene.remove(g); this.officers.splice(i, 1); continue; }
        o.human.setAim(false); o.human.hold(null);
        o.x += (bx / bd) * 3.2 * dt; o.z += (bz / bd) * 3.2 * dt;
        g.rotation.y = Math.atan2(bx, bz); g.position.set(o.x, groundHeight(o.x, o.z, g.position.y + 0.5), o.z);
        o.human.animate(3.2, dt);
        continue;
      }
      if (stars < 1 || (dist > 170 && !o.post)) { if (own) this.board(own); this.scene.remove(g); this.officers.splice(i, 1); continue; }
      if (o.post && dist < 16) o.post = false; // Spieler kommt nah: Posten greift an
      // Bewaffnet: bis ca. 9 m laufen, stehen bleiben und schießen. Nur Nahkampf (1 Stern): bis auf Schlagweite heran. Bei langsamem Ziel festnehmen
      const plan = K?.auftrag(o) ?? null, zx = plan ? plan.x : tx, zz = plan ? plan.z : tz, platz = G?.deckung(o, o.human, g.position.y, tx, tz, dt, !plan && !o.kraft && !o.post && mode === 'armed' && this.unterFeuer > 0 && dist > 5 && !o.taktik?.y) ?? null, kletter = platz || o.post ? null : G?.klettern(o, o.human, g.position.y, zx, zz, dt) ?? null, wx = (platz ?? { x: zx }).x - o.x, wz = (platz ?? { z: zz }).z - o.z, weg = Math.hypot(wx, wz); // Bonn: Platz im Trupp oder an der Absperrung statt des Spielers
      if (kletter === 'klettert') { this.arm(o, mode === 'armed', false); continue; }
      const stopDist = platz ? 0.3 : plan ? plan.halt : mode === 'melee' || targetSpeed < STILL_SPEED ? 1.2 : 9; // steht der Spieler still, gehen auch bewaffnete bis an den Wagen, um ihn herauszuziehen
      const speed = !o.post && weg > stopDist ? plan ? Math.min(plan.tempo, Math.max(0.8, (weg - stopDist) * (o.kraft ? 8 : 3))) : 4.6 : 0;
      if (speed > 0) {
        let desired = Math.atan2(wx, wz); let bonn = inBonn(o.x, o.z) && weg > 3;
        const wall = () => { for (let m = 1; m < weg - 1; m += 0.8) if (world!.pushOutCircle(o.x + (wx / weg) * m, o.z + (wz / weg) * m, 0.3, g.position.y)) return true; return false; };
        if (bonn && weg <= 70) { // Sichtweite: geradewegs (auch über Wiesen und Plätze), außer eine Mauer steht dazwischen
          if (world && (o.wallT = (o.wallT ?? 0) - dt) <= 0) { o.wallT = 0.4 + Math.random() * 0.2 + weg * 0.015; o.walled = wall(); }
          bonn = !!o.walled;
        }
        if (kletter === 'gerade') bonn = false; // über die Mauer statt außen herum
        if (bonn) desired = footHeading(o, zx, zz, dt);
        if (bonn && weg > 16) { // aus einem geschlossenen Hof führt kein Weg heraus: Er macht einem neuen Platz, der woanders entsteht
          if (!o.seat || Math.hypot(o.x - o.seat.x, o.z - o.seat.z) > 5) o.seat = { x: o.x, z: o.z, t: 0 };
          else if ((o.seat.t += dt) > 4 && !o.fromCar && !own && (dist > 40 || (world && wall()))) { this.scene.remove(g); this.officers.splice(i, 1); continue; }
        }
        else if (dist > 16 && !o.fromCar && !K && !platz && !kletter) {
          // Weit weg: dem Gehwegraster Richtung Spieler folgen
          let [ni, nj] = o.node;
          if (Math.hypot(nodeCoord(ni) - o.x, nodeCoord(nj) - o.z) < 0.9) {
            const [gi, gj] = nearestNode(tx, tz);
            o.node = stepToward(ni, nj, gi, gj);
            [ni, nj] = o.node;
          }
          desired = Math.atan2(nodeCoord(ni) - o.x, nodeCoord(nj) - o.z);
        }
        const h = world && !kletter && (dist <= 16 || o.fromCar || bonn || o.kraft) ? pickHeading((bx, bz) => !!world.pushOutCircle(bx, bz, 0.7, g.position.y), o.x, o.z, desired, o.side) : { angle: desired, side: 0 };
        o.side = h.side;
        o.x += Math.sin(h.angle) * speed * dt;
        o.z += Math.cos(h.angle) * speed * dt;
        g.rotation.y = h.angle;
      } else g.rotation.y = Math.atan2(dx, dz);
      g.position.set(o.x, groundHeight(o.x, o.z, g.position.y + 0.5), o.z);
      if (world) { world.resolveCollisions(g.position, 0.45); o.x = g.position.x; o.z = g.position.z; }
      this.arm(o, mode === 'armed', (platz ? platz.da && platz.auf : plan ? plan.zielt : speed === 0) && dist < OFFICER_RANGE + (o.kraft ? 8 : 0) && dist >= OFFICER_PUNCH_RANGE);
      if (plan?.zielt && speed > 0 && dist < 14) g.rotation.y = Math.atan2(dx, dz); // im Anschlag bleibt der Blick auf dem Gesuchten
      o.human.animate(speed, dt); K?.haltung(o, dt);
      o.shootCd -= dt;
      // Nahkampf: Schlag mit der Faust, wenn der Spieler in Reichweite ist (auch bewaffnete Polizisten schlagen aus der Nähe)
      o.meleeCd = (o.meleeCd ?? 0.6) - dt;
      if (dist < OFFICER_PUNCH_RANGE && o.meleeCd <= 0 && !K?.umstellt?.()) {
        o.meleeCd = 1.2;
        o.punchT = 1;
        this.onOfficerMelee.forEach((f) => f(OFFICER_PUNCH_DAMAGE));
      }
      if ((o.punchT ?? 0) > 0) { o.punchT = Math.max(0, (o.punchT ?? 0) - dt * 3); o.human.punch(1 - (o.punchT ?? 0), 0); }
      if (mode === 'armed' && shooters.has(o) && (!platz || (platz.da && platz.auf)) && dist < OFFICER_RANGE && dist >= OFFICER_PUNCH_RANGE && o.shootCd <= 0 && (this.lethal || targetSpeed >= STILL_SPEED)) { // bei Verhaftung ohne schwere Tat wird nicht geschossen
        o.shootCd = (o.army ? 1.0 : o.kraft ? 1.3 : 2) + Math.random() * (o.army ? 0.7 : 1.2); if (o.kraft && o.waffe !== 'pistol') o.salve = 0.12;
        this.onOfficerFire.forEach((f) => f(o.x, o.z, tx, tz, !!o.army, platz ? MUENDUNG : undefined));
      }
      if (o.salve && (o.salve -= dt) <= 0) { o.salve = 0; o.human.kick(1); this.onOfficerFire.forEach((f) => f(o.x, o.z, tx, tz)); } // Feuerstoß: zweiter Schuss
      if (dist < 3 && targetSpeed < STILL_SPEED) arresting = true;
    }
    return arresting;
  }

  /** Tat melden (Mord, Überfall): ein Streifenwagen fährt mit Blaulicht zum Tatort und ermittelt. */
  /** Streife zum Ort schicken; `accident`: Tatort mit Leitkegeln absperren (Unfall, Laden-Überfall). */
  report(x: number, z: number, accident = false) { return this.investigations.report(x, z, accident); }
  /** Hinweis (Zeuge, Kamera): die Polizei sucht ab jetzt um diesen Ort, solange sie den Spieler nicht selbst sieht. */
  tip(x: number, z: number) { this.lastSeen = { x, z }; }

  /**
   * Suchpunkt einer Streife: zuerst der gemeldete Ort selbst, danach zufällige Punkte auf Straßen im Umkreis von `SEARCH_R`
   * (Straßenmitten liegen bei i·62+55). Neuer Punkt, wenn erreicht, nach `SEARCH_HOLD` s oder wenn sich der Ort verschiebt.
   */
  private searchPoint(c: Cop, cx: number, cz: number, dt: number) {
    const v = c.vehicle, s = c.search;
    const moved = !s || Math.hypot(s.cx - cx, s.cz - cz) > 30;
    if (moved) { c.search = { x: cx, z: cz, cx, cz, t: 0 }; return c.search; }
    s.t += dt;
    if (Math.hypot(s.x - v.x, s.z - v.z) < 16 || s.t > SEARCH_HOLD) {
      const p = this.orts?.suchpunkt(this.cops.indexOf(c), this.cops.length, cx, cz); if (p) { s.x = p.x; s.z = p.z; s.t = 0; return s; }
      const line = ROAD_SNAP;
      const rx = cx + (Math.random() * 2 - 1) * SEARCH_R, rz = cz + (Math.random() * 2 - 1) * SEARCH_R;
      if (Math.random() < 0.5) { s.x = line(rx); s.z = rz; } else { s.x = rx; s.z = line(rz); }
      s.t = 0;
    }
    return s;
  }

  /** Blaulicht eines Wagens (0 aus, 1 rot, 2 blau). */
  setBeaconPhase(c: Cop, phase: 0 | 1 | 2) { setBeacon(c, phase); }

  /** Nächster geparkter Streifenwagen an einer Wache (bis 700 m), wird aus der Parkliste genommen. */
  dispatchIdle(x: number, z: number): Vehicle | null {
    let best = -1, bd = 700;
    this.idle.forEach((e, i) => {
      const d = Math.hypot(e.v.x - x, e.v.z - z);
      if (e.kind === 'car' && e.v !== this.playerCar && e.v.speed < 0.5 && !e.v.wrecked && d < bd) { best = i; bd = d; }
    });
    if (best < 0) return null;
    const v = this.idle.splice(best, 1)[0].v;
    this.stationHook?.stage(v, x, z);
    return v;
  }

  /** Streifenwagen im Alltagsverkehr (fährt ohne Fahndung seine Runden). */
  isPatrol(v: Vehicle) {
    return istStreife(v.spec) && v.aiControlled && !v.wrecked && !v.staged && !this.cops.some((c) => c.vehicle === v) && !this.investigations.hasCar(v) && !this.idle.some((e) => e.v === v) && !this.blocks.some((b) => b.cars.some((c) => c.vehicle === v));
  }

  isCop(v: Vehicle) { return this.cops.some((c) => c.vehicle === v) || this.investigations.hasCar(v) || this.isPatrol(v) || this.blocks.some((b) => b.cars.some((c) => c.vehicle === v)); }

  /** Sieht ein Streifenwagen oder Polizist den Punkt? Nah genug (`range`) und `los` meldet freie Sichtlinie. */
  sees(x: number, z: number, range: number, los: (ax: number, az: number, bx: number, bz: number) => boolean, includeBlocks = true, includeOfficers = true) {
    const ok = (ax: number, az: number) => Math.hypot(ax - x, az - z) < range && los(ax, az, x, z);
    for (const c of this.cops) if (ok(c.vehicle.x, c.vehicle.z)) return true;
    if (includeBlocks) for (const b of this.blocks) for (const c of b.cars) if (ok(c.vehicle.x, c.vehicle.z)) return true;
    if (includeOfficers) for (const o of this.officers) if (ok(o.x, o.z)) return true;
    return false;
  }

  /** Sichtweite der Polizei: 1 = klar, kleiner bei Nebel und Sandsturm (setzt `main.ts`). */
  sight = 1;
  /** Tarnung des Spielers (1 = keine): In einem unbekannten Wagen erkennt ihn die Polizei nur aus diesem Anteil der Entfernung (`gameplay/plateWatch.ts`). */
  cover = 1;
  /**
   * Sieht die Polizei den gesuchten Spieler gerade (hält die Fahndung am Laufen)? Streifenwagen bis 70 m, Polizisten zu Fuß und
   * Sperren nur aus der Nähe (sie erscheinen laufend um den Spieler und würden sonst jedes Abkühlen verhindern), Hubschrauber mit
   * Scheinwerfer bis `HELI_HOLD`.
   */
  seesPlayer(x: number, z: number) {
    const los = this.copLos ?? (() => true);
    const near = this.sight * this.cover;
    if (this.sees(x, z, 70 * near, los, false, false)) return true;
    if (this.officers.some((o) => o.state === 'run' && !o.soldier && Math.hypot(o.x - x, o.z - z) < OFFICER_SIGHT * near && los(o.x, o.z, x, z))) return true;
    if (this.blocks.some((b) => b.cars.some((c) => Math.hypot(c.vehicle.x - x, c.vehicle.z - z) < BLOCK_SIGHT * near && los(c.vehicle.x, c.vehicle.z, x, z)))) return true;
    return this.heliLit && this.heliDistance(x, z) < HELI_HOLD * near;
  }

  /** Hat ein Polizist (zu Fuß, im Wagen oder an einer Wache geparkt) das Verbrechen an diesem Punkt mitbekommen? */
  witness(x: number, z: number, range = 60) {
    if (this.sees(x, z, range, this.copLos ?? (() => true))) return true;
    if (this.vehicles.some((v) => this.isPatrol(v) && Math.hypot(v.x - x, v.z - z) < range + 10)) return true;
    return this.idle.some((e) => Math.hypot(e.v.x - x, e.v.z - z) < range + 10);
  }

  /** Sieht ein Beamter (Verfolger, Sperre, zu Fuß oder Streife) den Punkt mit freier Sichtlinie? Geparkte, leere Wagen zählen nicht. */
  spots(x: number, z: number, range = 40) {
    const los = this.copLos ?? (() => true);
    return this.sees(x, z, range, los) || this.vehicles.some((v) => this.isPatrol(v) && Math.hypot(v.x - x, v.z - z) < range && los(v.x, v.z, x, z));
  }

  /** Kleinster Abstand eines Polizeiwagens zum Punkt. */
  nearest(x: number, z: number) {
    let d = Infinity;
    for (const c of this.cops) d = Math.min(d, Math.hypot(c.vehicle.x - x, c.vehicle.z - z));
    for (const b of this.blocks) for (const c of b.cars) d = Math.min(d, Math.hypot(c.vehicle.x - x, c.vehicle.z - z));
    return d;
  }

  private spawn(px: number, pz: number) {
    if (inBonn(px, pz) && bonnTown.map) { // Bonn: auf einer echten Straße, nicht auf dem Raster der Landstraßen
      const s = bonnTown.spawn!(bonnTown.map, px, pz, [90, 130], (x, z) => Math.hypot(x - px, z - pz) > 70 && !this.vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 10), Math.random); if (s) this.spawnCop(s.x, s.z, s.heading); return;
    }
    for (let tries = 0; tries < 10; tries++) {
      let ang = Math.random() * Math.PI * 2;
      if (this.heading && this.stars >= 3 && this.targetSpeed < AHEAD_SPAWN_MAX_SPEED && Math.random() < 0.3) ang = Math.atan2(this.heading.z, this.heading.x) + (Math.random() - 0.5) * 2.0; // Verstärkung von vorn und der Seite
      const dist = 90 + Math.random() * 40;
      const gx = px + Math.cos(ang) * dist, gz = pz + Math.sin(ang) * dist;
      if (!isCityChunk(Math.floor(px / CHUNK_SIZE), Math.floor(pz / CHUNK_SIZE))) {
        // Außerhalb der Stadt: auf der nächsten Landstraße losfahren, Richtung Spieler
        const snap = (v: number) => ROAD_OFFSET + Math.round((v - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;
        const alongZ = Math.abs(gx - snap(gx)) < Math.abs(gz - snap(gz));
        const d = alongZ ? { dx: 0, dz: Math.sign(pz - gz) || 1 } : { dx: Math.sign(px - gx) || 1, dz: 0 };
        const o = laneOffset(d);
        const x = (alongZ ? snap(gx) : gx) + o.x, z = (alongZ ? gz : snap(gz)) + o.z;
        const dd = Math.hypot(x - px, z - pz);
        if (dd < 70 || dd > 280 || terrainHeight(x, z) < SEA_LEVEL + 0.8) continue; // zu weit: würde sofort wieder abgezogen (Grenze 320 m)
        if (this.vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 10)) continue;
        this.spawnCop(x, z, Math.atan2(d.dx, d.dz));
        return;
      }
      const c = intersectionCenter(Math.round((gx - ROAD_CENTER) / CELL), Math.round((gz - ROAD_CENTER) / CELL));
      const d = DIRS[Math.floor(Math.random() * 4)];
      const o = laneTo(c, d);
      const x = c.x - d.dx * 40 + o.x, z = c.z - d.dz * 40 + o.z;
      if (Math.hypot(x - px, z - pz) < 70) continue;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 10)) continue;
      this.spawnCop(x, z, Math.atan2(d.dx, d.dz));
      return;
    }
  }

  /** Streifenwagen mit Lichtbalken und Leuchtflecken erzeugen (noch nicht in `cops`). */
  makeCopCar(x: number, z: number, heading: number, spec: VehicleSpec = POLICE_SPEC, existing?: Vehicle): Cop {
    const v = existing ?? new Vehicle(hier(spec, x, z), x, z, heading);
    v.aiControlled = true;
    v.disposable = true;
    const glowR = glowSprite(v.beacon?.blau ? 0x2a5aff : 0xff2a1a), glowB = glowSprite(0x2a5aff);
    if (v.beacon) {
      glowR?.position.set(-0.38, v.beacon.y + 0.15, v.beacon.z); glowB?.position.set(0.38, v.beacon.y + 0.15, v.beacon.z);
      if (glowR) v.group.add(glowR);
      if (glowB) v.group.add(glowB);
    }
    if (!existing) { this.scene.add(v.group); this.vehicles.push(v); if (spec === FBI_SPEC) addFbiMarkings(v); }
    return { vehicle: v, reverseT: 0, stuckT: 0, bestDist: Infinity, lostT: 0, path: null, pathAge: 0, pathT: 0, glowR, glowB, busted: 0, side: 0 };
  }

  /** Wartezeit (s) ohne Streifenwagen voraus, bevor einer von vorn anrückt. */
  private spikerWait = 0;
  /** Letzte gültige Fahrtrichtung des Spielers (steht er kurz, fehlt `heading`). */
  private lastHeading: { x: number; z: number } | null = null;
  private spawnCop(x: number, z: number, heading: number) {
    const armored = this.cops.filter((c) => c.vehicle.spec.style === 'armored').length, tanks = this.cops.filter((c) => c.vehicle.spec.kind === 'tank').length;
    const kind = this.forceKind ?? copKindFor(this.stars, armored, tanks, this.tankOk);
    const inCity = isCityChunk(Math.floor(this.px / CHUNK_SIZE), Math.floor(this.pz / CHUNK_SIZE));
    const orts = this.orts?.wagen(this.stars, this.cops.map((c) => c.vehicle.spec)) ?? null;
    if (inBonn(this.px, this.pz)) { this.cops.push(this.makeCopCar(x, z, heading, orts ?? POLICE_SPEC)); return; } // kein FBI, kein Militär: SEK und GSG 9
    const spec = kind === 'tank' ? TANK_SPEC : kind === 'armored' ? (this.forceKind ? { ...ARMORED_SPEC, name: 'Militärfahrzeug', color: MIL_SPEC_COLOR } : FBI_SPEC) : POLICE_SPEC;
    const parked = (kind === 'car' && !inCity) || (kind === 'armored' && !this.forceKind) ? null : this.takeIdle(this.px, this.pz, kind); // FBI-SUVs kommen vom Hauptquartier über die Straße, nie von der Militärbasis
    const cop = parked ? this.makeCopCar(parked.x, parked.z, parked.heading, spec, parked) : this.makeCopCar(x, z, heading, spec);
    cop.military = this.forceKind !== null;
    this.cops.push(cop);
    if (parked && kind === 'car') this.stationHook?.stage(parked, this.px, this.pz); // Besatzung kommt aus der Wache, wenn man es sieht
  }

  /**
   * Fehlt ein Streifenwagen voraus, rückt einer von vorn an: Er erscheint nach kurzer Wartezeit rund 110 m vor dem fahrenden Spieler auf dessen Straße
   * (außer Sicht, auf freier Fahrbahn) und wird im Folgebild von `planSpiker` für den Einsatz gewählt.
   */
  private sendSpiker(dt: number, stars: number, tx: number, tz: number, speed: number) {
    this.spikerWait += dt;
    const dir = this.heading;
    if (this.spikerWait < SPIKER_DELAY || !dir || stars < SPIKE_MIN_STARS || speed < SPIKE_MIN_SPEED || !this.cops.length) return;
    for (const ahead of [110, 125, 95, 140]) {
      const s = inBonn(tx, tz) ? null : roadblockSpot(tx, tz, dir.x * speed, dir.z * speed, ahead); // Geschwindigkeitsvektor (der Einheitsvektor läge unter der Mindestgeschwindigkeit)
      if (!s) continue;
      const o = laneOffset(s.road === 'z' ? { dx: 0, dz: -Math.sign(s.dz) } : { dx: -Math.sign(s.dx), dz: 0 });
      const x = s.x + (s.road === 'z' ? o.x : 0), z = s.z + (s.road === 'x' ? o.z : 0);
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 12) || this.blocks.some((b) => Math.hypot(b.x - x, b.z - z) < 25)) continue;
      const c = this.makeCopCar(x, z, Math.atan2(-s.dx, -s.dz));
      this.cops.push(c);
      this.spikerWait = 0;
      return;
    }
  }

  /** Straßensperre: drei Wagen quer über die Straße (decken 14 m ab), zwei Polizisten dahinter. */
  private spawnRoadblock(s: RoadblockSpot) {
    const kit = decorKit;
    if (!kit) return; // noch nicht nachgeladen
    const cars: Cop[] = [], officers: Officer[] = [];
    const across = s.road === 'z' ? { x: 1, z: 0 } : { x: 0, z: 1 }; // quer zur Straße
    const heading = Math.atan2(across.x, across.z);
    const gap: 1 | -1 = Math.random() < 0.5 ? 1 : -1; // Lücke auf einer Seite: dort kommt man langsam vorbei
    const mil = this.stars >= 4; // Militärsperre: gepanzerte Wagen, Soldaten
    for (const k of [-gap * 4.7, -gap * 0.2]) {
      const c = this.makeCopCar(s.x + across.x * k, s.z + across.z * k, heading, mil ? { ...ARMORED_SPEC, name: 'Militärfahrzeug', color: MIL_SPEC_COLOR } : POLICE_SPEC);
      cars.push(c);
    }
    for (const k of [-gap * 2.4, -gap * 6]) { // zwei Polizisten hinter der Sperre (vom Spieler aus gesehen), nie in der Lücke
      officers.push(this.spawnOfficerAt(s.x + across.x * k + s.dx * 5, s.z + across.z * k + s.dz * 5, true, mil));
    }
    const strip = Math.random() < 0.6;
    const decor = kit.buildRoadblockDecor({ ...s, gap, strip, military: mil });
    roadHazards.set(decor, kit.roadblockDecorSpecs({ ...s, gap, strip, military: mil }).boxes.filter((b) => b.h > 0.3 && b.y < 1.2).map((b) => ({ x: b.x, z: b.z, r: Math.min(1, Math.max(b.w, b.d) / 2) }))); // Zivilautos fahren durch die Lücke oder wenden
    this.scene.add(decor);
    this.blocks.push({ x: s.x, z: s.z, cars, officers, decor, strip: strip ? { x: s.x - s.dx * 14, z: s.z - s.dz * 14, dx: s.dx, dz: s.dz } : undefined });
  }

  /** Sperre in Bonn: Lage, Richtung und Aufbau kommen aus `bonn/sperre.ts`. */
  private sperreBonn(s: SperrOrt) {
    const b = this.orts?.sperre(s); if (!b) return;
    const cars = b.wagen.map((w) => this.makeCopCar(w.x, w.z, w.heading)), officers = b.posten.map((p) => this.spawnOfficerAt(p.x, p.z, true));
    roadHazards.set(b.decor, b.hindernisse); this.scene.add(b.decor);
    this.blocks.push({ x: s.x, z: s.z, cars, officers, decor: b.decor, strip: { x: s.x - s.dx * 12, z: s.z - s.dz * 12, dx: s.dx, dz: s.dz } });
  }

  private removeBlock(i: number) {
    const b = this.blocks[i];
    for (const c of b.cars) {
      this.scene.remove(c.vehicle.group);
      const k = this.vehicles.indexOf(c.vehicle);
      if (k >= 0) this.vehicles.splice(k, 1);
    }
    for (const o of b.officers) { const k = this.officers.indexOf(o); if (k >= 0) { this.scene.remove(o.human.group); this.officers.splice(k, 1); } }
    this.scene.remove(b.decor); roadHazards.delete(b.decor);
    this.blocks.splice(i, 1);
  }

  /** Abstand zum nächsten Hubschrauber (waagerecht), sonst unendlich. */
  heliDistance(x: number, z: number) { return this.heli && !this.heli.leaving ? this.heli.distTo(x, z) : Infinity; }

  /** Militärhubschrauber (ab 5 Sternen, kommt aus der Basis; beschießt den Spieler). */
  armyHeli: PoliceHeli | null = null;
  removeArmyHeli() {
    if (!this.armyHeli) return;
    this.scene.remove(this.armyHeli.group);
    for (const e of this.armyHeli.extras) this.scene.remove(e);
    this.armyHeli = null;
  }

  private removeHeli() {
    if (!this.heli) return;
    this.scene.remove(this.heli.group);
    for (const e of this.heli.extras) this.scene.remove(e);
    this.heli = null;
  }

  /** Streifenwagen gehört dem Spieler (gestohlen): nicht mehr von der Polizei gesteuert, Lichter aus. */
  release(v: Vehicle) {
    if (this.investigations.release(v)) return true;
    if (this.isPatrol(v)) { v.aiControlled = false; v.disposable = false; return true; }
    const k = this.idle.findIndex((e) => e.v === v);
    if (k >= 0) { this.idle.splice(k, 1); v.aiControlled = false; v.disposable = false; return true; } // geparkter Wagen an der Wache
    const i = this.cops.findIndex((c) => c.vehicle === v);
    if (i < 0) return false;
    const c = this.cops[i];
    this.endSpike(c);
    setBeacon(c, 0);
    v.aiControlled = false; v.disposable = false;
    this.cops.splice(i, 1);
    return true;
  }

  private remove(i: number) {
    const c = this.cops[i];
    this.endSpike(c);
    this.scene.remove(c.vehicle.group);
    const k = this.vehicles.indexOf(c.vehicle);
    if (k >= 0) this.vehicles.splice(k, 1);
    this.cops.splice(i, 1);
  }

  /** Nächste Wache mit freiem Stellplatz (bis 500 m) als Rückfahrziel eines Streifenwagens ohne Fahndung. */
  private pickHome(v: Vehicle): Cop['home'] {
    if (!this.stationsNear || !istStreife(v.spec)) return null;
    const sts = this.stationsNear(v.x, v.z, 500).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
    for (const st of sts) {
      const key = `${Math.round(st.x)},${Math.round(st.z)}`, have = this.idle.filter((e) => e.key === key).length + this.cops.filter((c) => c.home?.key === key).length;
      if (have >= (st.bays ? st.bays.length : st.big ? 4 : 2)) continue;
      const taken = (x: number, z: number) => this.vehicles.some((w) => w !== v && Math.hypot(w.x - x, w.z - z) < 3.2) || this.cops.some((c) => c.home && Math.hypot(c.home.x - x, c.home.z - z) < 1);
      const spot = st.bays ? st.bays.find((b) => !taken(b.x, b.z)) : freeParkingSpot(st.x + have * 6.5, st.z, (x, z) => !taken(x, z), this.curbBlocked);
      if (spot) return { x: spot.x, z: spot.z, heading: spot.heading, key };
    }
    return null;
  }

  /** Streifenwagen steht an der Wache: Lichter und Leuchtflecken weg, als geparkter Wagen führen (stehlbar). */
  private parkCop(i: number, c: Cop) {
    const v = c.vehicle;
    setBeacon(c, 0);
    c.glowR?.removeFromParent(); c.glowB?.removeFromParent();
    v.aiControlled = false; v.disposable = true;
    this.cops.splice(i, 1);
    this.idle.push({ v, key: c.home!.key, kind: 'car' });
    this.stationHook?.walkIn(v);
  }

  /** `target`: Position des Spielers, `targetSpeed`: dessen Tempo (Auto oder zu Fuß). */
  /** Feste Hindernisse am Bordstein für Stellplätze an Wachen ohne Buchten (aus der Welt des letzten `update`). */
  private curbBlocked?: (x: number, z: number, r: number) => boolean;

  update(dt: number, stars: number, tx: number, tz: number, targetSpeed: number, world: ChunkManager | null, dir?: { x: number; z: number }) {
    this.curbBlocked = world ? (x, z, r) => world.pushOutCircle(x, z, r) !== null : undefined;
    this.flash += dt;
    this.stars = stars;
    this.px = tx; this.pz = tz; this.targetSpeed = targetSpeed;
    const prevFive = this.fiveT;
    this.fiveT = stars >= 5 ? this.fiveT + dt : 0;
    const cityNow = isCityChunk(Math.floor(tx / CHUNK_SIZE), Math.floor(tz / CHUNK_SIZE));
    const bonnNow = inBonn(tx, tz); this.orts = kraefteHier(tx, tz);
    this.tankOk = !bonnNow && tankAllowed(cityNow, this.fiveT);
    const warnAt = TANK_CITY_DELAY - TANK_WARN;
    if (cityNow && prevFive < warnAt && this.fiveT >= warnAt) for (const f of this.onTankWarning) f();
    this.updateIdle(dt, tx, tz);
    this.heading = dir ? { x: dir.x / (Math.hypot(dir.x, dir.z) || 1), z: dir.z / (Math.hypot(dir.x, dir.z) || 1) } : null;
    if (this.heading) this.lastHeading = this.heading;
    const los = this.copLos ?? (() => true);
    const sawNow = this.sees(tx, tz, 70 * this.cover, los, false, false) || (this.heliLit && (this.cover === 1 || this.heliDistance(tx, tz) < HELI_HOLD * this.cover)); // nur Streifenwagen und Hubschrauber halten die Verfolgung am Laufen (nicht Sperren, nicht neu erscheinende Polizisten zu Fuß)
    const sawAny = sawNow || this.sees(tx, tz, 70 * this.cover, los, false, true);
    this.sawAny = sawAny; // sieht irgendein Beamter hin, darf Verstärkung kommen (sonst nur kurz nach dem Verlieren)
    if (stars === 0) { this.engaged = false; this.lostT = 0; }
    if (sawNow) this.engaged = true;
    this.lostT = sawNow || stars > this.prevStars ? 0 : this.lostT + dt;
    this.prevStars = stars;
    const seen = stars === 0 || sawAny;
    this.searching = stars > 0 && !seen;
    if (seen || !this.lastSeen) this.lastSeen = { x: tx, z: tz };
    const ax = seen ? tx : this.lastSeen.x, az = seen ? tz : this.lastSeen.z; // Ziel der Suche
    this.updateBlocksAndHeli(dt, stars, tx, tz, dir, ax, az);
    this.spikes.update(dt, stars, this.vehicles, (v) => this.isCop(v));
    if (this.spikes.ready && !this.cops.some((c) => c.spike)) { // ein Streifenwagen weit voraus hält an und legt ein Band aus
      const pick = planSpiker(stars, 0, { x: tx, z: tz }, this.heading, targetSpeed, this.cops.filter((c) => !c.military && !c.vehicle.wrecked && !c.vehicle.staged && c.vehicle.spec.style === 'police' && !(c.crewOut ?? 0)).map((c) => ({ x: c.vehicle.x, z: c.vehicle.z, c })));
      if (pick) pick.c.spike = { phase: 'brake', t: 0, lid: null, roll: null };
      else this.sendSpiker(dt, stars, tx, tz, targetSpeed);
    }
    this.orts?.lage(this, dt, stars, tx, tz, targetSpeed, world);
    const officerArrest = this.updateOfficers(dt, stars, tx, tz, targetSpeed, world);
    const want = copsForStars(stars);
    if (stars >= 4 && !bonnNow) { // Das Militär unterstützt die Polizei: ab 4 Sternen gepanzerte SUVs mit Infanterie, ab 5 Sternen Panzer; nah dran sofort, sonst nach der Anfahrtszeit
      const milKind: 'tank' | 'armored' = stars >= 5 && this.tankOk ? 'tank' : 'armored';
      this.milT += dt; this.milSpawnT -= dt;
      const dBase = Math.hypot(tx - BASE_CENTER.x, tz - BASE_CENTER.z);
      const near = this.idle.some((e) => e.kind === milKind && Math.hypot(e.v.x - tx, e.v.z - tz) < 700);
      const delay = near ? 3 : Math.min(120, Math.max(10, dBase / 22));
      const mil = this.cops.filter((c) => c.military && !c.vehicle.wrecked).length;
      if (dBase < 4000 && this.milT > delay && this.milSpawnT <= 0 && mil < (stars >= 5 && this.tankOk ? 3 : 2) && (!this.engaged || this.lostT < 6 || this.sawAny)) {
        const before = this.cops.length;
        this.forceKind = milKind;
        this.spawn(ax, az); // ohne Sicht: Verstärkung um den letzten bekannten Ort, nicht um den Spieler
        this.forceKind = null;
        if (this.cops.length > before) {
          this.milSpawnT = 18;
          if (mil === 0) for (const f of this.onMilitary) f();
          const t = this.cops[this.cops.length - 1].vehicle;
          for (const k of [-3, 3]) this.spawnOfficerAt(t.x + k, t.z + 2, false, true); // Infanterie begleitet den Panzer
        } else this.milSpawnT = 3;
      }
    } else this.milT = 0;
    this.spawnTimer -= dt;
    if (this.cops.length < want && this.spawnTimer <= 0 && (!this.engaged || this.lostT < 6 || this.sawAny)) {
      this.spawn(ax, az);
      this.spawnTimer = 1.2;
    }

    let arresting = false;
    const livePeds = stars > 0 ? this.bystanders().filter((p) => p.hp > 0).map((p) => p.human.group.position) : [];
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i], v = c.vehicle;
      const goal = !seen && this.lastSeen && !c.military ? this.searchPoint(c, ax, az, dt) : null; // ohne Sicht: Straßen um den gemeldeten Ort absuchen
      const funk = !goal && stars > 0 && this.orts?.funkOrt && !(Math.hypot(tx - v.x, tz - v.z) < 70 && los(v.x, v.z, tx, tz)) ? this.orts.funkOrt : null; // ohne eigene Sicht zählt der über Funk gemeldete Ort
      const ab = !goal && stars > 0 ? this.orts?.abfangOrt(v) : null; // einer schneidet den Weg ab, die anderen bleiben dran
      const gx = goal?.x ?? ab?.x ?? funk?.x ?? ax, gz = goal?.z ?? ab?.z ?? funk?.z ?? az;
      if (v.wrecked) { this.endSpike(c); v.aiControlled = false; this.cops.splice(i, 1); continue; } // Wrack bleibt liegen
      if (v.staged) { setBeacon(c, stars > 0 ? 1 : 0); continue; } // rückt noch aus der Wache aus
      const dx = tx - v.x, dz = tz - v.z;
      const dist = Math.hypot(dx, dz);
      // Überzählige oder weit entfernte Wagen abziehen
      // Militär kommt von der Basis (bis 700 m entfernt) und zählt nicht zur Streifenzahl: sonst würde es sofort wieder abgezogen
      if ((stars === 0 && dist > 120 && c.home === null && (dist > 260 || !this.copLos || !this.copLos(tx, tz, v.x, v.z))) || dist > (c.military ? 900 : 320) || (stars > 0 && !c.military && this.cops.length > want && dist > 160)) {
        if (stars > 0 && dist > 300) this.spawnTimer = Math.max(this.spawnTimer, OUTRUN_RESPAWN); // abgehängt: Ersatz erst nach einer Pause
        this.remove(i); continue;
      }

      const red = Math.sin(this.flash * 14 + i) > 0;
      setBeacon(c, stars > 0 ? (red ? 1 : 2) : 0);
      if (c.spike && this.runSpike(c, dt, stars, tx, tz, targetSpeed, world)) continue;
      c.stehT = Math.abs(v.speed) < 0.6 ? (c.stehT ?? 0) + dt : 0; // Bonn: Park oder Fußgängerzone, näher führt keine Straße heran
      if (stars > 0 && !c.military && dist < (this.orts && seen && c.stehT > 2 ? c.amEnde ? AM_ENDE : ABGESESSEN : DISMOUNT_DIST) && targetSpeed < STILL_SPEED && Math.abs(v.speed) < 2.5 && (c.crewOut ?? 0) < besatzung(v)) this.dismount(c, dt);

      const bonn = inBonn(v.x, v.z);
      if (bonn && bonnTown.einsatz && !c.military && (c.crewOut ?? 0) === 0 && !this.officers.some((o) => o.car === v && o.fromCar)) { // Bonn: auf der Fahrspur statt Luftlinie; erst in der Nähe direkt
        if (stars > 0) { const nah = dist > BONN_DIRECT && Math.hypot(gx - v.x, gz - v.z) > BONN_DIRECT * 0.6 ? bonnTown.einsatz(v, c, gx, gz, 6, dt, world, true) : null; if (nah !== null) { c.amEnde = nah <= 6 && v.speed < 0.8; c.path = null; c.route = undefined; continue; } }
        else if (c.home === null || c.home === undefined) { // Fahndung vorbei: rollt auf der Straße davon
          c.weg ??= bonnTown.spot?.(bonnTown.map!, v.x, v.z, 200, 420, Math.random) ?? undefined;
          if (c.weg) { const d = bonnTown.einsatz(v, c, c.weg.x, c.weg.z, 6, dt, world); if (d !== null) { if (d < 9) c.weg = undefined; continue; } }
        }
      } else if (stars > 0) c.weg = undefined;
      let throttle = 0, steer = 0;
      const wild = stars > 0 && !inCityAt(v.x, v.z);
      const peds = stars > 0 && !wild ? livePeds.filter((p) => Math.abs(p.x - v.x) < 40 && Math.abs(p.z - v.z) < 40) : [];
      const civ = stars > 0 && !wild ? this.vehicles.filter((o) => o !== v && !o.wrecked && Math.abs(o.x - v.x) < 40 && Math.abs(o.z - v.z) < 40 && Math.hypot(o.x - tx, o.z - tz) > 6 && !this.isCop(o)) : [];
      if (wild && c.path) { // Umweg läuft: Wegpunkte abfahren, nach 25 s oder in Spielernähe wieder direkt fahren
        c.pathAge += dt;
        while (c.path.length > 1 && Math.hypot(c.path[0].x - v.x, c.path[0].z - v.z) < 16) c.path.shift();
        if (c.pathAge > 25 || dist < 50) { c.path = null; c.lostT = 0; c.bestDist = dist; }
      } else if (wild) {
        c.pathT -= dt;
        if (c.lostT > 2 && c.pathT <= 0 && dist > 60) { // hängt fest: Weg um das Hindernis suchen
          c.pathT = 3;
          const p = findPath(v.x, v.z, gx, gz, terrainBlocked);
          if (p && p.length > 1) { c.path = p; c.pathAge = 0; }
        }
      }
      if (wild && !c.path && trackProgress(c, dist, dt, v.speed)) { this.spawnTimer = Math.max(this.spawnTimer, 4); this.remove(i); continue; } // hängt fest: Ersatz fährt von einer Landstraße los
      if (stars > 0) {
        let want = wild && c.path ? Math.atan2(c.path[0].x - v.x, c.path[0].z - v.z) : copHeading(v.x, v.z, gx, gz);
        if (v.x > BASE.x0 && v.x < BASE.x1 && v.z > BASE.z0 && v.z < BASE.z1) { // in der Basis: erst durch das nächstgelegene Tor
          const g = BASE_GATES.map((q) => ({ q, d: Math.hypot(q.x - v.x, q.z - v.z) + Math.hypot(q.x - gx, q.z - gz) })).sort((m, n) => m.d - n.d)[0].q;
          want = Math.atan2(g.x - v.x, g.z - v.z);
        }
        const adist = Math.hypot(gx - v.x, gz - v.z);
        const city = inCityAt(v.x, v.z), inBase = v.x > BASE.x0 && v.x < BASE.x1 && v.z > BASE.z0 && v.z < BASE.z1;
        let turnAhead = 0, distToTurn = Infinity;
        if (city && !inBase && adist > CHASE_DIRECT) { // weit weg: über die Straßen statt quer über Gehwege und Plätze
          c.routeT = (c.routeT ?? 0) - dt;
          if (!c.route || !c.routeTo || c.routeT <= 0 || Math.hypot(c.routeTo.x - gx, c.routeTo.z - gz) > 25) { c.route = planRoute(v, gx, gz, false); c.routeTo = { x: gx, z: gz }; c.routeT = 2.5; }
          while (c.route.length && Math.hypot(c.route[0].x - v.x, c.route[0].z - v.z) < 10) c.route.shift();
          const r0 = c.route[0];
          if (r0) {
            const at = laneAim(v, c, c.route); // auf der eigenen Fahrbahnhälfte statt auf der Straßenmitte (Mittelstreifen, Gegenverkehr)
            want = Math.atan2(at.x - v.x, at.z - v.z);
            distToTurn = Math.hypot(r0.x - v.x, r0.z - v.z);
            const r1 = c.route[1];
            if (r1) turnAhead = Math.abs(angleDelta(want, Math.atan2(r1.x - r0.x, r1.z - r0.z)));
          }
        } else c.route = undefined;
        if (!seen && adist < 22) { // am letzten bekannten Ort: langsam umherstreifen und suchen
          c.searchT = (c.searchT ?? 0) - dt;
          if (c.searchT <= 0) { c.searchT = 3 + Math.random() * 3; c.searchA = Math.random() * Math.PI * 2; }
          want = c.searchA ?? want;
        }
        if (!inCityAt(v.x, v.z) && !bonn) { const r = terrainSteer(v.x, v.z, want, c.side); c.side = r.angle === want ? 0 : r.side; want = r.angle; }
        else if (world && v.speed > 2.5 && dist > 12) { // Stadt: Häusern, Masten und Sperrwagen vorausschauend ausweichen (Strecke wächst mit dem Tempo)
          const look = Math.max(6, Math.min(26, v.speed * 0.9));
          const blockCars = this.blocks.flatMap((b) => b.cars.map((q) => q.vehicle));
          const r = pickHeading((bx, bz) => !!world.pushOutCircle(bx, bz, 1.5) || nearCars(bx, bz, blockCars, 2.9, v) || nearCars(bx, bz, civ, 2.6, v) || nearCars(bx, bz, peds, 1.6), v.x, v.z, want, c.side, [look * 0.3, look * 0.6, look]);
          c.side = r.angle === want ? 0 : r.side; want = r.angle;
        }
        const delta = angleDelta(v.heading, want);
        if (c.reverseT > 0) {
          c.reverseT -= dt;
          throttle = -1;
          steer = -Math.sign(delta) * 0.8;
        } else {
          steer = THREE.MathUtils.clamp(delta * 2.2, -1, 1);
          throttle = Math.abs(delta) > 1.9 ? 0.4 : dist < 20 && targetSpeed < 3.5 ? 0 : !seen && Math.hypot(gx - v.x, gz - v.z) < 22 ? 0.3 : 1;
          if (!wild) { // Stadt: Tempo nach Lage (Kurven, Fußgänger, Autos davor)
            const len = 8 + v.speed * 1.6, hw = v.spec.width / 2 + 1.6; // breit genug für Passanten, die vom Bordstein auf die Fahrbahn treten
            const pd = clearAhead(v.x, v.z, v.heading, len, hw, peds), cd = clearAhead(v.x, v.z, v.heading, 5 + v.speed, v.spec.width / 2 + 0.6, civ);
            const around = peds.reduce((m, p) => Math.min(m, Math.hypot(p.x - v.x, p.z - v.z) - v.spec.length / 2), Infinity);
            const cap = chaseSpeedCap(v.spec.maxSpeed, delta, turnAhead, distToTurn, v.speed, pd, cd, v.spec.length, around);
            if (v.speed > cap + 1) throttle = -1; else if (v.speed > cap) throttle = Math.min(throttle, 0);
          }
          if (v.speed < 1 && dist > 20) {
            c.stuckT += dt;
            if (c.stuckT > 1.5) { c.reverseT = 1.4; c.stuckT = 0; }
          } else c.stuckT = 0;
        }
        if (dist < 14 && targetSpeed < 3.5) arresting = true;
      } else {
        if (this.officers.some((o) => o.car === v && o.fromCar && (o.backT ?? 0) < BOARD_BACK_MAX)) { v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); continue; } // wartet, bis die Besatzung wieder eingestiegen ist
        if (c.home === undefined) c.home = this.pickHome(v);
        if (c.home) { // zurück zur Wache und dort parken
          const h = c.home, hd = Math.hypot(h.x - v.x, h.z - v.z);
          if (inCityAt(v.x, v.z)) { // über die Straßen, nicht per Luftlinie gegen die Hauswand
            c.homeT = (c.homeT ?? 0) + dt; driveRoute(v, c, h.x, h.z, 5, dt, world, undefined, this.vehicles); capSpeed(v, 16);
            if ((hd < 10 && v.speed < 1.2) || c.homeT > 150) this.parkCop(i, c); continue;
          }
          let want = copHeading(v.x, v.z, h.x, h.z);
          if (world && v.speed > 2.5 && hd > 12 && inCityAt(v.x, v.z)) {
            const look = Math.max(6, Math.min(22, v.speed * 0.9));
            const r = pickHeading((bx, bz) => !!world.pushOutCircle(bx, bz, 1.5), v.x, v.z, want, c.side, [look * 0.3, look * 0.6, look]);
            c.side = r.angle === want ? 0 : r.side; want = r.angle;
          }
          steer = THREE.MathUtils.clamp(angleDelta(v.heading, want) * 2.2, -1, 1);
          throttle = hd > 30 ? 0.7 : hd > 10 ? 0.35 : 0;
          c.homeT = (c.homeT ?? 0) + dt;
          if (hd < 10 && v.speed < 1.2 || c.homeT > 150) { this.parkCop(i, c); continue; }
        } else {
          throttle = 0.5; // keine Wache in der Nähe: langsam weiterrollen und verschwinden
          steer = 0;
        }
      }
      if (v.spec.kind === 'tank' && v.turret) { // Turm folgt dem Ziel, bei 5 Sternen Granaten aus 14-95 m mit freier Sicht
        const aim = angleDelta(v.turret.rotation.y, Math.atan2(dx, dz) - v.heading);
        v.turret.rotation.y += aim * Math.min(1, dt * 2.5);
        c.fireCd = (c.fireCd ?? 4) - dt;
        if (stars >= 5 && c.fireCd <= 0 && dist > 14 && dist < 120 && Math.abs(aim) < 0.2 && (!this.heliSight || this.heliSight(v.x, 2.2, v.z, tx, 1.2, tz))) {
          c.fireCd = TANK_CD[0] + Math.random() * TANK_CD[1];
          const a = v.heading + v.turret.rotation.y;
          this.onTankFire.forEach((f) => f(v.x + Math.sin(a) * 6, 2.2, v.z + Math.cos(a) * 6, tx, tz));
        }
      }
      let empty = false; // ohne Fahrer fährt nichts: solange jemand ausgestiegen ist, steht der Wagen
      if ((c.crewOut ?? 0) > 0) {
        empty = this.officers.some((o) => o.car === v && o.fromCar && o.hp > 0);
        if (!empty && c.crewOut! >= besatzung(v)) { v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); this.abandon(i, c); continue; }
      }
      v.update(dt, { throttle: empty ? 0 : throttle, steer: empty ? 0 : steer, handbrake: empty || (stars > 0 && dist < 20 && targetSpeed < 3.5) }, world);
    }

    if (stars > 0) { // Streifenwagen in der Nähe schließen sich der Verfolgung an
      for (const v of [...this.vehicles]) {
        if (this.isPatrol(v) && Math.hypot(v.x - tx, v.z - tz) < 110) { this.releasePatrol?.(v); this.cops.push(this.makeCopCar(v.x, v.z, v.heading, undefined, v)); }
      }
    }
    this.investigations.update(dt, tx, tz, world);
    if (this.lethal && stars > 0) arresting = false; // schwere Tat: Streifenwagen verhaften nicht aus der Ferne, die Polizei schießt
    if (officerArrest) arresting = true; // ein Beamter am Wagen des stehenden Spielers holt ihn auch dann heraus
    if (stars === 0 || this.orts?.umstellt?.()) arresting = false; // wer nichts getan hat (Tatort, Streife am Straßenrand), wird nie verhaftet
    this.arrestTimer = arresting ? this.arrestTimer + dt : Math.max(0, this.arrestTimer - dt * 2);
    if (this.arrestTimer > 3) {
      this.arrestTimer = 0;
      this.onBusted.forEach((f) => f());
    }
  }

  private updateBlocksAndHeli(dt: number, stars: number, tx: number, tz: number, dir: { x: number; z: number } | undefined, ax: number, az: number) {
    const phase = Math.sin(this.flash * 14) > 0;
    // Straßensperren: neue vor dem fahrenden Spieler, alte abbauen, wenn weit weg oder die Fahndung nachlässt
    this.blockTimer -= dt;
    if (this.blocks.length < roadblocksForStars(stars) && this.blockTimer <= 0 && dir && this.engaged && this.lostT < 3) { // Sperren nur, solange ein Verfolger oder der Hubschrauber den Spieler sieht (Sperren selbst zählen nicht, sonst entsteht eine endlose Kette)
      this.blockTimer = 1.5;
      for (const ahead of [170, 190, 150, 210]) { // freie Stelle suchen (nicht auf Verkehr)
        const bonn = this.orts?.sperrOrt(tx, tz, dir.x, dir.z, ahead) ?? null, s = this.orts || inBonn(tx, tz) ? bonn : roadblockSpot(tx, tz, dir.x, dir.z, ahead);
        if (!s || this.blocks.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 120)) continue;
        if (this.vehicles.some((v) => Math.hypot(v.x - s.x, v.z - s.z) < 11)) continue;
        if (bonn) this.sperreBonn(bonn); else this.spawnRoadblock(s as RoadblockSpot);
        this.blockTimer = 4;
        break;
      }
    }
    for (const b of this.blocks) {
      if (!b.strip) continue;
      for (const v of this.vehicles) {
        if (v.speed < 2 || Math.hypot(v.x - b.strip.x, v.z - b.strip.z) > 12 || this.isCop(v)) continue;
        if (v.puncture((x, z) => onStrip(b.strip!, x, z, 13.5, 1.9))) this.onStrip.forEach((f) => f(v));
      }
    }
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const b = this.blocks[i], d = Math.hypot(b.x - tx, b.z - tz);
      if (d > 340 || (stars < 3 && d > 120) || stars === 0 && d > 40) { this.removeBlock(i); continue; }
      b.cars.forEach((c, k) => setBeacon(c, stars > 0 ? ((phase ? 1 : 0) + k) % 2 === 0 ? 1 : 2 : 0));
    }
    // Hubschrauber
    const want = heliForStars(stars);
    if (want && !HeliCls) void loadHeli().catch(() => {});
    this.heliCd = Math.max(0, this.heliCd - dt); this.armyCd = Math.max(0, this.armyCd - dt);
    if (want && !this.heli && HeliCls && this.heliCd <= 0) {
      const a = Math.random() * Math.PI * 2;
      this.heli = new HeliCls(tx + Math.cos(a) * 320, tz + Math.sin(a) * 320);
      this.heli.onImpact = (h) => { this.heliCd = HELI_RESPAWN; this.onHeliCrash.forEach((f) => f(h.x, h.y, h.z, false)); };
      this.scene.add(this.heli.group);
      for (const e of this.heli.extras) this.scene.add(e);
    }
    // Militärhubschrauber: startet am Landeplatz der Basis (nah) oder erscheint nach der Anflugzeit am Rand der Sichtweite
    const dBase = Math.hypot(tx - BASE_CENTER.x, tz - BASE_CENTER.z);
    const ortsHeli = inBonn(tx, tz), wantArmy = !ortsHeli && stars >= 5 && dBase < 4000 && this.milT > (dBase < 260 ? 5 : Math.min(75, dBase / 35));
    if (wantArmy && !this.armyHeli && this.armyCd <= 0) {
      if (!HeliCls) void loadHeli().catch(() => {});
      else if (dBase < 260) this.armyHeli = new HeliCls(BASE_PAD.x, BASE_PAD.z, true, groundHeight(BASE_PAD.x, BASE_PAD.z) + 2);
      else { const a = Math.atan2(BASE_CENTER.z - tz, BASE_CENTER.x - tx); this.armyHeli = new HeliCls(tx + Math.cos(a) * 330, tz + Math.sin(a) * 330, true); }
      if (this.armyHeli) { this.scene.add(this.armyHeli.group); this.armyHeli.onImpact = (h) => { this.armyCd = HELI_RESPAWN * 2; this.onHeliCrash.forEach((f) => f(h.x, h.y, h.z, true)); }; }
    }
    const ah = this.armyHeli;
    if (ah?.gast && !ortsHeli) ah.gast = false; // Bonn verlassen: er fliegt ab
    if (ah?.gast) { if (!ah.alive) this.removeArmyHeli(); } // GSG 9: geführt von `bonn/abseilen.ts`
    else if (ah) {
      if (!wantArmy) ah.leaving = true;
      ah.update(dt, ax, az, groundHeight(ax, az), false, false);
      const sight = this.heliSight ? this.heliSight(ah.x, ah.y - 1.4, ah.z, tx, groundHeight(tx, tz) + 1.5, tz) : true;
      if (stars >= 5 && !ah.leaving && !ah.crashing && sight && ah.distTo(tx, tz) < HELI_FIRE_RANGE + 15) {
        ah.fireCd -= dt;
        if (ah.fireCd <= 0) { ah.fireCd = ARMY_HELI_CD[0] + Math.random() * ARMY_HELI_CD[1]; this.onHeliFire.forEach((f) => f(ah.x, ah.y - 1, ah.z, tx, tz, true)); }
      }
      if (!ah.alive) this.removeArmyHeli();
    }
    const h = this.heli;
    if (!h) this.heliLit = false;
    if (h) {
      if (!want) h.leaving = true;
      const gy = groundHeight(tx, tz);
      this.heliLit = !this.playerHidden && stars >= 4 && !h.leaving && !h.crashing && h.distTo(tx, tz) < HELI_SIGHT && (this.heliSight ? this.heliSight(h.x, h.y - 1.4, h.z, tx, gy + 1.5, tz) : true);
      h.update(dt, ax, az, groundHeight(ax, az), phase, this.heliLit, heliSpeedFor(stars), this.night); // ohne Sicht kreist er über dem letzten bekannten Ort
      if (stars >= 5 && !h.leaving && !h.crashing && this.heliLit && h.distTo(tx, tz) < HELI_FIRE_RANGE) {
        h.fireCd -= dt;
        if (h.fireCd <= 0) { h.fireCd = 1.8 + Math.random() * 1.4; this.onHeliFire.forEach((f) => f(h.x, h.y - 1, h.z, tx, tz)); }
      }
      if (!h.alive) this.removeHeli();
    }
  }

  clear() {
    this.engaged = false; this.lostT = 0; this.sawAny = false;
    this.lastSeen = null; this.searching = false; // sonst sucht die nächste Fahndung noch am alten Ort
    this.investigations.clear();
    for (let i = this.blocks.length - 1; i >= 0; i--) this.removeBlock(i);
    this.removeHeli();
    this.removeArmyHeli();
    for (let i = this.cops.length - 1; i >= 0; i--) this.remove(i);
    for (const o of this.officers) this.scene.remove(o.human.group);
    this.officers.length = 0;
    this.arrestTimer = 0;
  }
}
