import { ROOM } from '../world/interiorLayout';

/**
 * Schießstand im Waffenladen (rein, ohne DOM testbar): 30 Sekunden lang leuchtet je eine der drei Zielscheiben an der
 * linken Wand auf; wer sie trifft, bekommt einen Punkt, danach leuchtet die nächste. Schüsse werden als Strahl in
 * Raumkoordinaten geprüft (keine echten Kugeln, also kein Lärm draußen und keine Fahndung).
 */

/** Lage der Scheiben in Raumkoordinaten (wie `addGunRoom` in world/interior.ts): Wand x, Mitte y, Mitten z. */
export const RANGE_X = -ROOM.hx + 0.07;
export const RANGE_Y = 2.0;
export const RANGE_Z = [-2.4, 0.4, 3.2] as const;
/** Trefferradius einer Scheibe (m); die Scheibe ist 1,3 m breit. */
export const TARGET_R = 0.6;
export const RANGE_TIME = 30;
export const RANGE_PRICE = 50;
/** So lange bleibt eine Scheibe beleuchtet, ehe die nächste drankommt (s). */
export const LIT_TIME = 1.8;
/** Auszahlung je Treffer ($), ab dem Rekord doppelt. */
export const PAY_PER_HIT = 12;

/** Welche Scheibe trifft ein Strahl (Ursprung o, Richtung d, Raumkoordinaten)? Index oder null. */
export function rayTarget(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number | null {
  if (dx >= -1e-6) return null; // die Scheiben hängen an der linken Wand (−x)
  const t = (RANGE_X - ox) / dx;
  if (t <= 0) return null;
  const y = oy + dy * t, z = oz + dz * t;
  for (let i = 0; i < RANGE_Z.length; i++) if (Math.hypot(y - RANGE_Y, z - RANGE_Z[i]) <= TARGET_R) return i;
  return null;
}

export interface RangeResult { hits: number; shots: number; record: boolean; pay: number }

export class ShootingRange {
  active = false;
  time = 0;
  lit = 0;
  hits = 0;
  shots = 0;
  private litT = 0;

  constructor(private rand: () => number = Math.random) {}

  start() {
    this.active = true; this.time = RANGE_TIME; this.hits = 0; this.shots = 0;
    this.lit = Math.floor(this.rand() * RANGE_Z.length); this.litT = LIT_TIME;
  }

  private next() {
    const step = 1 + Math.floor(this.rand() * (RANGE_Z.length - 1)); // immer eine andere Scheibe
    this.lit = (this.lit + step) % RANGE_Z.length;
    this.litT = LIT_TIME;
  }

  /** Läuft die Zeit ab, endet die Runde: dann `true`. */
  update(dt: number): boolean {
    if (!this.active) return false;
    this.time -= dt;
    if ((this.litT -= dt) <= 0) this.next();
    if (this.time <= 0) { this.active = false; this.time = 0; return true; }
    return false;
  }

  /** Ein Schuss (Strahl in Raumkoordinaten): 'hit' auf die leuchtende Scheibe, 'wrong' auf eine andere, sonst 'miss'. */
  shoot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): 'hit' | 'wrong' | 'miss' | null {
    if (!this.active) return null;
    this.shots++;
    const i = rayTarget(ox, oy, oz, dx, dy, dz);
    if (i === null) return 'miss';
    if (i !== this.lit) return 'wrong';
    this.hits++;
    this.next();
    return 'hit';
  }

  /** Abrechnung nach der Runde gegen den bisherigen Rekord. */
  result(best: number): RangeResult {
    const record = this.hits > best;
    return { hits: this.hits, shots: this.shots, record, pay: this.hits * PAY_PER_HIT * (record ? 2 : 1) };
  }

  stop() { this.active = false; }
}
