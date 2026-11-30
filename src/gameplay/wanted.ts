/** Fahndungsstufe (0–5 Sterne) aus angesammelter "Hitze". */
export const STAR_THRESHOLDS = [1, 3, 5, 8, 12];

export function starsForHeat(heat: number) {
  let s = 0;
  for (const t of STAR_THRESHOLDS) if (heat >= t) s++;
  return s;
}

export class Wanted {
  heat = 0;
  /** Sekunden seit die Polizei den Spieler zuletzt nah gesehen hat. */
  unseen = 0;

  get stars() { return starsForHeat(this.heat); }

  crime(points: number) { this.heat = Math.min(14, this.heat + points); this.unseen = 0; }

  clear() { this.heat = 0; this.unseen = 0; }

  /**
   * `copNear`: ein Polizist sieht den Spieler (nah und Sichtlinie frei).
   * `farAway`: kein Polizist näher als ~120 m – wer sich absetzt, wird schneller vergessen.
   */
  update(dt: number, copNear: boolean, farAway = false) {
    if (this.heat <= 0) return;
    if (copNear) { this.unseen = 0; return; }
    this.unseen += dt;
    // Nach 8 s ohne Sichtkontakt kühlt die Fahndung ab, nach 4 s wenn die Polizei weit weg ist (doppelt so schnell)
    if (this.unseen > (farAway ? 4 : 8)) this.heat = Math.max(0, this.heat - dt * (farAway ? 1 : 0.5));
  }
}
