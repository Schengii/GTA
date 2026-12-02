/** Fahndungsstufe (0–5 Sterne) aus angesammelter "Hitze". */
export const STAR_THRESHOLDS = [3, 8, 15, 25, 38];
/** Obergrenze der Hitze (fünf Sterne ab 38). */
export const MAX_HEAT = 45;

export function starsForHeat(heat: number) {
  let s = 0;
  for (const t of STAR_THRESHOLDS) if (heat >= t) s++;
  return s;
}

export class Wanted {
  heat = 0;
  /** Schwere Tat (Mord, Schüsse auf Menschen, Angriff auf Polizisten): die Polizei schießt scharf, statt nur zu verhaften. */
  lethal = false;
  /** Sekunden seit die Polizei den Spieler zuletzt nah gesehen hat. */
  unseen = 0;

  get stars() { return starsForHeat(this.heat); }

  crime(points: number) { this.heat = Math.min(MAX_HEAT, this.heat + points); this.unseen = 0; }

  /** Verbrechen mit sofortiger Verfolgung: Hitze mindestens auf `min` anheben (2 Sterne = 8, 3 Sterne = 15). */
  atLeast(min: number) { this.heat = Math.min(MAX_HEAT, Math.max(this.heat, min)); this.unseen = 0; }

  /** Schwere Tat begangen (nur sinnvoll, solange gefahndet wird). */
  markLethal() { this.lethal = true; }

  clear() { this.heat = 0; this.unseen = 0; this.lethal = false; }

  /**
   * `copNear`: ein Polizist sieht den Spieler (nah und Sichtlinie frei).
   * `farAway`: kein Polizist näher als ~120 m – wer sich absetzt, wird schneller vergessen.
   */
  update(dt: number, copNear: boolean, farAway = false, hidden = false) {
    if (this.heat <= 0) { this.lethal = false; return; }
    if (copNear) { this.unseen = 0; return; }
    this.unseen += dt;
    // Nach 8 s ohne Sichtkontakt kühlt die Fahndung ab, nach 4 s wenn die Polizei weit weg ist (doppelt so schnell)
    // Versteckt (Tunnel, Parkhaus, Gebäude) oder weit weg: schneller vergessen
    if (this.unseen > (farAway || hidden ? 4 : 8)) this.heat = Math.max(0, this.heat - dt * (farAway ? 2 : 1) * (hidden ? 2.5 : 1));
  }
}
