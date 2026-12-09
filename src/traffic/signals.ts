export type Light = 'green' | 'yellow' | 'red';
export type Axis = 'x' | 'z';
/** Linsenzustand: Ampel aus (Stromausfall) oder eine Farbe. */
export type LensState = Light | 'off';

/** Stromnetz: bei Ausfall (`out`) sind alle Ampeln dunkel; Verkehr fährt langsam durch (`CAUTION_SPEED`), Straßenbahnen halten nicht. */
export const grid = { out: false };
export const CAUTION_SPEED = 5;

/** Ampelphasen (Sekunden): Grün, Gelb, danach 2 s alles Rot, dann die Querrichtung. */
export const GREEN = 12;
export const YELLOW = 2;
export const ALL_RED = 2;
export const CYCLE = 2 * (GREEN + YELLOW + ALL_RED);

/** Zustand der Ampel für Verkehr, der sich entlang der Achse bewegt (z = Nord-Süd, x = West-Ost). */
export function signalState(time: number, axis: Axis): Light {
  const t = ((time % CYCLE) + CYCLE) % CYCLE;
  const local = axis === 'z' ? t : (t + CYCLE / 2) % CYCLE;
  if (local < GREEN) return 'green';
  if (local < GREEN + YELLOW) return 'yellow';
  return 'red';
}

/**
 * Dürfen Fußgänger jetzt eine Straße queren, auf der der Verkehr entlang `axis` fährt?
 * Nur in der Rotphase dieser Richtung, mit 1 s Abstand zum Rotbeginn und genug Restzeit zum Queren.
 */
export function pedMayCross(time: number, axis: Axis, crossTime: number): boolean {
  const t = ((time % CYCLE) + CYCLE) % CYCLE;
  const local = axis === 'z' ? t : (t + CYCLE / 2) % CYCLE;
  const redStart = GREEN + YELLOW;
  return local >= redStart + 1 && CYCLE - local >= crossTime;
}
