/** Baulärm: Presslufthammer, Rüttelplatte, Bagger, Walze und Laubbläser als kurze, einmal berechnete Schleifen; lauter wird immer nur die nächste Maschine jeder Art. */
import type { Laerm } from '../bonn/werktag';

type Art = Laerm['art'];
/** Lautstärke aus der Nähe und Reichweite (m). */
const LAUT: Record<Art, [number, number]> = { hammer: [0.34, 90], platte: [0.26, 60], bagger: [0.2, 60], walze: [0.18, 50], blaeser: [0.2, 60] };

/** Eine Sekunde Klang je Maschine, an den Enden passend (alle Frequenzen ganzzahlig). Rein, testbar. */
export function laermSchleife(art: Art, rate: number): Float32Array {
  const n = rate, naht = Math.floor(rate * 0.02), roh = new Float32Array(n + naht); let saat = 7, tief = 0, tiefer = 0; const rauschen = () => { saat = (saat * 16807) % 2147483647; return (saat / 2147483647) * 2 - 1; }, sin = (f: number, t: number) => Math.sin(t * f * Math.PI * 2);
  for (let i = 0; i < roh.length; i++) {
    const t = i / rate, r = rauschen(); tief += (r - tief) * 0.18; tiefer += (r - tiefer) * 0.03; let v = 0;
    if (art === 'hammer') { const p = (t * 19) % 1; v = Math.exp(-p * 13) * (r * 0.75 + sin(620, t) * 0.4 + sin(1490, t) * 0.25) + tief * 0.25 * (p < 0.5 ? 1 : 0.4); }
    else if (art === 'platte') { const p = (t * 63) % 1; v = Math.exp(-p * 5) * (tief * 1.6 + sin(95, t) * 0.5) + tiefer * 1.5; }
    else if (art === 'bagger') v = (sin(36, t) + sin(72, t) * 0.6 + sin(109, t) * 0.35) * 0.35 + tiefer * 1.8 + tief * 0.2 * (1 + sin(18, t));
    else if (art === 'walze') v = (sin(41, t) + sin(82, t) * 0.7) * 0.3 + tiefer * 2.2 * (1 + 0.5 * sin(41, t));
    else v = (tief - tiefer) * 1.3 + (sin(181, t) + sin(362, t) * 0.5 + sin(543, t) * 0.4) * 0.16;
    roh[i] = Math.max(-1, Math.min(1, v));
  }
  const out = roh.slice(0, n); for (let i = 0; i < naht; i++) out[i] = roh[i] * (i / naht) + roh[n + i] * (1 - i / naht); return out; // das Ende blendet in den Anfang über
}

export class Baulaerm {
  private stimmen = new Map<Art, { gain: GainNode; quelle: AudioBufferSourceNode; still: number }>();
  update(dt: number, audio: { ctx: AudioContext; out: AudioNode } | null, px: number, pz: number, laerm: Iterable<Laerm>, dumpf: boolean) {
    if (!audio) return; const nah = new Map<Art, number>(); for (const l of laerm) { const d = Math.hypot(l.x - px, l.z - pz); if (d < LAUT[l.art][1] && d < (nah.get(l.art) ?? Infinity)) nah.set(l.art, d); }
    for (const art of nah.keys()) if (!this.stimmen.has(art)) { const { ctx } = audio, b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); b.getChannelData(0).set(laermSchleife(art, ctx.sampleRate)); const quelle = ctx.createBufferSource(), gain = ctx.createGain(); quelle.buffer = b; quelle.loop = true; gain.gain.value = 0; quelle.connect(gain).connect(audio.out); quelle.start(); this.stimmen.set(art, { gain, quelle, still: 0 }); }
    for (const [art, s] of this.stimmen) { const d = nah.get(art), [l, weit] = LAUT[art], ziel = d === undefined ? 0 : (l * Math.pow(1 - d / weit, 1.5) * (dumpf ? 0.3 : 1)) / (1 + d * 0.05); s.gain.gain.setTargetAtTime(ziel, audio.ctx.currentTime, 0.12); s.still = ziel ? 0 : s.still + dt; if (s.still > 3) { s.quelle.stop(); s.gain.disconnect(); this.stimmen.delete(art); } }
  }
}
