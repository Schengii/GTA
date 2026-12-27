import { rideHome, stationRuns } from './stationRuns';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { EMS_LOTS, FIRE_LOTS } from '../world/city';
import { driveRoute, type RouteState } from './autodrive';
import { DIRS, ROAD_CENTER, laneOffset } from './trafficAI';
import { CELL } from '../world/city';
import { spawnOnRoad, type Responder } from './responder';
import { POLICE_SPEC } from '../npc/police';
import { isWild, onLand, wildSpawnSpot } from './wildAccess';
import { createHuman, type Human } from '../npc/human';
import { helmAuf } from '../npc/helm';

/** Notruf vom Handy: Polizei (110), Rettungswagen (112), Feuerwehr. */
export type DispatchKind = 'police' | 'ambulance' | 'fire';

export const DISPATCH_INFO: Record<DispatchKind, { name: string; fee: number; serveTime: number }> = {
  police: { name: 'Streife', fee: 0, serveTime: 4 },
  ambulance: { name: 'Rettungswagen', fee: 150, serveTime: 5 },
  fire: { name: 'Feuerwehr', fee: 0, serveTime: 4 },
};

type Phase = 'drive' | 'serve' | 'leave';
interface Call { /** Harte Obergrenze (FINAL_LIMIT) schon genutzt? */ final: boolean; kind: DispatchKind; r: Responder; phase: Phase; t: number; /** Sekunden, die der Spieler tatsächlich beim Wagen war */ served: number; warned: boolean; /** Sekunden ohne Fortschritt auf der Anfahrt */ stuck: number; /** wie oft schon näher an den Spieler gesetzt, und Fahrzeit seit dem letzten Mal */ relocations: number; sinceMove: number; /** Sekunden, die der Wagen dicht (NEAR_STOP_DIST) am Spieler steht */ nearStop: number; /** bisher kleinste Entfernung zum Spieler und Sekunden ohne Verbesserung um 8 m */ bestD: number; noGain: number; /** Besatzung (Sanitäter, Feuerwehrleute, Beamte), die zum Spieler geht, solange der Wagen wartet */ crew?: { h: Human; x: number; z: number }[] }

/**
 * Nächster Punkt auf einer Fahrspur zum Spieler (mit Fahrtrichtung): die Straße mit dem kleineren Abstand zur Spielerposition,
 * mindestens 11 m von der Kreuzungsmitte entfernt. Höchstens etwa 42 m vom Spieler weg.
 */
export function roadSpotNear(px: number, pz: number): { x: number; z: number; heading: number } {
  if (isWild(px, pz)) return wildSpawnSpot(px, pz, [14, 18], () => true) ?? { x: px + 14, z: pz, heading: -Math.PI / 2 };
  const rx = ROAD_CENTER + Math.round((px - ROAD_CENTER) / CELL) * CELL, rz = ROAD_CENTER + Math.round((pz - ROAD_CENTER) / CELL) * CELL;
  const awayFrom = (v: number, c: number) => (Math.abs(v - c) < 11 ? c + (v >= c ? 11 : -11) : v);
  if (Math.abs(px - rx) <= Math.abs(pz - rz)) { // Nord-Süd-Straße bei x = rx, Fahrtrichtung +z
    const d = DIRS[2], o = laneOffset(d);
    return { x: rx + o.x, z: awayFrom(pz, rz), heading: Math.atan2(d.dx, d.dz) };
  }
  const d = DIRS[0], o = laneOffset(d); // Ost-West-Straße bei z = rz, Fahrtrichtung +x
  return { x: awayFrom(px, rx), z: rz + o.z, heading: Math.atan2(d.dx, d.dz) };
}

const specOf = (kind: DispatchKind) => kind === 'ambulance' ? VEHICLE_SPECS.ambulance : kind === 'fire' ? VEHICLE_SPECS.firetruck : POLICE_SPEC;

