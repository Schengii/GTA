import * as THREE from 'three';
import { Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { createHuman, type Human } from '../npc/human';
import { groundHeight } from '../world/city';
import { CELL } from '../world/dims';
import { ROAD_CENTER, laneOffset } from './trafficAI';
import type { Responder } from './responder';

/*
 * Ausrücken aus der Wache und Heimkehr, sichtbar, wenn der Spieler in der Nähe ist: Polizisten kommen aus der Tür der
 * Polizeiwache, steigen am Stellplatz ein und fahren auf die Straße; Feuerwehr und Rettungswagen kommen aus dem Tor. Zurück
 * geht es denselben Weg. Solange ein Wagen hier geführt wird, ist er `staged` (Fahr-KI und Kollision lassen ihn in Ruhe).
 */

export type StationType = 'police' | 'fire' | 'ambulance';
export interface StationInfo { x: number; z: number; big: boolean; kind?: string; bays?: { x: number; z: number; heading: number }[]; turned?: boolean }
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
}

/** Einsatzorte bis zu dieser Entfernung (m) übernimmt die Wache. */
export const STATION_REACH = 170;
/** So nah (m) muss der Spieler an der Wache sein, damit Aus- und Heimfahrt sichtbar ablaufen. */
export const STATION_SEEN = 130;
/** Größter Weg (m) von Stellplatz oder Tor bis zur Straße. */
const EXIT_MAX = 42;
const WALK = 2.6, HURRY = 4.6, ROLL = 6.5;
/** Kürzester Abstand (m) vom Tor zum Einsatzort, damit sich das Ausrücken lohnt (und niemand „angekommen“ ist, bevor er draußen ist). */
const MIN_RUN = 25;
/** So weit (m) setzt ein Streifenwagen rückwärts aus der Bucht. */
const BACK = 4.5;
/** So lange (s) darf die Heimfahrt dauern, bevor der Wagen wie üblich verschwindet. */
const HOME_LIMIT = 90;

export interface Pt { x: number; z: number }
/** Weg zur Straße: Punkte ab dem Stellplatz, Blickrichtung auf der Fahrbahn am Ende. */
export interface ExitPath { pts: Pt[]; heading: number; dx: number; dz: number }

export const stationTypeOf = (spec: VehicleSpec): StationType | null =>
  spec.style === 'police' ? 'police' : spec.style === 'fire' ? 'fire' : spec.style === 'ambulance' ? 'ambulance' : null;
const typeOfStation = (s: StationInfo): StationType | null => (s.kind === 'fire' ? 'fire' : s.kind === 'ems' || s.kind === 'hospital' ? 'ambulance' : !s.kind || s.kind === 'police' ? 'police' : null);
/** Eingangstür einer Polizeiwache (wie in `addPoliceStation`). */
export const policeDoor = (s: StationInfo): Pt => { const k = s.turned ? -1 : 1; return { x: s.x + k * (s.big ? 12 : 5.9), z: s.z + k * ((s.big ? 13 : 6) + 0.6) }; };

/** Abstand zur nächsten Fahrbahnmitte in Richtung `sign` (Straßen liegen bei ROAD_CENTER + k·CELL). */
const toRoad = (v: number, sign: number) => {
  const k = sign > 0 ? Math.ceil((v - ROAD_CENTER) / CELL) : Math.floor((v - ROAD_CENTER) / CELL);
  return (ROAD_CENTER + k * CELL - v) * sign;
};

/**
 * Kürzester freier Weg von (x, z) auf die Fahrbahn in einer der Richtungen `dirs`, dann auf die Spur Richtung Ziel. Die ersten
 * `skip` m werden nicht geprüft (dort steht der Wagen noch im eigenen Haus). Null, wenn jede Richtung verbaut ist.
 */
export function exitPath(x: number, z: number, tx: number, tz: number, blocked: (x: number, z: number, r: number) => boolean, dirs: readonly (readonly [number, number])[], skip = 0): ExitPath | null {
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
  const off = laneOffset(along);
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
  /** Dunkles offenes Tor (Feuerwehr, Rettung). */
  gate?: THREE.Mesh;
}

/** Erst beim ersten Tor angelegt: neue Three.js-Objekte verbrauchen Zufallszahlen (verschöbe die Läufe mit `?seed`). */
let gate: { geo: THREE.BoxGeometry; mat: THREE.MeshBasicMaterial } | null = null;

/** Von `main.ts` gesetzt; die Einsatzdienste fragen hier, ob eine Wache übernimmt (in Tests null). */
export const stationRuns: { current: StationRuns | null } = { current: null };

