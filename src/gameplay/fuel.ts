import { money } from '../ui/html';
/**
 * Sprit und Tankstelle (aus main.ts ausgelagert, ohne DOM testbar): Verbrauch mit einmaliger Warnung, Tanken an der Zapfsäule
 * auf Rechnung (im Kiosk bezahlen) oder mit Karte an der Säule (Bonn), Tankbetrug beim Wegfahren, Benzinkanister und Pannenhilfe (Taste K).
 */

/** Fahrzeugteil, den die Spritlogik braucht. */
export interface FuelCar { x: number; z: number; fuel: number; speed: number }

export interface FuelEnv {
  money: () => number;
  pay: (n: number) => void;
  stars: () => number;
  banner: (text: string) => void;
  hint: (text: string) => void;
  /** Zapfsäule im Umkreis r oder null. */
  pumpNear: (x: number, z: number, r: number) => { x: number; z: number; karte?: true } | null;
  /** Dem Spieler gehören die Tankstellen: tanken kostet nichts. */
  gratis?: () => boolean;
  /** Tankbetrug: Polizei an die Tankstelle, Fahndung. */
  fraud: (x: number, z: number) => void;
  pumpSound: () => void;
}

/** Preis je Prozent Sprit, Pannenhilfe, Kanister (Prozent, Höchstzahl), Tankbetrug ab Abstand (m). */
export const FUEL_PRICE = 0.6, BREAKDOWN_FEE = 80, CANISTER_FUEL = 30, CANISTER_MAX = 3, FRAUD_DIST = 45;

/** Verbrauch je Sekunde: Leerlauf plus Anteil nach Tempo und Gas. */
export const fuelUse = (speed: number, throttle: number) => 0.006 + Math.abs(speed) * 0.0022 * (0.6 + 0.4 * Math.abs(throttle));

export function createFuel(env: FuelEnv) {
  let warn: 'low' | 'empty' | null = null;
  let debt = 0, at: { x: number; z: number } | null = null;
  let canisters = 0;

  /** Verbraucht Sprit und liefert das wirksame Gas (0, wenn der Tank leer ist). */
  function consume(dt: number, v: FuelCar, throttle: number): number {
    v.fuel = Math.max(0, v.fuel - fuelUse(v.speed, throttle) * dt);
    if (v.fuel <= 0) { if (warn !== 'empty') { warn = 'empty'; env.banner('TANK LEER'); } return 0; }
    if (v.fuel < 15 && warn === null) { warn = 'low'; env.banner('TANK FAST LEER · TANKSTELLE ODER K'); }
    else if (v.fuel >= 15) warn = null;
    return throttle;
  }

  /** Inhaber der Tankstellen: Rechnung erlassen. */
  function forgive(): { ok: boolean; msg: string } {
    if (debt <= 0) return { ok: false, msg: 'Es ist keine Rechnung offen.' };
    debt = 0; at = null;
    return { ok: true, msg: 'Als Inhaber tankst du gratis.' };
  }

  function payDebt(): { ok: boolean; msg: string } {
    if (debt <= 0) return { ok: false, msg: 'Es ist keine Rechnung offen.' };
    const price = Math.ceil(debt);
    if (env.money() < price) return { ok: false, msg: `Du brauchst ${money(price)}.` };
    env.pay(price); debt = 0; at = null;
    return { ok: true, msg: `Rechnung bezahlt: ${money(price)}.` };
  }

  /** Taste K: Kanister in den Wagen `v` (gefahren oder in der Nähe), sonst Pannenhilfe, wenn der gefahrene Wagen leer ist. */
  function help(v: FuelCar | null, drivingIt: boolean) {
    if (!v) return;
    if (v.fuel > 85) { env.banner('TANK NOCH VOLL GENUG'); return; }
    if (canisters > 0) { canisters--; v.fuel = Math.min(100, v.fuel + CANISTER_FUEL); warn = null; env.banner(`KANISTER LEER GEKIPPT (NOCH ${canisters})`); return; }
    if (!drivingIt || v.fuel > 0) { env.banner('KEIN KANISTER (KIOSK, 25 $)'); return; }
    if (env.stars() > 0) { env.banner('PANNENHILFE KOMMT NICHT BEI FAHNDUNG'); return; }
    if (env.money() < BREAKDOWN_FEE) { env.banner(`PANNENHILFE: ${BREAKDOWN_FEE} $ NÖTIG`); return; }
    env.pay(BREAKDOWN_FEE); v.fuel = 20; warn = null; env.banner(`PANNENHILFE: 20 % SPRIT, ${BREAKDOWN_FEE} $`);
  }

  /** Je Bild: Tankbetrug prüfen (Spieler bei pos), an der Zapfsäule tanken (E gedrückt = `tap`). */
  function update(pos: { x: number; z: number }, car: FuelCar | null, indoors: boolean, tap: boolean) {
    if (debt > 0 && at && !indoors && Math.hypot(pos.x - at.x, pos.z - at.z) > FRAUD_DIST) {
      env.fraud(at.x, at.z);
      env.banner('TANKBETRUG! DIE POLIZEI WURDE GERUFEN');
      debt = 0; at = null;
    }
    if (!car || indoors) return;
    const pump = env.pumpNear(car.x, car.z, 4.5);
    if (!pump || car.speed > 2.5 || car.fuel > 97) return;
    const cost = Math.ceil((100 - car.fuel) * FUEL_PRICE); // wie die Rechnung im Kiosk (aufgerundet)
    if (pump.karte) { // Automat: nur so viel, wie das Geld hergibt
      const frei = env.gratis?.() ?? false, voll = frei ? 100 - car.fuel : Math.min(100 - car.fuel, Math.floor(env.money()) / FUEL_PRICE), preis = frei ? 0 : Math.min(cost, Math.ceil(voll * FUEL_PRICE - 1e-6));
      if (voll < 1) { env.hint('KARTE ABGELEHNT: kein Geld zum Tanken'); return; }
      env.hint(`E: tanken (${Math.round(voll)} % = ${money(preis)}, Karte an der Säule)`);
      if (!tap) return;
      env.pay(preis); car.fuel = Math.min(100, car.fuel + voll); warn = null; env.pumpSound();
      env.banner(frei ? 'GETANKT: ALS INHABER GRATIS' : `GETANKT UND BEZAHLT: ${money(preis)}`);
      return;
    }
    env.hint(`E: tanken (${Math.round(100 - car.fuel)} % = ${money(cost)}, bezahlen im Kiosk)`);
    if (!tap) return;
    debt += (100 - car.fuel) * FUEL_PRICE; at = { x: pump.x, z: pump.z };
    car.fuel = 100; warn = null; env.pumpSound();
    env.banner(`GETANKT – RECHNUNG ${money(Math.ceil(debt))}, BITTE IM KIOSK BEZAHLEN`);
  }

  return {
    consume, payDebt, forgive, help, update,
    /** Neuer Wagen: Warnung zurücksetzen. */
    resetWarn() { warn = null; },
    addCanister() { if (canisters >= CANISTER_MAX) return false; canisters++; return true; },
    get canisters() { return canisters; },
    set canisters(n: number) { canisters = Math.max(0, Math.min(CANISTER_MAX, Math.floor(n) || 0)); },
    get debt() { return debt; },
  };
}
