import type * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { driveRoute, driveTo, type RouteState } from '../traffic/autodrive';
import { DIRS, laneOffset } from '../traffic/trafficAI';
import { bonnTown, inBonn } from '../bonn/region';

/**
 * Straßenrennen mit Gegnern: Zwei KI-Wagen starten neben dem Spieler und fahren die Checkpoints der Mission über das
 * Straßennetz ab (`driveRoute`). Platz = Zahl der Gegner, die weiter sind (erst Checkpoints, dann Restweg). Die Prämie
 * hängt am Platz. Ein zerstörter oder vom Spieler übernommener Gegner scheidet aus.
 */
export const RIVAL_SPECS: readonly VehicleSpec[] = [VEHICLE_SPECS.sport, VEHICLE_SPECS.sedan];
/** Anteil der Prämie je Platz (1., 2., 3.). */
export const PLACE_SHARE = [1, 0.55, 0.3] as const;
/** Countdown vor dem Start (s); so lange stehen die Gegner. */
export const RACE_COUNTDOWN = 3;
/** Radius, in dem ein Gegner einen Checkpoint erreicht (wie beim Spieler, etwas enger). */
const RIVAL_REACH = 8;
/** In Bonn folgt der Gegner einer Fahrspur und plant am Checkpoint neu: früher zählen, sonst bremst er dort. */
const BONN_REACH = 26, BONN_ZIEL = 14;
/** Gegner sind im Rennen robust wie Einsatzwagen: Rempler im Verkehr beenden das Rennen nicht (Beschuss und harte Treffer schon). */
export const RIVAL_MIN_HP = 60;
/** Festgefahren: weniger als `STUCK_MOVE` m in `STUCK_REPLAN` s → zurücksetzen und neu planen; nach `STUCK_JUMP` s außer Sicht
 * (Spieler weiter als `UNSEEN` m) zum Checkpoint versetzen. */
/** So weit fahren Gegner nach dem Ziel weiter (m). */
const EXIT_RUN = 70;
export const STUCK_MOVE = 5, STUCK_REPLAN = 4, STUCK_JUMP = 10, UNSEEN = 90;
/** Wüstenrennen: Tempo (m/s), mit dem Gegner durch Zwischen-Checkpoints fahren. */
export const OFFROAD_PASS = 22;

export interface Checkpoint { x: number; z: number }
export interface Rival {
  v: Vehicle; st: RouteState; cp: number; /** Zielplatz, sobald im Ziel. */ place: number | null; out: boolean;
  /** Befreiung: Bezugspunkt und Sekunden ohne nennenswerte Bewegung. */ ref: { x: number; z: number }; still: number;
  /** Nach dem Ziel: weiterfahren bis hierher (räumt die Zielkreuzung). */ exit?: { x: number; z: number };
}

/** Platz des Spielers: 1 + Gegner, die im Ziel sind oder mehr Checkpoints bzw. weniger Restweg haben. */
export function racePlace(player: { cp: number; dist: number }, rivals: readonly { cp: number; dist: number; done: boolean; out: boolean }[]): number {
  let ahead = 0;
  for (const r of rivals) {
    if (r.out) continue;
    if (r.done || r.cp > player.cp || (r.cp === player.cp && r.dist < player.dist)) ahead++;
  }
  return ahead + 1;
}

export const placeReward = (reward: number, place: number) => Math.round(reward * (PLACE_SHARE[place - 1] ?? PLACE_SHARE[PLACE_SHARE.length - 1]));

/** Startplätze: hinter dem Startpunkt auf der rechten Spur der Richtung zum ersten Checkpoint (12 m und 22 m zurück). */
export function gridSlots(start: Checkpoint, first: Checkpoint, free: (x: number, z: number) => boolean): { x: number; z: number; heading: number }[] {
  const order = [...DIRS].sort((a, b) => ((first.x - start.x) * b.dx + (first.z - start.z) * b.dz) - ((first.x - start.x) * a.dx + (first.z - start.z) * a.dz));
  for (const d of order) {
    const o = laneOffset(d);
    const slots = [12, 22].map((back) => ({ x: start.x - d.dx * back + o.x, z: start.z - d.dz * back + o.z, heading: Math.atan2(d.dx, d.dz) }));
    if (slots.every((s) => free(s.x, s.z))) return slots;
  }
  return [];
}

export class StreetRace {
  rivals: Rival[] = [];
  checkpoints: Checkpoint[] = [];
  countdown = 0;
  /** Wüstenrennen: Gegner fahren direkt durchs Gelände statt über das Straßennetz. */
  offroad = false;
  /** Nächster freier Zielplatz (Gegner und Spieler zählen in Reihenfolge der Zielankunft). */
  private nextPlace = 1;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  get active() { return this.checkpoints.length > 0; }

