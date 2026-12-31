/**
 * Funk der Einsatzkräfte in Bonn, rein und testbar: Meldungen je Kanal, eine Stimme zur Zeit, Notrufe zuerst. Was eine Meldung bewirkt
 * (`los`), geschieht erst, wenn sie durchgesprochen ist: So erfahren die anderen Wagen vom Ort des Flüchtigen, der Rettungsdienst von der Freigabe.
 */
export type Kanal = 'polizei' | 'zugriff' | 'rettung' | 'feuerwehr' | 'gemeinsam';
/** Name und Farbe je Kanal; „Zusammenarbeit“ hören alle Dienste. */
export const KANAL: Record<Kanal, { name: string; farbe: string }> = {
  polizei: { name: 'POLIZEI', farbe: '#6fa8ff' }, zugriff: { name: 'ZUGRIFF', farbe: '#b8c49a' }, rettung: { name: 'RETTUNGSDIENST', farbe: '#ff9a5c' },
  feuerwehr: { name: 'FEUERWEHR', farbe: '#ff6a55' }, gemeinsam: { name: 'ZUSAMMENARBEIT', farbe: '#f0d060' },
};
export interface Spruch {
  kanal: Kanal; von: string; an: string; text: string;
  /** 0 Alltag, 1 wichtig, 2 Notruf (unterbricht). */ rang?: 0 | 1 | 2;
  /** Meldungen mit demselben Schlüssel ersetzen einander in der Warteschlange. */ schluessel?: string;
  /** So lange (s) ist sie wartend noch aktuell. */ frist?: number;
  los?: () => void; /** Beginnt gerade (Sprechtaste, Ton). */ beginn?: (dauer: number) => void;
}
export const SCHLANGE = 6;
/** Sprechzeit (s) nach Länge des Textes. */
export const dauerVon = (text: string) => Math.min(6.5, 1.5 + text.length * 0.052);

export class Funk {
  aktiv: { s: Spruch; t: number; dauer: number } | null = null;
  readonly verlauf: Spruch[] = [];
  private schlange: { s: Spruch; t: number }[] = []; private ruhe = 0;
  get wartend() { return this.schlange.length; }

  sende(s: Spruch) {
    if (s.schluessel) { const i = this.schlange.findIndex((q) => q.s.schluessel === s.schluessel); if (i >= 0) { this.schlange[i] = { s, t: 0 }; return; } }
    if (s.rang === 2 && this.aktiv && (this.aktiv.s.rang ?? 0) < 2) { this.fertig(); this.ruhe = 0; }
    this.schlange.push({ s, t: 0 }); this.schlange.sort((a, b) => (b.s.rang ?? 0) - (a.s.rang ?? 0)); // stabil: gleicher Rang bleibt in der Reihenfolge
    while (this.schlange.length > SCHLANGE) this.schlange.pop()!.s.los?.(); // Kanal voll: Die Folge tritt trotzdem ein
  }
  private fertig() { const a = this.aktiv; this.aktiv = null; if (!a) return; this.ruhe = 0.35; a.s.los?.(); }
  update(dt: number) {
    for (let i = this.schlange.length - 1; i >= 0; i--) { const q = this.schlange[i]; q.t += dt; if (q.t > (q.s.frist ?? 14)) { this.schlange.splice(i, 1); q.s.los?.(); } }
    if (this.aktiv) { if ((this.aktiv.t += dt) >= this.aktiv.dauer) this.fertig(); return; }
    if ((this.ruhe -= dt) > 0 || !this.schlange.length) return;
    const s = this.schlange.shift()!.s; this.aktiv = { s, t: 0, dauer: dauerVon(s.text) }; this.verlauf.push(s); if (this.verlauf.length > 40) this.verlauf.shift(); s.beginn?.(this.aktiv.dauer);
  }
  /** Alles Wartende verwerfen (Festnahme, Neustart). */
  leeren() { this.schlange = []; this.aktiv = null; }
}
/** Himmelsrichtung einer Bewegung (-z ist Norden). */
export function richtung(dx: number, dz: number): string { return ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8]; }
