import { randomJunction } from './missions';

/**
 * Einsatzfahrten im Dienstwagen (rein, ohne Three.js): Im Rettungswagen, Löschfahrzeug oder Streifenwagen startet J
 * eine Schicht. Rettungswagen: zum Verletzten, anhalten, einsteigen lassen, ins Krankenhaus. Feuerwehr: zum Brand,
 * daneben halten, bis gelöscht ist. Polizei: Fluchtwagen stellen (rammen oder zum Stehen bringen). Jeder Erfolg hebt
 * die Stufe der Schicht und damit die Belohnung; ein Fehlschlag setzt die Stufe zurück. Darstellung in `main.ts`.
 */
import { DUTY_NAMES, DUTY_XP, type DutyKind } from './dutyKinds';
export { DUTY_NAMES, DUTY_XP, type DutyKind };
export type DutyPhase = 'off' | 'wait' | 'goto' | 'work' | 'deliver';
export type DutyEvent =
  | { type: 'offer'; kind: DutyKind }
  | { type: 'arrived' }
  | { type: 'loaded' }
  /** Müllabfuhr: nächste Haltestelle (die Tonnen der vorigen sind geleert). */
  | { type: 'next' }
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
  /** Müllabfuhr: Dauer (s), die die Mannschaft an dieser Haltestelle wirklich braucht. */
  load?: number;
  /** Abschleppdienst: Steht der Wagen richtig zum Wrack? Ohne Angabe zählt nur der Abstand. */
  ready?: boolean;
}

