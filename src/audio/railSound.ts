/**
 * Ton der Bahnen (prozedural, nachgeladen): Rollrauschen und Schienenstöße von Zug, Ringbahn und Straßenbahn,
 * Glocke am Bahnübergang, Türsignale. Reine Hilfsfunktionen oben, damit sie ohne Audio testbar sind.
 */

import { RAIL_I0, RAIL_I1, RAIL_SPAN, RAIL_Z, gapX, railState } from '../world/rail';

export type RailKind = 'train' | 'tram' | 'ring';
/** `turn`: Querbeschleunigung in der Kurve (m/s², Tempo mal Drehrate), lässt die Räder quietschen. */
export interface RailSource { x: number; z: number; speed: number; kind: RailKind; turn?: number }
export interface Crossing { x: number; z: number; closed: boolean }

/** Hörweite je Art in Metern (Straßenbahn zwischen Häusern leiser als der Fernzug). */
const REACH: Record<RailKind, number> = { train: 260, ring: 260, tram: 120 };
/** Wie laut die Art im Verhältnis ist. */
const LEVEL: Record<RailKind, number> = { train: 1, ring: 0.9, tram: 0.55 };
/** Abstand der Schienenstöße (m): Schienen sind in Stücken verlegt; bei 28 m/s gut 2 Stöße je Sekunde und Drehgestell. */
export const RAIL_JOINT = 13.2;

/** Lautstärke 0..1 einer rollenden Bahn aus Abstand und Tempo. */
export function railGain(dist: number, speed: number, kind: RailKind): number {
  if (!Number.isFinite(dist) || speed < 0.3) return 0;
  const near = Math.max(0, 1 - dist / REACH[kind]) ** 1.6;
  const fast = Math.min(1, 0.25 + speed / 20);
  return near * fast * LEVEL[kind];
}

/** Lautstärke 0..1 des Kurvenquietschens: erst ab etwa 1,5 m/s² Querbeschleunigung, voll bei 4,5. */
export const squealLevel = (turn: number) => Math.max(0, Math.min(1, (turn - 1.5) / 3));

/** Schienenstöße je Sekunde und Drehgestell. */
export const clackRate = (speed: number) => Math.max(0, speed) / RAIL_JOINT;

/** Lautstärke 0..1 der Bahnübergangsglocke (hörbar bis etwa 130 m). */
export const bellGain = (dist: number) => (Number.isFinite(dist) ? Math.max(0, 1 - dist / 130) ** 1.5 : 0);

/** Die lauteste Quelle (für Rollrauschen und Stöße): Lautstärke, Tempo und Art. */
export function loudest(list: readonly RailSource[], px: number, pz: number): { gain: number; speed: number; kind: RailKind } {
  let best = { gain: 0, speed: 0, kind: 'train' as RailKind };
  for (const s of list) {
    const g = railGain(Math.hypot(s.x - px, s.z - pz), s.speed, s.kind);
    if (g > best.gain) best = { gain: g, speed: s.speed, kind: s.kind };
  }
  return best;
}

/** Was der Ton von den Bahnen braucht: je System Tempo und Wagenlage (Zug, Straßenbahn, Ringbahn). */
interface RailCarish { x: number; z: number; heading?: number }
export interface RailWorld {
  trains: readonly { speed: number; cars: readonly RailCarish[] }[];
  trams: readonly { speed: number; cars: readonly RailCarish[] }[];
  rings: readonly { speed: number; cars: readonly RailCarish[] }[];
  /** Weitere läutende Übergänge (Bonn) */ bells?: readonly Crossing[];
}

/** Der dem Hörer nächste Wagen eines Systems als Klangquelle (Bahnen sind lang: der nächste Wagen zählt, nicht der erste). */
function nearestCar(cars: readonly RailCarish[], px: number, pz: number): RailCarish | null {
  let best: RailCarish | null = null, bd = Infinity;
  for (const c of cars) { const d = Math.hypot(c.x - px, c.z - pz); if (d < bd) { bd = d; best = c; } }
  return best;
}

/** Drehrate je Wagen (geglättet), Schlüssel ist das Wagenobjekt. */
const turnMemory = new WeakMap<object, { h: number; rate: number }>();
function turnOf(c: RailCarish, speed: number, dt: number): number {
  if (c.heading === undefined || dt <= 0) return 0;
  const m = turnMemory.get(c);
  if (!m) { turnMemory.set(c, { h: c.heading, rate: 0 }); return 0; }
  const d = Math.atan2(Math.sin(c.heading - m.h), Math.cos(c.heading - m.h));
  m.h = c.heading;
  m.rate += (Math.abs(d) / dt - m.rate) * Math.min(1, dt * 3);
  return m.rate * speed;
}

