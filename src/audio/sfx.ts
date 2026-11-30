/** Prozedurale Soundeffekte: Motor, Polizeisirene, Schuss, Aufprall. */

/** Motorfrequenz in Hz aus Tempoanteil 0..1. */
export const engineFreq = (ratio: number) => 55 + Math.min(1, Math.max(0, ratio)) * 150;

/** Sirenenlautstärke aus Abstand zum nächsten Streifenwagen. */
export function sirenGain(dist: number, stars: number) {
  if (stars <= 0 || !Number.isFinite(dist)) return 0;
  return 0.05 * Math.max(0, 1 - dist / 140);
}

/** Rotorlautstärke des Polizeihubschraubers aus dem waagerechten Abstand (hörbar bis etwa 280 m). */
export function heliGain(dist: number) {
  if (!Number.isFinite(dist)) return 0;
  return 0.16 * Math.max(0, 1 - dist / 280) ** 1.4;
}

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
  shot(kind: 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'boom' = 'pistol') {
    switch (kind) {
      case 'smg': this.noise(0.08, 0.5, 2200, 'lowpass'); break;
      case 'shotgun': this.noise(0.28, 0.95, 900, 'lowpass'); break;
      case 'rifle': this.noise(0.18, 0.8, 2600, 'lowpass'); break;
      case 'boom': this.noise(0.7, 1, 220, 'lowpass'); break;
      default: this.noise(0.14, 0.7, 1800, 'lowpass');
    }
  }
  /** Zughorn: zwei tiefe Töne, ca. 1,4 s. */
  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.08); g.gain.setValueAtTime(0.5, t + 1.1); g.gain.linearRampToValueAtTime(0, t + 1.5);
    for (const f of [311, 392]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + 1.55); }
    lp.connect(g).connect(this.buses.env);
  }
  /** Nachladen: zwei kurze Klicks. */
  click() { this.noise(0.03, 0.35, 4200, 'highpass'); setTimeout(() => this.noise(0.03, 0.3, 3600, 'highpass'), 90); }
  /** Aufprall, Stärke grob in m/s. */
  crash(strength: number) { this.noise(0.25, Math.min(1, strength / 20), 350, 'lowpass'); }
}
