import { money } from '../ui/html';
/**
 * Überfälle als Abläufe statt Einzeltastendruck (rein, ohne DOM, per Env verdrahtet):
 *  - Laden: Verkäufer hebt die Hände, öffnet die Kasse (Fortschritt), drückt evtl. den stillen Alarm, duckt sich danach.
 *  - Transporter: Besatzung steigt mit erhobenen Händen aus, Heck wird aufgebrochen (Fortschritt), Beute fällt heraus.
 */

export interface HoldupClerk { handsUp(k: number): void; crouch(k: number): void; animate(speed: number, dt: number): void }

export const SHOP_THREAT_TIME = 1.0, SHOP_TILL_TIME = 2.6, SHOP_CROUCH_TIME = 0.8;
/** Anteil der Kassenzeit, nach dem der Verkäufer den Alarm drückt. */
export const ALARM_AT = 0.4;
export const ALARM_CHANCE = 0.35;

export type ShopPhase = 'idle' | 'threat' | 'till' | 'paid';

export interface ShopHoldupEnv {
  clerk(): HoldupClerk | undefined;
  rnd(): number;
  banner(text: string): void;
  /** Hitze durch den Überfall selbst (Kamera, Zeugen). */
  crime(points: number): void;
  /** Stiller Alarm: Streife rückt aus; bei der Bank zusätzlich Türsperre und Wachmann. */
  alarm(bank: boolean): void;
  /** Beute auszahlen (Geld, XP, Statistik, Sperrfrist). */
  pay(): number;
}

export function createShopHoldup(env: ShopHoldupEnv) {
  let phase: ShopPhase = 'idle', t = 0, bank = false, alarmed = false;
  const api = {
    get phase() { return phase; },
    get active() { return phase === 'threat' || phase === 'till'; },
    get alarmed() { return alarmed; },
    /** Fortschritt der Kasse 0..1 (für die Anzeige). */
    get progress() { return phase === 'till' ? Math.min(1, t / SHOP_TILL_TIME) : phase === 'paid' ? 1 : 0; },
    start(isBank: boolean) {
      if (phase !== 'idle') return;
      phase = 'threat'; t = 0; bank = isBank; alarmed = false;
      env.crime(isBank ? 6 : 4);
      env.banner('HÄNDE HOCH!');
    },
    cancel(msg?: string) {
      if (phase === 'idle') return;
      const c = env.clerk();
      if (phase === 'threat' || phase === 'till') { c?.handsUp(0); c?.crouch(0.6); c?.animate(0, 0); }
      phase = 'idle'; t = 0;
      if (msg) env.banner(msg);
    },
    /** `near`: Spieler steht noch beim Verkäufer. */
    update(dt: number, near: boolean) {
      if (phase === 'idle') return;
      const c = env.clerk();
      if (phase !== 'paid' && !near) { api.cancel('ZU WEIT WEG – DER VERKÄUFER SCHLIESST DIE KASSE'); return; }
      t += dt;
      if (phase === 'threat') {
        c?.handsUp(Math.min(1, t / 0.4)); c?.animate(0, dt);
        if (t >= SHOP_THREAT_TIME) { phase = 'till'; t = 0; env.banner('KASSE WIRD GELEERT …'); }
      } else if (phase === 'till') {
        // Hände sinken halb ab (greift in die Kasse), dann wieder hoch
        const k = Math.min(1, t / SHOP_TILL_TIME);
        c?.handsUp(0.55 + 0.45 * Math.abs(Math.sin(k * Math.PI * 3))); c?.crouch(0.15 * Math.sin(k * Math.PI)); c?.animate(0, dt);
        if (!alarmed && k >= ALARM_AT && (bank || env.rnd() < ALARM_CHANCE)) {
          alarmed = true; env.alarm(bank);
          if (!bank) env.banner('VERKÄUFER DRÜCKT DEN STILLEN ALARM!');
        }
        if (t >= SHOP_TILL_TIME) {
          if (!alarmed) env.alarm(false); // spätestens beim Verlassen ruft er die Polizei
          alarmed = true;
          const loot = env.pay();
          env.banner(`ÜBERFALL  +${money(loot)}`);
          phase = 'paid'; t = 0;
        }
      } else if (phase === 'paid') {
        c?.handsUp(Math.max(0, 1 - t / 0.3)); c?.crouch(Math.min(1, t / SHOP_CROUCH_TIME)); c?.animate(0, dt);
        if (t >= SHOP_CROUCH_TIME) { phase = 'idle'; t = 0; }
      }
    },
  };
  return api;
}

export const VAN_SURRENDER_TIME = 1.4, VAN_BREACH_TIME = 3.2;
/** Der Wachmann im Geldtransporter schießt in diesem Takt, solange das Heck aufgebrochen wird. */
export const GUARD_INTERVAL = 1.3;
export type VanPhase = 'idle' | 'surrender' | 'breach' | 'done';

export interface VanHeistEnv {
  /** Besatzung steigt aus (Hände hoch, flieht danach). */
  evacuate(): void;
  /** Hecktür öffnet sich, k = 0..1. */
  openDoor(k: number): void;
  /** Wachmann (nur Geldtransporter) feuert aus dem Fenster; Trefferwahl macht der Aufrufer. */
  guardFire?(): void;
  /** Wachmann gibt auf und flieht (nach dem Aufbrechen). */
  guardFlee?(): void;
  /** Beutesäcke fallen heraus. */
  dropLoot(): void;
  banner(text: string): void;
  crime(points: number): void;
  /** Beute auszahlen, liefert den Betrag. */
  pay(): number;
}

/** `guard`: ein bewaffneter Wachmann bleibt im Wagen und schießt, bis das Heck offen ist. */
export function createVanHeist(env: VanHeistEnv, guard = false) {
  let phase: VanPhase = 'idle', t = 0, breach = 0, shotT = 0;
  return {
    get phase() { return phase; },
    get active() { return phase === 'surrender' || phase === 'breach'; },
    get hasGuard() { return guard && phase !== 'done'; },
    get progress() { return phase === 'breach' ? breach / VAN_BREACH_TIME : phase === 'done' ? 1 : 0; },
    start() {
      if (phase !== 'idle') return;
      phase = 'surrender'; t = 0; breach = 0;
      env.crime(6);
      env.evacuate();
      env.banner('RAUS AUS DEM WAGEN!');
    },
    /** `near`: Spieler steht am Heck; der Fortschritt läuft nur dort weiter. */
    update(dt: number, near: boolean) {
      if (phase === 'surrender') {
        t += dt;
        if (t >= VAN_SURRENDER_TIME) { phase = 'breach'; breach = 0; env.banner('HECK WIRD AUFGEBROCHEN …'); }
      } else if (phase === 'breach') {
        if (guard) { shotT += dt; if (shotT >= GUARD_INTERVAL) { shotT = 0; env.guardFire?.(); } }
        if (near) breach = Math.min(VAN_BREACH_TIME, breach + dt);
        env.openDoor(breach / VAN_BREACH_TIME);
        if (breach >= VAN_BREACH_TIME) {
          phase = 'done';
          if (guard) env.guardFlee?.();
          env.dropLoot();
          env.banner(`TRANSPORTER AUSGERAUBT  +${money(env.pay())}`);
        }
      }
    },
  };
}
