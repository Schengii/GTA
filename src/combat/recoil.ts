/** Rückstoß, der das Ziel verzieht: Jeder Schuss hebt den Blick, ein Teil sinkt danach von selbst zurück (rein, ohne Three.js). */
import type { WeaponId } from './weapons';

/** Hochschlag und größter Seitenversatz je Schuss (rad), zu Fuß im Stehen. */
export const KICK: Record<WeaponId, readonly [up: number, side: number]> = {
  pistol: [0.011, 0.004], revolver: [0.032, 0.008], smg: [0.0055, 0.004], shotgun: [0.042, 0.01], rifle: [0.008, 0.0035], sniper: [0.055, 0.008],
  autoshot: [0.026, 0.009], dmr: [0.02, 0.005], lmg: [0.0085, 0.006], rpg: [0.045, 0.01], grenade: [0, 0],
};
/** Anteil, der nach dem Schießen von selbst zurückgeht; so schnell schlägt der Blick aus bzw. sinkt er zurück (1/s); Pause davor (s). */
const RETURN = 0.6, RISE = 26, FALL = 7, HOLD = 0.12;
/** Treffsicherheit: Streuungsfaktor bei Dauerfeuer höchstens, je Schuss dazu, Abbau (1/s). */
export const BLOOM_MAX = 0.9;
const BLOOM_SHOT = 0.11, BLOOM_FALL = 2.2;

/** Faktor auf Rückstoß und Streuung je Haltung: geduckt ruhiger, aus der Hüfte unruhiger; das leichte MG liegt geduckt auf dem Zweibein. */
export function stance(id: WeaponId, crouched: boolean, aimed: boolean): number {
  return (crouched ? (id === 'lmg' ? 0.4 : 0.65) : 1) * (aimed ? 1 : 1.25);
}

export class Recoil {
  /** Noch auszuführender Ausschlag und der Teil, der zurückgeht. */
  private up = 0; private side = 0; private back = 0; private hold = 0;
  /** Aufgelaufene Unruhe durch Dauerfeuer (0..BLOOM_MAX). */
  bloom = 0;

  /** Schuss: `k` Faktor je Haltung, `r` Zufall in 0..1 für die Seite. */
  shot(id: WeaponId, k: number, r: number) {
    const [u, s] = KICK[id];
    this.up += u * k; this.side += (r * 2 - 1) * s * k;
    this.hold = HOLD;
    this.bloom = Math.min(BLOOM_MAX, this.bloom + BLOOM_SHOT);
  }

  /** Der Spieler zieht selbst nach unten (`d` > 0, rad): Dieser Teil muss nicht mehr zurückgehen. */
  counter(d: number) { if (d > 0) this.back = Math.max(0, this.back - d); }

  /** Blickänderung in diesem Bild: `up` positiv = höher, `side` positiv = nach rechts. */
  step(dt: number): { up: number; side: number } {
    const a = 1 - Math.exp(-dt * RISE);
    let up = this.up * a; const side = this.side * a;
    this.up -= up; this.side -= side; this.back += up * RETURN;
    this.hold = Math.max(0, this.hold - dt);
    if (this.hold === 0) {
      const d = this.back * (1 - Math.exp(-dt * FALL));
      this.back -= d; up -= d;
      this.bloom = Math.max(0, this.bloom - BLOOM_FALL * dt);
    }
    if (Math.abs(this.up) + Math.abs(this.side) + this.back < 1e-6) this.up = this.side = this.back = 0;
    return { up, side };
  }

  reset() { this.up = this.side = this.back = this.hold = this.bloom = 0; }
}
