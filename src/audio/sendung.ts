/** Laufendes Radioprogramm (nachgeladen beim ersten Einschalten): Stücke, Moderation, Nachrichten, Werbung und Unterbrechungen, dazu die Textanzeige. */
import { AUSKLANG, RATE, rechne } from './klang';
import { zeichen, type Zeichen } from './zeichen';
import { komponiere, sekunden, type Abschnitt, type Stueck } from './musik';
import { SENDER } from './radio';
import { radioLage, type RadioQuelle } from './radioLage';
import { Redaktion, RUBRIK, type Beitrag, type Beitragsart, type RadioLage } from './redaktion';
import { Stimme, type Rolle } from './stimme';

const FARBE: Record<Beitragsart, string> = { verkehr: '#f0d060', eil: '#ff6a55', warnung: '#ff9a3c', nachrichten: '#6fa8ff', wetter: '#8fd0e8', blitzer: '#f0d060', moderation: '#b9c3cc', werbung: '#b98be0' };
const VORWEG: Partial<Record<Beitragsart, Zeichen>> = { verkehr: 'verkehr', eil: 'eil', warnung: 'warnung', nachrichten: 'nachrichten', werbung: 'werbung', moderation: 'sender' };
const ROLLE: Record<Beitragsart, Rolle> = { verkehr: 1, eil: 1, warnung: 1, nachrichten: 0, wetter: 0, blitzer: 2, moderation: 2, werbung: 0 };
/** Lautstärke der Musik unter Gesprochenem; Pegel des Programms; Abstand (s) der Nachrichten auf Musiksendern. */
const UNTER = 0.16, PEGEL = 0.42, NACHRICHTEN = 210;

interface Lauf { s: Stueck; nr: number; /** Beginn des nächsten Abschnitts im Audiokontext */ t: number; quellen: { q: AudioBufferSourceNode; g: GainNode }[]; laedt: boolean; fertig: Map<string, Promise<AudioBuffer>>; ende: number }

