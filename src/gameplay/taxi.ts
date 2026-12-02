import { randomJunction } from './missions';

/** Taxi-Fahrten: Wer ein Taxi fährt, bekommt automatisch Fahrgäste (abholen, zum Ziel bringen). */
export type TaxiPhase = 'off' | 'wait' | 'pickup' | 'ride';
export type TaxiEvent =
  | { type: 'offer' }
  | { type: 'pickup' }
  | { type: 'done'; pay: number; tip: number }
  | { type: 'fail' }
  | { type: 'cancel' };

export interface TaxiCtx {
  /** Der Spieler sitzt in einem Taxi und darf Fahrten annehmen. */
  active: boolean;
  x: number; z: number;
  speed: number;
  /** Zustand des Wagens (0..100), für das Trinkgeld. */
  hp: number;
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class TaxiJob {
  phase: TaxiPhase = 'off';
  fares = 0;
  pickup = { x: 0, z: 0 };
  dest = { x: 0, z: 0 };
  timeLeft = 0;
  private wait = 0;
  private startHp = 100;
  private rideLen = 0;

  constructor(private rand: () => number = Math.random) {}

  /** Ziel für Marker/HUD, falls eine Fahrt läuft. */
  get target(): { x: number; z: number; radius: number; label: string } | null {
    if (this.phase === 'pickup') return { ...this.pickup, radius: 6, label: 'Fahrgast abholen' };
    if (this.phase === 'ride') return { ...this.dest, radius: 7, label: 'Fahrgast zum Ziel bringen' };
    return null;
  }

  /** Bricht eine laufende Fahrt ab (Spieler steigt aus). */
  private reset(): TaxiEvent | null {
    const was = this.phase === 'pickup' || this.phase === 'ride';
    this.phase = 'off';
    this.timeLeft = 0;
    return was ? { type: 'cancel' } : null;
  }

  fail(): TaxiEvent | null {
    if (this.phase !== 'ride') return null;
    this.phase = 'wait';
    this.wait = 5;
    this.timeLeft = 0;
    return { type: 'fail' };
  }

  update(dt: number, c: TaxiCtx): TaxiEvent | null {
    if (!c.active) return this.reset();
    if (this.phase === 'off') { this.phase = 'wait'; this.wait = 3; return null; }
    if (this.phase === 'wait') {
      this.wait -= dt;
      if (this.wait > 0) return null;
      const p = randomJunction(this.rand, c.x, c.z, 1.5, 3.5);
      this.pickup = { x: p.x, z: p.z };
      this.phase = 'pickup';
      return { type: 'offer' };
    }
    if (this.phase === 'pickup') {
      if (dist(this.pickup, c) < 6 && c.speed < 4) {
        const d = randomJunction(this.rand, this.pickup.x, this.pickup.z, 3, 7);
        this.dest = { x: d.x, z: d.z };
        this.rideLen = dist(this.pickup, this.dest);
        this.timeLeft = Math.round(this.rideLen / 9 + 25);
        this.startHp = c.hp;
        this.phase = 'ride';
        return { type: 'pickup' };
      }
      return null;
    }
    // ride
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) return this.fail();
    if (dist(this.dest, c) < 7 && c.speed < 4) {
      const pay = Math.round(40 + this.rideLen * 0.35 + this.timeLeft * 0.8);
      // Trinkgeld für sanfte Fahrt: wenig Schaden während der Fahrt
      const tip = c.hp >= this.startHp - 8 ? Math.round(pay * 0.25) : 0;
      this.fares++;
      this.phase = 'wait';
      this.wait = 4;
      this.timeLeft = 0;
      return { type: 'done', pay, tip };
    }
    return null;
  }
}
