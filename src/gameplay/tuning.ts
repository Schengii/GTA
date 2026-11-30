/**
 * Fahrzeug-Tuning in der Werkstatt: drei Teile mit je drei Stufen. Gilt nur für eigene (gekaufte) Fahrzeuge, die eine eigene Spezifikation
 * haben, und wird mit dem Spielstand und im Lager (Garage) als Anhang am Fahrzeugschlüssel gespeichert (z. B. „sport:2:0:1“).
 */
export type TuneKey = 'engine' | 'armor' | 'tires';
export interface Tune { engine: number; armor: number; tires: number }
export const TUNE_KEYS: readonly TuneKey[] = ['engine', 'armor', 'tires'];
export const TUNE_MAX = 3;

export const TUNES: Record<TuneKey, { name: string; desc: string; base: number }> = {
  engine: { name: 'Motor-Tuning', desc: '+7 % Höchsttempo, +12 % Beschleunigung', base: 800 },
  armor: { name: 'Panzerung', desc: '-15 % Schaden', base: 600 },
  tires: { name: 'Sportreifen', desc: '+8 % Haftung, +10 % Bremskraft', base: 500 },
};

export const emptyTune = (): Tune => ({ engine: 0, armor: 0, tires: 0 });
export const isTuned = (t: Tune) => t.engine + t.armor + t.tires > 0;
/** Preis der nächsten Stufe (`level` = bisherige Stufe). */
export const tuneCost = (key: TuneKey, level: number) => TUNES[key].base * (level + 1);

/** Werte eines Fahrzeugs mit Tuning, ausgehend von den Grundwerten. */
export function tunedStats(base: { maxSpeed: number; accel: number; grip: number; brake: number; tough: number }, t: Tune) {
  return {
    maxSpeed: base.maxSpeed * (1 + 0.07 * t.engine),
    accel: base.accel * (1 + 0.12 * t.engine),
    grip: base.grip * (1 + 0.08 * t.tires),
    brake: base.brake * (1 + 0.1 * t.tires),
    tough: base.tough * (1 - 0.15 * t.armor),
  };
}

/** „sport“ oder „sport:2:0:1“ (Motor, Panzerung, Reifen). */
export function encodeVehicle(key: string, t: Tune): string {
  return isTuned(t) ? `${key}:${t.engine}:${t.armor}:${t.tires}` : key;
}
export const baseKey = (s: string) => s.split(':')[0];
export function decodeVehicle(s: string): { key: string; tune: Tune } {
  const [key, e, a, r] = s.split(':');
  const n = (v: string | undefined) => { const x = Number(v); return Number.isInteger(x) && x >= 0 ? Math.min(TUNE_MAX, x) : 0; };
  return { key, tune: { engine: n(e), armor: n(a), tires: n(r) } };
}
