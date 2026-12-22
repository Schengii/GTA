import { money } from '../ui/html';
/** Hinweiszeile beim Fahren (rein, ohne DOM): Aussteigen, Ankauf, Taxi- und Einsatzdienst, Fahrkunst-Kombo, Panzerkanone. */
export interface DriveHintIn {
  /** Der Wagen bremst gerade zum Aussteigen (F bei Tempo). */
  exitPending: boolean;
  /** Langsam genug zum Aussteigen. */
  slow: boolean;
  /** Ankaufpreis, wenn eine Werkstatt den Wagen hier kauft, sonst null. */
  sellPrice: number | null;
  /** Taxi: null, sonst ob der Taxi-Dienst läuft. */
  taxiDuty: boolean | null;
  /** Einsatzfahrzeug: null, sonst ob der Dienst läuft. */
  dutyOn: boolean | null;
  /** Laufende Fahrkunst-Kombo (Text) oder null. */
  combo: string | null;
  /** Panzer: Ladezeit der Kanone in s (0 = bereit), sonst null. */
  tankCd: number | null;
  /** Wagen liegt auf dem Dach (realistisches Fahrverhalten). */
  flipped?: boolean;
}

export function driveHint(h: DriveHintIn): string {
  if (h.flipped) return 'Auf dem Dach · A oder D halten: aufrichten · F: aussteigen';
  if (h.exitPending) return 'Bremst zum Aussteigen … (F: weiterfahren)';
  const job = h.taxiDuty !== null ? (h.taxiDuty ? ' · J: Dienst beenden' : ' · J: Taxi-Dienst starten')
    : h.dutyOn !== null ? (h.dutyOn ? ' · J: Dienst beenden' : ' · J: Einsatzdienst starten') : '';
  let text = h.slow ? (h.sellPrice !== null ? `E: Auto verkaufen (+${money(h.sellPrice)}) · F: aussteigen` : 'F: aussteigen') + job : '';
  if (!text && h.combo) text = h.combo;
  if (h.tankCd !== null) text = (text ? text + ' · ' : '') + (h.tankCd > 0 ? `Kanone lädt … ${h.tankCd.toFixed(1)} s` : 'G/Linksklick: Kanone · Maus: Turm');
  return text;
}
