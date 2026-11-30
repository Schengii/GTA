import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { DIRS, ROAD_CENTER, intersectionCenter, laneOffset } from './trafficAI';
import { CELL, BLOCK, FIRE_LOTS } from '../world/city';
import { driveRoute as driveTo } from './autodrive';

/** Abschleppwagen: gelber Pickup. */
export const TOW_SPEC: VehicleSpec = { ...VEHICLE_SPECS.pickup, name: 'Abschleppwagen', color: 0xf2c200, fixedColor: true };

/** Wie lange ein Wrack ohne Feuerwehr brennt, bevor die Feuerwehr eintrifft (wird beim Löschen auf 0 gesetzt). */
export const BURN_UNTIL_EXTINGUISHED = 600;
/** Sekunden bis zum Alarm, Löschdauer, Sekunden bis zum Abschleppwagen, Anhängen. */
export const DISPATCH_DELAY = 3, SPRAY_TIME = 6, TOW_DELAY = 2.5, HOOK_TIME = 3;
/** Abstand des Wracks hinter dem Abschleppwagen (Mitte zu Mitte). */
export const TOW_HITCH = 5.6;

export interface Responder { v: Vehicle; origin: { x: number; z: number }; side: number; stuckT: number; reverseT: number; leaving: boolean; age: number }

type Phase = 'burn' | 'fireArrive' | 'spray' | 'towWait' | 'towArrive' | 'hook' | 'haul';
interface Incident { wreck: Vehicle; phase: Phase; t: number; fire: Responder | null; tow: Responder | null }