/** Einsatzwagen kommen überall hin, wo trockener Boden ist (im Umland über die Landstraße, traffic/wildAccess.ts). */
export const dispatchableAt = (x: number, z: number) => onLand(x, z);
/** So lange wartet der Einsatzwagen auf den Spieler, bevor er wieder abfährt. */
export const SERVE_WAIT = 45;
/** Mindest-Lebenspunkte eines Einsatzwagens im Dienst (von 100). */
export const MIN_HP = 45;
/** Notbremse der Anfahrt: nach so vielen Sekunden Stillstand oder Fahrzeit (und mehr als RELOCATE_DIST Entfernung) wird der Wagen näher gesetzt, höchstens MAX_RELOCATIONS mal. */
export const STUCK_LIMIT = 10, DRIVE_LIMIT = 36, RELOCATE_DIST = 38, MAX_RELOCATIONS = 5;
/** Nach dem ersten Umsetzen gilt eine kürzere Frist: so bleibt die Anfahrt insgesamt unter einer Minute (Messung: e2e/einsatz.e2e.ts). */
export const DRIVE_LIMIT_RETRY = 12;
/** Harte Obergrenze: Ist der Wagen nach so vielen Sekunden noch nicht da (Umwege, Gleise, Sackgassen), springt er einmal auf die nächste Straße neben den Spieler. */
export const FINAL_LIMIT = 38;
/** Ab dieser Fahrzeit wird nicht mehr umgesetzt: Ein frischer Wagen hätte bis FINAL_LIMIT keine Chance mehr (sonst zwei Sprünge kurz hintereinander). */
export const RELOCATE_CUTOFF = FINAL_LIMIT - DRIVE_LIMIT_RETRY;
/** Nach dem Umsetzen gilt der Wagen spätestens nach so vielen Sekunden als angekommen (er kreist sonst manchmal um den Spieler). */
export const FINAL_GRACE = 8;
/** Steht der Wagen so dicht und kommt nicht näher (Spieler abseits der Straße), gilt er nach NEAR_STOP_TIME Sekunden als angekommen. */
/** Kommt der Wagen so lange nicht näher (Umweg im Kreis), wird er ebenfalls näher gesetzt. */
export const NO_GAIN_LIMIT = 20;
export const NEAR_STOP_DIST = 35, NEAR_STOP_TIME = 3;
/** Wagen näher als NEAR_STOP_DIST, der sich so lange nicht mehr annähert (Spieler abseits der Straße, Wagen kreist), gilt als angekommen. */
export const NEAR_NOGAIN = 4;
/** Längste Anfahrt in Sekunden, danach gilt der Wagen als angekommen. */
export const ARRIVE_TIMEOUT = 120;

export interface DispatchHooks {
  /** Einsatzfahrzeug ist angekommen (Meldung). */
  arrived: (kind: DispatchKind) => void;
  /** Ist der Spieler nah genug am Einsatzwagen, um versorgt zu werden? */
  near: (v: Vehicle) => boolean;
  /** Während der Behandlung jede Sekunde (dt) und am Ende (done = true): Wirkung des Einsatzes anwenden. Nur aufgerufen, solange der Spieler nah ist. */
  serve: (kind: DispatchKind, dt: number, done: boolean) => void;
  /** Hinweis an den Spieler (Wagen ausgefallen, Spieler zu weit weg). */
  notice: (kind: DispatchKind, text: string) => void;
}

/**
 * Einsatzfahrzeuge, die der Spieler per Handy ruft: Sie starten an der nächsten Wache (sonst auf der Straße), fahren mit
 * Blaulicht zum Spieler, versorgen ihn und fahren wieder weg. Je Art höchstens ein Einsatz gleichzeitig.
 */
