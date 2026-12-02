import { randomJunction } from './missions';

/**
 * Einsatzfahrten im Dienstwagen (rein, ohne Three.js): Im Rettungswagen, Löschfahrzeug oder Streifenwagen startet J
 * eine Schicht. Rettungswagen: zum Verletzten, anhalten, einsteigen lassen, ins Krankenhaus. Feuerwehr: zum Brand,
 * daneben halten, bis gelöscht ist. Polizei: Fluchtwagen stellen (rammen oder zum Stehen bringen). Jeder Erfolg hebt
 * die Stufe der Schicht und damit die Belohnung; ein Fehlschlag setzt die Stufe zurück. Darstellung in `main.ts`.
 */
export type DutyKind = 'ambulance' | 'fire' | 'police';
export type DutyPhase = 'off' | 'wait' | 'goto' | 'work' | 'deliver';
export type DutyEvent =
  | { type: 'offer'; kind: DutyKind }
  | { type: 'arrived' }
  | { type: 'loaded' }
  | { type: 'done'; pay: number; level: number }
  | { type: 'fail'; reason: string }
  | { type: 'cancel' };

/** Fluchtwagen aus Sicht des Moduls. */
export interface Suspect { x: number; z: number; hp: number; speed: number }

export interface DutyCtx {
  /** Art des Dienstwagens, in dem der Spieler sitzt und Dienst hat; null: kein Dienst (beendet die Schicht). */
  kind: DutyKind | null;
  x: number; z: number; speed: number;
  /** Fluchtwagen (nur Polizei), sobald `main.ts` ihn erzeugt hat. */
  suspect?: Suspect | null;
}

export const DUTY_WAIT = 4;
/** Stillstand neben dem Ziel: Abstand und Höchsttempo; Einsteigen bzw. Löschen dauert so lange. */
export const ARRIVE_DIST = { ambulance: 9, fire: 15, police: 10 } as const;
export const STOP_SPEED = 2;
export const LOAD_TIME = 3, EXTINGUISH_TIME = 6, ARREST_TIME = 3;
/** Fluchtwagen gilt als gestellt, wenn seine Lebenspunkte darunter fallen; entkommen ab dieser Entfernung. */
export const SUSPECT_BROKEN = 45, ESCAPE_DIST = 300;
export const BASE_PAY = { ambulance: 200, fire: 250, police: 350 } as const;
export const MAX_LEVEL = 10;
export const DUTY_XP = 30;

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Belohnung: Grundbetrag der Art, je Stufe 20 % mehr (bis Stufe 10), dazu Strecke beim Rettungswagen. */
export function dutyPay(kind: DutyKind, level: number, meters = 0): number {
  const l = Math.min(level, MAX_LEVEL);
  return Math.round((BASE_PAY[kind] + (kind === 'ambulance' ? meters * 0.3 : 0)) * (1 + 0.2 * (l - 1)));
}

export const DUTY_NAMES: Record<DutyKind, string> = { ambulance: 'Rettungsdienst', fire: 'Feuerwehr', police: 'Streife' };

export class DutyJob {
  phase: DutyPhase = 'off';
  kind: DutyKind | null = null;
  /** Stufe der laufenden Schicht (1 = erster Einsatz). */
  level = 1;
  done = 0;
  target = { x: 0, z: 0 };
  timeLeft = 0;
  /** Fortschritt beim Einsteigen, Löschen oder Festnehmen (0..1). */
  progress = 0;
  private wait = 0;
  private haul = 0;

  /** `hospital`: Ziel des Rettungswagens; `valid`: ob ein Einsatzort taugt (z. B. nur Stadtstraßen). */
  constructor(private hospital: { x: number; z: number }, private valid: (x: number, z: number) => boolean = () => true, private rand: () => number = Math.random) {}