/** Klangrechnung im Worker; fällt er aus, rechnet das Spiel selbst. */
class Rechner {
  private w: Worker | null = null; private nr = 0; private offen = new Map<number, (k: Klang) => void>();
  constructor() { try { this.w = new Worker(new URL('./klang.worker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = (e: MessageEvent<Klang & { nr: number }>) => { this.offen.get(e.data.nr)?.(e.data); this.offen.delete(e.data.nr); }; this.w.onerror = () => { this.w = null; for (const f of this.offen.values()) f(null); this.offen.clear(); }; } catch { this.w = null; } }
  async puffer(c: AudioContext, s: Stueck, a: Abschnitt): Promise<AudioBuffer> {
    const { abschnitte: _weg, ...kopf } = s, k = (this.w ? await new Promise<Klang>((ok) => { const nr = ++this.nr; this.offen.set(nr, ok); this.w!.postMessage({ nr, s: kopf, a }); }) : null) ?? rechne(s, a), b = c.createBuffer(2, k.l.length, RATE); b.copyToChannel(k.l, 0); b.copyToChannel(k.r, 1); return b;
  }
}
type Klang = ReturnType<typeof rechne> | null;

export class Sendung {
  private readonly rechner = new Rechner();
  readonly redaktion = new Redaktion(); readonly stimme = new Stimme();
  private haupt: GainNode; private musik: GainNode; private ton: GainNode; private lauf: Lauf | null = null; private sender = -1; private dran: { b: Beitrag; i: number; pause: number; spricht: boolean } | null = null; private reihe: Beitrag[] = [];
  private lageT = 0; private lage: RadioLage | null = null; private nachrichtenT = 60 + Math.random() * 60; private stuecke = 0; private info = 0; private box: HTMLElement | null = null; private gezeigt = ''; private aktiv = false; private seed = Math.floor(Math.random() * 1e6);

  constructor(readonly ctx: AudioContext) {
    this.haupt = ctx.createGain(); this.musik = ctx.createGain(); this.ton = ctx.createGain(); const k = ctx.createDynamicsCompressor(); k.threshold.value = -16; k.ratio.value = 5; k.attack.value = 0.006; k.release.value = 0.18; // Klang wie über Funk: dicht und gleichmäßig laut
    this.musik.connect(k); this.ton.connect(k); k.connect(this.haupt).connect(ctx.destination);
  }
  lautstaerke(v: number) { this.haupt.gain.value = PEGEL * v; this.stimme.laut = v; }
  /** Zweite Zeile der Anzeige: Titel oder Rubrik. */
  get zeile(): string { return this.dran ? RUBRIK[this.dran.b.art] : this.lauf && this.lauf.s.stil !== 'bett' ? `${this.lauf.s.interpret} · ${this.lauf.s.titel}` : ''; }
  get spricht() { return this.dran ? { art: this.dran.b.art, satz: this.dran.b.saetze[this.dran.i] ?? '' } : null; }

  /** Läuft das Radio gerade? Anhalten friert die Musik ein, ein angefangener Satz beginnt danach neu. */
  schalte(an: boolean) {
    if (an === this.aktiv) return; this.aktiv = an; if (an) { void this.ctx.resume(); if (this.dran) this.dran.spricht = false; } else { void this.ctx.suspend(); this.stimme.stumm(); } this.zeige();
  }
  /** Sender wählen; umgeschaltet wird im nächsten Bild, damit schnelles Durchdrücken nicht jeden Sender anspielt. */
  waehle(i: number) { this.wunsch = i; }
  private wunsch = -1;
  private umschalten(i: number) {
    this.sender = i; this.halt(0.08); this.dran = null; this.reihe = []; this.stimme.stumm(); this.stuecke = 0; this.info = 0;
    if (i >= 0) { zeichen(this.ctx, this.ton, 'sender'); if (SENDER[i].stil !== 'bett') this.neuesStueck(true); } this.zeige();
  }

  private halt(sanft: number) { const l = this.lauf; this.lauf = null; if (!l) return; const t = this.ctx.currentTime; for (const { q, g } of l.quellen) { g.gain.setTargetAtTime(0, t, sanft); try { q.stop(t + sanft * 6); } catch { /* schon zu Ende */ } } }
  private naechstes(): Stueck { return komponiere(SENDER[this.sender].stil, this.seed++); }
  private kommt: Stueck | null = null;
  /** @param mitten beim Einschalten läuft das Programm schon: irgendwo im Stück einsteigen */
  private neuesStueck(mitten = false) { const s = this.kommt ?? this.naechstes(); this.kommt = null; this.lauf = { s, nr: mitten && s.stil !== 'klassik' ? 1 + Math.floor(Math.random() * Math.max(1, s.abschnitte.length - 4)) : 0, t: this.ctx.currentTime + 0.25, quellen: [], laedt: false, fertig: new Map(), ende: Infinity }; this.stuecke++; }
  private bett() { if (!this.lauf) this.lauf = { s: komponiere('bett', 3), nr: 0, t: this.ctx.currentTime + 0.2, quellen: [], laedt: false, fertig: new Map(), ende: Infinity }; }

  private spiele() {
    const l = this.lauf; if (!l || l.laedt) return; const jetzt = this.ctx.currentTime;
    l.quellen = l.quellen.filter((q) => !(q.q as AudioBufferSourceNode & { aus?: boolean }).aus);
    if (l.nr >= l.s.abschnitte.length) { if (l.s.stil === 'bett') l.nr = 0; else { l.ende = Math.min(l.ende, l.t); return; } }
    if (l.t - jetzt > 7) return; const a = l.s.abschnitte[l.nr]; l.laedt = true; let p = l.fertig.get(a.id); if (!p) l.fertig.set(a.id, p = this.rechner.puffer(this.ctx, l.s, a));
    p.then((b) => { l.laedt = false; if (this.lauf !== l) return; const q = this.ctx.createBufferSource(), g = this.ctx.createGain(), t = Math.max(l.t, this.ctx.currentTime + 0.05); q.buffer = b; q.connect(g).connect(this.musik); q.onended = () => { (q as AudioBufferSourceNode & { aus?: boolean }).aus = true; }; q.start(t); l.quellen.push({ q, g }); l.t = t + sekunden(l.s, a); l.nr++; }).catch(() => { l.laedt = false; l.nr = l.s.abschnitte.length; });
  }

  /** Was nach einem Stück kommt. */
  private plane(vorbei: Stueck) {
    const st = SENDER[this.sender], r = this.redaktion; this.kommt = this.naechstes();
    if (this.lage && this.nachrichtenT <= 0) { this.nachrichtenT = NACHRICHTEN; this.reihe.push(r.nachrichten(st.name), r.wetterbericht(), r.verkehr()); return; }
    if (this.stuecke % 3 === 2) this.reihe.push(r.werbung()); const b = this.stuecke % 3 === 0 ? r.blitzer() : null; if (b) this.reihe.push(b);
    this.reihe.push(r.moderation(st.name, st.spruch, vorbei, this.kommt));
  }
  /** Der Infosender redet durchgehend. */
  private infoRunde() { const r = this.redaktion, st = SENDER[this.sender], k = this.info++ % 5; this.reihe.push(...([[r.nachrichten(st.name), r.wetterbericht()], [r.verkehr()], [r.blitzer() ?? r.werbung()], [r.wetterbericht(), r.moderation(st.name, st.spruch, null, null)], [r.werbung(), r.verkehr()]][k])); }

  update(dt: number, quelle: () => RadioQuelle) {
    if ((this.lageT -= dt) <= 0) { this.lage = radioLage(quelle()); this.redaktion.update(0.5 - Math.min(0, this.lageT), this.lage); this.lageT = 0.5; }
    if (this.wunsch !== this.sender) this.umschalten(this.wunsch); if (!this.aktiv || this.sender < 0) return; const { ctx } = this, info = SENDER[this.sender].stil === 'bett'; this.nachrichtenT -= dt;
    // Unterbrechung: Höchster Rang fällt ins Wort, Rang 1 in die Musik
    if (!this.dran || this.dran.b.rang < 1) { const b = this.redaktion.dringend(); if (b) { if (!this.dran || b.rang === 2) { this.stimme.stumm(); this.beginne(b); } else this.reihe.unshift(b); } }
    if (info) this.bett(); this.spiele();
    if (!this.dran) {
      const l = this.lauf; if (!info && l && ctx.currentTime >= l.ende + 0.4) { this.lauf = null; this.plane(l.s); }
      if (info && !this.reihe.length && this.lage) this.infoRunde();
      if (this.reihe.length && (info || !this.lauf || this.reihe[0].rang)) this.beginne(this.reihe.shift()!); else if (!info && !this.lauf) this.neuesStueck();
    }
    const d = this.dran; this.musik.gain.setTargetAtTime(d ? UNTER : info ? 0.3 : 1, ctx.currentTime, d ? 0.12 : 0.5);
    if (d) { if (d.pause > 0) d.pause -= dt; else if (!d.spricht) { const satz = d.b.saetze[d.i]; if (satz === undefined) { this.dran = null; } else { d.spricht = true; this.stimme.sage(satz, ROLLE[d.b.art], () => { d.i++; d.spricht = false; d.pause = 0.18; }); } } else this.stimme.update(dt); }
    this.zeige();
  }
  private beginne(b: Beitrag) { const z = VORWEG[b.art]; this.dran = { b, i: 0, spricht: false, pause: z ? zeichen(this.ctx, this.ton, z) * 0.85 : 0.3 }; }

  private zeige() {
    if (typeof document === 'undefined') return; const d = this.aktiv ? this.dran : null, satz = d ? d.b.saetze[Math.min(d.i, d.b.saetze.length - 1)] : '', stand = d ? `${d.b.art}|${satz}` : ''; if (stand === this.gezeigt) return; this.gezeigt = stand;
    if (!this.box) { const b = this.box = document.createElement('div'); b.id = 'radiotext'; b.style.cssText = 'position:fixed;right:24px;bottom:264px;width:min(320px,38vw);box-sizing:border-box;padding:7px 11px 8px;border-right:4px solid;border-radius:4px;background:rgba(12,15,19,.82);color:#eef1f4;font:500 14px/1.35 system-ui,sans-serif;pointer-events:none;z-index:4;opacity:0;transition:opacity .2s'; document.body.append(b); }
    this.box.style.opacity = d ? '1' : '0'; if (!d) return; const f = FARBE[d.b.art], kopf = document.createElement('div'), text = document.createElement('div'); kopf.textContent = `${SENDER[this.sender]?.name ?? ''} · ${RUBRIK[d.b.art]}`; kopf.style.cssText = `color:${f};font-weight:700;font-size:11px;letter-spacing:.06em`; text.textContent = satz; this.box.style.borderColor = f; this.box.replaceChildren(kopf, text);
  }
  /** Für Prüfungen im Browser. */
  get stand() { return { sender: this.sender, dran: this.spricht, titel: this.lauf?.s.titel ?? '', abschnitt: this.lauf?.nr ?? -1, stimme: this.stimme.vorhanden, ausklang: AUSKLANG }; }
}