  start(start: Checkpoint, checkpoints: Checkpoint[], world: ChunkManager | null, offroad = false) {
    this.end();
    this.checkpoints = checkpoints;
    this.offroad = offroad;
    this.countdown = RACE_COUNTDOWN;
    this.nextPlace = 1;
    const free = (x: number, z: number) => (!world || !world.pushOutCircle(x, z, 1.4)) && !this.vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 5);
    const slots: { x: number; z: number; heading: number; y?: number }[] = inBonn(start.x, start.z) ? bonnTown.rennen?.plaetze(start, checkpoints[0], free) ?? [] : gridSlots(start, checkpoints[0], free);
    slots.forEach((s, k) => {
      const v = new Vehicle(RIVAL_SPECS[k % RIVAL_SPECS.length], s.x, s.z, s.heading);
      if (s.y !== undefined) v.group.position.y = s.y;
      v.aiControlled = true; v.disposable = false;
      v.recolor(k === 0 ? 0xe0261b : 0x1f4fd8);
      this.scene.add(v.group); this.vehicles.push(v);
      this.rivals.push({ v, st: { side: 0, stuckT: 0, reverseT: 0, aligned: true }, cp: 0, place: null, out: false, ref: { x: s.x, z: s.z }, still: 0 });
    });
  }

  /** Ein Schritt: Countdown, Gegner fahren, Checkpoints zählen. Liefert Gegner, die gerade ins Ziel kamen. */
  update(dt: number, world: ChunkManager | null, player?: { x: number; z: number }): Rival[] {
    if (!this.active) return [];
    const arrived: Rival[] = [];
    if (this.countdown > 0) { this.countdown -= dt; for (const r of this.rivals) r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); return arrived; }
    for (const r of this.rivals) {
      if (r.out || !this.vehicles.includes(r.v) || r.v.wrecked) { r.out = true; continue; }
      if (r.v.hp < RIVAL_MIN_HP) r.v.hp = RIVAL_MIN_HP;
      if (r.place !== null) { // im Ziel: ausrollen und ein Stück weiter abstellen
        if (r.exit) this.drive(r, r.exit.x, r.exit.z, 4, dt, world, false); else r.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        continue;
      }
      const cp = this.checkpoints[r.cp], last = r.cp === this.checkpoints.length - 1;
      let d = this.drive(r, cp.x, cp.z, last ? 3 : 0, dt, world, !last);
      if (Math.hypot(r.v.x - r.ref.x, r.v.z - r.ref.z) > STUCK_MOVE) { r.ref = { x: r.v.x, z: r.v.z }; r.still = 0; }
      else {
        const before = r.still;
        r.still += dt;
        if (before < STUCK_REPLAN && r.still >= STUCK_REPLAN) { r.st.route = undefined; r.st.reverseT = 1.2; } // zurücksetzen, neuen Weg suchen
        if (r.still >= STUCK_JUMP && (!player || Math.hypot(player.x - r.v.x, player.z - r.v.z) > UNSEEN)) { // außer Sicht: zum Checkpoint aufholen
          const next = this.checkpoints[r.cp + 1];
          r.v.x = cp.x; r.v.z = cp.z; r.v.vx = 0; r.v.vz = 0;
          if (next) r.v.heading = Math.atan2(next.x - cp.x, next.z - cp.z);
          r.v.sync(); r.st.route = undefined; r.still = 0; r.ref = { x: cp.x, z: cp.z }; d = 0;
        }
      }
      if (d < (inBonn(cp.x, cp.z) ? (last ? BONN_ZIEL : BONN_REACH) : RIVAL_REACH)) {
        r.cp++;
        if (r.cp >= this.checkpoints.length) {
          r.place = this.nextPlace++; arrived.push(r);
          r.exit = { x: r.v.x + Math.sin(r.v.heading) * EXIT_RUN, z: r.v.z + Math.cos(r.v.heading) * EXIT_RUN };
          r.st.route = undefined;
        }
      }
    }
    return arrived;
  }

  /** Ein Fahrschritt zum Punkt: im Gelände direkt (Zwischenpunkte ohne Anhalten), sonst über das Straßennetz. */
  private drive(r: Rival, x: number, z: number, stop: number, dt: number, world: ChunkManager | null, pass: boolean) {
    if (!this.offroad && bonnTown.rennen && inBonn(x, z)) { const d = bonnTown.rennen.fahre(r.v, r.st, x, z, stop, dt, world); if (d !== null) return d; }
    return this.offroad ? driveTo(r.v, r.st, x, z, stop, dt, world, pass ? OFFROAD_PASS : undefined) : driveRoute(r.v, r.st, x, z, stop, dt, world, undefined, this.vehicles);
  }

  /** Platz des Spielers bei `cp` erreichten Checkpoints und `dist` Metern bis zum nächsten. */
  place(cp: number, dist: number) {
    return racePlace({ cp, dist }, this.rivals.map((r) => ({ cp: r.cp, dist: r.cp < this.checkpoints.length ? Math.hypot(this.checkpoints[r.cp].x - r.v.x, this.checkpoints[r.cp].z - r.v.z) : 0, done: r.place !== null, out: r.out })));
  }

  /** Spieler im Ziel: sein Zielplatz. */
  finish() { return this.nextPlace++; }

  /** Spieler übernimmt einen Gegnerwagen: der scheidet aus. */
  release(v: Vehicle) {
    const r = this.rivals.find((x) => x.v === v);
    if (!r) return false;
    r.out = true; v.aiControlled = false;
    return true;
  }

  /** Rennen vorbei: Gegner werden normale, wegräumbare Fahrzeuge. */
  end() {
    for (const r of this.rivals) { r.v.aiControlled = false; r.v.disposable = true; }
    this.rivals = [];
    this.checkpoints = [];
    this.countdown = 0;
    this.offroad = false;
  }
}
