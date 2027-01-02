/** Eine Bonner Buslinie selbst fahren (rein, testbar): Halte der Reihe nach, Fahrplan, Fahrgeld und Zuschlag für Pünktlichkeit. Verdrahtet in `gameplay/dutyWiring.ts`. */
import type { BusLinie } from './busNetz';

/** So nah (m) und langsam (m/s) steht der Bus am Halt; so lange (s) steigen Leute ein und aus. */
export const AM_HALT = 13, STEHT = 1.5, EINSTIEG = 6;
/** Pünktlich ist, wer zwischen `FRUEH` s vor und `SPAET` s nach Plan abfährt. */
export const FRUEH = 8, SPAET = 60;
/** Fahrgeld je Halt und Meter, Zuschlag für pünktliche Abfahrt, Prämie an der Endstation. */
const JE_HALT = 55, JE_METER = 0.12, ZUSCHLAG = 0.4, ENDE = 250;
export interface Haltpunkt { x: number; z: number }
export type FahrtEreignis = { art: 'da'; name: string } | { art: 'ab'; name: string; geld: number; puenktlich: boolean } | { art: 'verpasst'; name: string } | { art: 'ende'; geld: number; puenktlich: number; halte: number };

export const zeit = (s: number) => (s < 90 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')} min`);

export class Linienfahrt {
  /** Nächster Halt. */
  h: number;
  /** Eingenommen, noch nicht ausgezahlt. */
  geld = 0;
  /** Fortschritt des Ein- und Aussteigens 0..1. */
  steigt = 0;
  fertig = false; puenktlich = 0; bedient = 0;
  private uhr = 0; private da = false;
  /** Zeit, zu der der Fahrplan bei null steht; läuft erst ab der ersten Abfahrt. */
  private null0: number | null = null;
  /** `ort`: Stelle auf der Fahrspur, an der der Bus am Halt `h` steht. */
  constructor(readonly linie: BusLinie, readonly start: number, private ort: (h: number) => Haltpunkt) { this.h = start; }
  get halt() { return this.linie.halte[this.h]; }
  get ziel(): Haltpunkt { return this.ort(this.h); }
  get letzter() { return this.h >= this.linie.halte.length - 1; }
  /** Steht der Bus gerade am Halt? */
  get haelt() { return this.da; }
  /** Sekunden hinter dem Fahrplan (negativ = vor der Abfahrtszeit); null vor der ersten Abfahrt. */
  get verspaetung(): number | null { return this.null0 === null ? null : this.uhr - this.null0 - this.halt.ab; }

  step(dt: number, x: number, z: number, speed: number): FahrtEreignis | null {
    if (this.fertig) return null; this.uhr += dt; const p = this.ziel, d = Math.hypot(p.x - x, p.z - z), name = this.halt.name;
    if (d < AM_HALT && speed < STEHT) {
      const neu = !this.da; this.da = true; this.steigt = Math.min(1, this.steigt + dt / EINSTIEG); if (neu) return { art: 'da', name };
      if (this.steigt < 1 || !this.letzter) return null; this.verdiene(); this.fertig = true; this.geld += ENDE; return { art: 'ende', geld: this.geld, puenktlich: this.puenktlich, halte: this.bedient };
    }
    if (this.da && d > AM_HALT + 3) { // abgefahren
      this.da = false; if (this.steigt < 1) return this.verpasst(name); if (this.null0 === null) this.null0 = this.uhr - this.halt.ab;
      const vor = this.geld, puenktlich = this.verdiene(); this.steigt = 0; this.h++; return { art: 'ab', name, geld: this.geld - vor, puenktlich };
    }
    if (!this.letzter && !this.da && d > 60) { const n = this.ort(this.h + 1); if (Math.hypot(n.x - x, n.z - z) < 30) return this.verpasst(name); } // vorbei und schon beim nächsten
    return null;
  }
  /** Zu kurz gehalten oder durchgefahren: kein Fahrgeld. An der Endstation gibt es nichts mehr zu verpassen, dort zählt der nächste Versuch. */
  private verpasst(name: string): FahrtEreignis | null { this.steigt = 0; if (this.letzter) return null; this.h++; return { art: 'verpasst', name }; }
  private verdiene(): boolean {
    const v = this.verspaetung ?? 0, gut = (this.letzter || v >= -FRUEH) && v <= SPAET, weg = this.h > this.start ? this.halt.at - this.linie.halte[this.h - 1].at : 0; this.bedient++; if (gut) this.puenktlich++;
    this.geld += Math.round((JE_HALT + JE_METER * weg) * (gut ? 1 + ZUSCHLAG : 1)); return gut;
  }
  /** Zeile für die Anzeige oben, `d` = Meter bis zum Halt. */
  text(d: number): string {
    const v = this.verspaetung, plan = v === null ? 'Fahrplan ab der ersten Abfahrt' : v > 10 ? `${zeit(v)} zu spät` : v < -10 ? `Abfahrt in ${zeit(-v)}` : 'pünktlich';
    const wo = this.da ? (this.steigt < 1 ? `Fahrgäste steigen ein und aus ${Math.round(this.steigt * 100)} %` : 'alle eingestiegen') : `${Math.round(d)} m`;
    return `Linie ${this.linie.linie} nach ${this.linie.nach} · ${this.letzter ? 'Endstation' : `Halt ${this.h + 1}/${this.linie.halte.length}`}: ${this.halt.name} · ${wo} · ${plan} · ${this.geld} €`;
  }
}

export interface Angebot { l: BusLinie; h: number; d: number }
/** Halte in der Nähe, an denen man eine Linie übernehmen kann: je Linie und Richtung der nächste mit mindestens drei weiteren Halten; nachts zuerst die Nachtlinien. */
export function angebote(nah: readonly Angebot[], nacht: boolean): Angebot[] {
  const je = new Map<BusLinie, Angebot>(); for (const q of nah) { if (q.h > q.l.halte.length - 4) continue; const a = je.get(q.l); if (!a || q.d < a.d) je.set(q.l, q); }
  return [...je.values()].sort((a, b) => Number(a.l.nacht !== nacht) - Number(b.l.nacht !== nacht) || a.d - b.d);
}
