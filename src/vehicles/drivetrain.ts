/**
 * Antrieb für das Fahrgefühl des Spielers: Gänge mit Schaltpause und eine Drehmomentkurve je Motorart.
 * Rein (ohne Three.js), damit es ohne DOM testbar ist. Der KI-Verkehr fährt weiter mit der einfachen Kurve
 * (`1 - v/vmax`), damit Anfahrtszeiten von Einsatz- und Streifenwagen gleich bleiben.
 */
export type EngineKind = 'petrol' | 'sport' | 'diesel' | 'electric' | 'bike' | 'cvt';

export interface DriveProfile {
  engine: EngineKind;
  /** Zahl der Gänge (1 = stufenlos). */
  gears: number;
  /** Schaltpause in Sekunden, währenddessen kein Vortrieb. */
  shift: number;
}

/** Leerlaufdrehzahl als Anteil der Höchstdrehzahl. */
export const IDLE_RPM = 0.18;
/** Hochschalten ab dieser Drehzahl, Zurückschalten unter `DOWN_RPM`. */
export const UP_RPM = 0.93;
export const DOWN_RPM = 0.42;

const PROFILES: Record<EngineKind, Omit<DriveProfile, 'engine'>> = {
  petrol: { gears: 5, shift: 0.22 },
  sport: { gears: 6, shift: 0.1 },
  diesel: { gears: 6, shift: 0.4 },
  electric: { gears: 1, shift: 0 },
  bike: { gears: 6, shift: 0.07 },
  cvt: { gears: 1, shift: 0 },
};

interface SpecLike { name: string; maxSpeed: number; length: number; kind?: string; engine?: EngineKind }

/** Motorart aus der Spezifikation: ausdrücklich gesetzt oder aus Bauart und Tempo abgeleitet. */
export function engineOf(spec: SpecLike): EngineKind {
  if (spec.engine) return spec.engine;
  if (spec.kind === 'bike') return spec.maxSpeed < 32 ? 'cvt' : 'bike';
  if (spec.kind === 'bus' || spec.kind === 'tank' || spec.length > 5.5) return 'diesel';
  if (spec.maxSpeed >= 45) return 'sport';
  return 'petrol';
}

export function driveProfile(spec: SpecLike): DriveProfile {
  const engine = engineOf(spec);
  return { engine, ...PROFILES[engine] };
}

/** Obere Grenze von Gang g (1-basiert) als Anteil der Höchstgeschwindigkeit; der letzte Gang reicht bis 1. */
export function gearTop(g: number, gears: number) {
  return gears <= 1 ? 1 : Math.pow(g / gears, 0.7);
}

/** Drehzahl (0..1) in Gang g bei Tempoanteil `ratio`. */
export function rpmAt(ratio: number, g: number, gears: number) {
  const r = Math.max(0, ratio) / gearTop(g, gears);
  return Math.min(1.05, IDLE_RPM + (1 - IDLE_RPM) * r);
}

/** Drehmoment (Spitze 1) über der Drehzahl je Motorart. */
export function torqueAt(engine: EngineKind, rpm: number) {
  const x = Math.max(0, Math.min(1.05, rpm));
  const bell = (peak: number, low: number, high: number) => x < peak ? low + (1 - low) * Math.sin((x / peak) * Math.PI / 2) : 1 - (1 - high) * ((x - peak) / (1 - peak)) ** 2;
  switch (engine) {
    case 'petrol': return bell(0.62, 0.62, 0.8);
    case 'sport': return bell(0.78, 0.5, 0.88);
    case 'bike': return bell(0.82, 0.55, 0.9);
    case 'diesel': return bell(0.35, 0.7, 0.55);
    case 'electric': case 'cvt': return 1; // stufenlos/elektrisch: Abfall kommt aus der Leistungsgrenze unten
  }
}

/** Mittleres Drehmoment je Motorart, damit alle Motorarten im Mittel so stark ziehen wie die alte, lineare Kurve. */
const GAIN: Record<EngineKind, number> = { petrol: 0.86, sport: 0.8, diesel: 1.06, electric: 0.76, bike: 0.78, cvt: 0.76 };

export class Drivetrain {
  gear = 1;
  rpm = IDLE_RPM;
  /** Restzeit der laufenden Schaltpause. */
  shiftT = 0;
  constructor(readonly profile: DriveProfile) {}

  /**
   * Faktor auf `accel` für diesen Schritt (ersetzt `1 - v/vmax`). `ratio` = Vorwärtstempo / Höchsttempo, `throttle` 0..1.
   * Schaltet selbst (Automatik mit Pause), führt die Drehzahl für den Motorton nach.
   */
  step(dt: number, ratio: number, throttle: number): number {
    const { gears, shift, engine } = this.profile;
    const r = Math.max(0, ratio);
    if (this.shiftT > 0) this.shiftT = Math.max(0, this.shiftT - dt);
    else if (gears > 1) {
      const rpm = rpmAt(r, this.gear, gears);
      if (rpm > UP_RPM && this.gear < gears && throttle > 0.05) { this.gear++; this.shiftT = shift; }
      else if (this.gear > 1 && rpm < DOWN_RPM) { this.gear--; this.shiftT = throttle > 0.05 ? shift * 0.6 : 0; }
    }
    // Drehzahl: im Leerlauf/bei Schaltpause sinkt sie Richtung Ziel, mit Gas folgt sie dem Tempo
    const target = gears > 1 ? rpmAt(r, this.gear, gears) : Math.min(1, IDLE_RPM + (0.5 + 0.5 * throttle) * (1 - IDLE_RPM) * Math.sqrt(r));
    const want = Math.max(target, IDLE_RPM + 0.25 * throttle * (r < 0.05 ? 1 : 0)); // im Stand mit Gas etwas hochdrehen
    this.rpm += (want - this.rpm) * Math.min(1, dt * (this.shiftT > 0 ? 6 : 12));
    if (this.shiftT > 0 || throttle <= 0) return 0;
    // Begrenzer und Luftwiderstand: oben flacht es zum Höchsttempo hin ab
    const limit = Math.max(0, 1 - r ** 3);
    if (engine === 'electric' || engine === 'cvt') return GAIN[engine] * Math.min(1, 0.45 / Math.max(0.45, r)) * limit;
    const t = torqueAt(engine, rpmAt(r, this.gear, gears));
    // kleine Gänge übersetzen stärker: Faktor wächst mit kleinerem Gangbereich, auf den letzten Gang normiert
    const lever = Math.pow(gearTop(gears, gears) / gearTop(this.gear, gears), 0.35);
    return GAIN[engine] * t * lever * limit / Math.pow(gears, 0.08);
  }

  reset() { this.gear = 1; this.rpm = IDLE_RPM; this.shiftT = 0; }
}
