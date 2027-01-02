import { rideHome, stationRuns } from './stationRuns';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { hwAbfahrt, isWild, onLand } from './wildAccess';
import { HOSPITAL_BLOCK, FIRE_LOTS, EMS_LOTS, groundHeight, scrapGateNear } from '../world/city';
import { createHuman, type Human } from '../npc/human';
import { TowRig, planHook, towHitch, turnaroundLegs, type HookScene, type TowSound } from './towAnim';
import { FlatbedRig } from './flatbedAnim';
import { FLATBED_SPEC } from './flatbedModel';
import { flatReach } from './flatbedDims';
import { dressTow, tickStow } from './towGear';
import { inStretch, mergeStretches, stretchEnds, stretchKey, stretchLine, stretchesFor, wildClosure, type Stretch } from './wildClosure';
import { addAmber, spawnOnRoad, type Responder } from './responder';
import { LEAVE_WAIT, capSpeed, driveRoute as driveTo, hitsVehicle, leaveSlow, sceneBusy } from './autodrive';
import { CordonBuild, type CordonWalker, type WalkFn } from './cordon';
import { CORDON_LINGER, PACK_LIMIT } from '../npc/investigation';
import { StretcherCrew } from './stretcher';
import { AID_REACH, AID_SPEED, FirstAid, type Casualty } from '../npc/firstAid';
import { FireCrew } from './fireCrew';
import { RescueHeli, type RoofPad } from './rescueHeli';
import { CELL, BLOCK } from '../world/dims';
import { kraefteHier, type Schritt } from '../npc/ortsKraefte';
import { bonnTown, inBonn } from '../bonn/region';
/** Dachlandeplatz des Krankenhauses (`addHospital` in `world/civic.ts`: Mitte des Blocks +10/+3, Oberkante 22,25 über dem Boden). */
const hospitalPad = (): RoofPad => ({ x: HOSPITAL_BLOCK.i * CELL + BLOCK / 2 + 10, z: HOSPITAL_BLOCK.j * CELL + BLOCK / 2 + 3, y: 0.25 + 22.25 });
import { hier } from '../vehicles/ortsSpec';
import { FIRE_COMMAND_SPEC, FIRE_LADDER_SPEC, FIRE_RESCUE_SPEC, FIRE_TANKER_SPEC, isFireFleet } from '../vehicles/fireFleet';
import { MajorIncident } from './majorIncident';
import { BLOCK_MIN, BLOCK_WAIT, EARLY_TOW_MAX_DRIVING, blockScore, pickClearFirst, type RoadKind } from './clearOrder';
import { buildClosure, closedPieceAt, closureCrew, closureSpots, gateBusy, inPiece, pieceKey, pieceLines, spotKey, swingGate, turnOf, type ClosedPiece, type ClosureSpot } from './closureDecor';
import { intersectionCenter, planDetour, roadClosure } from './trafficAI';

/** Streifenwagen an der Absperrung (steht still, Blaulicht). */
const SCENE_CAR: VehicleSpec = { ...VEHICLE_SPECS.sedan, name: 'Streifenwagen', style: 'police', color: 0x1b2a4a, fixedColor: true };
/** Abschleppwagen: gelber Pickup mit Kran und Hubbrille (`towGear.ts`). */
export const TOW_SPEC: VehicleSpec = { ...VEHICLE_SPECS.pickup, name: 'Abschleppwagen', color: 0xf2c200, fixedColor: true };
/** Abschlepper für Streifen- und Rettungswagen: weiß-blau, blaues Einsatzlicht. */
export const EMERGENCY_TOW_SPEC: VehicleSpec = { ...VEHICLE_SPECS.pickup, name: 'Einsatz-Abschleppwagen', color: 0xe8eef6, fixedColor: true };
/** Kleinabschlepper für Motorräder und Roller (orange): Die Hubbrille greift das Vorderrad. */
export const SMALL_TOW_SPEC: VehicleSpec = { ...VEHICLE_SPECS.pickup, name: 'Kleinabschlepper', color: 0xe8741a, fixedColor: true };

/** Welcher Abschlepper passt zum Wrack? `heavy`: Bus, LKW, Feuerwehr, Müllwagen, Abschleppwagen selbst (Großabschlepper mit Ladefläche). */
export type TowKind = 'normal' | 'heavy' | 'emergency' | 'small';
export function towKindFor(w: { spec: VehicleSpec }): TowKind {
  const s = w.spec, n = s.name;
  if (s === TOW_SPEC || s === EMERGENCY_TOW_SPEC || s === SMALL_TOW_SPEC || s === FLATBED_SPEC || s.kind === 'bus' || s.length >= 6.5 || n === 'LKW' || n === 'Feuerwehr' || n === 'Müllwagen') return 'heavy';
  if (s.style === 'police' || s.style === 'ambulance' || n === 'Streifenwagen' || n === 'Krankenwagen' || n === 'Rettungswagen') return 'emergency';
  if (s.kind === 'bike') return 'small';
  return 'normal';
}

/** Wie lange ein Wrack ohne Feuerwehr brennt, bevor die Feuerwehr eintrifft (wird beim Löschen auf 0 gesetzt). */
export const BURN_UNTIL_EXTINGUISHED = 600;
/** Sekunden bis zum Alarm, Löschdauer, Sekunden bis zum Abschleppwagen, Anhängen. */
/** Löschdauer bei einem Gebäudebrand (s). */
export const SITE_SPRAY_TIME = 18;
export const DISPATCH_DELAY = 3, SPRAY_TIME = 6, TOW_DELAY = 2.5;

/** `towBy`: Wrack wird vom großen Abschleppwagen eines anderen Einsatzes mitgenommen; `hook2`: zweites Wrack wird am Haken eingehängt. */
/** Hubschraubereinsatz: Landeplatz mit Absperrung durch eine eigene Streife, Hubschrauber, Sperre für den Verkehr. */
interface HeliOp { heli: RescueHeli; lz: { x: number; z: number }; cop: Responder | null; copState: 'drive' | 'scene'; cordon?: { build: CordonBuild; officers: CordonWalker[] }; block: Vehicle | null; t: number }
/** Ab so vielen gleichzeitig versorgten Verletzten (in der Großschadenslage zwei) kommt ein Rettungshubschrauber; Pause danach (s). */
export const HELI_MIN_INJURED = 3, HELI_COOLDOWN = 240;

type Phase = 'burn' | 'fireArrive' | 'spray' | 'towWait' | 'towArrive' | 'hook' | 'hook2' | 'haul' | 'drop' | 'towBy';
interface Incident {
  cordon?: { build: CordonBuild; officers: CordonWalker[]; /** Erste Hilfe des ersten Beamten, bis die Sanitäter da sind. */ aid: FirstAid }; /** Verletzter als Ziel der Ersten Hilfe. */ hurt?: Casualty; wreck: Vehicle; phase: Phase; t: number; age: number;
  /** Rettungshubschrauber nimmt den Schwerverletzten dieses Einsatzes mit (siehe `tickHeli`). */ heliOp?: HeliOp;
  /** Zweites Einsatzfahrzeug der Feuerwehr (Einsatzleitwagen, Rüstwagen): steht am Ort, bis die Feuerwehr abrückt. */ support?: Responder | null;
  fire: Responder | null; tow: Responder | null; cop: Responder | null; amb: Responder | null;
  copState: 'drive' | 'scene'; ambState: 'pending' | 'drive' | 'wait' | 'treat' | 'heli' | 'done'; ambT: number; /** Zerstörte Einsatzwagen dieses Einsatzes (Ersatz startet dann nah); Ersatz für Streife/Rettungswagen ab diesem Alter. */ reinforced?: number; copDue?: number; ambDue?: number; copMoved?: boolean; ambMoved?: boolean; fireMoved?: boolean; /** Wie oft ein festgefahrener Einsatzwagen schon versetzt wurde. */ jamMoves?: number; /** Zugestellter Abschleppwagen: nächster Versuch und Beginn des Wartens (Zeiten in `t`). */ hookRetry?: number; hookSince?: number;
  injured?: { h: Human; x: number; z: number }; /** Fahrer tot: der Rettungswagen kommt ohne Blaulicht, die Sanitäter decken ihn mit einem Tuch zu. */ dead?: boolean; /** Sanitäter mit Trage (siehe stretcher.ts). */ crew?: StretcherCrew;
  /** Löschtrupp (steigt aus, legt den Schlauch, löscht, steigt wieder ein). */ fireCrew?: FireCrew; sprayT?: number;
  rig?: HookScene; dest?: { x: number; z: number } | null;
  /** Großer Abschleppwagen (Kippfläche): `flat` lädt das eigene Wrack auf, `rig2` hängt das Wrack von `partner` an den Haken. */
  heavy?: boolean; flat?: FlatbedRig; rig2?: TowRig; partner?: Incident; towedWith?: Incident;
  /** Wrack am selben Unfallort wie ein früherer Einsatz: dessen Feuerwehr löscht mit, dessen Streife sichert ab; Rettungs- und Abschleppwagen kommen danach. */
  lead?: Incident;
}
/** Wracks näher als so (m) an einem laufenden Einsatz gehören zu dessen Unfallort. */
export const CLUSTER_R = 22;

/** Sanitäter: Gehzeit zum Verletzten, Behandlung, Rückweg (Sekunden); längste Fahrt des Abschleppwagens zum Schrottplatz. */
/** Nach so vielen Sekunden Anfahrt wird ein Einsatzwagen näher gesetzt; so lange wartet der Abschleppwagen höchstens auf die anderen. */
export const RELOCATE_AFTER = 45, TOW_WAIT_MAX = 150;
/** So lange (s) wartet ein zugestellter Abschleppwagen auf Platz, bevor er trotzdem wendet. */
export const HOOK_BLOCKED_WAIT = 25;
/** Die Feuerwehr (oft von der fernsten Wache) wird früher näher gesetzt, damit das Feuer nicht ewig brennt. */
export const FIRE_RELOCATE_AFTER = 30;
/** Längste Zeit für Trage und Einladen (danach fährt der Rettungswagen trotzdem), längste Fahrt zum Schrottplatz. */
export const CREW_TIMEOUT = 110, HAUL_TIMEOUT = 240;
/** Höchsttempo mit Wrack am Haken (m/s, rund 50 km/h): schneller schaukelt der Anhänger auf, und ein Aufprall reißt am Seil. */
export const HAUL_SPEED = 14;
/** Die Mannschaft am Wrack arbeitet zügig (Faktor auf das Tempo der Abläufe), damit die Straße nicht länger als nötig blockiert ist; rangiert wird normal schnell. */
export const CREW_PACE = 1.25;
/**
 * Rettungswagen: wird erst `AMB_DELAY` s nach Polizei und Feuerwehr alarmiert und wartet am Unfallort mit Blaulicht, bis die
 * Absperrung steht (höchstens `AMB_WAIT_MAX` s); erst dann steigen die Sanitäter aus.
 */
export const AMB_DELAY = 10, AMB_WAIT_MAX = 45;

