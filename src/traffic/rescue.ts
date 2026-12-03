import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { DIRS, ROAD_CENTER, intersectionCenter, laneOffset } from './trafficAI';
import { approachOpen } from '../world/network';
import { CELL, BLOCK, FIRE_LOTS, EMS_LOTS, groundHeight, scrapGateNear } from '../world/city';
import { createHuman, type Human } from '../npc/human';
import { TowRig } from './towAnim';
import { driveRoute as driveTo } from './autodrive';
import { CordonBuild, type CordonWalker, type WalkFn } from './cordon';
import { StretcherCrew } from './stretcher';

/** Streifenwagen an der Absperrung (steht still, Blaulicht). */
const SCENE_CAR: VehicleSpec = { ...VEHICLE_SPECS.sedan, name: 'Streifenwagen', style: 'police', color: 0x1b2a4a, fixedColor: true };
/** Abschleppwagen: gelber Pickup. */
const amberGeo = new THREE.BoxGeometry(0.34, 0.15, 0.26);
/** Gelbes Rundumlicht auf dem Dach des Abschleppwagens (blinkt abwechselnd, im Dunkeln gut sichtbar). */
export function addAmber(v: Vehicle) {
  const a = new THREE.MeshBasicMaterial({ color: 0x4a3000 }), b = new THREE.MeshBasicMaterial({ color: 0x4a3000 });
  const y = 0.35 + v.spec.bodyH + v.spec.cabinH + 0.1, z = v.spec.length * v.spec.cabinZ;
  for (const [m, x] of [[a, -0.38], [b, 0.38]] as const) { const mesh = new THREE.Mesh(amberGeo, m); mesh.position.set(x, y, z); v.group.add(mesh); }
  return { a, b };
}
export const TOW_SPEC: VehicleSpec = { ...VEHICLE_SPECS.pickup, name: 'Abschleppwagen', color: 0xf2c200, fixedColor: true };

/** Wie lange ein Wrack ohne Feuerwehr brennt, bevor die Feuerwehr eintrifft (wird beim Löschen auf 0 gesetzt). */
export const BURN_UNTIL_EXTINGUISHED = 600;
/** Sekunden bis zum Alarm, Löschdauer, Sekunden bis zum Abschleppwagen, Anhängen. */
export const DISPATCH_DELAY = 3, SPRAY_TIME = 6, TOW_DELAY = 2.5;
/** Abstand des Wracks hinter dem Abschleppwagen: siehe towAnim.ts. */
export { TOW_HITCH } from './towAnim';

export interface Responder { v: Vehicle; origin: { x: number; z: number }; side: number; stuckT: number; reverseT: number; leaving: boolean; age: number; /** Erfolglose Rückwärtsgänge in Folge (von driveTo gezählt). */ jams?: number; /** Gelbe Warnleuchten (nur Abschleppwagen). */ amber?: { a: THREE.MeshBasicMaterial; b: THREE.MeshBasicMaterial } }

type Phase = 'burn' | 'fireArrive' | 'spray' | 'towWait' | 'towArrive' | 'hook' | 'haul' | 'drop';
interface Incident {
  cordon?: { build: CordonBuild; officers: CordonWalker[] }; wreck: Vehicle; phase: Phase; t: number; age: number;
  fire: Responder | null; tow: Responder | null; cop: Responder | null; amb: Responder | null;
  copState: 'drive' | 'scene'; ambState: 'pending' | 'drive' | 'wait' | 'treat' | 'done'; ambT: number; copMoved?: boolean; ambMoved?: boolean; fireMoved?: boolean; /** Wie oft ein festgefahrener Einsatzwagen schon versetzt wurde. */ jamMoves?: number;
  injured?: { h: Human; x: number; z: number }; /** Sanitäter mit Trage (siehe stretcher.ts). */ crew?: StretcherCrew;
  rig?: TowRig; dest?: { x: number; z: number } | null;
}
/** Sanitäter: Gehzeit zum Verletzten, Behandlung, Rückweg (Sekunden); längste Fahrt des Abschleppwagens zum Schrottplatz. */
/** Nach so vielen Sekunden Anfahrt wird ein Einsatzwagen näher gesetzt; so lange wartet der Abschleppwagen höchstens auf die anderen. */
export const RELOCATE_AFTER = 45, TOW_WAIT_MAX = 150;
/** Die Feuerwehr (oft von der fernsten Wache) wird früher näher gesetzt, damit das Feuer nicht ewig brennt. */
export const FIRE_RELOCATE_AFTER = 30;
/** Längste Zeit für Trage und Einladen (danach fährt der Rettungswagen trotzdem), längste Fahrt zum Schrottplatz. */
export const CREW_TIMEOUT = 110, HAUL_TIMEOUT = 240;
/**
 * Rettungswagen: wird erst `AMB_DELAY` s nach Polizei und Feuerwehr alarmiert und wartet am Unfallort mit Blaulicht, bis die
 * Absperrung steht (höchstens `AMB_WAIT_MAX` s); erst dann steigen die Sanitäter aus.
 */
