/** Fahndungsstufe (0–5 Sterne) aus angesammelter "Hitze". */
export const STAR_THRESHOLDS = [3, 8, 15, 25, 38];
/** Obergrenze der Hitze (fünf Sterne ab 38). */
export const MAX_HEAT = 45;
/** Bloßes Schießen und Kugeln in Streifenwagen treiben die Hitze höchstens bis hier (2 Sterne). */
export const SHOT_HEAT_MAX = 14;
/** Angriff auf Beamte: Treffer, Tötung und Mindesthitze danach (2 Sterne). 3 Sterne gibt es erst ab etwa dem dritten Toten. */
export const COP_HIT_HEAT = 0.3, COP_KILL_HEAT = 2, COP_MIN_HEAT = 8;

export function starsForHeat(heat: number) {
  let s = 0;
  for (const t of STAR_THRESHOLDS) if (heat >= t) s++;
  return s;
}

/** Wer eine Tat bemerkt hat: ein Beamter (sofort), eine Überwachungskamera (nach Auswertung), ein Passant (nach seinem Anruf). */
export type Noticed = 'police' | 'camera' | 'witness';
/** Ort und Hörweite einer Tat; `heard`: auch ohne Sichtlinie bemerkbar (Schüsse, Explosion). */
export interface OffenseOpts { x?: number; z?: number; r?: number; heard?: boolean; min?: number; lethal?: boolean; /** Diese Tat hebt die Hitze höchstens bis hier. */ max?: number }
interface Pending { max: number; pts: number; min: number; lethal: boolean; x: number; z: number; t: number; by: 'camera' | 'witness' }
/** Sekunden, bis die Leitstelle eine Kamera-Aufnahme ausgewertet hat. */
export const CAMERA_DELAY = 3;
/** So lange wartet eine Tat auf den Anruf eines Zeugen; bricht er ab (Gefahr, Treffer), verfällt sie danach. */
export const WITNESS_WAIT = 20;
/** Taten in diesem Abstand (m) gelten als dieselbe Meldung. */
export const MERGE_DIST = 40;
/** Nach einer Meldung sucht die Polizei so viel länger, bevor die Fahndung abkühlt (s). */
export const REPORT_GRACE = 15;
/** So lange nach Beginn einer Fahndung bleibt der erste Stern mindestens bestehen (s): die Streife soll ankommen können. */
export const FIRST_STAR_GRACE = 20;

export class Wanted {
  /**
   * Prüft, wer eine Tat am Ort bemerkt (vom Spiel gesetzt). Ohne Prüfer gilt jede Tat als von der Polizei gesehen (Tests,
   * altes Verhalten). Ein Passant, der anrufen wird, liefert 'witness'; die Tat zählt erst mit `witnessCall`.
   */
  gate: ((x: number, z: number, r: number, heard: boolean) => Noticed | null) | null = null;
  /** Faktor des Schwierigkeitsgrads auf das Abkühlen. */
  coolScale = 1;
  /** Ort der Tat, wenn der Aufrufer keinen nennt (vom Spiel gesetzt: Spielerposition). */
  where: () => { x: number; z: number } = () => ({ x: 0, z: 0 });
  /** Eine Tat wurde der Polizei bekannt (sofort gesehen, Kamera ausgewertet oder Zeuge hat angerufen). */
  onReported: Array<(x: number, z: number, by: Noticed) => void> = [];
  /** Taten, die auf Kamera-Auswertung oder einen Zeugenanruf warten. */
  readonly pending: Pending[] = [];
  /** Taten, die niemand bemerkt hat (Statistik, Tests). */
  unnoticed = 0;

  heat = 0;
  /** Schwere Tat (Mord, Schüsse auf Menschen, Angriff auf Polizisten): die Polizei schießt scharf, statt nur zu verhaften. */
  lethal = false;
  /** Sekunden seit die Polizei den Spieler zuletzt nah gesehen hat. */
  unseen = 0;
  /** Sekunden seit Beginn der laufenden Fahndung. */
  private age = 0;

  get stars() { return starsForHeat(this.heat); }

  crime(points: number, max = MAX_HEAT) {
    this.heat = Math.max(this.heat, Math.min(MAX_HEAT, max, this.heat + points));
    this.unseen = 0;
  }

