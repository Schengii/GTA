/** Reifenton (prozedural, nachgeladen): Quietschen auf Asphalt, Rauschen und Knirschen auf Sand, Erde und Gras. */

/** Lautstärke 0..1 des Quietschens aus Schlupf und Nässe (1 = trocken): nass rauscht es nur. */
export const screech = (slip: number, wet: number) => Math.max(0, Math.min(1, (slip - 0.12) / 0.6)) * (wet > 0.9 ? 1 : 0.35);
/** Lautstärke 0..1 des Knirschens auf losem Grund aus Tempo und Schlupf. */
export const gravel = (speed: number, slip: number) => Math.min(1, speed / 22) * 0.6 + slip * 0.4 * Math.min(1, speed / 4);

export class TireSound {
  private squeal: GainNode; private tone: OscillatorNode; private hiss: GainNode; private grit: GainNode;
  constructor(ctx: AudioContext, out: AudioNode, private clock = () => ctx.currentTime) {
    const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filter = (type: BiquadFilterType, f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const gain = () => { const g = ctx.createGain(); g.gain.value = 0; return g; };
    // Quietschen: schmal gefilterter Sägezahn, dazu Rauschen im selben Band
    this.tone = ctx.createOscillator(); this.tone.type = 'sawtooth'; this.tone.frequency.value = 780;
    this.squeal = gain(); this.hiss = gain(); this.grit = gain();
    this.tone.connect(filter('bandpass', 1500, 3)).connect(this.squeal).connect(out);
    src.connect(filter('bandpass', 1700, 1.6)).connect(this.hiss).connect(out);
    src.connect(filter('lowpass', 620, 0.7)).connect(this.grit).connect(out);
    this.tone.start(); src.start();
  }
  /** Je Bild: Quietschen und Knirschen 0..1. */
  set(squeal: number, grit: number, speed: number) {
    const t = this.clock();
    this.tone.frequency.setTargetAtTime(680 + Math.min(30, speed) * 11 + Math.sin(t * 31) * 26, t, 0.05);
    this.squeal.gain.setTargetAtTime(squeal * 0.05, t, 0.05);
    this.hiss.gain.setTargetAtTime(squeal * 0.09, t, 0.05);
    this.grit.gain.setTargetAtTime(grit * 0.12, t, 0.08);
  }
}