export class StationRuns {
  readonly runs: Run[] = [];
  /** Merkt sich je Wagen die Wache, aus der er kam (für die Heimfahrt). */
  private homes = new WeakMap<Vehicle, { st: StationInfo; path: ExitPath; type: StationType; bay: { x: number; z: number; heading: number } }>();

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private env: StationEnv) {}

  private seen(p: Pt) { const q = this.env.player(); return Math.hypot(p.x - q.x, p.z - q.z) < STATION_SEEN; }

  private near(type: StationType, x: number, z: number): StationInfo[] {
    return this.env.stations(x, z, STATION_REACH).filter((s) => typeOfStation(s) === type)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }

  /** Stellplatz bzw. Platz im Tor samt Weg zur Straße, oder null. */
  private slot(st: StationInfo, type: StationType, tx: number, tz: number, own?: Vehicle): { bay: { x: number; z: number; heading: number }; path: ExitPath; reuse?: Vehicle } | null {
    const free = (x: number, z: number) => !this.vehicles.some((v) => v !== own && Math.hypot(v.x - x, v.z - z) < 3) && !this.runs.some((r) => Math.hypot((r.pts.at(-1)?.x ?? r.v.x) - x, (r.pts.at(-1)?.z ?? r.v.z) - z) < 3);
    if (type === 'police') {
      for (const bay of st.bays ?? []) {
        if (own && Math.hypot(own.x - bay.x, own.z - bay.z) > 1.5) continue;
        const reuse = own ? undefined : this.vehicles.find((v) => Math.hypot(v.x - bay.x, v.z - bay.z) < 1.5 && !v.wrecked && this.env.isIdle(v));
        if (!own && !reuse && !free(bay.x, bay.z)) continue;
        // erst rückwärts aus der Parkbucht, dann zur nächsten freien Straße
        const out = st.turned ? -1 : 1, path = exitPath(bay.x, bay.z + out * BACK, tx, tz, this.env.blocked, [[0, out], [-1, 0], [1, 0]]);
        if (path) return { bay, reuse, path: { ...path, pts: [{ x: bay.x, z: bay.z }, ...path.pts] } };
      }
      return null;
    }
    const spots = st.kind === 'hospital' ? [{ x: st.x - 8, z: st.z + 9 }, { x: st.x - 2, z: st.z + 9 }] : [-6.5, 0, 6.5].map((k) => ({ x: st.x, z: st.z + k }));
    for (const s of spots) {
      if (!free(s.x, s.z)) continue;
      const path = exitPath(s.x, s.z, tx, tz, this.env.blocked, st.kind === 'hospital' ? [[0, 1]] : [[-1, 0], [1, 0]], 8);
      if (path) return { bay: { x: s.x, z: s.z, heading: Math.atan2(path.pts[1].x - s.x, path.pts[1].z - s.z) }, path };
    }
    return null;
  }

  private makeCrew(from: Pt, to: Vehicle | Pt[], police: boolean): Walker[] {
    return [-1, 1].map((k, i) => {
      const h = createHuman(police ? { shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4 } : { shirt: 0xe0401c, pants: 0x222833, skin: 0xe0b48c, scale: 1.1, top: 6, accent: 0xd8e2e2 });
      const x = from.x + k * 0.5, z = from.z + i * 0.4;
      const t = Array.isArray(to) ? to[i] : { x: to.x + k * (to.spec.width / 2 + 0.5), z: to.z };
      h.group.position.set(x, groundHeight(x, z), z);
      this.scene.add(h.group);
      return { h, x, z, tx: t.x, tz: t.z, done: false, pace: HURRY };
    });
  }

  private openGate(st: StationInfo, path: ExitPath): THREE.Mesh {
    gate ??= { geo: new THREE.BoxGeometry(1, 3.4, 0.08), mat: new THREE.MeshBasicMaterial({ color: 0x101214 }) };
    const g = new THREE.Mesh(gate.geo, gate.mat), s = path.pts[0], n = path.pts[1];
    if (st.kind === 'hospital') { g.position.set(s.x, groundHeight(s.x, st.z + 14.2) + 1.7, st.z + 14.2); g.scale.x = 4; }
    else { const side = Math.sign(n.x - s.x) || 1; g.position.set(st.x + side * 6.35, groundHeight(s.x, s.z) + 1.7, s.z); g.rotation.y = Math.PI / 2; g.scale.x = 4.6; }
    this.scene.add(g);
    return g;
  }

  private start(run: Run) {
    run.v.staged = true; run.v.anchored = true; run.v.vx = 0; run.v.vz = 0;
    this.runs.push(run);
  }

  private out(v: Vehicle, st: StationInfo, type: StationType, slot: NonNullable<ReturnType<StationRuns['slot']>>) {
    const { bay, path } = slot;
    this.homes.set(v, { st, path, type, bay });
    this.start({
      v, st, type, home: false, pts: path.pts.slice(1), rev: type === 'police' ? 1 : 0, speed: 0, end: path.heading, t: 0,
      crew: type === 'police' ? this.makeCrew(policeDoor(st), v, true) : [],
      gate: type === 'police' ? undefined : this.openGate(st, path),
    });
  }

  /** Neuen Einsatzwagen aus der Wache nahe (ax, az) schicken, wenn der Spieler es sehen kann; sonst null. */
  depart(spec: VehicleSpec, ax: number, az: number): Responder | null {
    const type = stationTypeOf(spec);
    if (!type) return null;
    for (const st of this.near(type, ax, az)) {
      if (!this.seen(st)) continue;
      const slot = this.slot(st, type, ax, az);
      if (!slot) continue;
      const end = slot.path.pts.at(-1)!;
      if (Math.hypot(end.x - ax, end.z - az) < MIN_RUN) continue; // Einsatz direkt vor dem Tor
      let v = slot.reuse;
      if (v) this.env.takeIdle(v);
      else {
        v = new Vehicle(spec, slot.bay.x, slot.bay.z, slot.bay.heading);
        this.scene.add(v.group); this.vehicles.push(v);
      }
      v.aiControlled = true; v.disposable = false; v.careful = true;
      this.out(v, st, type, slot);
      return { v, origin: { x: end.x, z: end.z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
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

  /**
   * Rückfahrt eines Einsatzwagens (`d`: Abstand zum Ziel `r.origin`): `taken`, sobald er zur Wache einbiegt (ab dann führt ihn
   * diese Klasse), `keep`, solange er dorthin unterwegs ist und der Spieler hinsieht, sonst `no` (verschwindet wie üblich).
   */
  homeward(r: Responder, d: number, age: number): 'taken' | 'keep' | 'no' {
    const h = this.homes.get(r.v), v = r.v;
    if (!h || v.wrecked || age > HOME_LIMIT || !this.vehicles.includes(v) || !this.seen(h.st)) return 'no';
    if (d >= 9) return 'keep';
    const back = [...h.path.pts].reverse().slice(1); // Spur → Ausfahrt → Stellplatz
    let bay = h.bay;
    if (h.type === 'police' && this.vehicles.some((w) => w !== v && Math.hypot(w.x - bay.x, w.z - bay.z) < 3)) { // Bucht wieder belegt: andere nehmen
      const other = h.st.bays?.find((b) => !this.vehicles.some((w) => w !== v && Math.hypot(w.x - b.x, w.z - b.z) < 3));
      if (!other) return 'no';
      bay = other; back.splice(-2, 2, { x: other.x, z: other.z + BACK }, { x: other.x, z: other.z });
    }
    this.start({ v, st: h.st, type: h.type, home: true, pts: back, rev: 0, speed: 3, end: bay.heading, t: 0, crew: [], gate: h.type === 'police' ? undefined : this.openGate(h.st, h.path) });
    this.homes.delete(v);
    return 'taken';
  }

  /** Streifenwagen wurde von der Polizei-KI geparkt: Die Besatzung geht sichtbar in die Wache. */
  walkIn(v: Vehicle) {
    const st = this.near('police', v.x, v.z)[0];
    if (!st || !this.seen(st) || Math.hypot(st.x - v.x, st.z - v.z) > 30) return;
    const door = policeDoor(st);
    this.runs.push({ v, st, type: 'police', home: true, pts: [], rev: 0, speed: 0, end: v.heading, t: 0, crew: this.makeCrew({ x: v.x + v.spec.width / 2 + 0.6, z: v.z }, v, true).map((w) => ({ ...w, tx: door.x, tz: door.z, pace: WALK })) });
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
    if (r.gate) this.scene.remove(r.gate);
    r.v.staged = false;
    this.runs.splice(i, 1);
  }

  update(dt: number) {
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i], v = r.v;
      r.t += dt;
      const walkingIn = r.home && !r.v.staged; // Besatzung eines bereits geparkten Wagens
      if (!walkingIn && (!this.vehicles.includes(v) || v.wrecked || !v.aiControlled)) { v.anchored = false; this.release(i); continue; } // entfernt oder übernommen
      for (const w of r.crew) if (!w.done) this.walk(w, dt);
      const aboard = r.crew.every((w) => w.done);
      if (!r.home) {
        if (!aboard && r.t < 8) continue;
        for (const w of r.crew) w.h.group.visible = false;
        if (!this.drive(r, dt)) continue;
        v.heading = r.end; v.sync();
        v.anchored = false;
        this.release(i);
      } else if (r.pts.length) {
        if (!this.drive(r, dt) && r.t < 25) continue;
        const bay = r.pts.length ? null : r; // am Ziel
        v.vx = 0; v.vz = 0; v.heading = r.end; v.sync();
        v.anchored = false;
        if (r.type === 'police' && bay) {
          v.aiControlled = false; v.disposable = true; v.careful = false;
          this.env.park(v, r.st);
          this.release(i);
          this.walkIn(v);
        } else { // ins Tor gefahren
          this.release(i);
          this.scene.remove(v.group);
          const k = this.vehicles.indexOf(v);
          if (k >= 0) this.vehicles.splice(k, 1);
        }
      } else if (aboard || r.t > 12) this.release(i);
    }
  }
}
