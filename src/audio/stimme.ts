/**
 * Sprecher im Radio über die Sprachausgabe des Rechners. Es werden nur Stimmen benutzt, die auf dem Gerät selbst laufen (`localService`): Kein Text geht ins Netz.
 * Ohne deutsche Stimme bleibt es bei der Anzeige des Textes; die Sprechzeit wird dann geschätzt.
 */
export type Rolle = 0 | 1 | 2;
/** Was die Stimme anders ausspricht, als es geschrieben steht. */
export const sprechtext = (t: string) => t.replace(/\b110\b/g, 'eins eins null').replace(/\b112\b/g, 'eins eins zwei').replace(/\bGSG 9\b/g, 'G S G neun').replace(/\bSEK\b/g, 'S E K').replace(/\b(BKA|LKA)\b/g, (k) => [...k].join(' ')).replace(/\bkm\/h\b/g, 'Kilometer pro Stunde').replace(/ & /g, ' und ').replace(/[„“]/g, '');
export const sprechzeit = (t: string) => 0.7 + t.length * 0.062;
const TON: readonly { pitch: number; rate: number }[] = [{ pitch: 1.04, rate: 1.06 }, { pitch: 0.96, rate: 1.02 }, { pitch: 1.12, rate: 1.12 }];

/** Vornamen der männlichen Systemstimmen (Windows, macOS). */
const MAENNER = /stefan|conrad|markus|martin|yannick|viktor|hans|male\b/i;

export class Stimme {
  private stimmen: SpeechSynthesisVoice[] = []; private rest = 0; private fertig: (() => void) | null = null; private lauf = 0; private readonly syn: SpeechSynthesis | null;
  laut = 1; an = true;
  constructor() {
    this.syn = typeof speechSynthesis === 'undefined' ? null : speechSynthesis; const lies = () => { this.stimmen = (this.syn?.getVoices() ?? []).filter((v) => v.localService && v.lang.toLowerCase().startsWith('de')); };
    lies(); this.syn?.addEventListener?.('voiceschanged', lies);
  }
  get vorhanden() { return this.stimmen.length > 0; }
  sage(text: string, rolle: Rolle, fertig: () => void, wer?: { frau: boolean; alt: boolean }, /** Funk: feste Stimme und Tonlage je Sprecher, zügig gesprochen */ funk?: number) {
    this.stumm(); const n = ++this.lauf; this.fertig = fertig; this.rest = sprechzeit(text); if (!this.syn || !this.an || !this.vorhanden || this.laut <= 0) return;
    const u = new SpeechSynthesisUtterance(sprechtext(text)); u.voice = this.stimmen[rolle % this.stimmen.length]; u.lang = u.voice.lang; u.volume = Math.min(1, this.laut); u.pitch = TON[rolle].pitch; u.rate = TON[rolle].rate;
    if (wer) { const v = this.stimmen.filter((q) => MAENNER.test(q.name) !== wer.frau); if (v.length) u.voice = v[0]; u.lang = u.voice.lang; u.pitch = (v.length ? 1 : wer.frau ? 1.3 : 0.7) * (wer.alt ? 0.9 : 1.05); u.rate = wer.alt ? 0.95 : 1.1; } // Passanten
    if (funk !== undefined) { u.voice = this.stimmen[funk % this.stimmen.length]; u.lang = u.voice.lang; u.pitch = 0.82 + (funk % 7) * 0.06; u.rate = 1.22; }
    this.rest = this.rest * 2 + 3; // nur Notbremse: Das Ende meldet die Stimme selbst
    u.onend = () => { if (n === this.lauf) this.rest = Math.min(this.rest, 0.12); }; u.onerror = () => { if (n === this.lauf) this.rest = Math.min(this.rest, sprechzeit(text)); }; this.syn.speak(u);
  }
  update(dt: number) { if (!this.fertig) return; if ((this.rest -= dt) <= 0) { const f = this.fertig; this.fertig = null; f(); } }
  stumm() { this.lauf++; this.fertig = null; if (this.syn && (this.syn.speaking || this.syn.pending)) this.syn.cancel(); }
}