export const DUTY_WAIT = 4;
/** Stillstand neben dem Ziel: Abstand und Höchsttempo; Einsteigen bzw. Löschen dauert so lange. */
export const ARRIVE_DIST = { ambulance: 9, fire: 15, police: 10, tow: 11, garbage: 9, bus: 8 } as const;
export const STOP_SPEED = 2;
/** Abschleppdienst: übliche Ladezeit; die Szene in `traffic/towDuty.ts` gibt den Fortschritt selbst vor (`DutyCtx.load` = Infinity). */
export const TOW_LOAD_TIME = 20;
/** Müllabfuhr: Haltestellen je Schicht-Einsatz und übliche Ladezeit je Haltestelle (die Mannschaft meldet die genaue über `DutyCtx.load`). */
export const GARBAGE_STOPS = 3, GARBAGE_LOAD_TIME = 10;
/** Buslinie: Haltestellen je Fahrt und Haltezeit (Fahrgäste ein- und aussteigen lassen). */
export const BUS_STOPS = 4, BUS_DWELL = 5;
export const LOAD_TIME = 3, EXTINGUISH_TIME = 6, ARREST_TIME = 3;
/** Fluchtwagen gilt als gestellt, wenn seine Lebenspunkte darunter fallen; entkommen ab dieser Entfernung. */
export const SUSPECT_BROKEN = 45, ESCAPE_DIST = 300;
/** Der Fluchtwagen startet höchstens so viele Blöcke weit weg, sonst wäre er sofort entkommen. */
const SUSPECT_BLOCKS = 2.5;
export const BASE_PAY = { ambulance: 150, fire: 130, police: 350, tow: 215, garbage: 370, bus: 345 } as const;
export const MAX_LEVEL = 10;

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Belohnung: Grundbetrag der Art, je Stufe 20 % mehr (bis Stufe 10), dazu Strecke beim Rettungswagen. */
export function dutyPay(kind: DutyKind, level: number, meters = 0): number {
  const l = Math.min(level, MAX_LEVEL);
  return Math.round((BASE_PAY[kind] + (kind === 'ambulance' || kind === 'tow' || kind === 'garbage' || kind === 'bus' ? meters * 0.3 : 0)) * (1 + 0.2 * (l - 1)));
}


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
  /** Müllabfuhr: noch anzufahrende Haltestellen (inklusive der aktuellen). */
  stopsLeft = 0;

  /** `hospital`: Ziel des Rettungswagens; `valid`: ob ein Einsatzort taugt (z. B. nur Stadtstraßen); `umweg`: wie viel länger der Weg ist als die Luftlinie. */
  constructor(private hospital: { x: number; z: number } | ((x: number, z: number) => { x: number; z: number }), private valid: (x: number, z: number) => boolean = () => true, private rand: () => number = Math.random, private scrapyard: (x: number, z: number) => { x: number; z: number } | null = () => null, private busStop: (x: number, z: number) => { x: number; z: number } | null = () => null, private umweg: (x: number, z: number) => number = () => 1) {}

  /** Ziel für Marker und Anzeige. */
  get label(): string {
    if (this.phase === 'goto') return this.kind === 'ambulance' ? 'Verletzten abholen' : this.kind === 'fire' ? 'Brand löschen' : this.kind === 'tow' ? 'Wrack aufladen' : this.kind === 'garbage' ? `Tonnen leeren (${GARBAGE_STOPS - this.stopsLeft + 1}/${GARBAGE_STOPS})` : this.kind === 'bus' ? `Haltestelle anfahren (${BUS_STOPS - this.stopsLeft + 1}/${BUS_STOPS})` : 'Fluchtwagen stellen';
    if (this.phase === 'work') return this.kind === 'ambulance' ? 'Verletzter steigt ein' : this.kind === 'fire' ? 'Löschen' : this.kind === 'tow' ? 'Wrack wird aufgeladen' : this.kind === 'garbage' ? 'Tonnen werden geleert' : this.kind === 'bus' ? 'Fahrgäste steigen ein und aus' : 'Festnahme';
    if (this.phase === 'deliver') return this.kind === 'tow' ? 'Zum Schrottplatz bringen' : this.kind === 'garbage' ? 'Zur Deponie fahren' : 'Ins Krankenhaus bringen';
    return '';
  }
  get busy() { return this.phase === 'goto' || this.phase === 'work' || this.phase === 'deliver'; }

  private pickPlace(x: number, z: number, min: number, max: number) {
    for (let i = 0; i < 20; i++) { const p = randomJunction(this.rand, x, z, min, max); if (this.valid(p.x, p.z)) return { x: p.x, z: p.z }; }
    return null;
  }

  private klinik() { return typeof this.hospital === 'function' ? this.hospital(this.target.x, this.target.z) : this.hospital; }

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
      const p = this.kind === 'bus' ? this.busStop(c.x, c.z) : this.pickPlace(c.x, c.z, 2, this.kind === 'police' ? SUSPECT_BLOCKS : 5);
      if (!p) { this.wait = 2; return null; }
      this.target = p; this.progress = 0;
      this.timeLeft = Math.round((dist(c, p) * this.umweg(p.x, p.z)) / 9 + (this.kind === 'police' ? 70 : this.kind === 'tow' ? 50 : 30)); // rückwärts ansetzen braucht Zeit
      this.phase = 'goto'; this.stopsLeft = this.kind === 'garbage' ? GARBAGE_STOPS : this.kind === 'bus' ? BUS_STOPS : 0;
      return { type: 'offer', kind: this.kind };
    }
    const loading = this.kind === 'tow' && this.phase === 'work'; // Beim Aufladen steht die Uhr
    if (!loading && (this.timeLeft -= dt) <= 0) return this.fail(this.kind === 'police' ? 'Der Fluchtwagen ist entkommen.' : 'Zu spät.');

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
      if (!near || c.ready === false) return null;
      this.phase = 'work'; this.progress = 0;
      return { type: 'arrived' };
    }
    if (this.phase === 'work') {
      if (!near) { this.progress = Math.max(0, this.progress - dt / 2); return null; } // weggefahren: Fortschritt schwindet
      this.progress += dt / (this.kind === 'ambulance' ? LOAD_TIME : this.kind === 'tow' ? c.load ?? TOW_LOAD_TIME : this.kind === 'garbage' ? c.load ?? GARBAGE_LOAD_TIME : this.kind === 'bus' ? BUS_DWELL : EXTINGUISH_TIME);
      if (this.progress < 1) return null;
      if (this.kind === 'fire') return this.finish();
      if (this.kind === 'bus') { // Linie: Haltestelle für Haltestelle, am Ende ist die Fahrt bezahlt (keine Abgabe)
        const p = --this.stopsLeft > 0 ? this.busStop(this.target.x, this.target.z) : null;
        if (!p) return this.finish();
        const leg = dist(this.target, p); this.haul += leg; this.target = p; this.phase = 'goto'; this.progress = 0; this.timeLeft += Math.round(leg / 9) + 25; // Strecke und Reserve je Etappe
        return { type: 'next' };
      }
      if (this.kind === 'garbage' && --this.stopsLeft > 0) { // nächste Haltestelle ein bis zwei Blöcke weiter
        const p = this.pickPlace(this.target.x, this.target.z, 1, 2.5);
        if (p) { const leg = dist(this.target, p); this.target = p; this.phase = 'goto'; this.progress = 0; this.timeLeft += Math.round(leg / 9) + 25; return { type: 'next' }; }
      }
      const drop = this.kind === 'tow' || this.kind === 'garbage' ? this.scrapyard(this.target.x, this.target.z) ?? this.klinik() : this.klinik();
      this.haul = dist(this.target, drop);
      this.target = { ...drop };
      this.timeLeft = Math.round((this.haul * this.umweg(drop.x, drop.z)) / 9 + 30);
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
