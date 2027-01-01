/** Autoradio: Senderwahl und Zustand. Musik, Sprecher und Redaktion lädt `sendung.ts` nach, sobald das erste Mal ein Sender läuft. */
import type { Stil } from './musik';
import { retryLoad } from '../faultGuard';
import type { RadioQuelle } from './radioLage';
import type { Sendung } from './sendung';

export interface Sender { name: string; stil: Stil; /** Worte des Moderators über den Sender */ spruch: string }
export const SENDER: readonly Sender[] = [
  { name: 'Drachenfels FM', stil: 'pop', spruch: 'Musik für die Region, Staus für alle.' }, { name: 'Neon FM', stil: 'synth', spruch: 'Die Nacht hat Strom.' }, { name: 'Dusty Beats', stil: 'lofi', spruch: 'Ganz in Ruhe.' },
  { name: 'Rock 99', stil: 'rock', spruch: 'Lauter wird es nicht. Doch.' }, { name: 'Ludwig Klassik', stil: 'klassik', spruch: 'Musik, die bleibt.' }, { name: 'Info 24', stil: 'bett', spruch: 'Nachrichten, Verkehr und Wetter rund um die Uhr.' },
];

export class Radio {
  /** 0 = aus, sonst Index+1 in SENDER. */
  index = 0;
  /** Lage im Spiel für die Redaktion; setzt `main.ts`. */
  lage: (() => RadioQuelle) | null = null;
  sendung: Sendung | null = null;
  private ctx: AudioContext | null = null; private laedt = false; private vol = 1; private active = false; private stimme = true;

  /** Lautstärke 0..1 und Sprecher an oder aus (Einstellungen). */
  setVolume(v: number, stimme = true) { this.vol = v; this.stimme = stimme; if (this.sendung) { this.sendung.lautstaerke(v); this.sendung.stimme.an = stimme; } }
  get stationName() { return this.index === 0 ? 'Radio aus' : SENDER[this.index - 1].name; }
  /** Titel oder Rubrik, leer ohne Programm. */
  get titel() { return this.index ? this.sendung?.zeile ?? '' : ''; }

  /** Nächster Sender (nach dem letzten: aus). Muss aus einem Tastendruck heraus aufgerufen werden. */
  next() {
    this.index = (this.index + 1) % (SENDER.length + 1);
    if (this.index) this.lade();
    this.stelle();
  }
  /** Radio läuft im Auto oder als Musik am Handy. */
  setActive(on: boolean) { if (this.active === on) return; this.active = on; this.stelle(); }
  /** Meldung aus dem Spiel, wenn schon ein Programm läuft. */
  melde(text: string) { this.sendung?.redaktion.melde(text); }
  update(dt: number) { if (this.lage) this.sendung?.update(dt, this.lage); }

  private stelle() { this.sendung?.waehle(this.index - 1); this.sendung?.schalte(this.active && this.index > 0); }
  private lade() {
    if (this.sendung || this.laedt) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.laedt = true; this.ctx ??= new AC(); void this.ctx.resume(); const { ctx } = this;
    retryLoad(() => import('./sendung')).then((m) => { this.sendung = new m.Sendung(ctx); this.setVolume(this.vol, this.stimme); this.stelle(); }).catch(() => { this.laedt = false; });
  }
}