/** Anteil der Wracks, deren Fahrer tot ist (Rettungswagen ohne Blaulicht, Tuch statt Versorgung). */
export const WRECK_DEAD_CHANCE = 0.3;

/** Ersatz für einen zerstörten Einsatzwagen: so viele Sekunden später, Start so weit (m) vom Einsatzort. */
export const REINFORCE_DELAY = 6, REINFORCE_RANGE: [number, number] = [45, 65];
/** Nach so vielen zerstörten Einsatzwagen bricht die Leitstelle den Einsatz ab (zu gefährlich); das Wrack bleibt liegen. */
export const REINFORCE_MAX = 4;
/** Einsatzwagen in der Großschadenslage und im Umland halten Rempler aus (Leben mindestens so viel), sonst reißt der Nachschub ab. */
export const RESCUE_MIN_HP = 30;
/** Ab so vielen liegenden Wracks im Umkreis (m) kommt der große Abschleppwagen mit Ladefläche. */
export const HEAVY_WRECKS = 3, HEAVY_R = 70;
/** So weit (m) sucht der große Abschleppwagen nach dem Absetzen das nächste Wrack. */
export const SHUTTLE_R = 350;
/** Höchstens so viele große Abschleppwagen gleichzeitig; weitere Einsätze warten höchstens `HEAVY_WAIT` s auf einen freien Wagen. */
export const HEAVY_MAX = 2, HEAVY_WAIT = 400;
/** Vollsperrung: höchstens so viele Zufahrten gleichzeitig aufgebaut, nur im Umkreis (m) des Spielers. */
export const CLOSURE_BUILT_MAX = 6, CLOSURE_SHOW = 220;
/** So lange (s) bleibt ein Gitter nach dem letzten Anlass offen (kein Flackern, wenn ein Wagen kurz stockt). */
const GATE_HOLD = 1.5, GATE_TIME = 1.5, GATE_REACH = 26;

export interface RescueHooks {
  /** Ziel für den Abschleppwagen (Tor des Schrottplatzes) oder null; ohne Angabe der nächste Schrottplatz der Stadt. */
  scrapyard?: (x: number, z: number) => { x: number; z: number } | null;
  /** Steht dort schon eine Streife der Unfallermittlung? Dann kommt keine zweite, sie sichert mit ab. */
  policeAt?: (x: number, z: number) => boolean;
  /** Fahrzeuge, die nie abgeschleppt werden (Spielerwagen, Story, Fahrzeug des Spielers). */
  skip: (v: Vehicle) => boolean;
  /** Wasserstrahl von (x,y,z) zum Ziel. */
  spray: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => void;
  /** Rauchfahne (nach dem Löschen). */
  smoke: (x: number, z: number) => void;
  /** Geräusch beim Abschleppen (Haken, Winde, Hydraulik, Ratsche, Aufsetzen) und Löschen. */
  sound?: (kind: TowSound['kind'] | 'spray', x: number, z: number) => void;
  /** Nächstes Krankenhaus (Ziel des Rettungshubschraubers). */
  hospital?: (x: number, z: number) => { x: number; z: number } | null;
  /** Staub vom Rotorabwind. */
  dust?: (x: number, z: number) => void;
  /** Verletzte Passanten im Umkreis ohne Sanitäter: Die Streife am Wrack leistet ihnen Erste Hilfe. */
  casualties?: (x: number, z: number, r: number) => Casualty[];
  /** Meldung der Leitstelle (Großschadenslage, Ersatz, Abbruch). */
  notice?: (text: string) => void;
}

/** Zufahrt der Vollsperrung; aufgebaut nur nahe am Spieler. */
interface Closure { spot: ClosureSpot; built: { group: THREE.Group; gate: THREE.Group; officer: Human; car: Responder | null; /** Restzeit (s), die das Gitter noch offen bleibt; wie weit es offen ist (0..1). */ openT: number; swing: number } | null }

/**
 * Musste der Abschleppwagen beim Einhängen dicht an ein Haus (`planHook` ohne freien Weg), schiebt ihn das hier langsam heraus; die gewöhnliche Kollision
 * versetzte ihn beim Losfahren um mehrere Meter auf einmal. Wahr, solange er noch in etwas Festem steht.
 */
export function easeOut(v: Vehicle, world: Pick<ChunkManager, 'pushOutCircle'> | null, dt: number): boolean {
  const s = Math.sin(v.heading), c = Math.cos(v.heading); let x = 0, z = 0;
  for (const o of [0.3, 0, -0.3]) { const p = world?.pushOutCircle(v.x + s * o * v.spec.length, v.z + c * o * v.spec.length, v.spec.width * 0.5, v.group.position.y); if (p && Math.hypot(p.x, p.z) > Math.hypot(x, z)) { x = p.x; z = p.z; } }
  const d = Math.hypot(x, z); if (d < 0.3) return false; const k = Math.min(1, (EASE_OUT * dt) / d); v.x += x * k; v.z += z * k; return true;
}
/** Tempo (m/s) dabei. */
const EASE_OUT = 1.6;

/**
 * Einsatz nach einem Wrack (Unfall oder Brand): Polizei sperrt ab, der Rettungswagen versorgt den Verletzten, die Feuerwehr löscht.
 * Erst danach kommt der Abschleppwagen, hängt das Wrack an (Animation) und fährt es zum Schrottplatz.
 */
