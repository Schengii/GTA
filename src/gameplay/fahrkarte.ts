/** Fahrkarten und Kontrollen in Bus und Bahn (rein, testbar). Verdrahtet in `gameplay/fahrkartenWiring.ts`. */

/** Erhöhtes Beförderungsentgelt und Deutschlandticket (Stand 2026); die Geldstrafe ist angenommen. */
export const ENTGELT = 60, ABO = 63, STRAFE = 300;
/** Einzelfahrschein: so lange (Spielsekunden, ein Tag hat 600) gilt er zum Umsteigen. Deutschlandticket: 30 Spieltage. */
export const EINZEL = 150, MONAT = 30 * 600;
/** Wahrscheinlichkeit, dass an einer Haltestelle Kontrolleure zusteigen; ab so vielen Fällen gibt es eine Anzeige. */
export const CHANCE = 0.16, ANZEIGE_AB = 3;
/** Frist (s), in der man am Platz antworten kann. */
export const FRIST = 14;

export interface FahrkartenStand { abo: number; einzel: number; faelle: number; offen: number }
const zahl = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(hi, v) : 0);
/** Liest den gespeicherten Stand streng; Unbekanntes wird null. */
export function parseFahrkarten(raw: unknown, jetzt: number): FahrkartenStand {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { abo: zahl(o.abo, jetzt + MONAT), einzel: zahl(o.einzel, jetzt + EINZEL), faelle: Math.floor(zahl(o.faelle, ANZEIGE_AB)), offen: Math.floor(zahl(o.offen, 100000)) };
}

export type Ereignis = { art: 'zugestiegen' } | { art: 'da' } | { art: 'gezeigt' } | { art: 'bezahlt'; betrag: number; gezahlt: number; anzeige: boolean } | { art: 'flucht' } | { art: 'abo' };
export interface Lage { /** hält gerade */ steht: boolean; /** E gedrückt */ taste: boolean; geld: number; jetzt: number }

export class Fahrkarten {
  /** Fahrt mit gültiger Karte? null = fährt nicht mit. */
  mit: boolean | null = null;
  phase: 'keine' | 'kommen' | 'da' | 'fertig' = 'keine';
  private t = 0; private stand0 = true; private dauer = 0;
  constructor(readonly stand: FahrkartenStand, private rnd: () => number = Math.random) {}

  gilt(jetzt: number): 'abo' | 'einzel' | null { return this.stand.abo > jetzt ? 'abo' : this.stand.einzel > jetzt ? 'einzel' : null; }
  /** Eingestiegen; `gekauft` = gerade einen Einzelfahrschein gelöst. Eine gültige Karte gilt bis zum Aussteigen. */
  einsteigen(gekauft: boolean, jetzt: number) { if (gekauft) this.stand.einzel = jetzt + EINZEL; this.mit = this.gilt(jetzt) !== null; this.phase = 'keine'; this.t = 0; this.stand0 = true; }
  /** Ausgestiegen; `selbst` = aus eigenem Entschluss. Wer vor den Kontrolleuren ohne Karte aussteigt, flieht. */
  aussteigen(selbst: boolean, geld: number): Ereignis | null {
    const offen = this.phase === 'da' && this.mit === false; this.mit = null; this.phase = 'keine';
    return !offen ? null : selbst ? { art: 'flucht' } : this.entgelt(geld);
  }
  /** Deutschlandticket kaufen geht nur, solange niemand kontrolliert. */
  aboMoeglich(jetzt: number) { return this.mit !== null && (this.phase === 'keine' || this.phase === 'fertig') && this.stand.abo <= jetzt; }
  /** Kontrolleure steigen zu (an der Haltestelle, von der er gerade abfährt). */
  zusteigen() { this.phase = 'kommen'; this.t = 0; this.dauer = 5 + this.rnd() * 7; }

  /** Ein Schritt der Mitfahrt. */
  step(dt: number, l: Lage): Ereignis | null {
    if (this.mit === null) return null; const ab = this.stand0 && !l.steht; this.stand0 = l.steht; this.t += dt;
    if (this.phase === 'keine' && ab && this.rnd() < CHANCE) { this.zusteigen(); return { art: 'zugestiegen' }; }
    if (this.phase === 'kommen' && this.t >= this.dauer) { this.phase = 'da'; this.t = 0; return { art: 'da' }; }
    if (this.phase === 'da' && (l.taste || this.t > FRIST)) { this.phase = 'fertig'; if (this.mit) return { art: 'gezeigt' }; this.mit = true; return this.entgelt(l.geld); } // mit dem Zahlbeleg darf er weiterfahren
    if (l.taste && this.aboMoeglich(l.jetzt) && l.geld >= ABO) { this.stand.abo = l.jetzt + MONAT; this.mit = true; return { art: 'abo' }; }
    return null;
  }
  /** Erhöhtes Beförderungsentgelt; was fehlt, kommt als Rechnung. Beim dritten Mal Anzeige mit Geldstrafe. */
  entgelt(geld: number): Ereignis {
    const anzeige = ++this.stand.faelle >= ANZEIGE_AB, betrag = ENTGELT + (anzeige ? STRAFE : 0), gezahlt = Math.min(betrag, Math.max(0, Math.floor(geld))); if (anzeige) this.stand.faelle = 0;
    this.stand.offen += betrag - gezahlt; return { art: 'bezahlt', betrag, gezahlt, anzeige };
  }
  /** Offene Rechnung, sobald das Geld reicht: Betrag zum Abbuchen, sonst 0. */
  rechnung(geld: number): number { const n = this.stand.offen; if (!n || geld < n) return 0; this.stand.offen = 0; return n; }
}
