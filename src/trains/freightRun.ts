import { FREIGHT, FREIGHT_ROADS, FREIGHT_STOPS, freightState } from '../world/freight';
import { obstacleSpeed } from './obstacles';

/** Fahrt des Güterzugs (rein, testbar): pendelt zwischen Hafen und Kieswerk, hält vor Hindernissen und schließt die Übergänge. */
export type WagonKind = 'loco' | 'flat' | 'value' | 'hopper';
/** Wagen von West nach Ost. Der Wertwaggon ist das Ziel des Zugüberfalls. */
export const WAGONS: readonly { kind: WagonKind; len: number }[] = [{ kind: 'loco', len: 14 }, { kind: 'flat', len: 13.4 }, { kind: 'flat', len: 13.4 }, { kind: 'value', len: 12 }, { kind: 'hopper', len: 12 }, { kind: 'loco', len: 14 }];
const GAP = 0.9;
export const TRAIN_LEN = WAGONS.reduce((s, w) => s + w.len, 0) + GAP * (WAGONS.length - 1);
/** Lage der Wagenmitten zur Zugmitte. */
export const OFFSETS: readonly number[] = WAGONS.map((w, i) => -TRAIN_LEN / 2 + WAGONS.slice(0, i).reduce((s, q) => s + q.len + GAP, 0) + w.len / 2);
export const VALUE = WAGONS.findIndex((w) => w.kind === 'value');
export const FREIGHT_WIDTH = 2.9;
/** Höchsttempo auf der Strecke und im Hafen (m/s), Beschleunigung, Bremse, Haltezeit (s). */
export const FREIGHT_SPEED = 16, YARD_SPEED = 5, ACCEL = 0.55, BRAKE = 0.7, FREIGHT_DWELL = 50;

export class FreightRun {
  x: number = FREIGHT_STOPS[0].x;
  dir: 1 | -1 = 1;
  speed = 0;
  dwell = FREIGHT_DWELL;
  waited = 0;
  /** Festgehalten (Notbremse nach dem Aufbrechen), Restzeit (s). */
  held = 0;
  get target() { return FREIGHT_STOPS[this.dir > 0 ? 1 : 0]; }
  get atStop() { return this.dwell > 0; }
  /** Spitze des Zugs in Fahrtrichtung. */
  get front() { return this.x + (this.dir * TRAIN_LEN) / 2; }
  wagonX(i: number) { return this.x + OFFSETS[i]; }

  /** `room` = freie Strecke voraus (m). */
  update(dt: number, room = Infinity) {
    if (this.held > 0) { this.held -= dt; this.speed = Math.max(0, this.speed - 2.4 * dt); this.x += this.dir * this.speed * dt; this.publish(); return; }
    if (this.dwell > 0) {
      this.dwell -= dt;
      if (this.dwell <= 0) { this.dwell = 0; this.dir = this.x > (FREIGHT.x0 + FREIGHT.x1) / 2 ? -1 : 1; }
      this.publish(); return;
    }
    this.waited = this.speed < 0.3 && room < 30 ? this.waited + dt : 0;
    const left = Math.max(0, (this.target.x - this.x) * this.dir), rear = this.x - (this.dir * TRAIN_LEN) / 2;
    const yard = Math.min(this.x, rear, this.front) < FREIGHT.quay + 12 || this.front > 1590;
    let cap = Math.min(FREIGHT_SPEED, obstacleSpeed(room, this.waited), Math.sqrt(2 * BRAKE * 0.8 * left) + 0.12 * Math.min(1, left));
    if (yard) cap = Math.min(cap, YARD_SPEED + 3);
    // vor Hafen und Kieswerk rechtzeitig auf Rangiertempo
    const gate = this.dir < 0 ? this.front - (FREIGHT.quay + 12) : 1590 - this.front;
    if (gate > 0) cap = Math.min(cap, Math.sqrt((YARD_SPEED + 3) ** 2 + 2 * BRAKE * 0.8 * gate));
    this.speed = Math.max(0, this.speed + Math.max(-BRAKE * 1.6 * dt, Math.min(ACCEL * dt, cap - this.speed)));
    if (left <= Math.max(0.05, this.speed * dt)) { this.x = this.target.x; this.speed = 0; this.dwell = FREIGHT_DWELL; } else this.x += this.dir * this.speed * dt;
    this.publish();
  }

  /** Zustand für Verkehr und Kräne: geschlossene Übergänge und Lage der Wagen. */
  publish() {
    freightState.speed = this.speed;
    freightState.cars = WAGONS.map((w, i) => ({ x: this.wagonX(i), z: FREIGHT.z, hl: w.len / 2 }));
    freightState.closed.clear();
    const half = TRAIN_LEN / 2, going = !this.atStop || this.dwell < 7, dir = this.atStop && this.dwell < 7 ? (this.x > 1000 ? -1 : 1) : this.dir;
    for (const r of FREIGHT_ROADS) {
      const d = (r - this.x) * dir; // Lage der Straße vor der Zugmitte
      if (d > -(half + 7) && d < half + 7) freightState.closed.add(r); // Zug steht oder fährt darüber
      else if (going && d > 0 && d < half + 14 + Math.max(4, this.speed) * 8.5) freightState.closed.add(r);
    }
  }
}