export const AMB_DELAY = 10, AMB_WAIT_MAX = 45;

export interface RescueHooks {
  /** Ziel für den Abschleppwagen (Tor des Schrottplatzes) oder null; ohne Angabe der nächste Schrottplatz der Stadt. */
  scrapyard?: (x: number, z: number) => { x: number; z: number } | null;
  /** Fahrzeuge, die nie abgeschleppt werden (Spielerwagen, Story, Fahrzeug des Spielers). */
  skip: (v: Vehicle) => boolean;
  /** Wasserstrahl von (x,y,z) zum Ziel. */
  spray: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => void;
  /** Rauchfahne (nach dem Löschen). */
  smoke: (x: number, z: number) => void;
  /** Geräusch beim Abschleppen: Haken einhängen, Winde zieht an, Wrack aufgesetzt. */
  sound?: (kind: 'hook' | 'winch' | 'drop' | 'spray', x: number, z: number) => void;
}

/** Einsatzfahrzeug auf einer Straße in 70 bis 100 m Abstand zum Ziel (ax, az) absetzen (nur Stadt, nicht in Spielernähe). */
export type StationLot = { i: number; j: number };
/** Nächste Wache im Umkreis (Mitte des Grundstücks) oder null. */
export function nearestStation(stations: StationLot[] | undefined, ax: number, az: number, reach = 500): StationLot | null {
  let best: StationLot | null = null, bd = reach;
  for (const s of stations ?? []) {
    const d = Math.hypot(s.i * CELL + BLOCK / 2 - ax, s.j * CELL + BLOCK / 2 - az);
    if (d < bd) { best = s; bd = d; }
  }
  return best;
}
/** Einsatzfahrzeug fährt an der Kreuzung neben der Wache los (20 m vor der Kreuzung, in Fahrtrichtung der Spur). */
function spawnAtStation(scene: THREE.Scene, vehicles: Vehicle[], spec: VehicleSpec, st: StationLot, px: number, pz: number): Responder | null {
  const c = intersectionCenter(st.i, st.j);
  for (let k = 0; k < 4; k++) {
    const d = DIRS[(Math.floor(Math.random() * 4) + k) % 4], o = laneOffset(d);
    const x = c.x - d.dx * 20 + o.x, z = c.z - d.dz * 20 + o.z;
    if (Math.hypot(x - px, z - pz) < 40 || vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 12)) continue;
    const v = new Vehicle(spec, x, z, Math.atan2(d.dx, d.dz));
    v.aiControlled = true;
    v.disposable = false;
    scene.add(v.group);
    vehicles.push(v);
    return { v, origin: { x, z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
  }
  return null;
}

export function spawnOnRoad(scene: THREE.Scene, vehicles: Vehicle[], spec: VehicleSpec, ax: number, az: number, px: number, pz: number, stations?: StationLot[], range: [number, number] = [70, 100]): Responder | null {
  const st = nearestStation(stations, ax, az, 170); // weiter entfernte Wachen brauchen länger als ein Start 70 bis 100 m vom Einsatzort
  if (st) { const r = spawnAtStation(scene, vehicles, spec, st, px, pz); if (r) return r; }
  for (let tries = 0; tries < 30; tries++) {
    const ang = Math.random() * Math.PI * 2, dist = range[0] + Math.random() * (range[1] - range[0]);
    const gx = ax + Math.cos(ang) * dist, gz = az + Math.sin(ang) * dist;
    if (!isCityChunk(Math.floor(gx / CHUNK_SIZE), Math.floor(gz / CHUNK_SIZE))) continue;
    const ci = Math.round((gx - ROAD_CENTER) / CELL), cj = Math.round((gz - ROAD_CENTER) / CELL), c = intersectionCenter(ci, cj);
    // Je Fahrtrichtung liegt der Startpunkt 40 m vor der Kreuzung. Gültige Punkte (Abstand, frei) sammeln und den nehmen, bei dem der
    // Einsatzort voraus liegt: sonst fährt ein Wagen oft erst von der Stelle weg (Wenden, 20 bis 40 m Umweg).
    let best: { x: number; z: number; d: (typeof DIRS)[number]; score: number } | null = null;
    for (const d of DIRS) {
      if (!approachOpen(ci, cj, d.dx, d.dz)) continue; // nie in einer Sackgasse oder hinter einer Sperre starten: der Wagen stünde vor der Schranke
      const o = laneOffset(d), x = c.x - d.dx * 40 + o.x, z = c.z - d.dz * 40 + o.z;
      if (Math.hypot(x - ax, z - az) > range[1] + 25 || Math.hypot(x - px, z - pz) < Math.min(60, range[0] - 10) || vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 12)) continue;
      const score = (ax - x) * d.dx + (az - z) * d.dz + Math.random() * 0.01; // Zufall nur zum Auflösen von Gleichständen
      if (!best || score > best.score) best = { x, z, d, score };
    }
    if (!best) continue;
    const { x, z, d } = best;
    const v = new Vehicle(spec, x, z, Math.atan2(d.dx, d.dz));
    v.aiControlled = true;
    v.disposable = false;
    scene.add(v.group);
    vehicles.push(v);
    return { v, origin: { x, z }, side: 0, stuckT: 0, reverseT: 0, leaving: false, age: 0 };
  }
  return null;
}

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

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private hooks: RescueHooks) {}

  get active() { return this.incidents.length; }

  /** Einsatzfahrzeuge mit Blaulicht auf der Anfahrt (Verkehr gibt Vorfahrt). */
  get activeVehicles(): Vehicle[] {
    const out: Vehicle[] = [];
    for (const i of this.incidents) {
      if (i.fire && i.phase === 'fireArrive') out.push(i.fire.v);
      if (i.cop && i.copState === 'drive') out.push(i.cop.v);
      if (i.amb && i.ambState === 'drive') out.push(i.amb.v);
    }
    return out;
  }

  /** Spieler übernimmt ein Einsatzfahrzeug: wird nicht mehr gesteuert. */
  release(v: Vehicle): boolean {
    let found = false;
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

  private spawnResponder(spec: VehicleSpec, wreck: Vehicle, px: number, pz: number): Responder | null {
    return spawnOnRoad(this.scene, this.vehicles, spec, wreck.x, wreck.z, px, pz, spec === VEHICLE_SPECS.firetruck ? FIRE_LOTS : spec === VEHICLE_SPECS.ambulance ? EMS_LOTS : undefined);
  }

  /**
   * Polizei sperrt den Einsatzort ab: zwei Beamte steigen aus dem Streifenwagen, stellen ringsum Leitkegel und Baken mit
   * Blinkleuchten auf, spannen Flatterband und bleiben danach an zwei Ecken stehen (siehe `cordon.ts`).
   */
  private setupCordon(inc: Incident) {
    const w = inc.wreck, y = groundHeight(w.x, w.z), car = inc.cop?.v;
    const build = new CordonBuild(w.x, w.z, y, w.spec.width / 2 + 4.4, w.spec.length / 2 + 3.4, w.heading, car ? { x: car.x, z: car.z } : undefined);
    this.scene.add(build.group);
    const officers: CordonWalker[] = [];
    if (car) {
      const sn = Math.sin(car.heading), cs = Math.cos(car.heading);
      for (const k of [-1, 1]) { // Fahrer und Beifahrer steigen links und rechts aus
        const human = createHuman({ shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4 });
        const x = car.x + cs * k * (car.spec.width / 2 + 0.6), z = car.z - sn * k * (car.spec.width / 2 + 0.6);
        human.group.position.set(x, groundHeight(x, z), z); human.group.rotation.y = car.heading;
        this.scene.add(human.group);
        officers.push({ human, x, z });
      }
    } else build.placeAll();
    inc.cordon = { build, officers };
  }

  /** Absperrung abbauen (Beamte steigen wieder ein). */
  private dropCordon(inc: Incident) {
    if (!inc.cordon) return;
    inc.cordon.build.dispose();
    for (const o of inc.cordon.officers) this.scene.remove(o.human.group);
    inc.cordon = undefined;
  }

  private cordonWalk: WalkFn = (o, tx, tz, dt) => {
    const m = { h: o.human, x: o.x, z: o.z };
    const r = this.walk(m, tx, tz, 2.1, dt);
    o.x = m.x; o.z = m.z;
    return r;
  };

  private flashLights(r: Responder | null) {
    if (r?.amber) { const on = Math.sin(this.flash * 9) > 0; r.amber.a.color.setHex(on ? 0xffb000 : 0x4a3000); r.amber.b.color.setHex(on ? 0x4a3000 : 0xffb000); return; }
    const b = r?.v.beacon;
    if (!b || !r) return;
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  private dropRig(inc: Incident) { inc.rig?.dispose(); inc.rig = undefined; if (inc.tow) inc.tow.v.anchored = false; }
  private dropMedics(inc: Incident) {
    inc.crew?.dispose();
    inc.crew = undefined;
    if (inc.injured) { this.scene.remove(inc.injured.h.group); inc.injured = undefined; }
  }

  /** Einsatz abbrechen: Einsatzfahrzeuge entfernen, Wrack bleibt, wenn `keepWreck`. */
  private finish(i: number, keepWreck: boolean) {
    const inc = this.incidents[i];
    if (inc.fire && !inc.fire.leaving) this.remove(inc.fire.v);
    for (const k of ['tow', 'cop', 'amb'] as const) { const r = inc[k]; if (r) { this.remove(r.v); inc[k] = null; } }
    this.dropRig(inc);
    this.dropMedics(inc);
    this.dropCordon(inc);
    if (!keepWreck) this.remove(inc.wreck);
    this.incidents.splice(i, 1);
  }

  /** Normales Ende: Polizei und Abschleppwagen fahren zurück zur Wache und verschwinden dort. */
  private wrapUp(inc: Incident) {
    for (const k of ['cop', 'amb', 'tow'] as const) { const r = inc[k]; if (r) { r.v.anchored = false; r.leaving = true; r.age = 0; this.leavers.push(r); inc[k] = null; } }
  }

  private leavers: Responder[] = [];

  /** Unfallort gesichert: keine Streife unterwegs, oder sie steht da und das Flatterband ist gespannt. */
  private cordonReady(inc: Incident) { return !inc.cop || (inc.copState === 'scene' && (inc.cordon?.build.done ?? true)); }

  /** Einsatzwagen steht fest am Unfallort (vorbeifahrende oder abfahrende Wagen schieben ihn nicht weg). */
  private anchor(r: Responder | null, on: boolean) { if (!r) return; r.v.anchored = on; if (on) { r.v.vx = 0; r.v.vz = 0; } }

  private startTreatment(inc: Incident, amb: Responder) {
    this.anchor(amb, true);
    inc.ambState = 'treat'; inc.ambT = 0;
    const wk = inc.wreck;
    inc.crew = new StretcherCrew(this.scene, amb.v, inc.injured ?? null, (x, z) => groundHeight(x, z),
      () => [{ x: wk.x, z: wk.z, heading: wk.heading, hl: wk.spec.length / 2, hw: wk.spec.width / 2 }], { x: wk.x, z: wk.z });
  }

  /** Bereit für den Abschleppwagen: Polizei steht an der Stelle und der Verletzte ist versorgt. */
  private sceneReady(inc: Incident) { return (!inc.cop || inc.copState !== 'drive') && inc.ambState === 'done'; }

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
    if (!force && dOld < 70) return r; // schon nah genug: nicht weiter weg setzen
    const n = spawnOnRoad(this.scene, this.vehicles, spec, w.x, w.z, px, pz, undefined, [45, 65]);
    if (!n) return r;
    if (!force && Math.hypot(n.v.x - w.x, n.v.z - w.z) >= dOld) { this.remove(n.v); return r; } // der neue Platz wäre nicht näher
    this.remove(r.v);
    return n;
  }

  private tickScene(inc: Incident, dt: number, px: number, pz: number, world: ChunkManager | null) {
    const w = inc.wreck;
    if (inc.cop && inc.copState === 'drive' && inc.age > RELOCATE_AFTER && !inc.copMoved) { inc.copMoved = true; inc.cop = this.relocate(inc.cop, SCENE_CAR, w, px, pz); }
    if (inc.amb && inc.ambState === 'drive' && inc.age > RELOCATE_AFTER && !inc.ambMoved) { inc.ambMoved = true; inc.amb = this.relocate(inc.amb, VEHICLE_SPECS.ambulance, w, px, pz); }
    if (inc.cop) {
      const r = inc.cop;
      this.flashLights(r);
      if (inc.copState === 'drive') {
        const d = driveTo(r.v, r, w.x, w.z, 13, dt, world);
        if ((d < 17 && r.v.speed < 2) || inc.age > 90) { inc.copState = 'scene'; this.anchor(r, true); this.setupCordon(inc); }
      } else r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
    }
    if (inc.cordon) {
      const c = inc.cordon;
      c.officers.forEach((o, k) => c.build.drive(k as 0 | 1, o, dt, this.cordonWalk));
      c.build.update(dt);
    }
    if (inc.ambState === 'pending' && inc.age > DISPATCH_DELAY + AMB_DELAY) {
      inc.amb = this.spawnResponder(VEHICLE_SPECS.ambulance, w, px, pz);
      if (inc.amb) inc.ambState = 'drive'; else { inc.ambState = 'done'; this.dropMedics(inc); }
    }
    const amb = inc.amb;
    if (amb) {
      this.flashLights(amb);
      if (inc.ambState === 'drive') {
        const d = driveTo(amb.v, amb, w.x, w.z, 10, dt, world);
        if ((d < 14 && amb.v.speed < 2) || inc.age > 120) {
          if (this.cordonReady(inc)) this.startTreatment(inc, amb); else { inc.ambState = 'wait'; inc.ambT = 0; this.anchor(amb, true); }
        }
      } else if (inc.ambState === 'wait') { // steht mit Blaulicht und wartet, bis die Polizei abgesperrt hat
        amb.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        inc.ambT += dt;
        if (this.cordonReady(inc) || inc.ambT > AMB_WAIT_MAX) this.startTreatment(inc, amb);
      } else if (inc.ambState === 'treat') {
        amb.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        inc.ambT += dt;
        // Sanitäter holen die Trage, versorgen den Verletzten, heben ihn darauf und laden ihn ein
        const loaded = inc.crew?.update(dt) ?? true;
        if (loaded || inc.ambT > CREW_TIMEOUT) {
          this.dropMedics(inc);
          inc.ambState = 'done';
          this.anchor(amb, false);
          amb.leaving = true; amb.age = 0; this.leavers.push(amb); inc.amb = null;
        }
      }
    }
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    this.scanT -= dt;
    if (this.scanT <= 0) { // neue Wracks in der Nähe aufnehmen
      this.scanT = 1;
      for (const v of this.vehicles) {
        if (!v.wrecked || this.incidents.length >= 3 || this.hooks.skip(v) || this.incidents.some((n) => n.wreck === v)) continue;
        if (v.spec.kind === 'boat' || v.spec.kind === 'tank') continue;
        if (Math.hypot(v.x - px, v.z - pz) > 250 || !isCityChunk(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE))) continue;
        v.burn = BURN_UNTIL_EXTINGUISHED;
        const inc: Incident = { wreck: v, phase: 'burn', t: 0, age: 0, fire: null, tow: null, cop: null, amb: null, copState: 'drive', ambState: 'pending', ambT: 0 };
        // Verletzter liegt neben dem Wrack
        const h = createHuman({ shirt: 0x6a7a9a, pants: 0x3a3a44, skin: 0xe0b48c, scale: 1.1, top: 2, accent: 0xe8e8e8 });
        // liegt parallel neben dem Wagen (Füße zum Heck), damit die Sanitäter rundherum Platz haben
        const sd = v.spec.width / 2 + 2.0, ix = v.x + Math.cos(v.heading) * sd - Math.sin(v.heading) * 0.9, iz = v.z - Math.sin(v.heading) * sd - Math.cos(v.heading) * 0.9;
        h.group.position.set(ix, groundHeight(ix, iz), iz); h.group.rotation.y = v.heading + Math.PI + (Math.random() - 0.5) * 0.3; h.fall(1);
        this.scene.add(h.group);
        inc.injured = { h, x: ix, z: iz };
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
      this.tickScene(inc, dt, px, pz, world);
      if (inc.phase === 'burn') {
        w.burn = BURN_UNTIL_EXTINGUISHED;
        if (inc.t > DISPATCH_DELAY) {
          inc.fire = this.spawnResponder(VEHICLE_SPECS.firetruck, w, px, pz);
          inc.cop = this.spawnResponder(SCENE_CAR, w, px, pz);
          if (inc.cop) inc.cop.v.disposable = false; else inc.copState = 'scene';
          if (inc.fire) { inc.phase = 'fireArrive'; inc.t = 0; }
        }
      } else if (inc.phase === 'fireArrive') {
        w.burn = BURN_UNTIL_EXTINGUISHED;
        let r = inc.fire;
        if (!r) { inc.phase = 'burn'; inc.t = 0; continue; }
        if (inc.t > FIRE_RELOCATE_AFTER && !inc.fireMoved) { inc.fireMoved = true; r = inc.fire = this.relocate(r, VEHICLE_SPECS.firetruck, w, px, pz); }
        else if ((r.jams ?? 0) >= 3 && (inc.jamMoves ?? 0) < 3) { inc.jamMoves = (inc.jamMoves ?? 0) + 1; r = inc.fire = this.relocate(r, VEHICLE_SPECS.firetruck, w, px, pz, true); } // festgefahren: an freien Platz versetzen
        this.flashLights(r);
        const d = driveTo(r.v, r, w.x, w.z, 10, dt, world);
        if ((d < 12 && r.v.speed < 1.5) || inc.t > 100) { inc.phase = 'spray'; inc.t = 0; this.hooks.sound?.('spray', w.x, w.z); }
      } else if (inc.phase === 'spray') {
        const r = inc.fire;
        if (r) {
          this.flashLights(r);
          r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
          const sx = r.v.x + Math.sin(r.v.heading) * 2.5, sz = r.v.z + Math.cos(r.v.heading) * 2.5;
          for (let k = 0; k < 2; k++) this.hooks.spray(sx, 2.6, sz, w.x + (Math.random() - 0.5) * 1.5, 0.6, w.z + (Math.random() - 0.5) * 1.5);
        }
        w.burn = Math.max(0, BURN_UNTIL_EXTINGUISHED * (1 - inc.t / SPRAY_TIME));
        if (inc.t >= SPRAY_TIME || !r) {
          w.burn = 0;
          for (let k = 0; k < 4; k++) this.hooks.smoke(w.x, w.z);
          if (inc.fire) { inc.fire.leaving = true; this.leavers.push(inc.fire); }
          inc.phase = 'towWait'; inc.t = 0;
        }
      } else if (inc.phase === 'towWait') {
        // Der Abschleppwagen kommt erst, wenn Polizei, Rettungswagen und Feuerwehr fertig sind
        if (inc.t > TOW_DELAY && (this.sceneReady(inc) || inc.t > TOW_WAIT_MAX)) {
          inc.tow = this.spawnResponder(TOW_SPEC, w, px, pz);
          if (inc.tow) inc.tow.amber = addAmber(inc.tow.v);
          if (inc.tow) { inc.phase = 'towArrive'; inc.t = 0; }
        }
      } else if (inc.phase === 'towArrive') {
        const r = inc.tow;
        if (!r) { inc.phase = 'towWait'; inc.t = 0; continue; }
        if ((r.jams ?? 0) >= 3 && (inc.jamMoves ?? 0) < 3) { inc.jamMoves = (inc.jamMoves ?? 0) + 1; inc.tow = this.relocate(r, r.v.spec, w, px, pz, true); continue; } // festgefahren: versetzen
        this.flashLights(r);
        const d = driveTo(r.v, r, w.x, w.z, 6.6, dt, world);
        if ((d < 8.5 && r.v.speed < 1.5) || inc.t > 100) { inc.phase = 'hook'; inc.t = 0; this.anchor(r, true); inc.rig = new TowRig(this.scene, r.v, w, (x, z, rad) => !world?.pushOutCircle(x, z, rad)); }
      } else if (inc.phase === 'hook') {
        const r = inc.tow;
        if (!r || !inc.rig) { this.dropRig(inc); inc.phase = 'towWait'; inc.t = 0; continue; }
        // Abschleppwagen steht fest (beim Rangieren führt ihn die Animation, danach bleibt er genau dort stehen)
        this.flashLights(r);
        const t0 = inc.rig.t, done = inc.rig.hookUpdate(dt), t1 = inc.rig.t;
        const rg = inc.rig;
        if (t0 < rg.tAttach && t1 >= rg.tAttach) this.hooks.sound?.('hook', w.x, w.z);
        if (t0 < rg.tBack && t1 >= rg.tBack) this.hooks.sound?.('winch', w.x, w.z);
        if (done) {
          this.anchor(r, false);
          inc.phase = 'haul'; inc.t = 0;
          inc.dest = this.hooks.scrapyard ? this.hooks.scrapyard(w.x, w.z) : scrapGateNear(w.x, w.z);
          if (!inc.dest) inc.dest = { x: r.origin.x, z: r.origin.z };
        }
      } else if (inc.phase === 'haul') {
        const r = inc.tow;
        if (!r || !inc.rig) { this.dropRig(inc); this.finish(i, true); continue; }
        const dest = inc.dest ?? r.origin;
        const d = driveTo(r.v, r, dest.x, dest.z, 4, dt, world);
        this.flashLights(r);
        inc.rig.haulUpdate();
        if ((d < 12 && r.v.speed < 4) || inc.t > HAUL_TIMEOUT) { inc.phase = 'drop'; inc.t = 0; }
        else if (Math.hypot(r.v.x - px, r.v.z - pz) > 260) this.finish(i, false); // Spieler ist weit weg: Wrack gilt als entsorgt
      } else if (inc.phase === 'drop') {
        const r = inc.tow;
        if (!r || !inc.rig) { this.dropRig(inc); this.finish(i, true); continue; }
        r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.flashLights(r);
        if (inc.rig.dropUpdate(dt)) { // abgesetzt: Wrack kommt in die Presse, Wagen fährt weg
          this.hooks.sound?.('drop', w.x, w.z);
          for (let k = 0; k < 3; k++) this.hooks.smoke(w.x, w.z);
          this.dropRig(inc);
          this.remove(w);
          this.dropCordon(inc);
          this.wrapUp(inc);
          this.incidents.splice(i, 1);
        }
      }
    }
    for (let i = this.leavers.length - 1; i >= 0; i--) { // Einsatzwagen fahren zurück und verschwinden
      const r = this.leavers[i];
      r.age += dt;
      this.flashLights(r);
      const d = driveTo(r.v, r, r.origin.x, r.origin.z, 4, dt, world);
      if (d < 30 || r.age > 40 || Math.hypot(r.v.x - px, r.v.z - pz) > 220 || !this.vehicles.includes(r.v)) { this.remove(r.v); this.leavers.splice(i, 1); }
    }
  }
}
