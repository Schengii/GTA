/**
 * Funk der Einsatzkräfte in Bonn, rein und testbar: Meldungen je Kanal, eine Stimme zur Zeit, Notrufe zuerst. Was eine Meldung bewirkt
 * (`los`), geschieht erst, wenn sie durchgesprochen ist: So erfahren die anderen Wagen vom Ort des Flüchtigen, der Rettungsdienst von der Freigabe.
 * Gespräche sind Ketten aus `antwort`: Die Gegenstelle antwortet unmittelbar danach, nur ein Notruf kommt dazwischen.
 */
export type Kanal = 'polizei' | 'zugriff' | 'rettung' | 'feuerwehr' | 'gemeinsam' | 'abschlepp' | 'stadt';
/** Name und Farbe je Kanal; „Zusammenarbeit“ hören alle Dienste. */
export const KANAL: Record<Kanal, { name: string; farbe: string }> = {
  polizei: { name: 'POLIZEI', farbe: '#6fa8ff' }, zugriff: { name: 'ZUGRIFF', farbe: '#b8c49a' }, rettung: { name: 'RETTUNGSDIENST', farbe: '#ff9a5c' },
  feuerwehr: { name: 'FEUERWEHR', farbe: '#ff6a55' }, gemeinsam: { name: 'ZUSAMMENARBEIT', farbe: '#f0d060' },
  abschlepp: { name: 'ABSCHLEPPDIENST', farbe: '#e8c200' }, stadt: { name: 'STADT BONN', farbe: '#ffa64a' },
};
/** Gegenstelle je Kanal. */
export const LEIT: Record<Kanal, string> = { polizei: 'Leitstelle', zugriff: 'Einsatzleitung', rettung: 'Leitstelle Rettung', feuerwehr: 'Leitstelle Feuerwehr', gemeinsam: 'Leitstelle', abschlepp: 'Abschleppdienst', stadt: 'Stadt Bonn' };
export interface Spruch {
  kanal: Kanal; von: string; an: string; text: string;
  /** 0 Alltag, 1 wichtig, 2 Notruf (unterbricht). */ rang?: 0 | 1 | 2;
  /** Meldungen mit demselben Schlüssel ersetzen einander in der Warteschlange. */ schluessel?: string;
  /** So lange (s) ist sie wartend noch aktuell. */ frist?: number;
  /** Wovon die Rede ist (Entfernung in der Anzeige). */ ort?: { x: number; z: number };
  /** Antwort der Gegenstelle, direkt im Anschluss. */ antwort?: Spruch;
  /** Funkzeit (s) beim Sprechen, für den Verlauf. */ zeit?: number;
  los?: () => void; /** Beginnt gerade (Sprechtaste, Ton). */ beginn?: (dauer: number) => void;
}
export const SCHLANGE = 6;
/** Sprechzeit (s) nach Länge des Textes. */
export const dauerVon = (text: string) => Math.min(6.5, 1.5 + text.length * 0.052);

/** Was alles eintritt, wenn ein Gespräch ausfällt: die Folgen der ganzen Kette. */
export function folge(s: Spruch) { for (let q: Spruch | undefined = s; q; q = q.antwort) q.los?.(); }
/** Verkettet Sprüche zu einem Gespräch. */
export function gespraech(...l: Spruch[]): Spruch { for (let i = l.length - 2; i >= 0; i--) l[i].antwort = l[i + 1]; return l[0]; }
/** Wer einem Gespräch zuhört, hört auch die Antwort: Vorrang vor allem außer Notrufen. */
const ANTWORT = 1.5, LAENGER = 2.2;

export class Funk {
  /** Spricht die Stimme des Rechners noch? Dann wartet der nächste Spruch, höchstens bis zum `LAENGER`-Fachen der geschätzten Zeit. */
  redet: (() => boolean) | null = null;
  aktiv: { s: Spruch; t: number; dauer: number } | null = null;
  readonly verlauf: Spruch[] = []; uhr = 0;
  private schlange: { s: Spruch; t: number; vor: number }[] = []; private ruhe = 0;
  get wartend() { return this.schlange.length; }

  sende(s: Spruch) {
    if (s.schluessel) { const i = this.schlange.findIndex((q) => q.s.schluessel === s.schluessel); if (i >= 0) { const alt = this.schlange[i].s; this.schlange[i] = { s, t: 0, vor: s.rang ?? 0 }; if (alt.antwort) folge(alt); return; } }
    if (s.rang === 2 && this.aktiv && (this.aktiv.s.rang ?? 0) < 2) { this.fertig(); this.ruhe = 0; }
    this.rein(s, s.rang ?? 0);
    while (this.schlange.length > SCHLANGE) folge(this.schlange.pop()!.s); // Kanal voll: Die Folge tritt trotzdem ein
  }
  private rein(s: Spruch, vor: number) { this.schlange.push({ s, t: 0, vor }); this.schlange.sort((a, b) => b.vor - a.vor); } // stabil: gleicher Rang bleibt in der Reihenfolge
  private fertig() { const a = this.aktiv; this.aktiv = null; if (!a) return; this.ruhe = 0.35; if (a.s.antwort) this.rein(a.s.antwort, Math.max(ANTWORT, a.s.rang ?? 0)); a.s.los?.(); }
  update(dt: number) {
    this.uhr += dt;
    for (let i = this.schlange.length - 1; i >= 0; i--) { const q = this.schlange[i]; q.t += dt; if (q.t > (q.s.frist ?? 14)) { this.schlange.splice(i, 1); folge(q.s); } }
    if (this.aktiv) { const a = this.aktiv; if ((a.t += dt) >= a.dauer && !(a.t < a.dauer * LAENGER && this.redet?.())) this.fertig(); return; }
    if ((this.ruhe -= dt) > 0 || !this.schlange.length) return;
    const s = this.schlange.shift()!.s; this.aktiv = { s, t: 0, dauer: dauerVon(s.text) }; s.zeit = this.uhr; this.verlauf.push(s); if (this.verlauf.length > 40) this.verlauf.shift(); s.beginn?.(this.aktiv.dauer);
  }
  /** Gespräche verwerfen, alle oder nur die auf `kanaele` (Ende der Fahndung). Was sie bewirken sollten, tritt trotzdem ein: Sonst wartete der Abschleppwagen auf eine Freigabe, die niemand mehr gibt. */
  leeren(kanaele?: readonly Kanal[]) {
    const weg = (s: Spruch) => !kanaele || kanaele.includes(s.kanal), l = this.schlange.filter((q) => weg(q.s)).map((q) => q.s), a = this.aktiv; this.schlange = this.schlange.filter((q) => !weg(q.s));
    if (a && weg(a.s)) { this.aktiv = null; l.unshift(a.s); } l.forEach(folge);
  }
}
/** Himmelsrichtung einer Bewegung (-z ist Norden). */
export function richtung(dx: number, dz: number): string { return ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8]; }
