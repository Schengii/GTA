import * as THREE from 'three';
import { Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { createHuman, type Human } from '../npc/human';
import { BLOCK, EMS_LOTS, FIRE_LOTS, SCRAP_LOTS, groundHeight, lotCenter } from '../world/city';
import { CELL, CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { capSpeed } from './autodrive';
import { ROAD_CENTER, intersectionCenter, laneOffset } from './trafficAI';
import { spawnView, type Responder } from './responder';
import { StationGate } from './stationGate';
import { isWild } from './wildAccess';

/*
 * Ausrücken und Heimkehr der Einsatzwagen. Ausrücken sieht man, wenn der Spieler nahe am Standort ist: Polizisten kommen aus der Tür der
 * Wache, steigen am Stellplatz ein und fahren auf die Straße; an Feuer- und Rettungswache fährt das Tor hoch (`StationGate`), der Wagen
 * rollt aus der Halle; Rettungswagen am Krankenhaus stehen unter dem Vordach der Notaufnahme, Abschlepp- und Baustellenwagen auf dem
 * Schrottplatz mit Bauhof. Zurück fahren alle Wagen, solange der Spieler sie sehen könnte, bis zu ihrem Standort (`rideHome`): zur
 * nächsten Wache, zum Krankenhaus, zum Schrottplatz; ohne erreichbaren Standort fahren sie außer Sicht. Solange ein Wagen hier geführt
 * wird, ist er `staged` (Fahr-KI und Kollision lassen ihn in Ruhe).
 */

export type StationType = 'police' | 'fire' | 'ambulance' | 'tow' | 'works';
export interface StationInfo { x: number; z: number; big: boolean; kind?: string; bays?: { x: number; z: number; heading: number }[]; turned?: boolean; /** Schrottplatz: Seite der Einfahrt (±1 in z) */ out?: number }
export interface StationEnv {
  stations: (x: number, z: number, r: number) => StationInfo[];
  /** Haus oder festes Hindernis im Kreis um (x, z)? */
  blocked: (x: number, z: number, r: number) => boolean;
  player: () => { x: number; z: number };
  /** Ist das ein an einer Wache geparkter Streifenwagen? */
  isIdle: (v: Vehicle) => boolean;
  /** Geparkten Streifenwagen aus der Liste nehmen (er rückt aus). */
  takeIdle: (v: Vehicle) => void;
  /** Heimgekehrten Streifenwagen wieder als geparkten Wagen führen. */
  park: (v: Vehicle, st: StationInfo) => void;
  /** Freie Sicht vom Spieler auf (x, z)? (ohne Angabe: ja) */
  visible?: (x: number, z: number) => boolean;
  /** Torblatt der Wache am Punkt (x, z) der Fassade aus dem Gebäudemodell nehmen oder zurückgeben; false, wenn dort kein feines Modell steht. */
  gate?: (x: number, z: number, on: boolean) => boolean;
}

/** Einsatzorte bis zu dieser Entfernung (m) übernimmt die Wache. */
export const STATION_REACH = 230;
/** So nah (m) muss der Spieler an der Wache sein, damit Aus- und Heimfahrt sichtbar ablaufen. */
export const STATION_SEEN = 130;
/** Größter Weg (m) von Stellplatz oder Tor bis zur Straße. */
const EXIT_MAX = 42;
const WALK = 2.6, HURRY = 4.6, ROLL = 6.5;
/** Kürzester Abstand (m) vom Tor zum Einsatzort, damit sich das Ausrücken lohnt (und niemand „angekommen“ ist, bevor er draußen ist). */
const MIN_RUN = 25;
/** So weit (m) setzt ein Streifenwagen rückwärts aus der Bucht. */
const BACK = 4.5;
/** Heimfahrt: Suchradius (m) für den Standort; so weit weg (m) darf ein Wagen verschwinden: verdeckt bzw. auch bei freier Sicht. */
export const HOME_REACH = 900, GONE_HIDDEN = 110, GONE_FAR = 260;
/** Nach so vielen Sekunden darf er ab `GONE_LATE` m verschwinden (steckt im Stau), nach `HOME_LIMIT` überall. */
const LATE = 240, GONE_LATE = 70, HOME_LIMIT = 420;
/** Tempo (m/s) auf der Heimfahrt ohne Blaulicht; ab diesem Abstand (m) vom Einsatzort geht es aus. */
const HOME_SPEED = 13, QUIET_AT = 45;

export interface Pt { x: number; z: number }
/** Weg zur Straße: Punkte ab dem Stellplatz, Blickrichtung auf der Fahrbahn am Ende. */
export interface ExitPath { pts: Pt[]; heading: number; dx: number; dz: number }

export const stationTypeOf = (spec: VehicleSpec): StationType | null =>
  spec.name === 'Einsatzleitwagen' ? 'fire' : spec.style === 'police' ? 'police' : spec.style === 'fire' ? 'fire' : spec.style === 'ambulance' ? 'ambulance'
    : spec.style === 'flatbed' || /abschlepp/i.test(spec.name) ? 'tow' : spec.name === 'Baustellenwagen' ? 'works' : null;
const suits = (s: StationInfo, t: StationType) => (s.kind === 'fire' ? t === 'fire' : s.kind === 'ems' || s.kind === 'hospital' ? t === 'ambulance' : s.kind === 'scrap' ? t === 'tow' || t === 'works' : (!s.kind || s.kind === 'police') && t === 'police');
/** Feste Standorte mit bekannter Lage, auch wenn ihr Stadtteil noch nicht geladen ist: Feuer- und Rettungswachen, Schrottplätze (Lage wie in `addEmergencyStation` und `addScrapyard`). */
export const fixedStations = (): StationInfo[] => [
  ...([[FIRE_LOTS, 'fire'], [EMS_LOTS, 'ems']] as const).flatMap(([lots, kind]) => lots.map((l) => { const c = lotCenter(l); return { x: c.x + (l.lx ? 1 : -1) * (BLOCK / 4 - 8.5), z: c.z, big: false, kind }; })),
  ...SCRAP_LOTS.map((l) => ({ ...lotCenter(l), big: false, kind: 'scrap', out: l.lz === 1 ? 1 : -1 })),
];
/** Eingangstür einer Polizeiwache (wie in `addPoliceStation`). */
export const policeDoor = (s: StationInfo): Pt => { const k = s.turned ? -1 : 1; return { x: s.x + k * (s.big ? 12 : 5.9), z: s.z + k * ((s.big ? 13 : 6) + 0.6) }; };

/** Abstand zur nächsten Fahrbahnmitte in Richtung `sign` (Straßen liegen bei ROAD_CENTER + k·CELL). */
const toRoad = (v: number, sign: number) => {
  const k = sign > 0 ? Math.ceil((v - ROAD_CENTER) / CELL) : Math.floor((v - ROAD_CENTER) / CELL);
  return (ROAD_CENTER + k * CELL - v) * sign;
};

/**
 * Kürzester freier Weg von (x, z) auf die Fahrbahn in einer der Richtungen `dirs`, dann auf die Spur Richtung Ziel. Die ersten
 * `skip` m werden nicht geprüft (dort steht der Wagen noch im eigenen Haus). Null, wenn jede Richtung verbaut ist. `arrive`: Weg für die
 * Heimkehr aus Richtung (tx, tz), rückwärts zu lesen: Er beginnt auf der Spur, auf der der Wagen ankommt.
 */
export function exitPath(x: number, z: number, tx: number, tz: number, blocked: (x: number, z: number, r: number) => boolean, dirs: readonly (readonly [number, number])[], skip = 0, arrive = false): ExitPath | null {
  let best: { d: number; ex: number; ez: number } | null = null;
  for (const [ex, ez] of dirs) {
    const d = ex ? toRoad(x, ex) : toRoad(z, ez);
    if (d > EXIT_MAX || (best && d >= best.d)) continue;
    let free = true;
    for (let s = Math.max(skip, 1.5); s < d - 6 && free; s += 1) free = !blocked(x + ex * s, z + ez * s, 0.9);
    if (free) best = { d, ex, ez };
  }
  if (!best) return null;
  const { d, ex, ez } = best;
  // Fahrtrichtung längs der Straße: zum Ziel hin
  const along = ex ? { dx: 0, dz: Math.sign(tz - z) || 1 } : { dx: Math.sign(tx - x) || 1, dz: 0 };
  const off = laneOffset(arrive ? { dx: -along.dx || 0, dz: -along.dz || 0 } : along);
  const lx = ex ? x + ex * d + off.x : x, lz = ex ? z : z + ez * d + off.z;
  const pts = [{ x, z }, { x: lx - ex * 3.5, z: lz - ez * 3.5 }, { x: lx + along.dx * 3, z: lz + along.dz * 3 }, { x: lx + along.dx * 8, z: lz + along.dz * 8 }];
  return { pts, heading: Math.atan2(along.dx, along.dz), dx: along.dx, dz: along.dz };
}

interface Walker { h: Human; x: number; z: number; tx: number; tz: number; done: boolean; pace: number }
interface Run {
  v: Vehicle; st: StationInfo; type: StationType; home: boolean;
  /** Verbleibende Wegpunkte; `rev`: so viele davon werden rückwärts gefahren. */
  pts: Pt[]; rev: number; speed: number;
  /** Blickrichtung am Ende (Stellplatz bzw. Fahrbahn). */
  end: number;
  crew: Walker[]; t: number;
  /** Tor der Halle (Feuerwehr, Rettungswache). */
  gate?: StationGate;
}
type Bay = { x: number; z: number; heading: number };
/** Standplatz samt Weg zur Straße; die ersten `rev` Wegpunkte fährt der Wagen beim Ausrücken rückwärts. */
interface Slot { bay: Bay; path: ExitPath; rev: number; reuse?: Vehicle }

/** Von `main.ts` gesetzt; die Einsatzdienste fragen hier, ob eine Wache übernimmt (in Tests null). */
export const stationRuns: { current: StationRuns | null } = { current: null };

/**
 * Rückfahrt eines abrückenden Einsatzwagens, je Bild nach `driveRoute` zu `r.origin` (`d`: Abstand dorthin, `age`: Sekunden seit der Abfahrt):
 * `taken`, sobald er in seinen Standort einbiegt (ab dann führt ihn `StationRuns`), `gone`, wenn er verschwinden darf, sonst `keep`.
 */
export function rideHome(r: Responder, d: number, age: number, px: number, pz: number, far = 220): 'taken' | 'keep' | 'gone' {
  const s = stationRuns.current;
  if (!s) return d < 30 || age > 40 || Math.hypot(r.v.x - px, r.v.z - pz) > far ? 'gone' : 'keep';
  const h = s.homeward(r, d, age);
  return h === 'no' ? 'gone' : h;
}

export class StationRuns {
  readonly runs: Run[] = [];
  /** Offene Tore nach Lage. */
  readonly gates = new Map<string, StationGate>();
  /** Ziel der Heimfahrt je Wagen. */
  private homes = new Map<Vehicle, { st: StationInfo; path: ExitPath; type: StationType; bay: Bay }>();
  /** Heimfahrt ohne Standort: seit wann zuletzt gesucht, wo sie begann. */
  private rides = new WeakMap<Vehicle, { x: number; z: number; next: number }>();
  /** Auf Krankenhaus- und Schrottplatzgelände abgestellte Wagen (rücken von dort wieder aus) und ihre Warnleuchten. */
  private readonly parked = new Set<Vehicle>();
  private ambers = new WeakMap<Vehicle, Responder['amber']>();
  private readonly fixed = fixedStations();

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private env: StationEnv) {
    spawnView.hidden = (x, z) => this.away({ x, z }) > GONE_FAR || !(this.env.visible?.(x, z) ?? true);
  }

  private away(p: Pt) { const q = this.env.player(); return Math.hypot(p.x - q.x, p.z - q.z); }
  private seen(p: Pt) { return this.away(p) < STATION_SEEN; }

  private near(type: StationType, x: number, z: number, reach = STATION_REACH): StationInfo[] {
    const list = this.env.stations(x, z, reach);
    for (const f of this.fixed) if (Math.hypot(f.x - x, f.z - z) < reach && !list.some((s) => s.kind === f.kind && Math.hypot(s.x - f.x, s.z - f.z) < 20)) list.push(f);
    return list.filter((s) => suits(s, type)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }

  /** Standplätze: Lage, Punkte auf dem Gelände bis vor die Ausfahrt (rückwärts gefahren), mögliche Richtungen zur Straße, ungeprüfte Meter. */
  private bays(st: StationInfo, type: StationType): { bay: Bay; lead: Pt[]; dirs: [number, number][]; skip: number }[] {
    if (type === 'police') { const out = st.turned ? -1 : 1; return (st.bays ?? []).map((bay) => ({ bay, lead: [{ x: bay.x, z: bay.z + out * BACK }], dirs: [[0, out], [-1, 0], [1, 0]], skip: 0 })); }
    if (st.kind === 'hospital') return [{ bay: { x: st.x - 8, z: st.z + 17.8, heading: Math.PI }, lead: [{ x: st.x - 8, z: st.z + 25 }], dirs: [[0, 1]], skip: 0 }]; // unter dem Vordach der Notaufnahme
    if (st.kind === 'scrap') {
      const out = st.out ?? 1, inward = out > 0 ? Math.PI : 0, gate = { x: st.x, z: st.z + out * 15 };
      return [type === 'tow' ? { bay: { x: st.x, z: st.z + out * 2.2, heading: inward }, lead: [gate], dirs: [[0, out]], skip: 0 }
        : { bay: { x: st.x + 5.6, z: st.z + out * 8, heading: Math.PI / 2 }, lead: [{ x: st.x + 0.3, z: st.z + out * 8.4 }, gate], dirs: [[0, out]], skip: 0 }];
    }
    return [-6.5, 0, 6.5].map((k) => ({ bay: { x: st.x, z: st.z + k, heading: 0 }, lead: [], dirs: [[-1, 0], [1, 0]], skip: 8 }));
  }

  /** Freier Standplatz samt Weg zur Straße Richtung (tx, tz), oder null. `own`: dieser Wagen steht schon dort; `arrive`: für die Heimkehr. */
  private slot(st: StationInfo, type: StationType, tx: number, tz: number, own?: Vehicle, arrive = false, spec?: VehicleSpec): Slot | null {
    if (arrive) for (const v of this.homes.keys()) if (v.wrecked || !v.aiControlled || !this.vehicles.includes(v)) this.homes.delete(v);
    const free = (x: number, z: number) => !(arrive && [...this.homes].some(([v, h]) => v !== own && Math.hypot(h.bay.x - x, h.bay.z - z) < 3)) // ein anderer Heimkehrer hat den Platz schon
      && !this.vehicles.some((v) => v !== own && Math.hypot(v.x - x, v.z - z) < 3) && !this.runs.some((r) => r.v !== own && Math.hypot((r.pts.at(-1)?.x ?? r.v.x) - x, (r.pts.at(-1)?.z ?? r.v.z) - z) < 3);
    for (const { bay, lead, dirs, skip } of this.bays(st, type)) {
      if (own && !arrive && Math.hypot(own.x - bay.x, own.z - bay.z) > 1.5) continue;
      const here = own ? undefined : this.vehicles.find((v) => Math.hypot(v.x - bay.x, v.z - bay.z) < 1.5 && !v.wrecked && (type === 'police' ? this.env.isIdle(v) : this.parked.has(v) && v.spec.name === spec?.name && v.spec.style !== 'flatbed'));
      if (!(own && !arrive) && !here && !free(bay.x, bay.z) && !(arrive && this.clearBay(bay))) continue;
      const from = lead.at(-1) ?? bay, path = exitPath(from.x, from.z, tx, tz, this.env.blocked, dirs, skip, arrive); // erst rückwärts aus der Bucht, dann zur nächsten freien Straße
      if (!path) continue;
      const pts = lead.length ? [{ x: bay.x, z: bay.z }, ...lead.slice(0, -1), ...path.pts] : path.pts;
      return { bay: lead.length ? bay : { ...bay, heading: Math.atan2(path.pts[1].x - bay.x, path.pts[1].z - bay.z) }, reuse: here, rev: lead.length, path: { ...path, pts } };
    }
    return null;
  }

  /** Auf dem Platz steht ein früher heimgekehrter Wagen: weg damit, wenn der Spieler es nicht sieht. */
  private clearBay(bay: Bay): boolean {
    const old = this.vehicles.filter((v) => Math.hypot(v.x - bay.x, v.z - bay.z) < 3);
    if (this.seen(bay) || old.some((v) => !this.parked.has(v) || v.aiControlled)) return false;
    for (const v of old) this.drop(v);
    return true;
  }
  private drop(v: Vehicle) { this.parked.delete(v); this.scene.remove(v.group); const k = this.vehicles.indexOf(v); if (k >= 0) this.vehicles.splice(k, 1); }

  private makeCrew(from: Pt, to: Vehicle | Pt[], type: StationType): Walker[] {
    return (type === 'tow' ? [-1] : [-1, 1]).map((k, i) => {
      const h = createHuman(type === 'police' ? { shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4 }
        : { shirt: type === 'works' || type === 'tow' ? 0xff7a00 : 0xe0401c, pants: 0x222833, skin: 0xe0b48c, scale: 1.1, top: 6, accent: 0xd8e2e2 });
      const x = from.x + k * 0.5, z = from.z + i * 0.4;
      const t = Array.isArray(to) ? to[i] : { x: to.x + k * (to.spec.width / 2 + 0.5), z: to.z };
      h.group.position.set(x, groundHeight(x, z), z);
      this.scene.add(h.group);
      return { h, x, z, tx: t.x, tz: t.z, done: false, pace: HURRY };
    });
  }
  /** Tür, aus der die Besatzung kommt bzw. in die sie geht. */
  private door(st: StationInfo, type: StationType): Pt { return type === 'police' ? policeDoor(st) : st.kind === 'scrap' ? { x: st.x - 3.9, z: st.z + (st.out ?? 1) * 8 } : { x: st.x - 8, z: st.z + 14.7 }; }

  /** Tor vor dem Standplatz (Feuer- und Rettungswache); mehrere Wagen teilen es sich. */
  private gateFor(st: StationInfo, path: ExitPath): StationGate | undefined {
    if (st.kind !== 'fire' && st.kind !== 'ems') return undefined;
    const s = path.pts[0], side = Math.sign(path.pts[1].x - s.x) || 1, x = st.x + side * 6, key = `${Math.round(x)},${Math.round(s.z)}`, have = this.gates.get(key);
    if (have) return have;
    const g = new StationGate(this.scene, x, groundHeight(s.x, s.z), s.z, side * Math.PI / 2, st.kind === 'fire' ? 0xc8281c : 0xe4e8ea, (on) => this.env.gate?.(x, s.z, on) ?? false);
    this.gates.set(key, g);
    return g;
  }

  private start(run: Run) {
    run.v.staged = true; run.v.anchored = true; run.v.vx = 0; run.v.vz = 0;
    this.runs.push(run);
  }

  private out(v: Vehicle, st: StationInfo, type: StationType, slot: Slot) {
    const { path } = slot;
    this.parked.delete(v);
    this.start({
      v, st, type, home: false, pts: path.pts.slice(1), rev: slot.rev, speed: 0, end: path.heading, t: 0,
      crew: slot.rev ? this.makeCrew(this.door(st, type), v, type) : [], gate: this.gateFor(st, path),
    });
  }

  /** Neuen Einsatzwagen aus der Wache nahe (ax, az) schicken, wenn der Spieler es sehen kann; sonst null. */
  depart(spec: VehicleSpec, ax: number, az: number): Responder | null {
    const type = stationTypeOf(spec);
    if (!type) return null;
    for (const st of this.near(type, ax, az)) {
      if (!this.seen(st)) continue;
      const slot = this.slot(st, type, ax, az, undefined, false, spec);
      if (!slot) continue;
      const end = slot.path.pts.at(-1)!;
      if (Math.hypot(end.x - ax, end.z - az) < MIN_RUN) continue; // Einsatz direkt vor dem Tor
      let v = slot.reuse;
      if (v) { if (type === 'police') this.env.takeIdle(v); }
      else {
        v = new Vehicle(spec, slot.bay.x, slot.bay.z, slot.bay.heading);
        this.scene.add(v.group); this.vehicles.push(v);
      }
      v.aiControlled = true; v.disposable = false; v.careful = true;
      this.out(v, st, type, slot);
      return { v, origin: { x: end.x, z: end.z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0, amber: this.ambers.get(v) };
    }
    return null;
  }

  /** Ein an der Wache geparkter Streifenwagen rückt aus: die Besatzung kommt erst aus der Tür. */
  stage(v: Vehicle, tx: number, tz: number): boolean {
    const st = this.near('police', v.x, v.z)[0];
    if (!st || !this.seen(st) || Math.hypot(st.x - v.x, st.z - v.z) > 30) return false;
    const slot = this.slot(st, 'police', tx, tz, v);
    const end = slot?.path.pts.at(-1);
    if (!slot || !end || Math.hypot(end.x - tx, end.z - tz) < MIN_RUN) return false;
    this.out(v, st, 'police', slot);
    return true;
  }

  /** Darf ein heimfahrender Wagen verschwinden, ohne dass es auffällt? */
  private unseen(v: Vehicle, age: number): boolean {
    const d = this.away(v);
    return d > GONE_FAR || age > HOME_LIMIT || (age > LATE && d > GONE_LATE) || (d > GONE_HIDDEN && !(this.env.visible?.(v.x, v.z) ?? true));
  }

  /** Standort für die Heimfahrt suchen: der nächste passende mit freiem Platz. Setzt das Fahrziel auf die Straße davor. */
  private assign(r: Responder): boolean {
    const v = r.v, type = stationTypeOf(v.spec);
    if (!type) return false;
    for (const st of this.near(type, v.x, v.z, HOME_REACH)) {
      const slot = this.slot(st, type, v.x, v.z, v, true);
      if (!slot) continue;
      const end = slot.path.pts.at(-1)!;
      this.homes.set(v, { st, type, path: slot.path, bay: slot.bay });
      r.origin = { x: end.x, z: end.z };
      return true;
    }
    return false;
  }

  /** Kein Standort erreichbar: einer Kreuzung weiter weg vom Spieler entgegen, bis der Wagen außer Sicht ist. */
  private wander(r: Responder) {
    const v = r.v, q = this.env.player(), a = Math.atan2(v.x - q.x, v.z - q.z);
    for (const [turn, far] of [[0, 320], [0.7, 300], [-0.7, 300], [1.4, 260], [-1.4, 260]]) {
      const c = intersectionCenter(Math.round((q.x + Math.sin(a + turn) * far - ROAD_CENTER) / CELL), Math.round((q.z + Math.cos(a + turn) * far - ROAD_CENTER) / CELL));
      if (isCityChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE)) && Math.hypot(c.x - v.x, c.z - v.z) > 60) { r.origin = c; return; }
    }
  }

  /**
   * Rückfahrt eines Einsatzwagens (`d`: Abstand zum Ziel `r.origin`): `taken`, sobald er in seinen Standort einbiegt (ab dann führt ihn
   * diese Klasse), `keep`, solange er dorthin unterwegs ist, `no`, wenn er unbemerkt verschwinden darf.
   */
  homeward(r: Responder, d: number, age: number): 'taken' | 'keep' | 'no' {
    const v = r.v;
    if (v.wrecked || !this.vehicles.includes(v) || this.unseen(v, age)) return 'no';
    let ride = this.rides.get(v);
    if (!ride) this.rides.set(v, ride = { x: v.x, z: v.z, next: 0 });
    if (Math.hypot(v.x - ride.x, v.z - ride.z) > QUIET_AT) r.quiet = true;
    if (r.quiet) capSpeed(v, HOME_SPEED);
    const h = this.homes.get(v);
    if (!h) {
      if (age < ride.next) return d < 30 && isWild(v.x, v.z) ? 'no' : 'keep';
      ride.next = age + 5; // Standorte im noch nicht geladenen Stadtteil tauchen unterwegs auf
      if (!this.assign(r) && !isWild(v.x, v.z) && (d < 40 || ride.next === 5 || age <= 5)) this.wander(r);
      return 'keep';
    }
    const gate = d < 28 ? this.gateFor(h.st, h.path) : undefined; // Tor fährt schon hoch, wenn der Wagen heranrollt
    gate?.want();
    if (d >= 9) return 'keep';
    if (this.vehicles.some((w) => w !== v && Math.hypot(w.x - h.bay.x, w.z - h.bay.z) < 3)) { this.homes.delete(v); ride.next = 0; return 'keep'; } // inzwischen belegt: neu suchen
    this.start({ v, st: h.st, type: h.type, home: true, pts: [...h.path.pts].reverse().slice(1), rev: 0, speed: Math.min(ROLL, Math.max(2, v.speed)), end: h.bay.heading, t: 0, crew: [], gate });
    if (r.amber) { this.ambers.set(v, r.amber); r.amber.a.color.setHex(r.amber.blue ? 0x400000 : 0x4a3000); r.amber.b.color.setHex(r.amber.blue ? 0x000a40 : 0x4a3000); }
    this.homes.delete(v); this.rides.delete(v);
    return 'taken';
  }

  /** Der Wagen steht auf seinem Platz (Streifenwagen parkt die Polizei-KI): Die Besatzung geht sichtbar ins Haus. */
  walkIn(v: Vehicle, type: StationType = 'police', at?: StationInfo) {
    const st = at ?? this.near(type, v.x, v.z)[0];
    if (!st || !this.seen(st) || Math.hypot(st.x - v.x, st.z - v.z) > 30) return;
    const door = this.door(st, type);
    this.runs.push({ v, st, type, home: true, pts: [], rev: 0, speed: 0, end: v.heading, t: 0, crew: this.makeCrew({ x: v.x + (type === 'police' ? 1 : -1) * (v.spec.width / 2 + 0.6), z: v.z }, v, type).map((w) => ({ ...w, tx: door.x, tz: door.z, pace: WALK })) });
  }

  private walk(w: Walker, dt: number) {
    const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
    if (d < 0.4) { w.done = true; w.h.group.visible = false; return; }
    const s = Math.min(d, w.pace * dt);
    w.x += (dx / d) * s; w.z += (dz / d) * s;
    w.h.group.rotation.y = Math.atan2(dx, dz);
    w.h.group.position.set(w.x, groundHeight(w.x, w.z), w.z);
    w.h.animate(w.pace, dt);
  }

  private drive(r: Run, dt: number): boolean {
    const v = r.v, p = r.pts[0];
    if (!p) return true;
    r.speed = Math.min(r.rev > 0 ? 3 : ROLL, r.speed + 5 * dt);
    const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), s = Math.min(d, r.speed * dt);
    if (d > 0.05) {
      v.x += (dx / d) * s; v.z += (dz / d) * s;
      const want = Math.atan2(dx, dz) + (r.rev > 0 ? Math.PI : 0);
      v.heading += Math.atan2(Math.sin(want - v.heading), Math.cos(want - v.heading)) * Math.min(1, dt * 5);
      v.vx = (dx / d) * r.speed; v.vz = (dz / d) * r.speed;
    }
    if (d - s < 0.3) { r.pts.shift(); r.rev--; if (r.rev === 0) r.speed = 0; }
    v.group.position.y = groundHeight(v.x, v.z, v.group.position.y);
    v.sync();
    return r.pts.length === 0;
  }

  private release(i: number) {
    const r = this.runs[i];
    for (const w of r.crew) this.scene.remove(w.h.group);
    r.v.staged = false;
    this.runs.splice(i, 1);
  }

  update(dt: number) {
    for (const [key, g] of this.gates) if (g.update(dt)) { g.dispose(); this.gates.delete(key); }
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i], v = r.v;
      r.t += dt;
      const walkingIn = r.home && !r.v.staged; // Besatzung eines bereits geparkten Wagens
      if (!walkingIn && (!this.vehicles.includes(v) || v.wrecked || !v.aiControlled)) { v.anchored = false; this.release(i); continue; } // entfernt oder übernommen
      for (const w of r.crew) if (!w.done) this.walk(w, dt);
      const aboard = r.crew.every((w) => w.done);
      if (!r.home) {
        if (!aboard && r.t < 8) continue;
        if (r.gate) { r.gate.want(1.6); if (!r.gate.open && r.t < 4) continue; } // erst das Tor, dann der Wagen
        for (const w of r.crew) w.h.group.visible = false;
        if (!this.drive(r, dt)) continue;
        v.heading = r.end; v.sync();
        v.anchored = false;
        this.release(i);
      } else if (r.pts.length) {
        r.gate?.want(1);
        if (r.gate && !r.gate.open && r.pts.length <= 2 && r.t < 6) { v.vx = 0; v.vz = 0; continue; } // wartet vor dem Tor
        if (!this.drive(r, dt) && r.t < 30) continue;
        const there = !r.pts.length;
        v.vx = 0; v.vz = 0;
        if (there) { v.heading = r.end; v.sync(); }
        if (there && r.gate) continue; // steht in der Halle: Das Tor schließt noch
        v.anchored = false;
        this.release(i);
        if (!there) { this.drop(v); continue; }
        v.aiControlled = false; v.disposable = true; v.careful = false;
        if (v.beacon) { v.beacon.red.color.setHex(0x400000); v.beacon.blue.color.setHex(0x000a40); }
        if (r.type === 'police') this.env.park(v, r.st); else this.parked.add(v);
        this.walkIn(v, r.type, r.st);
      } else if (r.home && r.v.staged) { // in der Halle
        if (r.gate && r.gate.k > 0) continue;
        this.release(i); this.drop(v);
      } else if (aboard || r.t > 12) this.release(i);
    }
  }
}
