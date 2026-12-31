import { freq } from './klang';

/** Kurze Erkennungstöne vor Meldungen, direkt im laufenden Kontext. */
export type Zeichen = 'verkehr' | 'eil' | 'warnung' | 'nachrichten' | 'sender' | 'werbung';
const ZEICHEN: Record<Zeichen, { t: OscillatorType; n: readonly (readonly [t: number, d: number, n: number])[] }> = {
  verkehr: { t: 'triangle', n: [[0, 0.16, 72], [0.16, 0.16, 76], [0.32, 0.16, 79], [0.48, 0.5, 84]] }, eil: { t: 'sawtooth', n: [[0, 0.11, 76], [0.15, 0.11, 76], [0.3, 0.11, 76], [0.45, 0.45, 81], [0.45, 0.45, 69]] },
  warnung: { t: 'square', n: [[0, 0.38, 69], [0.42, 0.38, 64], [0.84, 0.38, 69], [1.26, 0.38, 64]] }, nachrichten: { t: 'sawtooth', n: [[0, 0.2, 60], [0, 0.2, 67], [0.24, 0.2, 65], [0.24, 0.2, 72], [0.48, 0.75, 67], [0.48, 0.75, 76], [0.48, 0.75, 79]] },
  sender: { t: 'triangle', n: [[0, 0.12, 67], [0.12, 0.12, 71], [0.24, 0.12, 74], [0.36, 0.6, 79], [0.36, 0.6, 71]] }, werbung: { t: 'sine', n: [[0, 0.5, 84], [0.18, 0.6, 79]] },
};
/** Dauer (s) des Zeichens. */
export function zeichen(c: BaseAudioContext, ziel: AudioNode, art: Zeichen): number {
  const z = ZEICHEN[art]; let ende = 0;
  for (const [t0, d, n] of z.n) { const t = c.currentTime + 0.03 + t0, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = z.t; o.frequency.value = freq(n); lp.type = 'lowpass'; lp.frequency.value = 3200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.012); g.gain.setValueAtTime(0.2, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.18); o.connect(lp).connect(g).connect(ziel); o.start(t); o.stop(t + d + 0.2); ende = Math.max(ende, t0 + d + 0.2); }
  return ende;
}
