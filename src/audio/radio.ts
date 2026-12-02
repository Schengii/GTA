/** Prozedurales Autoradio: drei Sender aus Oszillatoren, ohne Audiodateien. */

export interface Station {
  name: string;
  bpm: number;
  wave: OscillatorType;
  /** Grundton (MIDI) und Tonleiter-Abstände. */
  root: number;
  scale: number[];
  /** Basslinie je Achtel (Index in scale, -1 = Pause), Länge = 16 Achtel. */
  bass: number[];
  /** Melodie je Achtel (Index in scale, -1 = Pause). */
  lead: number[];
  kick: number[]; // Achtel mit Bassdrum
  hat: number[];
}

const MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
const PENTA = [0, 3, 5, 7, 10, 12];

export const STATIONS: Station[] = [
  {
    name: 'Neon FM', bpm: 104, wave: 'sawtooth', root: 45, scale: MINOR,
    bass: [0, -1, 0, -1, 5, -1, 5, -1, 3, -1, 3, -1, 4, -1, 4, -1],
    lead: [4, -1, 2, 4, 7, -1, 4, -1, 5, -1, 3, 5, 6, 5, 4, -1],
    kick: [0, 4, 8, 12], hat: [2, 6, 10, 14],
  },
  {
    name: 'Dusty Beats', bpm: 82, wave: 'triangle', root: 43, scale: PENTA,
    bass: [0, -1, -1, 0, -1, -1, 2, -1, 0, -1, -1, 0, -1, 3, -1, -1],
    lead: [-1, -1, 3, -1, 4, -1, -1, 2, -1, -1, 3, -1, 1, -1, 2, -1],
    kick: [0, 3, 8, 11], hat: [2, 4, 6, 10, 12, 14],
  },
  {
    name: 'Rock 99', bpm: 138, wave: 'square', root: 40, scale: PENTA,
    bass: [0, 0, 0, 0, 3, 3, 3, 3, 2, 2, 2, 2, 4, 4, 3, 3],
    lead: [5, -1, 5, 4, -1, 3, -1, 4, 5, -1, 5, 4, 3, -1, 2, -1],
    kick: [0, 2, 4, 6, 8, 10, 12, 14], hat: [1, 3, 5, 7, 9, 11, 13, 15],
  },
];

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export interface Step { bass: number | null; lead: number | null; kick: boolean; hat: boolean }

/** Töne (MIDI) und Schläge für die n-te Achtel eines Senders. */
export function stepAt(st: Station, n: number): Step {
  const i = ((n % 16) + 16) % 16;
  const note = (arr: number[], octave: number) => {
    const d = arr[i];
    return d < 0 ? null : st.root + octave + st.scale[Math.min(d, st.scale.length - 1)];
  };
  return { bass: note(st.bass, 0), lead: note(st.lead, 24), kick: st.kick.includes(i), hat: st.hat.includes(i) };
}

export class Radio {
  /** 0 = aus, sonst Index+1 in STATIONS. */
  index = 0;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private vol = 1;
  /** Lautstärke 0..1 (Einstellungen). */
  setVolume(v: number) { this.vol = v; if (this.master) this.master.gain.value = 0.18 * v; }
  private timer = 0;
  private nextTime = 0;
  private stepNo = 0;
  private active = false;

  get stationName() { return this.index === 0 ? 'Radio aus' : STATIONS[this.index - 1].name; }

  /** Nächster Sender (nach dem letzten: aus). Muss aus einem Tastendruck heraus aufgerufen werden. */
  next() {
    this.index = (this.index + 1) % (STATIONS.length + 1);
    this.stepNo = 0;
    if (this.index > 0) this.ensureContext();
    this.syncTimer();
  }

  /** Radio läuft nur im Auto. */
  setActive(on: boolean) {
    if (this.active === on) return;
    this.active = on;
    this.syncTimer();
  }

  private ensureContext() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.18 * this.vol;
    this.master.connect(this.ctx.destination);
  }

  private syncTimer() {
    const run = this.active && this.index > 0 && !!this.ctx;
    if (run && !this.timer) {
      this.nextTime = this.ctx!.currentTime + 0.1;
      this.timer = window.setInterval(() => this.schedule(), 100);
    } else if (!run && this.timer) {
      clearInterval(this.timer);
      this.timer = 0;
    }
  }

  private schedule() {
    const ctx = this.ctx!, st = STATIONS[this.index - 1];
    const eighth = 60 / st.bpm / 2;
    while (this.nextTime < ctx.currentTime + 0.35) {
      const s = stepAt(st, this.stepNo);
      const t = this.nextTime;
      if (s.bass !== null) this.tone(midiToFreq(s.bass), t, eighth * 0.9, st.wave === 'sawtooth' ? 'sawtooth' : 'triangle', 0.5);
      if (s.lead !== null) this.tone(midiToFreq(s.lead), t, eighth * 0.8, st.wave, 0.22);
      if (s.kick) this.kick(t);
      if (s.hat) this.hat(t);
      this.nextTime += eighth;
      this.stepNo++;
    }
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.2);
  }

  private hat(t: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * 0.04);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    src.buffer = buf;
    g.gain.value = 0.25;
    src.connect(f).connect(g).connect(this.master!);
    src.start(t);
  }
}
