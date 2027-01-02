/** Anzeige und Ton des Funks in Bonn: laufender Spruch mit Entfernung, darunter die letzten beiden, Rauschen, Quittungston, Blendgranate. */
import { KANAL, richtung, type Kanal, type Spruch } from './funk';
import { meter } from './funksprache';
import { Stimme } from '../audio/stimme';

/** Was mitgehört wird; am Handy umschaltbar. */
export const FILTER = [
  { name: 'alle Kanäle', kanaele: null }, { name: 'Polizei', kanaele: ['polizei', 'zugriff', 'gemeinsam'] },
  { name: 'Feuerwehr und Rettungsdienst', kanaele: ['feuerwehr', 'rettung', 'gemeinsam'] }, { name: 'Stadt und Abschleppdienst', kanaele: ['stadt', 'abschlepp'] },
] as const satisfies readonly { name: string; kanaele: readonly Kanal[] | null }[];
/** So lange (s) bleiben gesprochene Meldungen noch blass stehen. */
const NACHKLANG = 7;
/** Immer dieselbe Stimmlage je Rufname. */
export const kennung = (n: string) => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
const zeile = (t: string, css: string) => { const e = document.createElement('div'); e.textContent = t; e.style.cssText = css; return e; };

export class Funkanzeige {
  filter = 0; ausgang: { ctx: AudioContext; out: AudioNode } | null = null; laut = false;
  /** Der Rechner liest mit (nur lokale Stimmen). */ vorlesen = false; redet = false; private stimme: Stimme | null = null; private gegen = '';
  private box: HTMLElement | null = null; private gezeigt = ''; private blende: HTMLElement | null = null; private blendT = 0;
  hoert(s: Spruch) { const k = FILTER[this.filter].kanaele as readonly Kanal[] | null; return !k || k.includes(s.kanal); }
  blenden(s: number) { this.blendT = Math.max(this.blendT, s); }

