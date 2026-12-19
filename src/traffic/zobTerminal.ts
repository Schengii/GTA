import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import { ZOB_BAYS } from '../world/busStation';
import { nominalState, type BusLine } from './busLines';
import { pathIn, pathOut, type Pt } from './zobPaths';

/**
 * Busbahnhof in Betrieb: Linienbusse, deren Kurs an der Nordseite des Busbahnhofs beginnt und endet (`BusLine.terminal`), fahren
 * dort sichtbar in eine Bucht (Steig), stehen mit offenen Türen (Fahrgäste steigen aus und ein, `BusPassengers`), fahren nach
 * Fahrplan wieder aus und laufen weiter auf ihrem Kurs. Solange ein Bus hier geführt wird, ist er `staged` (Fahr-KI und
 * Kollision lassen ihn in Ruhe). Ein Bus, der nach Fahrplan gerade am Busbahnhof steht, erscheint direkt in seiner Bucht.
 */

export type ZobPhase = 'in' | 'stand' | 'out';
/** Ein Bus am Busbahnhof; hat dieselben Felder wie ein fahrender Linienbus (`LineRunner`), damit Tafeln und Fahrgäste ihn mitzählen. */
export interface ZobRun {
  run: { key: string; b: number };
  vehicle: Vehicle;
  /** > 0, solange der Bus am Steig steht (Fahrgäste steigen ein und aus). */
  dwell: number;
  phase: ZobPhase;
  bay: number;
  pts: Pt[]; rev: number; speed: number;
  /** Sekunden am Steig. */
  standT: number;
}

export interface ZobEnv {
  line: (key: string) => BusLine | undefined;
  time: () => number;
  /** Bus hat den Busbahnhof verlassen und fährt auf seinem Kurs weiter. */
  resume: (r: ZobRun, line: BusLine) => void;
  /** Bus entfernen (Spieler weit weg). */
  drop: (v: Vehicle) => void;
}

/** Mindestens so lange (s) steht ein Bus am Steig, höchstens so lange, auch wenn der Fahrplan ihn noch halten will. */
export const MIN_STAND = 14, MAX_STAND = 90;
const FWD = 5, BACK = 2.6, ACCEL = 4;
/** Reihenfolge, in der Buchten vergeben werden (mittlere zuerst: kürzester Weg vom Tor). */
const BAY_ORDER = [1, 2, 3, 0];

export class ZobTerminal {
  readonly runs: ZobRun[] = [];
  constructor(private env: ZobEnv) {}

  freeBay(): number {
    return BAY_ORDER.find((k) => !this.runs.some((r) => r.bay === k)) ?? -1;
  }
  /** Fährt gerade ein Bus durch den Busbahnhof (Ein- oder Ausfahrt)? Es fährt immer nur einer, damit sich keine zwei im Tor begegnen. */
  private moving() { return this.runs.some((r) => r.phase !== 'stand'); }

  /** Bus (Fahrzeug `v` auf dem Kurs `line`, Nummer b) fährt in den Busbahnhof; false, wenn kein Platz frei ist. */
  take(v: Vehicle, run: { key: string; b: number }): boolean {
    const bay = this.freeBay();
    if (bay < 0 || this.moving()) return false;
    const p = pathIn(bay, v.x);
    v.staged = true; v.anchored = true;
    this.runs.push({ run, vehicle: v, dwell: 0, phase: 'in', bay, pts: p.pts, rev: p.rev, speed: Math.max(0, v.speed), standT: 0 });
    return true;
  }

  /** Bus steht nach Fahrplan schon am Steig: direkt in der Bucht einsetzen. */
  place(v: Vehicle, run: { key: string; b: number }): boolean {
    const bay = this.freeBay();
    if (bay < 0) return false;
    const b = ZOB_BAYS[bay];
    v.x = b.x; v.z = b.z; v.heading = b.heading; v.vx = 0; v.vz = 0;
    v.staged = true; v.anchored = true;
    v.group.position.y = groundHeight(v.x, v.z, v.group.position.y); v.sync();
    this.runs.push({ run, vehicle: v, dwell: 1, phase: 'stand', bay, pts: [], rev: 0, speed: 0, standT: MIN_STAND });
    return true;
  }

  private drive(r: ZobRun, dt: number): boolean {
    const v = r.vehicle, p = r.pts[0];
    if (!p) return true;
    const reversing = r.rev > 0 && r.pts.length <= r.rev, top = reversing ? BACK : FWD;
    r.speed = Math.min(top, r.speed + ACCEL * dt);
    if (r.speed > top) r.speed = top;
    const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), s = Math.min(d, r.speed * dt);
    if (d > 0.02) {
      v.x += (dx / d) * s; v.z += (dz / d) * s;
      const want = Math.atan2(dx, dz) + (reversing ? Math.PI : 0);
      v.heading += Math.atan2(Math.sin(want - v.heading), Math.cos(want - v.heading)) * Math.min(1, dt * 4);
      v.vx = (dx / d) * r.speed; v.vz = (dz / d) * r.speed;
    }
    if (d - s < 0.15) r.pts.shift();
    v.group.position.y = groundHeight(v.x, v.z, v.group.position.y);
    v.sync();
    return r.pts.length === 0;
  }

  update(dt: number, px: number, pz: number) {
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i], v = r.vehicle, line = this.env.line(r.run.key);
      if (v.wrecked || !line || Math.hypot(v.x - px, v.z - pz) > 270) { v.staged = false; v.anchored = false; this.runs.splice(i, 1); this.env.drop(v); continue; }
      if (r.phase === 'in') {
        if (this.drive(r, dt)) { r.phase = 'stand'; r.dwell = 1; r.standT = 0; v.vx = 0; v.vz = 0; v.heading = ZOB_BAYS[r.bay].heading; v.sync(); }
      } else if (r.phase === 'stand') {
        r.standT += dt;
        v.setBusDoors(true, dt);
        const st = nominalState(line, r.run.b, this.env.time()), s0 = line.stops[line.terminal ?? 0].s;
        const scheduled = st.atStop && Math.abs(st.s - s0) < 1; // der Fahrplan hält den Bus noch hier
        if (r.standT >= MAX_STAND || (r.standT >= MIN_STAND && !scheduled && !this.runs.some((o) => o !== r && o.phase !== 'stand'))) {
          const p = pathOut(r.bay);
          r.phase = 'out'; r.dwell = 0; r.pts = p.pts; r.rev = 0; r.speed = 0;
        }
      } else {
        v.setBusDoors(false, dt);
        if (this.drive(r, dt)) { this.runs.splice(i, 1); v.staged = false; v.anchored = false; this.env.resume(r, line); }
      }
    }
  }
}