export class DispatchService {
  readonly calls: Call[] = [];
  private flash = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private hooks: DispatchHooks) {}

  /** Fahrzeuge im Einsatz (Verkehr gibt Vorfahrt, Sirene). */
  get active(): Vehicle[] { return this.calls.map((c) => c.r.v); }
  busy(kind: DispatchKind) { return this.calls.some((c) => c.kind === kind); }

  /** Ruft ein Einsatzfahrzeug zum Spieler; liefert false, wenn kein Platz gefunden wird oder schon eines unterwegs ist. */
  call(kind: DispatchKind, px: number, pz: number): boolean {
    if (this.busy(kind) || !dispatchableAt(px, pz)) return false;
    const r = stationRuns.current?.depart(specOf(kind), px, pz) ?? spawnOnRoad(this.scene, this.vehicles, specOf(kind), px, pz, px, pz, kind === 'ambulance' ? EMS_LOTS : kind === 'fire' ? FIRE_LOTS : undefined);
    if (!r) return false;
    this.calls.push({ kind, r, phase: 'drive', t: 0, served: 0, warned: false, stuck: 0, relocations: 0, sinceMove: 0, nearStop: 0, bestD: Infinity, noGain: 0, final: false });
    return true;
  }

  /** Spieler übernimmt das Fahrzeug (gestohlen): Einsatz endet. */
  release(v: Vehicle): boolean {
    const i = this.calls.findIndex((c) => c.r.v === v);
    if (i < 0) return false;
    v.aiControlled = false; v.disposable = false;
    this.dropCrew(this.calls[i]); // Besatzung steigt nicht mehr ein, wenn der Spieler den Wagen klaut
    this.calls.splice(i, 1);
    return true;
  }

  /** Notbremse: Der Wagen hängt fest oder braucht zu lange; ein frischer Wagen steht 45 bis 65 m vom Spieler auf einer freien Straße. */
  private relocate(c: Call, px: number, pz: number) {
    c.relocations++; c.stuck = 0; c.sinceMove = 0; c.bestD = Infinity; c.noGain = 0;
    const r = spawnOnRoad(this.scene, this.vehicles, specOf(c.kind), px, pz, px, pz, undefined, c.relocations >= 2 ? [28, 40] : [45, 65]);
    if (!r) return;
    this.remove(c);
    c.r = r;
  }

  /** Letzte Notbremse (FINAL_LIMIT): derselbe Wagen springt auf die nächste Straße neben den Spieler und fährt von dort die letzten Meter. */
  private hardMove(c: Call, px: number, pz: number) {
    const s = roadSpotNear(px, pz), v = c.r.v;
    v.x = s.x; v.z = s.z; v.heading = s.heading; v.vx = 0; v.vz = 0; v.sync();
    const rs: RouteState = c.r; // Routenzustand verwerfen: neu rechnen, neu ausrichten
    rs.route = undefined; rs.routeTo = undefined; rs.aligned = false; rs.reverseT = 0; rs.stuckT = 0;
    c.stuck = 0; c.sinceMove = 0; c.noGain = 0; c.bestD = Infinity; c.final = true;
  }

  private dropCrew(c: Call) {
    for (const m of c.crew ?? []) this.scene.remove(m.h.group);
    c.crew = undefined;
  }

  /** Besatzung steigt hinten aus (zwei Figuren in Berufsfarben). */
  private spawnCrew(c: Call) {
    const v = c.r.v, sn = Math.sin(v.heading), cs = Math.cos(v.heading);
    const shirt = c.kind === 'ambulance' ? 0xe0401c : c.kind === 'fire' ? 0xe0b400 : 0x2a3f6a;
    c.crew = [-0.8, 0.8].map((k) => {
      const h = createHuman({ shirt, pants: 0x222833, skin: 0xe0b48c, scale: 1.1, ...(c.kind === 'police' ? { top: 2, accent: 0xc8ccd4, vest: 0x181c22 } : { top: 6, accent: 0xd8e2e2 }), ...v.spec.tracht });
      if (c.kind === 'fire' && v.spec.tracht) helmAuf(h);
      const x = v.x - sn * (v.spec.length / 2 + 0.8) + cs * k, z = v.z - cs * (v.spec.length / 2 + 0.8) - sn * k;
      h.group.position.set(x, v.group.position.y, z);
      this.scene.add(h.group);
      return { h, x, z };
    });
  }

  /** Besatzung geht zum Spieler und kniet sich daneben. */
  private updateCrew(c: Call, px: number, pz: number, dt: number) {
    for (const [i, m] of (c.crew ?? []).entries()) {
      const tx = px + (i ? 0.7 : -0.7), tz = pz + 0.6, dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
      if (d > 1.0 && d < 40) { m.x += (dx / d) * 2.6 * dt; m.z += (dz / d) * 2.6 * dt; m.h.group.rotation.y = Math.atan2(dx, dz); m.h.animate(2.6, dt); m.h.crouch(0); }
      else { m.h.animate(0, dt); m.h.group.rotation.y = Math.atan2(px - m.x, pz - m.z); m.h.crouch(c.phase === 'serve' && d < 40 ? 0.8 : 0); }
      m.h.group.position.x = m.x; m.h.group.position.z = m.z;
    }
  }

  private remove(c: Call) {
    this.dropCrew(c);
    this.scene.remove(c.r.v.group);
    const k = this.vehicles.indexOf(c.r.v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  private lights(v: Vehicle, off = false) {
    const b = v.beacon;
    if (!b) return;
    if (off) { b.red.color.setHex(0x400000); b.blue.color.setHex(0x000a40); return; }
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.calls.length - 1; i >= 0; i--) {
      const c = this.calls[i], v = c.r.v;
      c.t += dt;
      if (!this.vehicles.includes(v) || v.wrecked) { this.hooks.notice(c.kind, `${DISPATCH_INFO[c.kind].name} ist ausgefallen. Ruf noch einmal an.`); this.calls.splice(i, 1); continue; } // zerstört oder entfernt
      this.lights(v, c.r.quiet);
      if (v.hp < MIN_HP) v.hp = MIN_HP; // Einsatzwagen im Dienst sind robust: Rempeln in der Stadt zerstört den Einsatz nicht
      if (v.staged) continue; // rückt noch aus
      if (c.phase === 'drive') {
        if (v.speed < 0.5) c.stuck += dt;
        c.sinceMove += dt;
        const d = driveRoute(v, c.r, px, pz, 8, dt, world);
        if (d < c.bestD - 8) { c.bestD = d; c.noGain = 0; } else c.noGain += dt;
        if (c.relocations < MAX_RELOCATIONS && c.t <= RELOCATE_CUTOFF && d > RELOCATE_DIST && (c.stuck > STUCK_LIMIT || c.sinceMove > (c.relocations === 0 ? DRIVE_LIMIT : DRIVE_LIMIT_RETRY) || c.noGain > NO_GAIN_LIMIT)) this.relocate(c, px, pz);
        if (!c.final && c.t > FINAL_LIMIT) { if (d > 30) this.hardMove(c, px, pz); else c.final = true; } // nahe, aber kreisend: nach FINAL_GRACE gilt er als angekommen
        c.nearStop = d < NEAR_STOP_DIST && v.speed < 0.6 ? c.nearStop + dt : 0;
        if ((d < 11 && v.speed < 1.5) || c.nearStop >= NEAR_STOP_TIME || (d < NEAR_STOP_DIST && c.stuck > 4) || (d < NEAR_STOP_DIST && c.noGain > NEAR_NOGAIN) || (c.final && c.t > FINAL_LIMIT + FINAL_GRACE) || c.t > ARRIVE_TIMEOUT) { c.phase = 'serve'; c.t = 0; this.hooks.arrived(c.kind); this.spawnCrew(c); }
      } else if (c.phase === 'serve') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.updateCrew(c, px, pz, dt);
        if (this.hooks.near(v)) {
          c.served += dt;
          const done = c.served >= DISPATCH_INFO[c.kind].serveTime;
          this.hooks.serve(c.kind, dt, done);
          if (done) { c.phase = 'leave'; c.t = 0; this.dropCrew(c); }
        } else if (c.t > SERVE_WAIT) { this.hooks.notice(c.kind, `${DISPATCH_INFO[c.kind].name} fährt ab: Du warst nicht beim Wagen.`); c.phase = 'leave'; c.t = 0; this.dropCrew(c); }
        else if (!c.warned && c.t > 3) { c.warned = true; this.hooks.notice(c.kind, 'Komm zum Einsatzwagen!'); }
      } else {
        const d = driveRoute(v, c.r, c.r.origin.x, c.r.origin.z, 4, dt, world);
        const home = rideHome(c.r, d, c.t, px, pz, 260);
        if (home === 'taken') { this.dropCrew(c); this.calls.splice(i, 1); }
        else if (home === 'gone') { this.remove(c); this.calls.splice(i, 1); }
      }
    }
  }
}