  /** @param verlauf alle gesprochenen Meldungen, @param uhr Funkzeit, @param ich Standort des Spielers */
  zeige(dt: number, aktiv: Spruch | null, verlauf: readonly Spruch[], uhr: number, ich: { x: number; z: number }) {
    this.stimme?.update(dt); if (this.redet && (!this.laut || !this.vorlesen || !aktiv)) this.still();
    if (typeof document === 'undefined') return; const jetzt = aktiv && this.laut && this.hoert(aktiv) ? aktiv : null;
    const alt = this.laut ? verlauf.slice(-7).filter((s) => s !== jetzt && this.hoert(s) && uhr - (s.zeit ?? 0) < NACHKLANG + 5).slice(-2) : []; if (!this.box && !jetzt && !this.blendT) return;
    if (!this.box) { const b = this.box = document.createElement('div'); b.id = 'funk'; b.setAttribute('role', 'log'); b.style.cssText = 'position:fixed;left:16px;top:86px;width:min(330px,40vw);pointer-events:none;z-index:4;opacity:0;transition:opacity .18s;font:500 14px/1.35 system-ui,sans-serif;color:#eef1f4'; document.body.append(b);
      const w = this.blende = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3'; document.body.append(w); }
    const d = jetzt?.ort ? Math.hypot(jetzt.ort.x - ich.x, jetzt.ort.z - ich.z) : 0, wo = jetzt?.ort && d > 25 ? `${meter(d)} ${{ Norden: 'nördlich', Nordosten: 'nordöstlich', Osten: 'östlich', Südosten: 'südöstlich', Süden: 'südlich', Südwesten: 'südwestlich', Westen: 'westlich', Nordwesten: 'nordwestlich' }[richtung(jetzt.ort.x - ich.x, jetzt.ort.z - ich.z)]} von dir` : jetzt?.ort ? 'bei dir' : '';
    const stand = jetzt ? `${jetzt.zeit}|${jetzt.text}|${wo}|${alt.map((s) => s.zeit).join()}` : '';
    if (jetzt && stand !== this.gezeigt) {
      this.gezeigt = stand; const k = KANAL[jetzt.kanal], b = document.createElement('div'), kopf = zeile('', `color:${k.farbe};font-weight:700;font-size:11px;letter-spacing:.06em;display:flex;justify-content:space-between;gap:8px`), rahmen = 'padding:7px 11px 8px;border-left:4px solid;border-radius:4px;background:rgba(12,15,19,.82);'; b.style.cssText = `${rahmen}border-color:${k.farbe}`;
      kopf.append(zeile(`FUNK ${k.name}`, ''), zeile(wo, 'letter-spacing:0;font-weight:500;color:#cfd6dc;text-align:right')); b.append(kopf, zeile(`${jetzt.von} an ${jetzt.an}`, 'font-weight:700;margin:1px 0'), zeile(jetzt.text, ''));
      this.box.replaceChildren(b, ...alt.reverse().map((s, i) => zeile(`${s.von}: ${s.text}`, `margin-top:3px;padding:3px 11px 4px;border-left:4px solid ${KANAL[s.kanal].farbe}99;border-radius:4px;background:rgba(12,15,19,${0.62 - i * 0.14});color:#c4cbd1;font-size:12px`)));
    }
    const zuletzt = verlauf[verlauf.length - 1]; if (!jetzt && !(alt.length && zuletzt && uhr - (zuletzt.zeit ?? 0) < NACHKLANG)) { this.box.style.opacity = '0'; } else this.box.style.opacity = jetzt ? '1' : '.75';
    if (this.blendT > 0) { this.blendT = Math.max(0, this.blendT - dt); this.blende!.style.opacity = String(Math.min(0.92, this.blendT * 0.9)); }
  }
  private still() { this.redet = false; this.stimme?.stumm(); }
  /** Spruch hörbar machen: Stimme des Rechners über leisem Rauschen; ohne Stimme unverständliches Gemurmel. Beim ersten Satz eines Gesprächs nennt man sich: „Leitstelle von Bonn 12“. */
  sprich(s: Spruch | null, dauer: number) {
    if (!this.ausgang || !this.laut || this.ausgang.ctx.state !== 'running') return; const v = this.vorlesen && s ? (this.stimme ??= new Stimme()) : null; if (!v?.vorhanden || !s) { this.rauschen(dauer); return; }
    const anruf = this.gegen === `${s.an}|${s.von}` ? '' : `${s.an} von ${s.von}. `; this.gegen = s.antwort ? `${s.von}|${s.an}` : ''; this.redet = true; this.rauschen(dauer, false); v.sage(anruf + s.text, 0, () => { this.redet = false; }, undefined, kennung(s.von));
  }
  private rausch: AudioBuffer | null = null;
  private noise(ctx: AudioContext) { if (!this.rausch || this.rausch.sampleRate !== ctx.sampleRate) { const b = this.rausch = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return this.rausch; }
  /** Sprechtaste, Rauschen mit unverständlicher Stimme durch einen schmalen Lautsprecher, zum Schluss der Quittungston. */
  rauschen(dauer: number, gemurmel = true) {
    if (!this.ausgang || !this.laut || this.ausgang.ctx.state !== 'running') return; const { ctx, out } = this.ausgang, t = ctx.currentTime, g = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 420; lp.type = 'lowpass'; lp.frequency.value = 2700; g.gain.value = 0.1; hp.connect(lp).connect(g).connect(out);
    const n = ctx.createBufferSource(), ng = ctx.createGain(); n.buffer = this.noise(ctx); n.loop = true; ng.gain.setValueAtTime(0.5, t); ng.gain.exponentialRampToValueAtTime(0.09, t + 0.09); ng.gain.setValueAtTime(0.09, t + dauer - 0.12); ng.gain.linearRampToValueAtTime(0.45, t + dauer - 0.05); ng.gain.linearRampToValueAtTime(0, t + dauer); n.connect(ng).connect(hp); n.start(t); n.stop(t + dauer);
    if (gemurmel) {
    const o = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), sg = ctx.createGain(), ton = 95 + Math.random() * 60; o.type = 'sawtooth'; f1.type = 'bandpass'; f1.Q.value = 3; sg.gain.value = 0; o.connect(f1).connect(sg).connect(hp);
    for (let s = t + 0.16; s < t + dauer - 0.3;) { const l = 0.08 + Math.random() * 0.13; o.frequency.setValueAtTime(ton * (0.88 + Math.random() * 0.28), s); f1.frequency.setValueAtTime(500 + Math.random() * 1500, s); f1.frequency.linearRampToValueAtTime(500 + Math.random() * 1300, s + l); sg.gain.setTargetAtTime(1.5, s, 0.012); sg.gain.setTargetAtTime(0, s + l * 0.75, 0.018); s += l + (Math.random() < 0.16 ? 0.2 : 0.03); }
    o.start(t); o.stop(t + dauer); }
    const q = ctx.createOscillator(), qg = ctx.createGain(); q.frequency.value = 1180; qg.gain.setValueAtTime(0, t); qg.gain.setValueAtTime(0.35, t + dauer - 0.02); qg.gain.linearRampToValueAtTime(0, t + dauer + 0.1); q.connect(qg).connect(hp); q.start(t); q.stop(t + dauer + 0.12); q.onended = () => { hp.disconnect(); lp.disconnect(); g.disconnect(); };
  }
  /** Blendgranate: harter Knall, danach Pfeifen im Ohr, wenn sie nah war. */
  knall(d: number) {
    if (!this.ausgang || this.ausgang.ctx.state !== 'running') return; const { ctx, out } = this.ausgang, t = ctx.currentTime, n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = this.noise(ctx); g.gain.setValueAtTime(Math.min(1.2, 6 / (d + 4)), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); n.connect(g).connect(out); n.start(t); n.stop(t + 0.5);
    if (d < 9) { const o = ctx.createOscillator(), h = ctx.createGain(); o.frequency.value = 3400; h.gain.setValueAtTime(0.05, t); h.gain.linearRampToValueAtTime(0, t + 2.6); o.connect(h).connect(out); o.start(t); o.stop(t + 2.6); }
  }
}