  /** Ziel für Marker und Anzeige. */
  get label(): string {
    if (this.phase === 'goto') return this.kind === 'ambulance' ? 'Verletzten abholen' : this.kind === 'fire' ? 'Brand löschen' : 'Fluchtwagen stellen';
    if (this.phase === 'work') return this.kind === 'ambulance' ? 'Verletzter steigt ein' : this.kind === 'fire' ? 'Löschen' : 'Festnahme';
    if (this.phase === 'deliver') return 'Ins Krankenhaus bringen';
    return '';
  }
  get busy() { return this.phase === 'goto' || this.phase === 'work' || this.phase === 'deliver'; }

  private pickPlace(x: number, z: number, min: number, max: number) {
    for (let i = 0; i < 20; i++) { const p = randomJunction(this.rand, x, z, min, max); if (this.valid(p.x, p.z)) return { x: p.x, z: p.z }; }
    return null;
  }

  private fail(reason: string): DutyEvent {
    this.phase = 'wait'; this.wait = DUTY_WAIT; this.level = 1; this.progress = 0; this.timeLeft = 0;
    return { type: 'fail', reason };
  }

  update(dt: number, c: DutyCtx): DutyEvent | null {
    if (!c.kind || (this.kind && c.kind !== this.kind)) { // ausgestiegen, Dienst beendet oder anderer Wagen
      const was = this.busy;
      this.phase = 'off'; this.kind = null; this.level = 1; this.progress = 0;
      return was ? { type: 'cancel' } : null;
    }
    this.kind = c.kind;
    if (this.phase === 'off') { this.phase = 'wait'; this.wait = 2; return null; }
    if (this.phase === 'wait') {
      if ((this.wait -= dt) > 0) return null;
      const p = this.pickPlace(c.x, c.z, 2, 5);
      if (!p) { this.wait = 2; return null; }
      this.target = p; this.progress = 0;
      this.timeLeft = Math.round(dist(c, p) / 9 + (this.kind === 'police' ? 70 : 30));
      this.phase = 'goto';
      return { type: 'offer', kind: this.kind };
    }
    if ((this.timeLeft -= dt) <= 0) return this.fail(this.kind === 'police' ? 'Der Fluchtwagen ist entkommen.' : 'Zu spät.');

    if (this.kind === 'police') {
      const s = c.suspect;
      if (!s) return null;
      this.target = { x: s.x, z: s.z };
      const d = dist(c, s);
      if (d > ESCAPE_DIST) return this.fail('Der Fluchtwagen ist entkommen.');
      if (s.hp <= SUSPECT_BROKEN) return this.finish();
      if (d < ARRIVE_DIST.police && s.speed < STOP_SPEED) { this.phase = 'work'; this.progress += dt / ARREST_TIME; if (this.progress >= 1) return this.finish(); }
      else { this.phase = 'goto'; this.progress = Math.max(0, this.progress - dt / ARREST_TIME); }
      return null;
    }

    const near = dist(c, this.target) < (this.phase === 'deliver' ? 12 : ARRIVE_DIST[this.kind]) && c.speed < STOP_SPEED;
    if (this.phase === 'goto') {
      if (!near) return null;
      this.phase = 'work'; this.progress = 0;
      return { type: 'arrived' };
    }
    if (this.phase === 'work') {
      if (!near) { this.progress = Math.max(0, this.progress - dt / 2); return null; } // weggefahren: Fortschritt schwindet
      this.progress += dt / (this.kind === 'ambulance' ? LOAD_TIME : EXTINGUISH_TIME);
      if (this.progress < 1) return null;
      if (this.kind === 'fire') return this.finish();
      this.haul = dist(this.target, this.hospital);
      this.target = { ...this.hospital };
      this.timeLeft = Math.round(this.haul / 9 + 30);
      this.phase = 'deliver';
      return { type: 'loaded' };
    }
    if (this.phase === 'deliver' && near) return this.finish();
    return null;
  }

  private finish(): DutyEvent {
    const pay = dutyPay(this.kind!, this.level, this.haul);
    const level = this.level;
    this.done++; this.level = Math.min(this.level + 1, MAX_LEVEL); this.haul = 0; this.progress = 0;
    this.phase = 'wait'; this.wait = DUTY_WAIT;
    return { type: 'done', pay, level };
  }
}