/** Klangquellen aus allen Bahnen. */
export function railSources(w: RailWorld, px: number, pz: number, dt = 0): RailSource[] {
  const out: RailSource[] = [];
  const add = (list: RailWorld['trains'], kind: RailKind) => {
    for (const t of list) { const c = nearestCar(t.cars, px, pz); if (c) out.push({ x: c.x, z: c.z, speed: t.speed, kind, turn: kind === 'train' ? 0 : turnOf(c, t.speed, dt) }); }
  };
  add(w.trains, 'train'); add(w.trams, 'tram'); add(w.rings, 'ring');
  return out;
}

const BELL_PERIOD = 0.46;

export class RailAudio {
  private rumble: GainNode;
  private rumbleLp: BiquadFilterNode;
  private noise: AudioBuffer;
  private clackPhase = 0;
  private lastX = new WeakMap<object, number>();
  private bellT = 0;
  private level = 0;
  private squeal: GainNode;
  private squealOsc: OscillatorNode;
  private squealLevel = 0;

  constructor(private ctx: AudioContext, private out: AudioNode) {
    // Brownsches Rauschen: tiefes, gleichmäßiges Rollen
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    this.noise = buf;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    this.rumbleLp = ctx.createBiquadFilter(); this.rumbleLp.type = 'lowpass'; this.rumbleLp.frequency.value = 200;
    this.rumble = ctx.createGain(); this.rumble.gain.value = 0;
    src.connect(this.rumbleLp).connect(this.rumble).connect(out);
    src.start();
    // Kurvenquietschen: hoher, leicht schwankender Ton durch ein enges Bandpassfilter
    this.squealOsc = ctx.createOscillator(); this.squealOsc.type = 'sawtooth'; this.squealOsc.frequency.value = 2000;
    const sb = ctx.createBiquadFilter(); sb.type = 'bandpass'; sb.frequency.value = 2400; sb.Q.value = 6;
    this.squeal = ctx.createGain(); this.squeal.gain.value = 0;
    this.squealOsc.connect(sb).connect(this.squeal).connect(out);
    this.squealOsc.start();
  }