export class RescueService {
  readonly incidents: Incident[] = [];
  /** Feuerwehrwagen im Einsatz (für den Ton). */
  get fireActive(): Vehicle[] { return this.incidents.filter((i) => i.fire && !i.fire.leaving).map((i) => i.fire!.v); }
  private scanT = 0;
  private flash = 0;
  /** Großschadenslage: mehr Einsätze, Ersatz nah, Vollsperrung (siehe majorIncident.ts). */
  readonly major = new MajorIncident();
  private closures: Closure[] = [];
  /** Gesperrte Straßenabschnitte und Kreuzungen (dort liegen Wracks der Lage), Schlüssel `pieceKey`. */
  private pieces = new Map<string, ClosedPiece>();
  private piecesSig = '';
  /** Vollsperrung: liegt (x, z) auf einem gesperrten Teil? (für `roadClosure.at`) */
  readonly closedAt = (x: number, z: number) => { for (const p of this.pieces.values()) if (inPiece(p, x, z)) return true; return this.stretches.some((st) => inStretch(st, x, z)); };
  /** Gesperrte Landstraßen und Autobahnabschnitte (siehe `wildClosure.ts`). */
  private stretches: Stretch[] = [];
  get wildStretches(): readonly Stretch[] { return this.stretches; }
  /** Wracks, deren Einsatz abgebrochen wurde (nicht erneut aufnehmen). */
  private abandoned = new WeakSet<Vehicle>();
  /** Aufgebaute Zufahrten der Vollsperrung (Tests). */
  get closuresBuilt() { return this.closures.filter((c) => c.built).length; }
  /** Alle Zufahrten der Vollsperrung (Tests). */
  get closureSpots(): readonly ClosureSpot[] { return this.closures.map((c) => c.spot); }

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private hooks: RescueHooks) {}

  get active() { return this.incidents.length; }

  /** Einsatzfahrzeuge mit Blaulicht auf der Anfahrt (Verkehr gibt Vorfahrt). */
  get activeVehicles(): Vehicle[] {
    const out: Vehicle[] = [];
    for (const i of this.incidents) {
      if (i.fire && i.phase === 'fireArrive') out.push(i.fire.v);
      if (i.cop && i.copState === 'drive') out.push(i.cop.v);
      if (i.amb && i.ambState === 'drive' && !i.dead) out.push(i.amb.v); // bei totem Fahrer ohne Sonderrechte
    }
    return out;
  }

  /** Spieler übernimmt ein Einsatzfahrzeug: wird nicht mehr gesteuert. */
  release(v: Vehicle): boolean {
    let found = false;
    for (const c of this.closures) if (c.built?.car?.v === v) { c.built.car = null; v.anchored = false; v.aiControlled = false; v.disposable = false; found = true; } // Streifenwagen der Sperre
    const li = this.leavers.findIndex((r) => r.v === v);
    if (li >= 0) { this.leavers.splice(li, 1); v.aiControlled = false; v.disposable = false; found = true; }
    for (const inc of this.incidents) {
      for (const k of ['fire', 'tow', 'cop', 'amb'] as const) {
        const r = inc[k];
        if (r && r.v === v) {
          v.aiControlled = false; v.disposable = false; inc[k] = null; found = true;
          if (k === 'tow') { this.dropRig(inc); if (inc.phase === 'haul' || inc.phase === 'hook' || inc.phase === 'drop') inc.phase = 'towWait'; }
          if (k === 'amb') { this.dropMedics(inc); inc.ambState = 'done'; }
        }
      }
    }
    return found;
  }

  private remove(v: Vehicle) {
    this.scene.remove(v.group);
    const k = this.vehicles.indexOf(v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  /** Einsatzwagen losschicken; als Ersatz (`near`) oder in einer Großschadenslage startet er nah am Ort statt an der Wache. */
  private spawnResponder(spec: VehicleSpec, wreck: Vehicle, px: number, pz: number, near = false): Responder | null {
    if (near || this.major.nearby(wreck.x, wreck.z)) {
      const r = spawnOnRoad(this.scene, this.vehicles, spec, wreck.x, wreck.z, px, pz, undefined, REINFORCE_RANGE);
      if (r) return this.outfit(r);
    }
    const out = near ? null : stationRuns.current?.depart(spec, wreck.x, wreck.z);
    if (out) return this.outfit(out);
    return this.outfit(spawnOnRoad(this.scene, this.vehicles, spec, wreck.x, wreck.z, px, pz, isFireFleet(spec) ? FIRE_LOTS : spec === VEHICLE_SPECS.ambulance ? EMS_LOTS : undefined));
  }

  /** Abschleppwagen bekommen gelbe Warnleuchten und ihren Aufbau. */
  private outfit(r: Responder | null): Responder | null {
    if (!r) return r;
    if (r.v.spec === FLATBED_SPEC || r.v.spec === TOW_SPEC || r.v.spec === SMALL_TOW_SPEC || r.v.spec === EMERGENCY_TOW_SPEC) dressTow(r.v);
    if ((r.v.spec === FLATBED_SPEC || r.v.spec === TOW_SPEC || r.v.spec === SMALL_TOW_SPEC) && !r.amber) r.amber = addAmber(r.v);
    if (r.v.spec === EMERGENCY_TOW_SPEC && !r.amber) r.amber = addAmber(r.v, true); // blaues Einsatzlicht
    return r;
  }

  /** Welches Löschfahrzeug passt? Hohe Gebäude: Drehleiter; Bus, LKW, Müllwagen: Tanklöschfahrzeug; sonst Löschfahrzeug. */
  private fireSpecFor(w: Vehicle): VehicleSpec {
    if (w.site) return w.siteH >= 9 ? FIRE_LADDER_SPEC : VEHICLE_SPECS.firetruck;
    return towKindFor(w) === 'heavy' ? FIRE_TANKER_SPEC : VEHICLE_SPECS.firetruck;
  }
  /** Zweites Fahrzeug: Gebäudebrand und Großschadenslage Einsatzleitwagen, Großschadenslage mit schwerem Wrack zusätzlich Rüstwagen. */
  private supportSpecFor(w: Vehicle): VehicleSpec | null {
    if (w.site) return FIRE_COMMAND_SPEC;
    if (this.major.nearby(w.x, w.z) || this.wantHeavy(w)) return FIRE_RESCUE_SPEC;
    return towKindFor(w) === 'heavy' ? FIRE_COMMAND_SPEC : null;
  }

  /** Einsatzleitwagen/Rüstwagen: fährt hin, steht mit Blaulicht am Ort; bei Abrücken der Feuerwehr zieht er mit ab. */
  private updateSupport(inc: Incident, w: Vehicle, dt: number, world: ChunkManager | null) {
    const s = inc.support;
    if (!s) return;
    if (s.v.wrecked) { inc.support = null; return; }
    this.flashLights(s);
    if (s.v.anchored) { s.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); return; }
    const d = driveTo(s.v, s, w.x, w.z, 16, dt, world, this.vehicles);
    s.age += dt;
    if ((d < 20 && s.v.speed < 1.5) || s.age > 70) this.anchor(s, true);
  }
  private releaseSupport(inc: Incident) {
    const s = inc.support;
    if (!s) return;
    s.v.anchored = false; s.leaving = true; s.age = 0; s.from ??= { x: inc.wreck.x, z: inc.wreck.z };
    this.leavers.push(s); inc.support = null;
  }

  /** Soll der große Abschleppwagen kommen? Großschadenslage oder mehrere liegende Wracks beieinander. */
  private wantHeavy(w: Vehicle): boolean {
    if (this.major.nearby(w.x, w.z)) return true;
    return this.vehicles.filter((v) => v.wrecked && !v.site && !v.towedBy && !this.hooks.skip(v) && Math.hypot(v.x - w.x, v.z - w.z) < HEAVY_R).length >= HEAVY_WRECKS;
  }

  /** Zweites Wrack für den Haken: ein anderer Einsatz am selben Unfallort, dessen Stelle fertig versorgt ist. */
  private pickPartner(inc: Incident): Incident | null {
    const w = inc.wreck;
    let best: Incident | null = null, bd = HEAVY_R;
    for (const n of this.incidents) {
      if (n === inc || n.phase !== 'towWait' || n.tow || n.heavy || n.partner || !this.vehicles.includes(n.wreck)) continue;
      if (!this.towReady(n)) continue;
      const d = Math.hypot(n.wreck.x - w.x, n.wreck.z - w.z);
      if (d < bd) { best = n; bd = d; }
    }
    return best;
  }

  /** Zweites Wrack fest einplanen, wenn eins fertig ist: Es wartet dann auf den Haken dieses Wagens. */
  private takePartner(inc: Incident) {
    const p = this.pickPartner(inc);
    if (p) { inc.partner = p; p.phase = 'towBy'; p.towedWith = inc; p.t = 0; }
  }

  /**
   * Polizei sperrt den Einsatzort ab: zwei Beamte steigen aus dem Streifenwagen, stellen ringsum Leitkegel und Baken mit
   * Blinkleuchten auf, spannen Flatterband und bleiben danach an zwei Ecken stehen (siehe `cordon.ts`).
   */
  private setupCordon(inc: Incident) {
    const w = inc.wreck, y = groundHeight(w.x, w.z), car = inc.cop?.v;
    const build = new CordonBuild(w.x, w.z, y, w.spec.width / 2 + 4.4, w.spec.length / 2 + 3.4, w.heading, car ? { x: car.x, z: car.z } : undefined, car);
    this.scene.add(build.group);
    const officers: CordonWalker[] = [];
    if (car) {
      const sn = Math.sin(car.heading), cs = Math.cos(car.heading);
      for (const k of [-1, 1]) { // Fahrer und Beifahrer steigen links und rechts aus
        const human = createHuman({ shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4, ...car.spec.tracht });
        const x = car.x + cs * k * (car.spec.width / 2 + 0.6), z = car.z - sn * k * (car.spec.width / 2 + 0.6);
        human.group.position.set(x, groundHeight(x, z), z); human.group.rotation.y = car.heading;
        this.scene.add(human.group);
        officers.push({ human, x, z });
      }
    } else build.placeAll();
    inc.cordon = { build, officers, aid: new FirstAid() };
  }

  /**
   * Ende des Einsatzes: Die Beamten halten noch `CORDON_LINGER` s Wache, sammeln dann Kegel, Ständer und Band ein, räumen alles in
   * den Kofferraum, steigen ein, und erst danach rückt der Streifenwagen ab.
   */
  private lingering: { einsatz: object; cordon: { build: CordonBuild; officers: CordonWalker[] }; car: Responder | null; t: number; state: 'guard' | 'pack' | 'board' }[] = [];
  private linger(cordon: { build: CordonBuild; officers: CordonWalker[] }, car: Responder | null, at: { x: number; z: number }, einsatz: object) {
    if (car) car.from ??= { x: at.x, z: at.z };
    this.lingering.push({ einsatz, cordon, car, t: 0, state: 'guard' });
  }
  private tickLingering(dt: number, px: number, pz: number, world: ChunkManager | null) {
    for (let i = this.lingering.length - 1; i >= 0; i--) {
      const l = this.lingering[i], { build, officers } = l.cordon, r = l.car;
      l.t += dt;
      if (r?.v.wrecked) { this.lose(r); build.loseCar(); l.car = null; }
      else if (r) { this.flashLights(r); r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); }
      const far = Math.hypot(build.cx - px, build.cz - pz) > 260; // sieht niemand
      if (l.state === 'guard') {
        officers.forEach((o, k) => build.drive(k as 0 | 1, o, dt, this.cordonWalk));
        if ((l.t > CORDON_LINGER && this.frei(l.einsatz, build.cx, build.cz, 'abbau')) || far) { l.state = 'pack'; l.t = 0; }
      } else if (l.state === 'pack' && (build.pack(officers, dt, this.cordonWalk) || l.t > PACK_LIMIT || far)) {
        l.state = 'board'; l.t = 0;
        build.dispose();
      }
      if (l.state !== 'board') { build.update(dt); continue; }
      for (let k = officers.length - 1; k >= 0; k--) { // einsteigen (ohne Wagen gehen sie einfach)
        const o = officers[k], v = l.car?.v, side = k ? 1 : -1;
        o.human.crouch(0); o.human.grip(0);
        const tx = v ? v.x + Math.cos(v.heading) * side * (v.spec.width / 2 + 0.6) : o.x, tz = v ? v.z - Math.sin(v.heading) * side * (v.spec.width / 2 + 0.6) : o.z;
        if (!v || far || l.t > 15 || this.cordonWalk(o, tx, tz, dt)) { this.scene.remove(o.human.group); officers.splice(k, 1); }
      }
      if (officers.length) continue;
      if (l.car) { const c = l.car; c.v.anchored = false; c.leaving = true; c.age = 0; this.leavers.push(c); }
      this.lingering.splice(i, 1);
    }
  }
  /** Absprache der Dienste vor Ort (Bonn: über Funk); anderswo gibt es keine. */
  private frei(einsatz: object, x: number, z: number, s: Schritt) { return kraefteHier(x, z)?.freigabe(einsatz, s) ?? true; }
  /** Steckt fest und wurde über Funk abgelöst (Bonn): Ein anderer Wagen übernimmt sofort, nicht erst nach `RELOCATE_AFTER`. */
  private abgeloest(r: Responder) { return kraefteHier(r.v.x, r.v.z)?.umleiten?.(r.v) ?? false; }
  private lingerCordon(inc: Incident) {
    if (!inc.cordon) return;
    inc.cordon.aid.stop(inc.cordon.officers[0]);
    this.linger(inc.cordon, inc.cop, inc.wreck, inc);
    inc.cordon = undefined; inc.cop = null; // der Wagen wartet auf seine Besatzung
  }

  /** Absperrung abbauen (Beamte steigen wieder ein). */
  private dropCordon(inc: Incident) {
    if (!inc.cordon) return;
    inc.cordon.build.dispose();
    for (const o of inc.cordon.officers) this.scene.remove(o.human.group);
    inc.cordon = undefined;
  }

  private aidWalk: WalkFn = (o, tx, tz, dt) => this.cordonWalk(o, tx, tz, dt, AID_SPEED);
  private cordonWalk = (o: CordonWalker, tx: number, tz: number, dt: number, speed = 2.1) => {
    const m = { h: o.human, x: o.x, z: o.z };
    const r = this.walk(m, tx, tz, speed, dt);
    o.x = m.x; o.z = m.z;
    return r;
  };

  private flashLights(r: Responder | null) {
    if (r?.leaving && r.quiet) { // Heimfahrt: Blaulicht aus, der Abschleppwagen fährt ohne Rundumlicht
      const [a, b] = r.amber ? [r.amber.a, r.amber.b] : r.v.beacon ? [r.v.beacon.red, r.v.beacon.blue] : [];
      a?.color.setHex(r.amber && !r.amber.blue ? 0x4a3000 : 0x400000); b?.color.setHex(r.amber && !r.amber.blue ? 0x4a3000 : 0x000a40);
      return;
    }
    if (r?.amber) {
      const on = Math.sin(this.flash * (r.amber.blue ? 12 : 9)) > 0;
      if (r.amber.blue) { r.amber.a.color.setHex(on ? 0xff3020 : 0x400000); r.amber.b.color.setHex(on ? 0x000a40 : 0x3a6bff); }
      else { r.amber.a.color.setHex(on ? 0xffb000 : 0x4a3000); r.amber.b.color.setHex(on ? 0x4a3000 : 0xffb000); }
      return;
    }
    const b = r?.v.beacon;
    if (!b || !r) return;
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  private dropRig(inc: Incident) { inc.rig?.dispose(); inc.rig2?.dispose(); inc.rig = inc.rig2 = inc.flat = undefined; inc.partner = undefined; if (inc.tow) inc.tow.v.anchored = false; }
  private dropMedics(inc: Incident) {
    inc.crew?.dispose();
    inc.crew = undefined;
    this.endHeliOp(inc, false);
    inc.fireCrew?.dispose(); inc.fireCrew = undefined; inc.sprayT = undefined;
    if (inc.injured) { this.scene.remove(inc.injured.h.group); inc.injured = undefined; }
  }

  /** Einsatz abbrechen: Einsatzfahrzeuge entfernen, Wrack bleibt, wenn `keepWreck`. */
  private finish(i: number, keepWreck: boolean) {
    const inc = this.incidents[i];
    if (inc.fire && !inc.fire.leaving) this.remove(inc.fire.v);
    if (inc.support) { this.remove(inc.support.v); inc.support = null; }
    for (const k of ['tow', 'cop', 'amb'] as const) { const r = inc[k]; if (r) { this.remove(r.v); inc[k] = null; } }
    this.dropRig(inc);
    this.dropMedics(inc);
    this.dropCordon(inc);
    if (!keepWreck) this.remove(inc.wreck);
    this.incidents.splice(i, 1);
  }

  /** Normales Ende: Polizei und Abschleppwagen fahren zurück zur Wache und verschwinden dort. */
  private wrapUp(inc: Incident) {
    for (const k of ['cop', 'amb', 'tow'] as const) { const r = inc[k]; if (r) { r.v.anchored = false; r.leaving = true; r.age = 0; r.from ??= { x: inc.wreck.x, z: inc.wreck.z }; this.leavers.push(r); inc[k] = null; } } // langsam vom Wrack weg, nicht vom eigenen Halteplatz
  }

  private leavers: Responder[] = [];

  /** Erster Einsatz am Unfallort, solange er läuft (sonst keiner: dann arbeitet das Wrack allein weiter). */
  private leadOf(inc: Incident): Incident | null { return inc.lead && this.incidents.includes(inc.lead) ? inc.lead : null; }
  /** Wartet das Wrack auf den ersten Einsatz des Unfallorts? Nur, solange der nicht schon abgeschleppt wird und mindestens so sehr versperrt. */
  private leadHolds(inc: Incident): boolean {
    const lead = this.leadOf(inc);
    return !!lead && lead.phase !== 'haul' && lead.phase !== 'drop' && this.blockOf(lead) >= this.blockOf(inc);
  }

  /** Unfallort gesichert: keine Streife unterwegs, oder sie steht da und das Flatterband ist gespannt (am gemeinsamen Ort die des ersten Einsatzes). */
  private cordonReady(inc: Incident): boolean {
    const lead = this.leadOf(inc);
    if (lead) return this.cordonReady(lead);
    return !inc.cop || (inc.copState === 'scene' && (inc.cordon?.build.done ?? true));
  }

  /** Einsatzwagen steht fest am Unfallort (vorbeifahrende oder abfahrende Wagen schieben ihn nicht weg). */
  /** Punkt an der Fassade des Gebäudes (Platzhalter `w`) auf der Seite des Löschwagens. */
  private facade(w: Vehicle, from: Vehicle) {
    const hw = w.spec.width / 2, hd = w.spec.length / 2, dx = from.x - w.x, dz = from.z - w.z;
    const k = Math.min(hw / (Math.abs(dx) || 1e-6), hd / (Math.abs(dz) || 1e-6), 1);
    return { x: w.x + dx * k, z: w.z + dz * k };
  }

  private anchor(r: Responder | null, on: boolean) { if (!r) return; r.v.anchored = on; if (on) { r.v.vx = 0; r.v.vz = 0; } }

  /** Verletzte am Ort, bei denen noch kein Sanitäter ist: aus den Wracks und (über `hooks.casualties`) Passanten. */
  private casualties(x: number, z: number): Casualty[] {
    const out = this.hooks.casualties?.(x, z, AID_REACH) ?? [];
    for (const n of this.incidents) {
      if (!n.injured || n.dead || n.crew?.reached || n.heliOp?.heli.crew?.reached || n.ambState === 'done' || Math.hypot(n.injured.x - x, n.injured.z - z) > AID_REACH) continue;
      const c = n.hurt ??= { x: n.injured.x, z: n.injured.z, human: n.injured.h };
      c.taken = !!(n.crew ?? n.heliOp?.heli.crew); c.relieved = false; // Beamte helfen, bis die Sanitäter ihn erreichen
      out.push(c);
    }
    return out;
  }

  private startTreatment(inc: Incident, amb: Responder) {
    this.anchor(amb, true);
    inc.ambState = 'treat'; inc.ambT = 0;
    const wk = inc.wreck;
    inc.crew = new StretcherCrew(this.scene, amb.v, inc.injured ? { ...inc.injured, dead: inc.dead } : null, (x, z) => groundHeight(x, z),
      () => [{ x: wk.x, z: wk.z, heading: wk.heading, hl: wk.spec.length / 2, hw: wk.spec.width / 2 }], { x: wk.x, z: wk.z });
  }

  /** Bereit für den Abschleppwagen: Polizei steht an der Stelle und der Verletzte ist versorgt. */
  private sceneReady(inc: Incident) { return (!inc.cop || inc.copState !== 'drive') && inc.ambState === 'done'; }

  /** Wie sehr versperrt das Wrack dieses Einsatzes den Einsatzkräften den Weg (siehe `clearOrder.ts`)? */
  private blockOf(inc: Incident): number {
    const w = inc.wreck, p = closedPieceAt(w.x, w.z);
    const road: RoadKind = p ? p.kind : null;
    if (!road) return 0;
    const others = this.incidents.filter((n) => n !== inc && this.vehicles.includes(n.wreck) && !n.wreck.towedBy).map((n) => n.wreck);
    const stuck: { x: number; z: number }[] = [];
    for (const n of this.incidents) for (const r of [n.fire, n.cop, n.amb, n.tow]) if (r && r.stuckT > 2 && !r.v.anchored) stuck.push(r.v);
    return blockScore(w, road, others, stuck);
  }

  /** Ist das Wrack zum Abschleppen frei? Versperrende Wracks warten nur `BLOCK_WAIT` s auf Polizei und Rettung, die übrigen bis `TOW_WAIT_MAX`. */
  private towReady(inc: Incident): boolean {
    if (!(inc.t > TOW_DELAY)) return false;
    if (this.sceneReady(inc) || inc.t > TOW_WAIT_MAX) return true;
    return inc.t > BLOCK_WAIT && this.blockOf(inc) >= BLOCK_MIN && this.drivingNear(inc.wreck) < EARLY_TOW_MAX_DRIVING; // früher nur, wenn nicht schon viele andere anfahren
  }

  /** Einsatzwagen, die gerade am Ort anfahren (fahrend, im Umkreis `HEAVY_R`): der Abschleppwagen rückt nicht noch dazu, wenn es eng wird. */
  private drivingNear(w: Vehicle): number {
    let n = 0;
    for (const i of this.incidents) for (const r of [i.fire, i.cop, i.amb, i.tow]) if (r && !r.v.anchored && r.v.speed > 1.5 && Math.hypot(r.v.x - w.x, r.v.z - w.z) < HEAVY_R) n++;
    return n;
  }

  /** Räumreihenfolge: Ein fertiges Wrack wartet, solange ein fertiges in der Nähe den Weg stärker versperrt. */
  private isNextToClear(inc: Incident): boolean {
    const c = this.incidents.filter((n) => (n === inc || (n.phase === 'towWait' && !n.tow && !n.wreck.site && this.vehicles.includes(n.wreck) && Math.hypot(n.wreck.x - inc.wreck.x, n.wreck.z - inc.wreck.z) < HEAVY_R)) && this.towReady(n) && !this.leadHolds(n));
    return c.length < 2 || c[pickClearFirst(c.map((n) => ({ score: this.blockOf(n), d: Math.hypot(n.wreck.x - inc.wreck.x, n.wreck.z - inc.wreck.z) })))] === inc;
  }

  private walk(m: { h: Human; x: number; z: number }, tx: number, tz: number, speed: number, dt: number): boolean {
    const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
    if (d < 0.2) { m.h.animate(0, dt); return true; }
    const s = Math.min(d, speed * dt);
    m.x += (dx / d) * s; m.z += (dz / d) * s;
    m.h.group.rotation.y = Math.atan2(dx, dz);
    m.h.group.position.set(m.x, groundHeight(m.x, m.z), m.z);
    m.h.animate(speed, dt);
    return false;
  }

  /** Streife (sperrt ab) und Rettungswagen (Sanitäter versorgen den Verletzten neben dem Wrack). */
  /** Einsatzwagen hat zu lange gebraucht (weite Wache, Umwege): frischer Wagen 45 bis 65 m vor dem Einsatzort. */
  private relocate(r: Responder, spec: VehicleSpec, w: Vehicle, px: number, pz: number, force = false): Responder {
    const dOld = Math.hypot(r.v.x - w.x, r.v.z - w.z);
    if (r.v.staged || (!force && dOld < 70)) return r; // schon nah genug: nicht weiter weg setzen
    const n = spawnOnRoad(this.scene, this.vehicles, spec, w.x, w.z, px, pz, undefined, [45, 65]);
    if (!n) return r;
    if (!force && Math.hypot(n.v.x - w.x, n.v.z - w.z) >= dOld) { this.remove(n.v); return r; } // der neue Platz wäre nicht näher
    this.remove(r.v);
    return this.outfit(n) as Responder;
  }

  /** Freie Fläche 25 bis 55 m vom Wrack (kein Gebäude im Umkreis, kein Fahrzeug darauf) als Landeplatz, sonst null. */
  private pickLz(w: Vehicle, world: ChunkManager | null): { x: number; z: number } | null {
    if (!world) return null;
    for (const r of [32, 42, 26, 52]) for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + w.heading, x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r;
      if (inBonn(x, z) ? world.pushOutCircle(x, z, 11) : world.buildingNear(x, z, 11)) continue; // in Bonn zählen auch Bäume und Masten
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 9)) continue;
      if (this.incidents.some((n) => n.heliOp && Math.hypot(n.heliOp.lz.x - x, n.heliOp.lz.z - z) < 40)) continue;
      return { x, z };
    }
    return null;
  }

  private heliCool = 0;
  private heliT = 5;
  /** Viele Verletzte auf einmal: ein Hubschrauber holt einen Schwerverletzten, der noch auf den Rettungswagen wartet. */
  private maybeDispatchHeli(px: number, pz: number, world: ChunkManager | null) {
    if (this.heliCool > 0 || this.incidents.some((n) => n.heliOp)) return;
    const open = this.incidents.filter((n) => n.injured && !n.dead && !n.heliOp && (n.ambState === 'pending' || n.ambState === 'drive') && n.copState && !n.wreck.site);
    const injured = this.incidents.filter((n) => n.injured && !n.dead && n.ambState !== 'done').length;
    if (injured < (this.major.active ? 2 : HELI_MIN_INJURED) || !open.length) return;
    const inc = open[0], w = inc.wreck, lz = this.pickLz(w, world);
    if (!lz) return;
    const heli = new RescueHeli(this.scene, lz, { x: px, z: pz }, (x, z) => groundHeight(x, z), inc.injured ?? null,
      () => [{ x: w.x, z: w.z, heading: w.heading, hl: w.spec.length / 2, hw: w.spec.width / 2 }], { x: w.x, z: w.z },
      { dust: (x, z) => this.hooks.dust?.(x, z) }, this.hooks.hospital?.(w.x, w.z) ? hospitalPad() : null);
    // Verkehr hält vor dem Landeplatz: unsichtbarer, fester Block
    const block = new Vehicle(VEHICLE_SPECS.sedan, lz.x, lz.z, 0);
    (block as { spec: VehicleSpec }).spec = { ...VEHICLE_SPECS.sedan, name: 'Landeplatz', width: 9, length: 9 };
    block.site = true; block.anchored = true; block.disposable = false; block.group.visible = false; block.group.position.set(lz.x, groundHeight(lz.x, lz.z), lz.z);
    this.scene.add(block.group); this.vehicles.push(block);
    if (inc.amb) { this.remove(inc.amb.v); inc.amb = null; } // der Rettungswagen entfällt: der Hubschrauber nimmt den Patienten
    inc.ambState = 'heli'; inc.ambT = 0;
    const cop = this.spawnResponder(SCENE_CAR, { x: lz.x, z: lz.z } as unknown as Vehicle, px, pz, true);
    if (cop) cop.v.disposable = false;
    inc.heliOp = { heli, lz, cop, copState: cop ? 'drive' : 'scene', block, t: 0 };
    if (!cop) this.setupLzCordon(inc.heliOp);
    this.heliCool = HELI_COOLDOWN;
    this.hooks.notice?.('Leitstelle: Rettungshubschrauber im Anflug');
  }

  private setupLzCordon(op: HeliOp) {
    const build = new CordonBuild(op.lz.x, op.lz.z, groundHeight(op.lz.x, op.lz.z), 8, 8, 0, op.cop ? { x: op.cop.v.x, z: op.cop.v.z } : undefined, op.cop?.v);
    this.scene.add(build.group);
    const officers: CordonWalker[] = [];
    const car = op.cop?.v;
    if (car) {
      const sn = Math.sin(car.heading), cs = Math.cos(car.heading);
      for (const k of [-1, 1]) {
        const human = createHuman({ shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4, ...car.spec.tracht });
        const x = car.x + cs * k * (car.spec.width / 2 + 0.6), z = car.z - sn * k * (car.spec.width / 2 + 0.6);
        human.group.position.set(x, groundHeight(x, z), z); human.group.rotation.y = car.heading;
        this.scene.add(human.group);
        officers.push({ human, x, z });
      }
    } else build.placeAll();
    op.cordon = { build, officers };
  }

  /** Landeplatz-Streife fährt hin und sperrt ab, der Hubschrauber wartet darauf, lädt den Patienten und fliegt ab. */
  private tickHeli(inc: Incident, dt: number, world: ChunkManager | null) {
    const op = inc.heliOp;
    if (!op) return;
    op.t += dt;
    if (op.cop) {
      this.flashLights(op.cop);
      if (op.copState === 'drive') {
        const d = driveTo(op.cop.v, op.cop, op.lz.x, op.lz.z, 14, dt, world, this.vehicles);
        if ((d < 19 && op.cop.v.speed < 2) || op.t > 90) { op.copState = 'scene'; this.anchor(op.cop, true); this.setupLzCordon(op); }
      } else op.cop.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
    }
    if (op.cordon) { op.cordon.officers.forEach((o, k) => op.cordon!.build.drive(k as 0 | 1, o, dt, this.cordonWalk)); op.cordon.build.update(dt); }
    const ready = op.copState === 'scene' && (op.cordon?.build.done ?? true) && this.frei(inc, op.lz.x, op.lz.z, 'landung');
    op.heli.update(dt, ready);
    if (op.heli.done || op.t > 420) {
      const ok = op.heli.done;
      this.endHeliOp(inc, true);
      if (ok) inc.ambState = 'done';
      else { this.restoreInjured(inc); inc.ambState = 'pending'; inc.ambDue = inc.age + 4; } // Notfall: der Rettungswagen übernimmt
    }
  }

  /** Hubschraubereinsatz aufräumen: Landeplatz-Absperrung bleibt noch kurz, Streife rückt ab. */
  private endHeliOp(inc: Incident, linger: boolean) {
    const op = inc.heliOp;
    if (!op) return;
    op.heli.dispose();
    if (op.block) this.remove(op.block);
    if (op.cordon && linger) { this.linger(op.cordon, op.cop, op.lz, op); op.cop = null; } else if (op.cordon) { op.cordon.build.dispose(); for (const o of op.cordon.officers) this.scene.remove(o.human.group); }
    if (op.cop) { op.cop.v.anchored = false; op.cop.leaving = true; op.cop.age = 0; op.cop.from ??= { x: op.lz.x, z: op.lz.z }; this.leavers.push(op.cop); }
    inc.heliOp = undefined;
  }

  private tickScene(inc: Incident, dt: number, px: number, pz: number, world: ChunkManager | null) {
    const w = inc.wreck;
    this.tickHeli(inc, dt, world);
    if (!inc.cop && inc.copState === 'drive' && inc.copDue !== undefined && inc.age >= inc.copDue) { // Ersatz für die zerstörte Streife
      inc.copDue = undefined;
      inc.cop = this.spawnResponder(SCENE_CAR, w, px, pz, true);
      if (!inc.cop) { inc.copState = 'scene'; this.setupCordon(inc); }
    }
    if (inc.cop && inc.copState === 'drive' && (inc.age > RELOCATE_AFTER || this.abgeloest(inc.cop)) && !inc.copMoved) { inc.copMoved = true; inc.cop = this.relocate(inc.cop, SCENE_CAR, w, px, pz); }
    if (inc.amb && inc.ambState === 'drive' && (inc.age > RELOCATE_AFTER || this.abgeloest(inc.amb)) && !inc.ambMoved) { inc.ambMoved = true; inc.amb = this.relocate(inc.amb, VEHICLE_SPECS.ambulance, w, px, pz); }
    if (inc.cop) {
      const r = inc.cop;
      this.flashLights(r);
      if (inc.copState === 'drive') {
        const d = driveTo(r.v, r, w.x, w.z, 13, dt, world, this.vehicles);
        if ((d < 17 && r.v.speed < 2) || inc.age > 90) { inc.copState = 'scene'; this.anchor(r, true); this.setupCordon(inc); }
      } else r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
    }
    if (inc.cordon) {
      const c = inc.cordon;
      const hurt = c.officers.length ? this.casualties(w.x, w.z) : [];
      c.officers.forEach((o, k) => { if (k || !c.aid.drive(o, dt, this.aidWalk, hurt)) c.build.driveFor(k as 0 | 1, o, dt, this.cordonWalk, !!k && !!c.aid.target); });
      c.build.update(dt);
    }
    const leadAmb = this.leadOf(inc)?.ambState;
    if (inc.ambState === 'pending' && inc.age > DISPATCH_DELAY + AMB_DELAY && inc.age >= (inc.ambDue ?? 0) && (leadAmb === undefined || leadAmb === 'treat' || leadAmb === 'done')) { // am gemeinsamen Ort nacheinander
      inc.amb = this.spawnResponder(VEHICLE_SPECS.ambulance, w, px, pz, !!inc.reinforced);
      if (inc.amb) inc.ambState = 'drive'; else { inc.ambState = 'done'; this.dropMedics(inc); }
    }
    const amb = inc.amb;
    if (amb) {
      if (!inc.dead) this.flashLights(amb);
      if (inc.ambState === 'drive') {
        const d = driveTo(amb.v, amb, w.x, w.z, 10, dt, world, this.vehicles);
        if ((d < 14 && amb.v.speed < 2) || inc.age > 120) {
          if (this.cordonReady(inc) && this.frei(inc, w.x, w.z, 'rettung')) this.startTreatment(inc, amb); else { inc.ambState = 'wait'; inc.ambT = 0; this.anchor(amb, true); }
        }
      } else if (inc.ambState === 'wait') { // steht mit Blaulicht und wartet, bis die Polizei abgesperrt hat
        amb.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        inc.ambT += dt;
        // Kniet schon ein Beamter beim Verletzten, ist der Ort sicher genug: Die Sanitäter lösen ihn gleich ab
        if ((this.cordonReady(inc) && this.frei(inc, w.x, w.z, 'rettung')) || inc.ambT > AMB_WAIT_MAX || (inc.ambT > 3 && inc.cordon?.aid.active)) this.startTreatment(inc, amb);
      } else if (inc.ambState === 'treat') {
        amb.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        inc.ambT += dt;
        // Sanitäter holen die Trage, versorgen den Verletzten, heben ihn darauf und laden ihn ein
        const loaded = inc.crew?.update(dt) ?? true;
        if (loaded || inc.ambT > CREW_TIMEOUT) {
          this.dropMedics(inc);
          inc.ambState = 'done';
          this.anchor(amb, false);
          amb.leaving = true; amb.age = 0; amb.from ??= { x: w.x, z: w.z }; this.leavers.push(amb); inc.amb = null;
        }
      }
    }
  }

  /** Einsatzwagen in der Großschadenslage und im Umland sind im Dienst robust (wie beim Notruf), damit der Nachschub nicht abreißt. */
  private protectCrews() {
    for (const inc of this.incidents) for (const r of [inc.fire, inc.cop, inc.amb, inc.tow]) {
      if (r && !r.v.wrecked && r.v.burn <= 0 && r.v.hp < RESCUE_MIN_HP && (this.major.active || isWild(r.v.x, r.v.z))) r.v.hp = RESCUE_MIN_HP;
    }
    for (const c of this.closures) { const v = c.built?.car?.v; if (v && !v.wrecked && v.burn <= 0 && v.hp < RESCUE_MIN_HP) v.hp = RESCUE_MIN_HP; }
  }

  /**
   * Pendelverkehr: Der große Abschleppwagen nimmt nach dem Absetzen den nächsten fertig versorgten Einsatz in der Nähe, ohne
   * zur Wache zurückzufahren (bei Massenunfällen räumt er so viel schneller). true, wenn er übernommen hat.
   */
  private shuttle(done: Incident): boolean {
    const r = done.tow;
    if (!r || r.v.wrecked || !this.vehicles.includes(r.v)) return false;
    const cand: Incident[] = [];
    for (const n of this.incidents) {
      if (n === done || n.phase !== 'towWait' || n.tow || !this.vehicles.includes(n.wreck) || !this.towReady(n)) continue;
      if (Math.hypot(n.wreck.x - r.v.x, n.wreck.z - r.v.z) < SHUTTLE_R) cand.push(n);
    }
    const best = cand[pickClearFirst(cand.map((n) => ({ score: this.blockOf(n), d: Math.hypot(n.wreck.x - r.v.x, n.wreck.z - r.v.z) })))];
    if (!best) return false;
    r.leaving = false; r.age = 0; r.from = undefined; r.stuckT = 0; r.reverseT = 0; r.jams = 0;
    r.v.anchored = false;
    best.tow = r; best.heavy = true; best.phase = 'towArrive'; best.t = 0; best.hookRetry = best.hookSince = undefined;
    return true;
  }

  /** Alles hängt: Fahrt zum Schrottplatz beginnt. */
  private startHaul(inc: Incident, r: Responder) {
    this.anchor(r, false);
    inc.phase = 'haul'; inc.t = 0;
    inc.dest = this.hooks.scrapyard ? this.hooks.scrapyard(inc.wreck.x, inc.wreck.z) : scrapGateNear(inc.wreck.x, inc.wreck.z);
    const o = inc.tow?.origin ?? r.origin; if (bonnTown.map && inBonn(o.x, o.z)) inc.dest = bonnTown.spot?.(bonnTown.map, o.x, o.z, 600, 900, Math.random) ?? null; // Bonn hat keinen Schrottplatz in der Nähe: Er fährt aus der Umgebung hinaus statt nur um die Ecke
    if (!inc.dest) inc.dest = { x: r.origin.x, z: r.origin.z };
  }

  /** Einsatz eines Wracks, das ein anderer Wagen mitgenommen hat: Wrack entsorgt, Absperrung und Besatzung abziehen, Einsatz beenden. */
  private discard(p: Incident) {
    const k = this.incidents.indexOf(p);
    if (k >= 0) this.incidents.splice(k, 1);
    this.dropMedics(p); this.lingerCordon(p);
    this.remove(p.wreck);
    this.wrapUp(p);
  }

  /** Nach den Zusammenstößen eines Schritts: Wurde ein Abschleppwagen verschoben, rückt das Wrack am Haken mit (sonst ragt es ein Bild lang in ihn hinein). */
  private playTow(rig: HookScene) { for (const s of rig.takeSounds()) this.hooks.sound?.(s.kind, s.x, s.z); }

  settleTow() { for (const inc of this.incidents) if (inc.tow && (inc.phase === 'haul' || (inc.phase === 'drop' && inc.t < 4 && inc.tow.v.speed > 0.05))) { const v = inc.tow.v; v.group.position.x = v.x; v.group.position.z = v.z; /* der Stoß versetzt nur x/z, das Wrack richtet sich nach der Zeichengruppe */ inc.rig?.haulUpdate(0); inc.rig2?.haulUpdate(0); } }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    tickStow(dt); // Hubbrille und Ladefläche fahren nach dem Absetzen von selbst ein
    this.tickLingering(dt, px, pz, world);
    this.protectCrews();
    if (this.heliCool > 0) this.heliCool -= dt;
    this.heliT -= dt;
    if (this.heliT <= 0) { this.heliT = 2; this.maybeDispatchHeli(px, pz, world); }
    this.scanT -= dt;
    if (this.scanT <= 0) { // neue Wracks in der Nähe aufnehmen
      this.scanT = 1;
      const wrecks: Vehicle[] = [];
      for (const v of this.vehicles) {
        if (!v.wrecked || this.hooks.skip(v) || v.spec.kind === 'boat' || v.spec.kind === 'tank') continue;
        if (Math.hypot(v.x - px, v.z - pz) > 250 || !onLand(v.x, v.z)) continue;
        wrecks.push(v);
      }
      this.updateMajor(wrecks, px, pz);
      const cx = this.major.active ? this.major.x : px, cz = this.major.active ? this.major.z : pz;
      wrecks.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)); // nächste zuerst, wenn nicht alle gleichzeitig drankommen
      for (const v of wrecks) {
        if (this.incidents.length >= this.major.maxIncidents || this.abandoned.has(v) || this.incidents.some((n) => n.wreck === v)) continue;
        v.burn = BURN_UNTIL_EXTINGUISHED;
        const inc: Incident = { wreck: v, phase: 'burn', t: 0, age: 0, fire: null, tow: null, cop: null, amb: null, copState: 'drive', ambState: v.vacant ? 'done' : 'pending', ambT: 0 };
        if (!v.vacant) { // Verletzter liegt neben dem Wrack; saß niemand (oder nur der Spieler) darin, kommt auch kein Rettungswagen
          const h = createHuman({ shirt: 0x6a7a9a, pants: 0x3a3a44, skin: 0xe0b48c, scale: 1.1, top: 2, accent: 0xe8e8e8 });
          // liegt parallel neben dem Wagen (Füße zum Heck), damit die Sanitäter rundherum Platz haben
          const sd = v.spec.width / 2 + 2.0, ix = v.x + Math.cos(v.heading) * sd - Math.sin(v.heading) * 0.9, iz = v.z - Math.sin(v.heading) * sd - Math.cos(v.heading) * 0.9;
          h.group.position.set(ix, groundHeight(ix, iz), iz); h.group.rotation.y = v.heading + Math.PI + (Math.random() - 0.5) * 0.3; h.fall(1);
          this.scene.add(h.group);
          inc.injured = { h, x: ix, z: iz };
          inc.dead = Math.random() < WRECK_DEAD_CHANCE;
        }
        const lead = this.incidents.find((n) => !n.lead && (n.phase === 'burn' || n.phase === 'fireArrive' || n.phase === 'spray') && Math.hypot(n.wreck.x - v.x, n.wreck.z - v.z) < CLUSTER_R);
        if (lead) { inc.lead = lead; inc.copState = 'scene'; } // keine eigene Streife: die des ersten Einsatzes sichert ab
        else if (this.hooks.policeAt?.(v.x, v.z)) inc.copState = 'scene'; // Unfallermittlung ist schon da
        this.incidents.push(inc);
      }
    }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const inc = this.incidents[i], w = inc.wreck;
      if (!this.vehicles.includes(w)) { this.finish(i, true); continue; } // anderweitig entfernt
      inc.age += dt;
      const towing = inc.phase === 'haul' || inc.phase === 'drop' || inc.phase === 'hook';
      if (Math.hypot(w.x - px, w.z - pz) > 420) { if (!towing) w.burn = 0; this.finish(i, !towing); continue; }
      inc.t += dt;
      if (this.checkLosses(inc)) { this.abandon(i); continue; }
      this.tickScene(inc, dt, px, pz, world);
      const lead = this.leadOf(inc);
      if (inc.phase === 'burn' && lead) { // gemeinsamer Unfallort: die Feuerwehr des ersten Einsatzes löscht mit
        w.burn = BURN_UNTIL_EXTINGUISHED;
        if (lead.phase !== 'burn' && lead.phase !== 'fireArrive') { inc.phase = 'spray'; inc.t = 0; }
      } else if (inc.phase === 'burn') {
        w.burn = BURN_UNTIL_EXTINGUISHED;
        if (inc.t > DISPATCH_DELAY) {
          inc.fire = this.spawnResponder(this.fireSpecFor(w), w, px, pz, !!inc.reinforced);
          const sup = this.supportSpecFor(w);
          if (sup && !inc.support) inc.support = this.spawnResponder(sup, w, px, pz, !!inc.reinforced);
          if (!inc.cop && inc.copState === 'drive') { // beim zweiten Mal (Feuerwehr zerstört) ist die Streife schon da
            inc.cop = this.spawnResponder(SCENE_CAR, w, px, pz, !!inc.reinforced);
            if (inc.cop) inc.cop.v.disposable = false; else inc.copState = 'scene';
          }
          if (inc.fire) { inc.phase = 'fireArrive'; inc.t = 0; }
        }
      } else if (inc.phase === 'fireArrive') {
        w.burn = BURN_UNTIL_EXTINGUISHED;
        let r = inc.fire;
        if (!r) { inc.phase = 'burn'; inc.t = 0; continue; }
        if ((inc.t > FIRE_RELOCATE_AFTER || this.abgeloest(r)) && !inc.fireMoved) { inc.fireMoved = true; r = inc.fire = this.relocate(r, r.v.spec, w, px, pz); }
        else if ((r.jams ?? 0) >= 3 && (inc.jamMoves ?? 0) < 3) { inc.jamMoves = (inc.jamMoves ?? 0) + 1; r = inc.fire = this.relocate(r, r.v.spec, w, px, pz, true); } // festgefahren: an freien Platz versetzen
        this.flashLights(r);
        this.updateSupport(inc, w, dt, world);
        const halt = w.site ? 14 : 10, d = driveTo(r.v, r, w.x, w.z, halt, dt, world, this.vehicles);
        if ((d < halt + 2 && r.v.speed < 1.5) || inc.t > 100) { inc.phase = 'spray'; inc.t = 0; this.hooks.sound?.('spray', w.x, w.z); }
      } else if (inc.phase === 'spray') {
        const own = inc.fire, r = own ?? (lead?.fire && !lead.fire.leaving ? lead.fire : null);
        if (own && !inc.fireCrew && !inc.sprayT) inc.fireCrew = new FireCrew(this.scene, own.v, w.site ? this.facade(w, own.v) : { x: w.x, z: w.z }, (x, z) => groundHeight(x, z), { spray: this.hooks.spray }, w.site ? 2.6 : 0.6);
        const crew = inc.fireCrew;
        if (r) {
          if (own) { this.flashLights(r); r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); }
          if (!crew) { // ohne eigene Besatzung (zweites Wrack am Unfallort): Strahl vom Dach
            const sx = r.v.x + Math.sin(r.v.heading) * 2.5, sz = r.v.z + Math.cos(r.v.heading) * 2.5;
            for (let k = 0; k < 2; k++) this.hooks.spray(sx, 2.6, sz, w.x + (Math.random() - 0.5) * 1.5, 0.6, w.z + (Math.random() - 0.5) * 1.5);
          }
        }
        if (crew) {
          crew.update(dt);
          this.updateSupport(inc, w, dt, world);
          if (own) own.v.ladderTo(crew.spraying ? 1 : 0, dt); // Drehleiter richtet sich beim Löschen auf, danach wieder ab
          if (crew.spraying) { inc.sprayT = (inc.sprayT ?? 0) + dt; if (inc.sprayT === dt) this.hooks.sound?.('spray', w.x, w.z); }
          const spT = w.site ? SITE_SPRAY_TIME : SPRAY_TIME;
          w.burn = Math.max(0, BURN_UNTIL_EXTINGUISHED * (1 - (inc.sprayT ?? 0) / spT));
          if ((inc.sprayT ?? 0) >= spT && crew.spraying) { w.burn = 0; for (let k = 0; k < 4; k++) this.hooks.smoke(w.x, w.z); crew.finish(); }
          if (inc.t > 150 && !crew.done) crew.finish(); // Notbremse: Truppe hängt
          if (crew.done || inc.t > 190) {
            crew.dispose(); inc.fireCrew = undefined; inc.sprayT = undefined; w.burn = 0;
            if (inc.fire) { inc.fire.leaving = true; this.leavers.push(inc.fire); }
            this.releaseSupport(inc);
            inc.phase = 'towWait'; inc.t = 0;
          }
        } else {
          w.burn = Math.max(0, BURN_UNTIL_EXTINGUISHED * (1 - inc.t / SPRAY_TIME));
          if (inc.t >= SPRAY_TIME || (!r && !lead)) {
            w.burn = 0;
            for (let k = 0; k < 4; k++) this.hooks.smoke(w.x, w.z);
            if (inc.fire) { inc.fire.leaving = true; this.leavers.push(inc.fire); }
            this.releaseSupport(inc);
            inc.phase = 'towWait'; inc.t = 0;
          }
        }
      } else if (inc.phase === 'towWait') {
        if (w.site) { // Gebäudebrand: nichts abzuschleppen, der Einsatz endet, sobald Polizei und Rettung fertig sind
          if (inc.t > 3 && this.sceneReady(inc)) { this.dropMedics(inc); this.lingerCordon(inc); this.wrapUp(inc); this.remove(w); this.incidents.splice(i, 1); }
          continue;
        }
        // Der Abschleppwagen kommt erst, wenn Polizei, Rettungswagen und Feuerwehr fertig sind
        const leadTowing = this.leadHolds(inc); // Abschleppwagen nacheinander, versperrende Wracks zuerst
        if (!leadTowing && this.frei(inc, w.x, w.z, 'abschleppen') && this.towReady(inc) && this.isNextToClear(inc)) {
          const kind = towKindFor(w), heavy = kind === 'heavy' || this.wantHeavy(w);
          if (heavy && inc.t < TOW_DELAY + HEAVY_WAIT && this.incidents.filter((n) => n.heavy && n.tow).length >= (this.major.active ? HEAVY_MAX + 1 : HEAVY_MAX)) continue; // erst die laufenden Wagen fertig werden lassen (sie pendeln weiter)
          inc.tow = this.spawnResponder(heavy ? FLATBED_SPEC : kind === 'emergency' ? EMERGENCY_TOW_SPEC : kind === 'small' ? SMALL_TOW_SPEC : TOW_SPEC, w, px, pz, !!inc.reinforced);
          if (inc.tow) { inc.heavy = heavy; inc.phase = 'towArrive'; inc.t = 0; }
        }
      } else if (inc.phase === 'towBy') {
        const o = inc.towedWith;
        if (!o || !this.incidents.includes(o) || o.partner !== inc) { inc.towedWith = undefined; inc.phase = 'towWait'; inc.t = 0; } // der große Wagen ist ausgefallen: eigener Abschleppwagen
      } else if (inc.phase === 'towArrive') {
        const r = inc.tow;
        if (!r) { inc.phase = 'towWait'; inc.t = 0; continue; }
        if (((r.jams ?? 0) >= 3 || this.abgeloest(r)) && (inc.jamMoves ?? 0) < 3) { inc.jamMoves = (inc.jamMoves ?? 0) + 1; inc.tow = this.relocate(r, r.v.spec, w, px, pz, true); continue; } // festgefahren: versetzen
        this.flashLights(r);
        const heavy = !!inc.heavy;
        const d = driveTo(r.v, r, w.x, w.z, heavy ? 11 : 6.6, dt, world, this.vehicles);
        if (((d < (heavy ? 13 : 8.5) && r.v.speed < 1.5) || inc.t > 100) && inc.t >= (inc.hookRetry ?? 0)) {
          const clear = (x: number, z: number, rad: number) => !hitsVehicle(x, z, rad, this.vehicles, r.v, w); // rangiert nicht durch andere Wagen
          const free = (x: number, z: number, rad: number) => !world?.pushOutCircle(x, z, rad) && clear(x, z, rad);
          const reach = flatReach(w.spec.length);
          const plan = heavy ? planHook(r.v, w, free, clear, reach) : planHook(r.v, w, free, clear, towHitch(r.v, w));
          inc.hookSince ??= inc.t;
          if (!plan && inc.t - inc.hookSince < HOOK_BLOCKED_WAIT) inc.hookRetry = inc.t + 1; // zugestellt: warten, bis Platz ist
          else {
            inc.phase = 'hook'; inc.t = 0; inc.hookRetry = inc.hookSince = undefined; this.anchor(r, true);
            if (heavy) {
              inc.flat = new FlatbedRig(this.scene, r.v, w, plan ?? turnaroundLegs({ x: r.v.x, z: r.v.z, h: r.v.heading }, w, 0, reach), clear);
              inc.rig = inc.flat;
              this.takePartner(inc);
            } else inc.rig = new TowRig(this.scene, r.v, w, free, plan, clear);
          }
        }
      } else if (inc.phase === 'hook') {
        const r = inc.tow;
        if (!r || !inc.rig) { this.dropRig(inc); inc.phase = 'towWait'; inc.t = 0; continue; }
        // Abschleppwagen steht fest (beim Rangieren führt ihn die Animation, danach bleibt er genau dort stehen)
        this.flashLights(r);
        const done = inc.rig.hookUpdate(inc.rig.maneuvering ? dt : dt * CREW_PACE);
        this.playTow(inc.rig);
        if (done) {
          if (inc.heavy && !inc.partner) this.takePartner(inc); // beim Ankommen war noch keins frei: nach dem Aufladen noch einmal nachsehen
          const p = inc.partner;
          if (p && this.vehicles.includes(p.wreck)) { // zweites Wrack kommt an die Hubbrille
            const pw = p.wreck;
            const clear = (x: number, z: number, rad: number) => !hitsVehicle(x, z, rad, this.vehicles, r.v, w, pw);
            const free = (x: number, z: number, rad: number) => !world?.pushOutCircle(x, z, rad) && clear(x, z, rad);
            inc.rig2 = new TowRig(this.scene, r.v, pw, free, planHook(r.v, pw, free, clear, towHitch(r.v, pw)), clear);
            inc.phase = 'hook2'; inc.t = 0;
          } else this.startHaul(inc, r);
        }
      } else if (inc.phase === 'hook2') {
        const r = inc.tow, g = inc.rig2;
        if (!r || !g || !inc.flat) { this.dropRig(inc); inc.phase = 'towWait'; inc.t = 0; continue; }
        this.flashLights(r);
        const done = g.hookUpdate(g.maneuvering ? dt : dt * CREW_PACE);
        this.playTow(g);
        inc.flat.haulUpdate(); // das erste Wrack fährt auf der Fläche mit, während der Wagen rangiert
        if (done) this.startHaul(inc, r);
      } else if (inc.phase === 'haul') {
        const r = inc.tow;
        if (!r || !inc.rig) { this.dropRig(inc); this.finish(i, true); continue; }
        const dest = inc.dest ?? r.origin;
        const d = driveTo(r.v, r, dest.x, dest.z, 4, dt, inc.t < 8 && easeOut(r.v, world, dt) ? null : world, this.vehicles);
        capSpeed(r.v, HAUL_SPEED); // Begrenzer: mit Last nicht schneller
        r.from ??= { x: w.x, z: w.z };
        leaveSlow(r.v, r.from.x, r.from.z); // langsam vom Unfallort weg
        this.flashLights(r);
        inc.rig.haulUpdate(dt);
        inc.rig2?.haulUpdate(dt);
        // Unfallstelle geräumt: Die Streife baut ab, sobald der Abschleppwagen weg ist und dort kein weiterer Einsatz läuft
        if (inc.cordon && Math.hypot(w.x - r.from.x, w.z - r.from.z) > 30 && !this.incidents.some((o) => o !== inc && (o.lead === inc || o === inc.partner))) this.lingerCordon(inc);
        if ((d < 12 && r.v.speed < 4) || inc.t > HAUL_TIMEOUT) { inc.phase = 'drop'; inc.t = 0; }
        else if (Math.hypot(r.v.x - px, r.v.z - pz) > 260) { const p = inc.partner, pk = p ? this.incidents.indexOf(p) : -1; this.finish(i, false); if (p) { this.discard(p); if (pk >= 0 && pk < i) i--; } } // Spieler ist weit weg: Wracks gelten als entsorgt
      } else if (inc.phase === 'drop') {
        const r = inc.tow;
        if (!r || !inc.rig) { this.dropRig(inc); this.finish(i, true); continue; }
        r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.flashLights(r);
        if (r.v.speed > 0.05 && inc.t < 4) { inc.rig.haulUpdate(dt); inc.rig2?.haulUpdate(dt); continue; } // erst ausrollen: Das Wrack hängt noch in der Gabel und fährt mit
        const rig2 = inc.rig2, p = inc.partner;
        if (rig2) { // zuerst das Wrack an der Hubbrille: Dahinter braucht die Ladefläche Platz zum Kippen
          const done = rig2.dropUpdate(dt * CREW_PACE);
          this.playTow(rig2); inc.flat?.haulUpdate();
          if (!done) continue;
          if (p) for (let k = 0; k < 3; k++) this.hooks.smoke(p.wreck.x, p.wreck.z);
          rig2.dispose(); inc.rig2 = undefined; inc.partner = undefined;
          if (p) { const pk = this.incidents.indexOf(p); this.discard(p); if (pk >= 0 && pk < i) i--; }
          continue;
        }
        const done = inc.rig.dropUpdate(dt * CREW_PACE);
        this.playTow(inc.rig);
        if (done) { // abgesetzt: Wrack kommt in die Presse, Wagen fährt weg
          for (let k = 0; k < 3; k++) this.hooks.smoke(w.x, w.z);
          this.dropRig(inc);
          this.remove(w);
          this.lingerCordon(inc);
          if (inc.heavy && this.shuttle(inc)) inc.tow = null; // der große Wagen fährt gleich zum nächsten Wrack, statt abzurücken
          this.wrapUp(inc);
          this.incidents.splice(i, 1);
        }
      }
    }
    for (let i = this.leavers.length - 1; i >= 0; i--) { // Einsatzwagen fahren zurück und verschwinden
      const r = this.leavers[i];
      if (r.v.wrecked) { this.lose(r); this.leavers.splice(i, 1); continue; } // auf der Rückfahrt zerstört: Wrack bleibt liegen
      if (!r.abfahrt) { r.abfahrt = true; r.origin = hwAbfahrt(r.from ?? r.v, r.v, r.origin) ?? r.origin; }
      r.age += dt;
      this.flashLights(r);
      if (r.from && r.age < LEAVE_WAIT && sceneBusy(r.v, r.from.x, r.from.z, this.vehicles)) { r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); continue; } // gestaffelt abrücken
      const d = driveTo(r.v, r, r.origin.x, r.origin.z, 4, dt, world, this.vehicles);
      r.from ??= { x: r.v.x, z: r.v.z };
      leaveSlow(r.v, r.from.x, r.from.z); // langsam vom Unfallort weg
      const home = !this.vehicles.includes(r.v) ? 'gone' : rideHome(r, d, r.age, px, pz);
      if (home === 'taken') this.leavers.splice(i, 1); // ab hier fährt er in die Wache
      else if (home === 'gone') { this.remove(r.v); this.leavers.splice(i, 1); }
    }
    this.tickClosures(dt, world);
  }

  /**
   * Einsatzwagen ist zerstört: als Verlust am Einsatzort (x, z) melden (dort zählt er für die Großschadenslage, auch wenn er auf
   * der Anfahrt war); das Wrack gehört niemandem mehr (wird wie jedes Wrack aufgenommen oder verschwindet mit Abstand).
   */
  private lose(r: Responder, x = r.from?.x ?? r.v.x, z = r.from?.z ?? r.v.z) {
    this.major.lost(x, z);
    r.v.anchored = false; r.v.aiControlled = false; r.v.disposable = true;
  }

  /**
   * Zerstörte Einsatzwagen des Einsatzes ersetzen: Ersatz startet nah (`REINFORCE_RANGE`) nach `REINFORCE_DELAY` s, die Arbeit
   * beginnt an der Stelle neu, an der sie abbrach. Liefert true, wenn zu viele verloren sind (Einsatz abbrechen).
   */
  private checkLosses(inc: Incident): boolean {
    let lost = false;
    for (const k of ['fire', 'cop', 'amb', 'tow'] as const) {
      const r = inc[k];
      if (!r || !r.v.wrecked || r.leaving) continue; // abrückende Wagen meldet die Schleife der `leavers`
      if (k === 'tow') this.dropRig(inc);
      if (k === 'fire') { inc.fireCrew?.dispose(); inc.fireCrew = undefined; inc.sprayT = undefined; }
      this.lose(r, inc.wreck.x, inc.wreck.z);
      inc[k] = null;
      inc.reinforced = (inc.reinforced ?? 0) + 1;
      lost = true;
      if (k === 'fire' && (inc.phase === 'fireArrive' || inc.phase === 'spray')) { inc.phase = 'burn'; inc.t = DISPATCH_DELAY - REINFORCE_DELAY; } // Feuer flammt wieder auf
      else if (k === 'cop' && inc.copState === 'drive') inc.copDue = inc.age + REINFORCE_DELAY;
      else if (k === 'amb' && inc.ambState !== 'done') {
        if (inc.ambState === 'treat') this.restoreInjured(inc);
        inc.ambState = 'pending'; inc.ambDue = inc.age + REINFORCE_DELAY;
      } else if (k === 'tow' && inc.phase !== 'towWait') {
        inc.phase = 'towWait'; inc.t = TOW_DELAY - REINFORCE_DELAY; inc.hookRetry = inc.hookSince = undefined; inc.dest = undefined;
      }
    }
    if (!lost) return false;
    if ((inc.reinforced ?? 0) > REINFORCE_MAX) return true;
    this.hooks.notice?.('Leitstelle: Einsatzwagen ausgefallen, Ersatz ist unterwegs');
    return false;
  }

  /** Sanitäter waren schon am Verletzten: Trage weg, er liegt wieder neben dem Wrack. */
  private restoreInjured(inc: Incident) {
    inc.crew?.dispose(); inc.crew = undefined;
    const p = inc.injured;
    if (!p) return;
    p.h.group.visible = true;
    p.h.group.position.set(p.x, groundHeight(p.x, p.z), p.z);
    p.h.fall(1);
  }

  /** Zu gefährlich: Einsatz abbrechen, alle Wagen ziehen ab, das Wrack bleibt liegen und brennt aus. */
  private abandon(i: number) {
    const inc = this.incidents[i], w = inc.wreck;
    this.abandoned.add(w);
    w.burn = Math.min(w.burn, 60);
    w.disposable = true;
    if (inc.fire && !inc.fire.leaving) { inc.fire.leaving = true; inc.fire.from ??= { x: w.x, z: w.z }; this.leavers.push(inc.fire); }
    inc.fire = null;
    this.releaseSupport(inc);
    this.dropRig(inc); this.dropMedics(inc); this.dropCordon(inc);
    this.wrapUp(inc);
    this.incidents.splice(i, 1);
    this.hooks.notice?.('Leitstelle: Einsatz abgebrochen, zu gefährlich');
  }

  /**
   * Großschadenslage und Vollsperrungen fortschreiben (einmal je Sekunde): Beginn und Ende melden, gesperrte Straßen abgleichen,
   * Zufahrten nahe am Spieler auf- und abbauen.
   */
  private updateMajor(wrecks: readonly Vehicle[], px: number, pz: number) {
    const ev = this.major.update(1, wrecks, px, pz);
    if (ev === 'start') this.hooks.notice?.('Großschadenslage: Verstärkung angefordert, Unfallstellen gesperrt, Umleitung ausgeschildert');
    else if (ev === 'end') this.hooks.notice?.('Großschadenslage beendet');
    this.updatePieces(wrecks, px, pz, ev === 'start');
    // nur die Zufahrten nahe am Spieler aufbauen
    const want = new Set([...this.closures].filter((c) => Math.hypot(c.spot.x - px, c.spot.z - pz) < CLOSURE_SHOW)
      .sort((a, b) => Math.hypot(a.spot.x - px, a.spot.z - pz) - Math.hypot(b.spot.x - px, b.spot.z - pz)).slice(0, CLOSURE_BUILT_MAX));
    for (const c of this.closures) {
      if (want.has(c) && !c.built) this.buildClosure(c);
      else if (!want.has(c) && c.built) this.unbuildClosure(c);
    }
  }

  private buildClosure(c: Closure) {
    const first = c.spot.wild ? null : planDetour(c.spot.i, c.spot.j, c.spot, this.closedAt)?.[0];
    const { group, gate } = buildClosure(c.spot, first ? turnOf(c.spot, first) : null);
    this.scene.add(group);
    const crew = closureCrew(c.spot);
    const officer = createHuman({ shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4 });
    officer.group.position.set(crew.officer.x, groundHeight(crew.officer.x, crew.officer.z), crew.officer.z);
    officer.group.rotation.y = crew.officer.heading;
    this.scene.add(officer.group);
    let car: Responder | null = null;
    const spot = crew.car;
    if (spot && !this.vehicles.some((v) => Math.hypot(v.x - spot.x, v.z - spot.z) < 5)) {
      const v = new Vehicle(hier(SCENE_CAR, spot.x, spot.z), spot.x, spot.z, spot.heading);
      v.aiControlled = true; v.disposable = false; v.anchored = true;
      this.scene.add(v.group); this.vehicles.push(v);
      car = { v, origin: { x: spot.x, z: spot.z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
    }
    c.built = { group, gate, officer, car, openT: 0, swing: 0 };
  }

  private unbuildClosure(c: Closure) {
    const b = c.built;
    if (!b) return;
    this.scene.remove(b.group);
    this.scene.remove(b.officer.group);
    if (b.car) this.remove(b.car.v);
    c.built = null;
  }

  /**
   * Vollsperrung bei größeren Unfällen: gesperrt sind die Straßenabschnitte (bzw. Kreuzungen), auf denen Wracks einer
   * Großschadenslage liegen oder mehrere Wracks beieinander (`CLUSTER_R`). Ein Wrack am Haken gibt seine Straße frei; erst wenn
   * keines mehr dort liegt, ist die Unfallstelle freigegeben. Solange etwas gesperrt ist, fährt der Verkehr Umleitungen
   * (`roadClosure`, `planDetour`). Ändert sich etwas, werden die Zufahrten abgeglichen (bleibende bleiben stehen).
   */
  private updatePieces(wrecks: readonly Vehicle[], px: number, pz: number, quiet = false) {
    const lying = wrecks.filter((v) => !v.towedBy);
    const next = new Map<string, ClosedPiece>();
    for (const v of lying) {
      const p = closedPieceAt(v.x, v.z);
      if (!p) continue;
      const key = pieceKey(p); // schon gesperrt: bleibt es, solange dort ein Wrack liegt (auch wenn das andere schon am Haken hängt)
      if (this.pieces.has(key) || this.major.nearby(v.x, v.z) || lying.some((o) => o !== v && Math.hypot(o.x - v.x, o.z - v.z) < CLUSTER_R)) next.set(key, p);
    }
    // Landstraße und Autobahn: Wracks auf derselben Strecke sperren sie zwischen den äußersten Wracks (plus Abstand)
    const wild = lying.filter((v) => isWild(v.x, v.z)).map((v) => ({ x: v.x, z: v.z, force: this.major.nearby(v.x, v.z) }));
    const stretches = mergeStretches(this.stretches, stretchesFor(wild), wild);
    const sig = [[...next.keys()].sort().join('|'), stretches.map(stretchKey).join('|')].filter(Boolean).join('#');
    if (sig === this.piecesSig) return;
    if (!quiet && !this.major.active && !this.piecesSig && sig) this.hooks.notice?.('Unfall mit mehreren Fahrzeugen: Straße gesperrt, Umleitung ausgeschildert');
    const near = [...this.pieces.values()].some((p) => { const c = intersectionCenter(p.i, p.j); return Math.hypot(c.x - px, c.z - pz) < 200; })
      || this.stretches.some((st) => { const l = stretchLine(st); return Math.hypot((l.x0 + l.x1) / 2 - px, (l.z0 + l.z1) / 2 - pz) < 400; }); // weggefahren: keine Meldung
    if (this.piecesSig && !sig && near) this.hooks.notice?.('Unfallstelle freigegeben, Straße wieder frei');
    this.piecesSig = sig;
    this.pieces = next;
    this.stretches = stretches;
    wildClosure.stretches = stretches;
    if (next.size || stretches.length) { roadClosure.at = this.closedAt; roadClosure.lines = [...[...next.values()].flatMap(pieceLines), ...stretches.map(stretchLine)]; }
    else if (roadClosure.at === this.closedAt) { roadClosure.at = null; roadClosure.lines = []; }
    const wildSpots: ClosureSpot[] = stretches.flatMap((st) => stretchEnds(st).map((e) => ({ ...e, hw: st.hw, i: 0, j: 0, room: 40, wild: true })));
    const spots = new Map([...closureSpots(next.values()), ...wildSpots].map((s) => [spotKey(s), s]));
    const keep: Closure[] = [];
    for (const c of this.closures) { if (spots.has(spotKey(c.spot))) { keep.push(c); spots.delete(spotKey(c.spot)); } else this.unbuildClosure(c); }
    this.closures = [...keep, ...[...spots.values()].map((spot) => ({ spot, built: null }))];
  }

  /** Je Bild: Gitter öffnet sich für herannahende Wagen (der Polizist winkt durch), Blaulicht, zerstörte Streifenwagen. */
  private tickClosures(dt: number, world: ChunkManager | null) {
    for (const c of this.closures) {
      const b = c.built;
      if (!b) continue;
      b.openT = gateBusy(c.spot, this.vehicles.filter((v) => v !== b.car?.v && !v.wrecked), GATE_REACH) ? GATE_HOLD : b.openT - dt;
      const open = b.openT > 0;
      const was = b.swing;
      b.swing = Math.max(0, Math.min(1, was + ((open ? 1 : -1) * dt) / GATE_TIME));
      const moving = b.swing !== was, at = swingGate(c.spot, b.gate, b.swing * b.swing * (3 - 2 * b.swing)), o = b.officer.group; // der Polizist führt das Gitter und winkt dann durch
      const pace = moving && dt > 0 ? Math.hypot(at.x - o.position.x, at.z - o.position.z) / dt : 0;
      o.position.set(at.x, groundHeight(at.x, at.z), at.z);
      o.rotation.y = moving ? at.heading : Math.atan2(-c.spot.dx, -c.spot.dz);
      b.officer.grip(moving ? 1 : 0);
      b.officer.wave(open && b.swing === 1);
      b.officer.animate(Math.min(2.5, pace), dt);
      if (!b.car) continue;
      if (b.car.v.wrecked) { this.lose(b.car); b.car = null; continue; }
      this.flashLights(b.car);
      b.car.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
    }
  }
}