  /** Verbrechen mit sofortiger Verfolgung: Hitze mindestens auf `min` anheben (2 Sterne = 8, 3 Sterne = 15). */
  atLeast(min: number) { this.heat = Math.min(MAX_HEAT, Math.max(this.heat, min)); this.unseen = 0; }

  /** Schwere Tat begangen (nur sinnvoll, solange gefahndet wird). */
  markLethal() { this.lethal = true; }

  clear() { this.heat = 0; this.unseen = 0; this.age = 0; this.lethal = false; this.pending.length = 0; }

  /**
   * Straftat auf der Straße: zählt nur, wenn sie jemand bemerkt. `pts` Hitze, `min` Mindesthitze (wie `atLeast`), `lethal`
   * schwere Tat. Liefert, wer sie bemerkt hat ('witness'/'camera': kommt verzögert), oder null.
   */
  offense(pts: number, o: OffenseOpts = {}): Noticed | null {
    const p = o.x !== undefined && o.z !== undefined ? { x: o.x, z: o.z } : this.where();
    const who = this.gate ? this.gate(p.x, p.z, o.r ?? 35, !!o.heard) : 'police';
    const min = o.min ?? 0, lethal = !!o.lethal, max = o.max ?? MAX_HEAT;
    if (who === 'police') { this.apply(pts, min, lethal, max); this.onReported.forEach((f) => f(p.x, p.z, 'police')); return who; }
    if (who === null) { this.unnoticed++; return null; }
    const same = this.pending.find((q) => q.by === who && Math.hypot(q.x - p.x, q.z - p.z) < MERGE_DIST);
    if (same) { same.pts += pts; same.min = Math.max(same.min, min); same.lethal ||= lethal; same.max = Math.max(same.max, max); }
    else this.pending.push({ pts, min, lethal, max, x: p.x, z: p.z, t: who === 'camera' ? CAMERA_DELAY : WITNESS_WAIT, by: who });
    return who;
  }

  /** Ein Zeuge hat bei (x, z) angerufen: offene Taten dort werden gemeldet. Liefert false, wenn keine passte. */
  witnessCall(x: number, z: number): boolean {
    let hit = false;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const q = this.pending[i];
      if (q.by !== 'witness' || Math.hypot(q.x - x, q.z - z) > MERGE_DIST) continue;
      this.pending.splice(i, 1);
      this.report(q);
      hit = true;
    }
    return hit;
  }

  private report(q: Pending) {
    this.apply(q.pts, q.min, q.lethal, q.max);
    this.unseen = Math.min(this.unseen, -REPORT_GRACE); // die Polizei braucht Zeit bis zum Tatort
    this.onReported.forEach((f) => f(q.x, q.z, q.by));
  }

  private apply(pts: number, min: number, lethal: boolean, max: number) {
    this.crime(pts, max);
    if (min > 0) this.atLeast(min);
    if (lethal) this.markLethal();
  }

  /** Kamera-Aufnahmen auswerten, unbeantwortete Zeugen-Taten verfallen lassen. */
  private tickPending(dt: number) {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const q = this.pending[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.pending.splice(i, 1);
      if (q.by === 'camera') this.report(q);
    }
  }

  /**
   * `copNear`: ein Polizist sieht den Spieler (nah und Sichtlinie frei).
   * `farAway`: kein Polizist näher als ~120 m – wer sich absetzt, wird schneller vergessen.
   */
  update(dt: number, copNear: boolean, farAway = false, hidden = false) {
    this.tickPending(dt);
    if (this.heat <= 0) { this.lethal = false; this.age = 0; return; }
    this.age += dt;
    if (copNear) { this.unseen = 0; return; }
    this.unseen += dt;
    // Nach 8 s ohne Sichtkontakt kühlt die Fahndung ab, nach 4 s wenn die Polizei weit weg ist (doppelt so schnell)
    // Versteckt (Tunnel, Parkhaus, Gebäude) oder weit weg: schneller vergessen
    if (this.unseen > (farAway || hidden ? 4 : 8)) {
      const floor = this.age < FIRST_STAR_GRACE ? Math.min(this.heat, STAR_THRESHOLDS[0]) : 0;
      this.heat = Math.max(floor, this.heat - dt * this.coolScale * (farAway ? 2 : 1) * (hidden ? 2.5 : 1));
    }
  }
}
