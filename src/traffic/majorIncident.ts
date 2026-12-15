/**
 * Großschadenslage (rein): Werden am selben Ort Einsatzwagen zerstört oder häufen sich dort Wracks, ruft die Leitstelle
 * Verstärkung. Solange die Lage läuft, nimmt der Wrack-Einsatz mehr Wracks gleichzeitig an (`maxIncidents`), Ersatz- und
 * neue Einsatzwagen starten nah am Ort (`nearby`), und die Polizei sperrt die Straßenabschnitte mit Wracks (`closureDecor.ts`,
 * Zivilverkehr wird über `roadClosure` in trafficAI.ts umgeleitet). Verdrahtung in `rescue.ts`.
 */
export interface Pt { x: number; z: number }

/** So viele zerstörte Einsatzwagen in `MAJOR_WINDOW` s und höchstens `MAJOR_R` m auseinander lösen die Lage aus. */
export const MAJOR_LOSSES = 2, MAJOR_WINDOW = 120;
/** Ebenso so viele Wracks auf engem Raum (Umkreis `MAJOR_R`). */
export const MAJOR_WRECKS = 5, MAJOR_R = 120;
/** Ohne neuen Auslöser endet die Lage nach `MAJOR_HOLD` s, sobald höchstens ein Wrack übrig ist, spätestens nach dem Doppelten. */
export const MAJOR_HOLD = 120;
/** Entfernt sich der Spieler so weit (m), endet die Lage sofort (wie die Einsätze selbst). */
export const MAJOR_FAR = 420;
/** Gleichzeitige Wrack-Einsätze: sonst und während der Lage. */
export const NORMAL_INCIDENTS = 3, MAJOR_INCIDENTS = 10;
/** Umkreis (m) um die Mitte, in dem Wracks zur Lage gehören (Sperrung ihrer Straße, Einsatzwagen starten nah). */
export const MAJOR_AREA = 200;

/** Mitte der größten Gruppe von mindestens `n` Punkten, die alle höchstens `r` von einem Punkt der Gruppe entfernt liegen, sonst null. */
export function clusterCenter(points: readonly Pt[], n: number, r = MAJOR_R): Pt | null {
  let best: Pt[] | null = null;
  for (const p of points) {
    const near = points.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) <= r);
    if (near.length >= n && (!best || near.length > best.length)) best = near;
  }
  if (!best) return null;
  return { x: best.reduce((s, q) => s + q.x, 0) / best.length, z: best.reduce((s, q) => s + q.z, 0) / best.length };
}

export class MajorIncident {
  active = false;
  /** Mitte der Lage. */
  x = 0; z = 0;
  /** Sekunden seit dem letzten Auslöser (zerstörter Einsatzwagen, Häufung von Wracks). */
  quiet = 0;
  /** Zerstörte Einsatzwagen der letzten `MAJOR_WINDOW` s. */
  readonly losses: (Pt & { t: number })[] = [];
  private clock = 0;

  get maxIncidents() { return this.active ? MAJOR_INCIDENTS : NORMAL_INCIDENTS; }

  /** Gehört der Ort zur laufenden Lage (Straße wird gesperrt, Einsatzwagen starten nah)? */
  nearby(x: number, z: number) { return this.active && Math.hypot(x - this.x, z - this.z) < MAJOR_AREA; }

  /** Ein Einsatzwagen wurde zerstört. */
  lost(x: number, z: number) {
    this.losses.push({ x, z, t: this.clock });
    if (this.nearby(x, z)) this.quiet = 0;
  }

  /**
   * Fortschreiben (`wrecks`: Wracks im Umkreis des Spielers). Liefert 'start', wenn die Lage beginnt, 'end', wenn sie endet,
   * sonst null.
   */
  update(dt: number, wrecks: readonly Pt[], px: number, pz: number): 'start' | 'end' | null {
    this.clock += dt;
    while (this.losses.length && this.clock - this.losses[0].t > MAJOR_WINDOW) this.losses.shift();
    if (!this.active) {
      const c = clusterCenter(this.losses, MAJOR_LOSSES) ?? clusterCenter(wrecks, MAJOR_WRECKS);
      if (!c || Math.hypot(c.x - px, c.z - pz) > MAJOR_FAR) return null;
      this.active = true; this.x = c.x; this.z = c.z; this.quiet = 0;
      return 'start';
    }
    this.quiet += dt;
    const close = wrecks.filter((w) => Math.hypot(w.x - this.x, w.z - this.z) < MAJOR_R).length;
    if (close >= MAJOR_WRECKS) this.quiet = 0;
    const calm = this.quiet > MAJOR_HOLD && (close <= 1 || this.quiet > MAJOR_HOLD * 2);
    if (calm || Math.hypot(px - this.x, pz - this.z) > MAJOR_FAR) {
      this.active = false;
      this.losses.length = 0; // abgeschlossen: alte Verluste lösen keine neue Lage aus
      return 'end';
    }
    return null;
  }
}
