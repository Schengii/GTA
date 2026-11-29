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

  /** `copNear`: ein Polizist ist nah genug, um den Spieler zu sehen. */
  update(dt: number, copNear: boolean) {
    if (this.heat <= 0) return;
    if (copNear) { this.unseen = 0; return; }
    this.unseen += dt;
    // Nach 12 s ohne Sichtkontakt kühlt die Fahndung ab
    if (this.unseen > 12) this.heat = Math.max(0, this.heat - dt * 0.3);
  }
}