  /** Kurzer Schlag (Schienenstoß): gefiltertes Rauschen mit schnellem Abklingen, `delay` Sekunden später. */
  private clack(gain: number, freq: number, delay = 0) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
    src.connect(bp).connect(g).connect(this.out);
    src.start(t, Math.random() * 1.5, 0.09);
  }

  /** Glockenschlag: zwei Sinustöne mit langem Abklingen. */
  private bell(gain: number) {
    const ctx = this.ctx, t = ctx.currentTime;
    for (const [f, k] of [[1480, 1], [2960, 0.35]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(gain * 0.22 * k, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.38);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.4);
    }
  }

  private tone(f: number, at: number, len: number, gain: number) {
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }

  /** Dumpfes Rumpeln, wenn Räder über einen Bahnübergang oder eine Weiche gehen. */
  rumbleHit(gain: number) {
    if (gain <= 0.02) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * 0.9, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    src.connect(lp).connect(g).connect(this.out); src.start(t, Math.random() * 1.2, 0.5);
    this.clack(gain * 0.5, 520); this.clack(gain * 0.4, 640, 0.07); this.clack(gain * 0.4, 560, 0.15);
  }

  /** Straßenbahnklingel: zwei helle Schläge. */
  tramBell(gain: number) {
    if (gain <= 0.02) return;
    for (const at of [0, 0.16]) for (const [f, k] of [[1320, 1], [2640, 0.4], [3960, 0.2]] as const) {
      const ctx = this.ctx, t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(gain * 0.12 * k, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.32);
    }
  }

  /** Druckluft der Bustüren: Zischen beim Öffnen, kürzer und mit Schlag beim Schließen. */
  doorHiss(open: boolean, gain: number) {
    if (gain <= 0.02) return;
    const ctx = this.ctx, t = ctx.currentTime, len = open ? 0.7 : 0.45;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * 0.5, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(hp).connect(g).connect(this.out); src.start(t, Math.random() * 1.2, len + 0.05);
    if (!open) this.clack(gain * 0.35, 300, 0.4);
  }

  /** Bus öffnet oder schließt die Türen bei (x, z): hörbar bis etwa 70 m. */
  busDoors(open: boolean, x: number, z: number, px: number, pz: number) {
    this.doorHiss(open, Math.max(0, 1 - Math.hypot(x - px, z - pz) / 70) ** 1.3);
  }

  /** Türsignal: Öffnen = zwei fallende Töne, Schließen = drei schnelle Pieptöne. `gain` 0..1 (Abstand). */
  chime(kind: 'open' | 'close', gain: number) {
    if (gain <= 0.01) return;
    if (kind === 'open') { this.tone(988, 0, 0.45, 0.09 * gain); this.tone(740, 0.28, 0.55, 0.09 * gain); }
    else for (let k = 0; k < 3; k++) this.tone(1175, k * 0.17, 0.12, 0.07 * gain);
  }

  /** Je Bild: Rollrauschen und Stöße der lautesten Bahn, Glocke am nächsten geschlossenen Übergang. `inside`: Hörer fährt selbst mit. */
  update(dt: number, px: number, pz: number, sources: readonly RailSource[], crossings: readonly Crossing[], inside: boolean) {
    const l = inside ? { gain: 0.85, speed: Math.max(0, ...sources.map((s) => s.speed)), kind: 'train' as RailKind } : loudest(sources, px, pz);
    this.level += (l.gain - this.level) * Math.min(1, dt * 4);
    this.rumble.gain.value = this.level * 0.5;
    this.rumbleLp.frequency.value = (inside ? 140 : 170) + Math.min(l.speed, 30) * 14;
    if (l.gain > 0.02) {
      this.clackPhase += clackRate(l.speed) * dt;
      if (this.clackPhase >= 1) {
        this.clackPhase -= 1;
        const g = l.gain * (inside ? 0.5 : 0.9) * (l.kind === 'tram' ? 0.7 : 1);
        this.clack(g * 0.35, 900); this.clack(g * 0.28, 760, 0.09); // zwei Drehgestelle hintereinander
      }
      if (this.clackPhase > 1) this.clackPhase = 0;
    } else this.clackPhase = 0;
    let sq = 0;
    for (const s of sources) if (s.turn) sq = Math.max(sq, railGain(Math.hypot(s.x - px, s.z - pz), s.speed, s.kind) * squealLevel(s.turn));
    this.squealLevel += (sq - this.squealLevel) * Math.min(1, dt * 6);
    this.squeal.gain.value = this.squealLevel * 0.05;
    this.squealOsc.frequency.value = 1800 + Math.min(30, Math.max(...sources.map((s) => s.speed), 0)) * 30 + Math.sin(this.bellT * 40) * 60;
    let bell = 0;
    for (const c of crossings) if (c.closed) bell = Math.max(bell, bellGain(Math.hypot(c.x - px, c.z - pz)));
    if (bell > 0.02) {
      this.bellT -= dt;
      if (this.bellT <= 0) { this.bellT = BELL_PERIOD; this.bell(bell); }
    } else this.bellT = 0;
  }

  /** Je Bild aus der Spielwelt: sammelt Quellen und geschlossene Übergänge, dann `update`. */
  tick(dt: number, px: number, pz: number, w: RailWorld, inside: boolean) {
    const crossings: Crossing[] = [...(w.bells ?? [])];
    for (let k = RAIL_I0; k <= RAIL_I1; k++) if (railState.closed.has(k)) crossings.push({ x: gapX(k), z: RAIL_Z + RAIL_SPAN / 2, closed: true });
    this.update(dt, px, pz, railSources(w, px, pz, dt), crossings, inside);
    for (const t of w.trains) for (const c of t.cars) { // Räder gehen über einen Bahnübergang: Rumpeln
      const prev = this.lastX.get(c);
      this.lastX.set(c, c.x);
      if (prev === undefined || Math.abs(c.x - prev) > 20) continue;
      for (let k = RAIL_I0; k < RAIL_I1; k++) {
        const gx = gapX(k);
        if ((prev - gx) * (c.x - gx) <= 0 && prev !== c.x) this.rumbleHit(railGain(Math.hypot(gx - px, c.z - pz), Math.max(t.speed, 6), 'train') * (inside ? 0.6 : 1));
      }
    }
  }

  /** Türsignal an einer Haltestelle bei (x, z): leiser mit Abstand zum Hörer (hörbar bis etwa 90 m). */
  doorChime(open: boolean, x: number, z: number, px: number, pz: number) {
    this.chime(open ? 'open' : 'close', Math.max(0, 1 - Math.hypot(x - px, z - pz) / 90));
  }
}