export interface RescueHooks {
  /** Fahrzeuge, die nie abgeschleppt werden (Spielerwagen, Story, Fahrzeug des Spielers). */
  skip: (v: Vehicle) => boolean;
  /** Wasserstrahl von (x,y,z) zum Ziel. */
  spray: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => void;
  /** Rauchfahne (nach dem Löschen). */
  smoke: (x: number, z: number) => void;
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

export function spawnOnRoad(scene: THREE.Scene, vehicles: Vehicle[], spec: VehicleSpec, ax: number, az: number, px: number, pz: number, stations?: StationLot[]): Responder | null {
  const st = nearestStation(stations, ax, az, 170); // weiter entfernte Wachen brauchen länger als ein Start 70 bis 100 m vom Einsatzort
  if (st) { const r = spawnAtStation(scene, vehicles, spec, st, px, pz); if (r) return r; }
  for (let tries = 0; tries < 12; tries++) {
    const ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 30;
    const gx = ax + Math.cos(ang) * dist, gz = az + Math.sin(ang) * dist;
    if (!isCityChunk(Math.floor(gx / CHUNK_SIZE), Math.floor(gz / CHUNK_SIZE))) continue;
    const c = intersectionCenter(Math.round((gx - ROAD_CENTER) / CELL), Math.round((gz - ROAD_CENTER) / CELL));
    const d = DIRS[Math.floor(Math.random() * 4)], o = laneOffset(d);
    const x = c.x - d.dx * 40 + o.x, z = c.z - d.dz * 40 + o.z;
    if (Math.hypot(x - px, z - pz) < 60 || vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 12)) continue;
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
 * Feuerwehr und Abschleppdienst: Ein zerstörtes Auto in der Stadt brennt, bis die Feuerwehr eintrifft und es löscht.
 * Danach kommt ein Abschleppwagen, hängt das Wrack an und fährt es weg.
 */
export class RescueService {
  readonly incidents: Incident[] = [];
  /** Feuerwehrwagen und Abschleppwagen im Einsatz (für den Ton). */
  get fireActive(): Vehicle[] { return this.incidents.filter((i) => i.fire && !i.fire.leaving).map((i) => i.fire!.v); }
  private scanT = 0;
  private flash = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private hooks: RescueHooks) {}

  get active() { return this.incidents.length; }

  /** Löschfahrzeuge mit Blaulicht auf der Anfahrt (Verkehr gibt Vorfahrt). */
  get activeVehicles(): Vehicle[] { return this.incidents.filter((i) => i.fire && i.phase === 'fireArrive').map((i) => i.fire!.v); }

  /** Spieler übernimmt ein Einsatzfahrzeug: wird nicht mehr gesteuert. */
  release(v: Vehicle): boolean {
    let found = false;
    const li = this.leavers.findIndex((r) => r.v === v);
    if (li >= 0) { this.leavers.splice(li, 1); v.aiControlled = false; v.disposable = false; found = true; }
    for (const inc of this.incidents) {
      for (const k of ['fire', 'tow'] as const) {
        const r = inc[k];
        if (r && r.v === v) { v.aiControlled = false; v.disposable = false; inc[k] = null; found = true; if (k === 'tow' && inc.phase === 'haul') inc.phase = 'burn'; }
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
    return spawnOnRoad(this.scene, this.vehicles, spec, wreck.x, wreck.z, px, pz, spec === TOW_SPEC ? undefined : FIRE_LOTS);
  }

  private flashLights(r: Responder | null) {
    const b = r?.v.beacon;
    if (!b || !r) return;
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  /** Einsatz beenden: Einsatzfahrzeuge entfernen, Wrack bleibt, wenn `keepWreck`. */
  private finish(i: number, keepWreck: boolean) {
    const inc = this.incidents[i];
    if (inc.fire && !inc.fire.leaving) this.remove(inc.fire.v);
    if (inc.tow) this.remove(inc.tow.v);
    if (!keepWreck) this.remove(inc.wreck);
    this.incidents.splice(i, 1);
  }

  private leavers: Responder[] = [];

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
        this.incidents.push({ wreck: v, phase: 'burn', t: 0, fire: null, tow: null });
      }
    }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const inc = this.incidents[i], w = inc.wreck;
      if (!this.vehicles.includes(w)) { this.finish(i, true); continue; } // anderweitig entfernt
      if (Math.hypot(w.x - px, w.z - pz) > 420) { if (inc.phase !== 'haul') w.burn = 0; this.finish(i, true); continue; }
      inc.t += dt;
      if (inc.phase === 'burn') {
        w.burn = BURN_UNTIL_EXTINGUISHED;
        if (inc.t > DISPATCH_DELAY) {
          inc.fire = this.spawnResponder(VEHICLE_SPECS.firetruck, w, px, pz);
          if (inc.fire) { inc.phase = 'fireArrive'; inc.t = 0; }
        }
      } else if (inc.phase === 'fireArrive') {
        w.burn = BURN_UNTIL_EXTINGUISHED;
        const r = inc.fire;
        if (!r) { inc.phase = 'burn'; inc.t = 0; continue; }
        this.flashLights(r);
        const d = driveTo(r.v, r, w.x, w.z, 10, dt, world);
        if ((d < 12 && r.v.speed < 1.5) || inc.t > 100) { inc.phase = 'spray'; inc.t = 0; }
      } else if (inc.phase === 'spray') {
        const r = inc.fire;
        if (r) {
          this.flashLights(r);
          r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
          const sx = r.v.x + Math.sin(r.v.heading) * 2.5, sz = r.v.z + Math.cos(r.v.heading) * 2.5;
          for (let k = 0; k < 2; k++) this.hooks.spray(sx, 2.6, sz, w.x + (Math.random() - 0.5) * 1.5, 0.6, w.z + (Math.random() - 0.5) * 1.5);
        }
        w.burn = Math.max(0, BURN_UNTIL_EXTINGUISHED * (1 - inc.t / SPRAY_TIME)) ;
        if (inc.t >= SPRAY_TIME || !r) {
          w.burn = 0;
          for (let k = 0; k < 4; k++) this.hooks.smoke(w.x, w.z);
          if (inc.fire) { inc.fire.leaving = true; this.leavers.push(inc.fire); }
          inc.phase = 'towWait'; inc.t = 0;
        }
      } else if (inc.phase === 'towWait') {
        if (inc.t > TOW_DELAY) {
          inc.tow = this.spawnResponder(TOW_SPEC, w, px, pz);
          if (inc.tow) { inc.phase = 'towArrive'; inc.t = 0; }
        }
      } else if (inc.phase === 'towArrive') {
        const r = inc.tow;
        if (!r) { inc.phase = 'towWait'; inc.t = 0; continue; }
        const d = driveTo(r.v, r, w.x, w.z, 6.6, dt, world);
        if ((d < 8.5 && r.v.speed < 1.5) || inc.t > 100) { inc.phase = 'hook'; inc.t = 0; }
      } else if (inc.phase === 'hook') {
        const r = inc.tow;
        if (!r) { inc.phase = 'towWait'; inc.t = 0; continue; }
        r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        if (inc.t >= HOOK_TIME) { inc.phase = 'haul'; inc.t = 0; }
      } else if (inc.phase === 'haul') {
        const r = inc.tow;
        if (!r) { this.finish(i, true); continue; }
        const d = driveTo(r.v, r, r.origin.x, r.origin.z, 4, dt, world);
        const t = r.v;
        w.vx = 0; w.vz = 0;
        w.heading = t.heading;
        w.x = t.x - Math.sin(t.heading) * TOW_HITCH; w.z = t.z - Math.cos(t.heading) * TOW_HITCH;
        w.group.position.x = w.x; w.group.position.z = w.z; w.group.position.y = t.group.position.y + 0.35;
        w.group.rotation.y = w.heading;
        if (d < 30 || inc.t > 60 || Math.hypot(t.x - px, t.z - pz) > 220) this.finish(i, false);
      }
    }
    for (let i = this.leavers.length - 1; i >= 0; i--) { // Feuerwehr fährt zurück und verschwindet
      const r = this.leavers[i];
      r.age += dt;
      this.flashLights(r);
      const d = driveTo(r.v, r, r.origin.x, r.origin.z, 4, dt, world);
      if (d < 30 || r.age > 40 || Math.hypot(r.v.x - px, r.v.z - pz) > 220 || !this.vehicles.includes(r.v)) { this.remove(r.v); this.leavers.splice(i, 1); }
    }
  }
}
