import type { ShotSound } from '../combat/weapons';
/** Prozedurale Soundeffekte: Motor, Polizeisirene, Schuss, Aufprall. */

/** Motorfrequenz in Hz aus Tempoanteil 0..1. */
export const engineFreq = (ratio: number) => 55 + Math.min(1, Math.max(0, ratio)) * 150;

/** Sirenenlautstärke aus Abstand zum nächsten Streifenwagen. */
export function sirenGain(dist: number, stars: number) {
  if (stars <= 0 || !Number.isFinite(dist)) return 0;
  return 0.05 * Math.max(0, 1 - dist / 140);
}

/** Lautstärkefaktor einer Hupe (Zug, Straßenbahn): voll bis 25 m, bei 250 m still. */
export function hornGain(dist: number) {
  if (!Number.isFinite(dist)) return 0;
  return Math.min(1, Math.max(0, (250 - dist) / 225)) ** 1.5;
}

/** Rotorlautstärke des Polizeihubschraubers aus dem waagerechten Abstand (hörbar bis etwa 280 m). */
export function heliGain(dist: number) {
  if (!Number.isFinite(dist)) return 0;
  return 0.16 * Math.max(0, 1 - dist / 280) ** 1.4;
}

/** Art der Sirene: Streifenwagen (schnelles Jaulen), Rettung (langsames Hi-Lo), Feuerwehr (tiefes Horn). */
export type SirenKind = 'police' | 'ambulance' | 'fire';
export const SIREN_TONE: Record<SirenKind, { base: number; rate: number; depth: number }> = {
  police: { base: 780, rate: 1.6, depth: 170 },
  ambulance: { base: 700, rate: 0.9, depth: 260 },
  fire: { base: 480, rate: 0.55, depth: 130 },
};
/** Lautstärke einer einzelnen Sirene aus dem Abstand (hörbar bis etwa 150 m). */
export function emitterGain(dist: number) {
  if (!Number.isFinite(dist)) return 0;
  return 0.05 * Math.max(0, 1 - dist / 150) ** 1.3;
}
/** Stereo-Lage -1 (links) bis 1 (rechts) einer Quelle bei (dx, dz) relativ zum Hörer, der in Richtung yaw blickt (Blick = (sin yaw, cos yaw)). */
export function sirenPan(dx: number, dz: number, yaw: number) {
  const d = Math.hypot(dx, dz);
  if (d < 1) return 0;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw); // rechts vom Blick
  return Math.max(-1, Math.min(1, ((dx * rx + dz * rz) / d) * 0.9));
}
export interface SirenEmitter { kind: SirenKind; dist: number; pan: number }
const SIREN_VOICES = 3;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private vol = 1;
  /** Untergruppen: Motor, Sirenen (inkl. Hubschrauber), Umgebung (Schüsse, Aufprall, Zughorn, Klicks); Lautstärke 0..1. */
  private buses!: { motor: GainNode; siren: GainNode; env: GainNode };
  private busVol = { motor: 1, siren: 1, env: 1 };
  setBusVolumes(v: { motor: number; siren: number; env: number }) {
    this.busVol = { ...v };
    if (this.buses) { this.buses.motor.gain.value = v.motor; this.buses.siren.gain.value = v.siren; this.buses.env.gain.value = v.env; }
  }
  /** Lautstärke 0..1 (Einstellungen). */
  setVolume(v: number) { this.vol = v; if (this.master) this.master.gain.value = 0.6 * v; }
  private engine!: { osc: OscillatorNode; gain: GainNode };
  private siren!: { gain: GainNode };
  private voices: { osc: OscillatorNode; lfo: OscillatorNode; depth: GainNode; gain: GainNode; pan: StereoPannerNode }[] = [];
  private heli!: { gain: GainNode };

  /** Beim ersten Tastendruck/Klick aufrufen (Browser-Audio-Regel). */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.6 * this.vol;
    this.master.connect(ctx.destination);
    const bus = (v: number) => { const b = ctx.createGain(); b.gain.value = v; b.connect(this.master); return b; };
    this.buses = { motor: bus(this.busVol.motor), siren: bus(this.busVol.siren), env: bus(this.busVol.env) };

    const osc = ctx.createOscillator(), lp = ctx.createBiquadFilter(), gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    gain.gain.value = 0;
    osc.connect(lp).connect(gain).connect(this.buses.motor);
    osc.start();
    this.engine = { osc, gain };

    const so = ctx.createOscillator(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain(), sg = ctx.createGain();
    so.type = 'square';
    so.frequency.value = 780;
    lfo.frequency.value = 1.6;
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain).connect(so.frequency);
    sg.gain.value = 0;
    so.connect(sg).connect(this.buses.siren);
    so.start();
    lfo.start();
    this.siren = { gain: sg };
    for (let k = 0; k < SIREN_VOICES; k++) { // Sirenen je Fahrzeug: eigene Stimme mit Lautstärke und Stereolage
      const o = ctx.createOscillator(), l = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
      o.type = 'square'; o.frequency.value = 780; l.frequency.value = 1.6; d.gain.value = 170; g.gain.value = 0;
      l.connect(d).connect(o.frequency);
      o.connect(g).connect(p).connect(this.buses.siren);
      o.start(); l.start();
      this.voices.push({ osc: o, lfo: l, depth: d, gain: g, pan: p });
    }

    // Hubschrauber: tiefes Wummern (Sägezahn, tiefpassgefiltert), im Takt der Rotorblätter (11 Hz) pulsierend, dazu Turbinenrauschen
    const ho = ctx.createOscillator(), hlp = ctx.createBiquadFilter(), hAm = ctx.createGain(), hLfo = ctx.createOscillator(), hLfoG = ctx.createGain(), hg = ctx.createGain();
    ho.type = 'sawtooth'; ho.frequency.value = 46;
    hlp.type = 'lowpass'; hlp.frequency.value = 220;
    hAm.gain.value = 0.55; hLfo.frequency.value = 11; hLfoG.gain.value = 0.45;
    hLfo.connect(hLfoG).connect(hAm.gain);
    hg.gain.value = 0;
    ho.connect(hlp).connect(hAm).connect(hg).connect(this.buses.siren);
    const tur = ctx.createOscillator(), tg = ctx.createGain();
    tur.type = 'triangle'; tur.frequency.value = 410; tg.gain.value = 0.05;
    tur.connect(tg).connect(hg);
    ho.start(); hLfo.start(); tur.start();
    this.heli = { gain: hg };
  }

  get ready() { return !!this.ctx; }

  /** Audiokontext und Umgebungskanal für nachgeladene Klangmodule (Bahnen), solange Audio freigeschaltet ist. */
  get envOut(): { ctx: AudioContext; out: AudioNode } | null { return this.ctx ? { ctx: this.ctx, out: this.buses.env } : null; }

  /** Pause: Audio einfrieren (Motor und Sirene sind Dauertöne). */
  pause() { void this.ctx?.suspend(); }
  resume() { void this.ctx?.resume(); }

  update(driving: boolean, speedRatio: number, throttle: number, copDist: number, stars: number, heliDist = Infinity) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engine.osc.frequency.setTargetAtTime(engineFreq(speedRatio), t, 0.08);
    this.engine.gain.gain.setTargetAtTime(driving ? 0.05 + 0.07 * Math.abs(throttle) : 0, t, 0.1);
    this.siren.gain.gain.setTargetAtTime(sirenGain(copDist, stars), t, 0.15);
    this.heli.gain.gain.setTargetAtTime(heliGain(heliDist), t, 0.3);
  }

  /** Sirenen der nächsten Einsatzfahrzeuge (höchstens drei Stimmen), jede mit eigener Tonart, Lautstärke und Stereolage. */
  setSirens(list: SirenEmitter[]) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.voices.forEach((v, i) => {
      const e = list[i];
      if (!e) { v.gain.gain.setTargetAtTime(0, t, 0.15); return; }
      const tone = SIREN_TONE[e.kind];
      v.osc.frequency.setTargetAtTime(tone.base, t, 0.05); v.lfo.frequency.setTargetAtTime(tone.rate, t, 0.05); v.depth.gain.setTargetAtTime(tone.depth, t, 0.05);
      v.gain.gain.setTargetAtTime(emitterGain(e.dist), t, 0.15);
      v.pan.pan.setTargetAtTime(e.pan, t, 0.1);
    });
  }

  /** Tür: öffnen (kurzes Knarzen) oder zuschlagen (dumpfer Schlag). */
  door(open: boolean) {
    if (open) { this.noise(0.12, 0.25, 900, 'bandpass'); setTimeout(() => this.noise(0.09, 0.18, 1400, 'bandpass'), 110); }
    else { this.noise(0.14, 0.55, 260, 'lowpass'); setTimeout(() => this.noise(0.05, 0.25, 1800, 'highpass'), 20); }
  }
  /** Kamera: Verschluss und Blitz. */
  shutter() { this.noise(0.03, 0.5, 3800, 'highpass'); setTimeout(() => this.noise(0.05, 0.3, 2200, 'bandpass'), 60); }
  /** Schere: ein paar schnelle Schnitte. */
  snip() {
    for (let k = 0; k < 6; k++) setTimeout(() => { this.noise(0.03, 0.3, 5200, 'highpass'); setTimeout(() => this.noise(0.02, 0.22, 3400, 'highpass'), 60); }, k * 180 + (k > 2 ? 160 : 0));
  }
  /** Zapfsäule: Klacken des Zapfhahns, dann gluckerndes Rauschen. */
  pump() {
    this.noise(0.04, 0.45, 3000, 'highpass');
    for (let k = 0; k < 6; k++) setTimeout(() => this.noise(0.22, 0.18, 500 + k * 90, 'bandpass'), 120 + k * 200);
    setTimeout(() => this.noise(0.05, 0.4, 2600, 'highpass'), 1500);
  }

  private noise(dur: number, vol: number, freq: number, type: BiquadFilterType) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type;
    f.frequency.value = freq;
    g.gain.value = vol;
    src.buffer = buf;
    src.connect(f).connect(g).connect(this.buses.env);
    src.start();
  }

  /** Schussgeräusch je Waffe; 'boom' = Explosion. */
  shot(kind: ShotSound = 'pistol') {
    switch (kind) {
      case 'magnum': this.noise(0.22, 0.95, 1300, 'lowpass'); break;
      case 'sniper': this.noise(0.42, 1, 1500, 'lowpass'); break;
      case 'smg': this.noise(0.08, 0.5, 2200, 'lowpass'); break;
      case 'shotgun': this.noise(0.28, 0.95, 900, 'lowpass'); break;
      case 'rifle': this.noise(0.18, 0.8, 2600, 'lowpass'); break;
      case 'boom': this.noise(0.7, 1, 220, 'lowpass'); break;
      default: this.noise(0.14, 0.7, 1800, 'lowpass');
    }
  }
  /** Zughorn: zwei tiefe Töne, ca. 1,4 s. */
  horn(gain = 1) {
    if (!this.ctx || gain <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 * gain, t + 0.08); g.gain.setValueAtTime(0.5 * gain, t + 1.1); g.gain.linearRampToValueAtTime(0, t + 1.5);
    for (const f of [311, 392]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + 1.55); }
    lp.connect(g).connect(this.buses.env);
  }
  /** Autohupe: ein kurzer, heller Doppelton (ca. 0,4 s). */
  carHorn(gain = 1) {
    if (!this.ctx || gain <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2200;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * gain, t + 0.03); g.gain.setValueAtTime(0.22 * gain, t + 0.32); g.gain.linearRampToValueAtTime(0, t + 0.4);
    for (const f of [420, 520]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + 0.42); }
    lp.connect(g).connect(this.buses.env);
  }
  /** Alarmglocke: ein schriller Wechselton (ca. 0,7 s), wird laufend wiederholt. */
  alarmBell(gain = 1) {
    if (!this.ctx || gain <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), o = ctx.createOscillator();
    o.type = 'square'; o.frequency.setValueAtTime(1480, t); o.frequency.setValueAtTime(1120, t + 0.35);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * gain, t + 0.02); g.gain.setValueAtTime(0.09 * gain, t + 0.66); g.gain.linearRampToValueAtTime(0, t + 0.7);
    o.connect(g).connect(this.buses.env); o.start(t); o.stop(t + 0.72);
  }
  /** Abschleppen: 'hook' Metallklacken, 'winch' knarrende Seilwinde (ca. 2,4 s), 'hydraulic' surrende Pumpe (ca. 2,5 s), 'ratchet' Spanngurt, 'drop' dumpfes Aufsetzen. */
  tow(kind: 'hook' | 'winch' | 'hydraulic' | 'ratchet' | 'drop' | 'spray', gain = 1) {
    if (kind === 'spray') { for (let k = 0; k < 6; k++) setTimeout(() => this.noise(0.9, 0.3 * gain, 3400, 'highpass'), k * 900); return; } // Wasserstrahl der Feuerwehr, ca. 5 s
    if (kind === 'hook') { this.noise(0.05, 0.5 * gain, 3200, 'highpass'); setTimeout(() => this.noise(0.06, 0.4 * gain, 2200, 'bandpass'), 140); }
    else if (kind === 'winch') for (let k = 0; k < 10; k++) setTimeout(() => this.noise(0.09, 0.28 * gain, 700 + (k % 2) * 300, 'bandpass'), k * 240);
    else if (kind === 'ratchet') for (let k = 0; k < 14; k++) setTimeout(() => this.noise(0.02, 0.3 * gain, 3600, 'bandpass'), (k % 4) * 45 + Math.floor(k / 4) * 400);
    else if (kind === 'hydraulic') this.hydraulics(gain);
    else { this.noise(0.3, 0.8 * gain, 200, 'lowpass'); setTimeout(() => this.noise(0.1, 0.4 * gain, 1500, 'bandpass'), 60); }
  }
  /** Hydraulikpumpe: läuft hoch, surrt unter Last und wird abgestellt, dazu zischt das Öl im Ventil. */
  private hydraulics(gain: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter(), o = ctx.createOscillator();
    lp.type = 'lowpass'; lp.frequency.value = 620; o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(148, t + 0.3); o.frequency.linearRampToValueAtTime(136, t + 2.2); o.frequency.linearRampToValueAtTime(60, t + 2.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * gain, t + 0.2); g.gain.setValueAtTime(0.09 * gain, t + 2.2); g.gain.linearRampToValueAtTime(0, t + 2.5);
    o.connect(lp).connect(g).connect(this.buses.env); o.start(t); o.stop(t + 2.55);
    this.noise(0.25, 0.12 * gain, 5200, 'highpass'); setTimeout(() => this.noise(0.3, 0.14 * gain, 4600, 'highpass'), 2250);
  }
  /** Nachladen: zwei kurze Klicks. */
  click() { this.noise(0.03, 0.35, 4200, 'highpass'); setTimeout(() => this.noise(0.03, 0.3, 3600, 'highpass'), 90); }
  /** Aufprall, Stärke grob in m/s. */
  /** Donner: langes, tiefes Grollen (je weiter weg, desto leiser und dumpfer). */
  thunder(delay: number) { this.noise(2.6, Math.max(0.25, 0.9 - delay * 0.15), 220 - delay * 30, 'lowpass'); }
  /** Zerspringendes Glas: heller Schlag, dann rieselnde Splitter. */
  glass(gain = 1) { this.noise(0.12, 0.6 * gain, 4200, 'highpass'); for (let k = 0; k < 4; k++) setTimeout(() => this.noise(0.05, 0.22 * gain, 5200 + k * 600, 'highpass'), 70 + k * 55); }
  /** Geplatzter Reifen: dumpfer Knall und entweichende Luft. */
  tireBurst(gain = 1) { this.noise(0.12, 0.9 * gain, 700, 'lowpass'); setTimeout(() => this.noise(0.5, 0.22 * gain, 2600, 'highpass'), 60); }
  /** Blech- oder Kunststoffteil schlägt auf; Räder klingen dumpf. */
  clank(gain = 1, round = false) { this.noise(round ? 0.14 : 0.07, (round ? 0.4 : 0.45) * gain, round ? 420 : 1900, round ? 'lowpass' : 'bandpass'); }
  crash(strength: number) { this.noise(0.25, Math.min(1, strength / 20), 350, 'lowpass'); }
}
