/**
 * Einsätze für die bewaffneten Militärflugzeuge (rein, ohne Three.js und DOM): „Konvoi stoppen“ auf der Autobahn
 * im Osten und der „Zielflug“ auf Scheiben in der Wüste.
 */
export type AirKind = 'convoy' | 'range';

export const CONVOY_TRUCKS = 3, CONVOY_REWARD = 8000;
/** Startpunkt, Ziel (Fahrt nach Westen), Tempo (m/s) und Abstand der Lastwagen. */
export const CONVOY_START = 4400, CONVOY_GOAL = 1500, CONVOY_SPEED = 11, CONVOY_GAP = 30;
export const RANGE_TARGETS = 8, RANGE_LIMIT = 240;

/** Stellen der Zielscheiben: Slalom in der Wüste nördlich der Basis. */
export const RANGE_SPOTS: readonly { x: number; z: number }[] = Array.from({ length: RANGE_TARGETS }, (_, i) => ({ x: 3500 + i * 150, z: -170 + (i % 2 ? 90 : -90) }));

export const rangeReward = (seconds: number) => (seconds <= 90 ? 2000 : seconds <= 150 ? 1200 : 500);

/** x-Position des i-ten Lastwagens (0 = Spitze) nach `t` Sekunden. */
export const convoyX = (i: number, t: number) => CONVOY_START + i * CONVOY_GAP - CONVOY_SPEED * t;

export interface AirRecord { /** Beste Zeit im Zielflug in Sekunden, 0 = noch keine. */ best: number; /** Gestoppte Konvois. */ convoys: number }

export function parseAirRecord(raw: unknown): AirRecord {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e6 ? v : 0);
  return { best: n(o.best), convoys: Math.floor(n(o.convoys)) };
}

export type AirResult = { won: true; reward: number; record: boolean } | { won: false; reason: string };

/** Ablauf eines Einsatzes: Zeit, offene Ziele, Sieg oder Niederlage. */
export class AirMission {
  time = 0;
  private out = 0;
  constructor(readonly kind: AirKind, private record: AirRecord) {}

  /**
   * Ein Zeitschritt. `open`: noch nicht zerstörte Ziele; `lead`: x der vordersten Lastwagen (nur Konvoi);
   * `armed`: der Spieler sitzt in einem bewaffneten Flugzeug. Liefert das Ergebnis, sobald es feststeht.
   */
  update(dt: number, open: number, lead: number, armed: boolean): AirResult | null {
    this.time += dt;
    if (open === 0) return this.win();
    this.out = armed ? 0 : this.out + dt;
    if (this.out > GROUNDED_GRACE) return { won: false, reason: 'Einsatz abgebrochen: kein Militärflugzeug mehr' };
    if (this.kind === 'convoy') return lead <= CONVOY_GOAL ? { won: false, reason: 'Der Konvoi ist entkommen' } : null;
    return this.time >= RANGE_LIMIT ? { won: false, reason: 'Zeit abgelaufen' } : null;
  }

  private win(): AirResult {
    if (this.kind === 'convoy') { this.record.convoys++; return { won: true, reward: CONVOY_REWARD, record: false }; }
    const record = !this.record.best || this.time < this.record.best;
    if (record) this.record.best = Math.round(this.time * 10) / 10;
    return { won: true, reward: rangeReward(this.time), record };
  }
}

/** Sekunden ohne Militärflugzeug, bis der Einsatz abbricht. */
export const GROUNDED_GRACE = 15;
