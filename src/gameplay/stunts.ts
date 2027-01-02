import { money } from '../ui/html';
/**
 * Wertung von Stunt-Sprüngen (rein, ohne Three.js): misst Flugzeit, Weite und Höhe eines Fahrzeugs zwischen Absprung
 * und Landung. Der erste Sprung über die Zielweite einer Rampe (`world/ramps.ts`) zählt als geschafft (Bit in `mask`,
 * gespeichert in der Statistik `ProgressData.stuntMask`) und bringt einen Bonus.
 */

/** Zustand des Fahrzeugs in einem Bild. */
export interface StuntSample {
  airborne: boolean;
  x: number; z: number; y: number;
  /** Rampe, von der abgesprungen wurde (nur im ersten Flugbild ausgewertet), sonst null. */
  rampId: number | null;
}

export interface StuntResult {
  rampId: number | null;
  /** Waagerechte Weite in Metern, Höhe über dem Absprung, Flugzeit in Sekunden. */
  dist: number; height: number; air: number;
  /** Erstmals über die Zielweite dieser Rampe gesprungen. */
  first: boolean;
  /** Ausgezahlter Betrag (ohne Bonus 0 bei zu kurzen Sprüngen). */
  reward: number;
}

/** Kürzere Flüge (Bodenwellen, Bordsteinkanten) zählen nicht. */
export const STUNT_MIN_AIR = 0.6;
/** Bonus für den ersten geschafften Sprung je Rampe. */
export const FIRST_BONUS = 250;
/** Erfahrungspunkte für einen geschafften Sprung. */
export const STUNT_XP = 40;

/** Geld für einen Sprung: Weite und Flugzeit zählen, kurze Hüpfer bringen nichts. */
export function stuntReward(dist: number, air: number): number {
  if (air < STUNT_MIN_AIR || dist < 8) return 0;
  return Math.round(dist * 3 + air * 30);
}

/** Anzahl geschaffter Rampen in einer Bitmaske. */
export function stuntCount(mask: number): number {
  let n = 0;
  for (let m = mask; m > 0; m = Math.floor(m / 2)) n += m % 2;
  return n;
}

const bit = (id: number) => 2 ** id;
export const hasStunt = (mask: number, id: number) => Math.floor(mask / bit(id)) % 2 === 1;

export class StuntTracker {
  private jump: { x0: number; z0: number; y0: number; maxY: number; t: number; rampId: number | null } | null = null;

  /** `mask`: geschaffte Rampen (Bit je Rampen-Nummer); `goalOf` liefert die Zielweite einer Rampe. */
  constructor(public mask = 0, private goalOf: (id: number) => number = () => 24) {}

  get inAir() { return this.jump !== null; }

  /** Ein Bild auswerten; liefert bei der Landung das Ergebnis, sonst null. */
  update(s: StuntSample, dt: number): StuntResult | null {
    if (s.airborne) {
      if (!this.jump) this.jump = { x0: s.x, z0: s.z, y0: s.y, maxY: s.y, t: 0, rampId: s.rampId };
      else { this.jump.t += dt; if (s.y > this.jump.maxY) this.jump.maxY = s.y; }
      return null;
    }
    const j = this.jump;
    if (!j) return null;
    this.jump = null;
    if (j.t < STUNT_MIN_AIR) return null;
    const dist = Math.hypot(s.x - j.x0, s.z - j.z0), height = j.maxY - j.y0;
    const first = j.rampId !== null && dist >= this.goalOf(j.rampId) && !hasStunt(this.mask, j.rampId);
    if (first) this.mask += bit(j.rampId!);
    return { rampId: j.rampId, dist, height, air: j.t, first, reward: stuntReward(dist, j.t) + (first ? FIRST_BONUS : 0) };
  }

  /** Sprung abbrechen (Fahrer steigt aus, Wagen wird zerstört, Teleport). */
  reset() { this.jump = null; }
}

/** Meldung nach der Landung, z. B. „STUNT-SPRUNG 34 m · 1,6 s Luft · +352 €“. */
export function stuntMessage(r: StuntResult, done: number, total: number): string {
  const f = (n: number) => n.toFixed(1).replace('.', ',');
  const head = r.first ? `EINZIGARTIGER SPRUNG ${done}/${total}` : 'STUNT-SPRUNG';
  return `${head} · ${Math.round(r.dist)} m · ${f(r.air)} s Luft${r.reward > 0 ? ` · +${money(r.reward)}` : ''}`;
}
