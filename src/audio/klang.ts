/**
 * Klangerzeugung fürs Radio, rein: rechnet einen Abschnitt eines Stücks Ton für Ton in zwei Kanäle (Schwingungen, Filter, Hall, Echo, Gitarrenverstärker).
 * Läuft in `klang.worker.ts`, damit das Spiel davon nichts merkt; Web Audio brauchte für dieselben Klänge ein Vielfaches der Zeit.
 */
import { sekunden, zufall, type Abschnitt, type Note, type Stil, type Stueck } from './musik';

export const freq = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const RATE = 44100;
/** Ausklang (s) hinter dem Ende eines Abschnitts: Der nächste setzt darüber ein. */
export const AUSKLANG = 2.2;
const { PI, sin, exp, tanh, min, max, floor } = Math, ZWEIPI = 2 * PI;

/** Hall- und Echoanteil je Stil und Gesamtpegel (abgeglichen auf gleiche Lautheit). */
const MISCHUNG: Record<Stil, { hall: number; echo: number; pegel: number }> = {
  pop: { hall: 0.2, echo: 0.3, pegel: 1.2 }, synth: { hall: 0.26, echo: 0.45, pegel: 1.25 }, lofi: { hall: 0.16, echo: 0.2, pegel: 1.7 }, rock: { hall: 0.12, echo: 0.12, pegel: 0.85 }, klassik: { hall: 0.34, echo: 0, pegel: 1.8 }, bett: { hall: 0.16, echo: 0.2, pegel: 1.8 },
};

/** Sprungstelle einer Kippschwingung glätten (gegen Spiegelfrequenzen). */
const glatt = (p: number, i: number) => { if (p < i) { const q = p / i; return q + q - q * q - 1; } if (p > 1 - i) { const q = (p - 1) / i; return q * q + q + q + 1; } return 0; };
type Welle = 'saege' | 'eck' | 'drei' | 'sinus';
/** Schwingung auf `o` addieren; `vib` = Tiefe des Vibratos (Anteil der Frequenz), blendet sich ein. */
function schwinge(o: Float32Array, w: Welle, f: number, v: number, phase = 0, vib = 0) {
  let p = phase; const i0 = f / RATE; for (let k = 0; k < o.length; k++) {
    const i = vib ? i0 * (1 + vib * min(1, k / 13000) * sin(k * 7.8e-4)) : i0;
    o[k] += v * (w === 'saege' ? 2 * p - 1 - glatt(p, i) : w === 'eck' ? (p < 0.5 ? 1 : -1) + glatt(p, i) - glatt((p + 0.5) % 1, i) : w === 'drei' ? 1 - 4 * Math.abs(p - 0.5) : sin(ZWEIPI * p)); p += i; if (p >= 1) p -= 1;
  }
}
/** Tief-, Hoch- oder Bandpass mit wandernder Eckfrequenz. */
function filter(o: Float32Array, art: 't' | 'h' | 'b', f: number | ((t: number) => number), q = 0.7) {
  let a = 0, b = 0, g = 0, d = 0; const k = 1 / q; for (let i = 0; i < o.length; i++) {
    if (!(i & 31) && (typeof f === 'function' || !i)) { g = Math.tan(PI * min(0.46, (typeof f === 'function' ? f(i / RATE) : f) / RATE)); d = 1 / (1 + g * (g + k)); }
    const h = (o[i] - (g + k) * a - b) * d, m = g * h + a, t = g * m + b; a = g * h + m; b = g * m + t; o[i] = art === 't' ? t : art === 'h' ? h : m * k;
  }
}
/** Hüllkurve: ansteigen, halten, ausklingen. */
function huelle(o: Float32Array, an: number, halt: number, ab: number, v = 1) { const a = max(1, an * RATE), h = max(a, halt * RATE), r = 5 / (ab * RATE); for (let i = 0; i < o.length; i++) o[i] *= v * (i < a ? i / a : i < h ? 1 : exp(-(i - h) * r)); }
/** Angeschlagen: klingt sofort ab. */
function abkling(o: Float32Array, an: number, ab: number, v = 1) { const a = max(1, an * RATE), r = 5 / (ab * RATE); for (let i = 0; i < o.length; i++) o[i] *= v * min(1, i / a) * exp(-i * r); }
/** Gleitend von `a` nach `b` in `t` Sekunden. */
const gleite = (a: number, b: number, t: number) => (x: number) => (x >= t ? b : a * (b / a) ** (x / t));

class Raum {
  private k: { b: Float32Array; i: number; f: number }[][]; private a: { b: Float32Array; i: number }[][];
  constructor() { const m = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116], p = [556, 441, 341, 225]; this.k = [0, 23].map((s) => m.map((n) => ({ b: new Float32Array(n + s), i: 0, f: 0 }))); this.a = [0, 23].map((s) => p.map((n) => ({ b: new Float32Array(n + s), i: 0 }))); }
  /** Hall von `e` auf `z` addieren. */
  rechne(e: Float32Array, z: Float32Array, seite: 0 | 1, v: number) {
    const out = new Float32Array(e.length); for (const c of this.k[seite]) { const { b } = c; let { i, f } = c; for (let n = 0; n < e.length; n++) { const y = b[i]; f = y * 0.7 + f * 0.3; b[i] = e[n] + f * 0.83; if (++i === b.length) i = 0; out[n] += y; } }
    for (const c of this.a[seite]) { const { b } = c; let { i } = c; for (let n = 0; n < e.length; n++) { const y = b[i], x = out[n]; b[i] = x + y * 0.5; out[n] = y - x; if (++i === b.length) i = 0; } } for (let n = 0; n < e.length; n++) z[n] += out[n] * v * 0.12;
  }
}

/** Klang einer Note ohne Stärke; `hell` = Anschlag in Stufen, wo er die Farbe ändert. */
function ton(n: Note, d: number, stil: Stil, hell: number, r: () => number): Float32Array {
  const f = freq(n.n), neu = (s: number) => new Float32Array(Math.ceil(s * RATE)), rausch = (s: number) => { const o = neu(s); for (let i = 0; i < o.length; i++) o[i] = r() * 2 - 1; return o; }, plus = (a: Float32Array, b: Float32Array, v = 1) => { for (let i = 0; i < min(a.length, b.length); i++) a[i] += b[i] * v; return a; };
  const fall = (s: number, f0: number, f1: number, tf: number, ab: number) => { const o = neu(s), g = gleite(f0, f1, tf); let p = 0; for (let i = 0; i < o.length; i++) { o[i] = sin(p); p += (ZWEIPI * g(i / RATE)) / RATE; } abkling(o, 0.001, ab); return o; };
  switch (n.i) {
    case 'kick': { if (stil === 'lofi') return fall(0.36, 120, 43, 0.1, 0.34); const o = fall(0.34, 190, 47, 0.09, 0.3), k = rausch(0.02); filter(k, 't', 4000); abkling(k, 0.0005, 0.015, 0.6); return plus(o, k); }
    case 'snare': { const lang = stil === 'synth' ? 0.42 : stil === 'rock' ? 0.28 : 0.2, o = rausch(lang); filter(o, stil === 'lofi' ? 'b' : 'h', stil === 'lofi' ? 1900 : 1300); abkling(o, 0.001, lang * 0.95, stil === 'lofi' ? 0.9 : 0.6); return plus(o, fall(0.18, 250, 170, 0.07, 0.16), 0.7); }
    case 'clap': { const o = neu(0.24); for (const [t, ab] of [[0, 0.02], [0.011, 0.02], [0.024, 0.19]]) { const k = rausch(0.2); filter(k, 'b', 1500, 1.2); abkling(k, 0.0005, ab); const s = floor(t * RATE); for (let i = 0; i < k.length && i + s < o.length; i++) o[i + s] += k[i]; } return o; }
    case 'hat': case 'offen': case 'becken': { const l = n.i === 'hat' ? 0.07 : n.i === 'offen' ? 0.28 : 1.9, o = rausch(l); if (n.i === 'becken') { const m = neu(l); for (const q of [3170, 4210, 5330, 6470, 7750]) schwinge(m, 'eck', q, 0.18, r()); plus(o, m); } filter(o, 'h', n.i === 'hat' ? 8200 : n.i === 'offen' ? 7000 : 5000); abkling(o, 0.0008, l * 0.95, 0.5); return o; }
    case 'rassel': { const o = rausch(0.08); filter(o, 'b', 6200, 1.4); huelle(o, 0.02, 0.025, 0.04, 0.7); return o; }
    case 'tom': return fall(0.36, f * 1.7, f * 0.8, 0.16, 0.34);
    case 'bass': { const o = neu(d + 0.08); schwinge(o, 'saege', f, 0.5); schwinge(o, 'eck', f, 0.18, 0.2); filter(o, 't', gleite(1700, 380, 0.22), 1.6); schwinge(o, 'sinus', f, 0.55); huelle(o, 0.006, d * 0.88, 0.07); return o; }
    case 'sub': { const o = neu(d + 0.12); schwinge(o, 'drei', f, 0.6); schwinge(o, 'sinus', f, 0.5); filter(o, 't', 500); huelle(o, 0.01, d * 0.85, 0.12); return o; }
    case 'flaeche': { const o = neu(d + 0.4); for (const q of [-0.0052, 0.0004, 0.0047]) schwinge(o, 'saege', f * (1 + q), 0.32, r()); const oben = stil === 'synth' ? 2600 : 1500; filter(o, 't', (t) => 600 + (oben - 600) * min(1, t / (d * 0.6)), 0.8); huelle(o, min(0.25, d / 3), d * 0.9, 0.45); return o; }
    case 'zupf': { const o = neu(max(0.36, d + 0.1)), lofi = stil === 'lofi'; schwinge(o, lofi ? 'drei' : 'eck', f, lofi ? 0.9 : 0.4); if (!lofi) schwinge(o, 'saege', f * 1.004, 0.4, 0.3); filter(o, 't', gleite(min(9000, f * 8), f * 1.5, 0.24), 1.1); abkling(o, 0.003, max(0.34, d)); return o; }
    case 'epiano': { const o = neu(d + 0.5); let p = 0; const i0 = (ZWEIPI * f) / RATE; for (let i = 0; i < o.length; i++) { const t = i / RATE, m = (1.5 * hell) * exp(-t * 3.5) + 0.12; o[i] = sin(p + m * sin(p)) * 0.8 + sin(p * 14) * 0.09 * exp(-t * 16) * hell; p += i0; } const trem = r() * 6; for (let i = 0; i < o.length; i++) o[i] *= 1 + 0.12 * sin(trem + i * 6e-4); huelle(o, 0.004, d, 0.45); for (let i = 0; i < o.length; i++) o[i] *= exp((-i / RATE) * 1.1); return o; }
    case 'gitarre': case 'stumm': { const st = n.i === 'stumm', o = neu(st ? 0.16 : d + 0.12); schwinge(o, 'saege', f * (1 + (r() - 0.5) * 0.006), 0.6, r()); schwinge(o, 'eck', f * (1 + (r() - 0.5) * 0.005), 0.4, r()); filter(o, 't', st ? gleite(1600, 260, 0.09) : gleite(5200, 1900, 0.6), 0.8); huelle(o, 0.002, st ? 0.045 : d * 0.92, st ? 0.09 : 0.1); return o; }
    case 'melodie': { const rock = stil === 'rock', o = neu(d + 0.2); if (stil === 'pop') { schwinge(o, 'drei', f, 0.8, 0, 0.007); schwinge(o, 'eck', f * 1.003, 0.16, 0.1, 0.007); } else if (rock) { schwinge(o, 'saege', f * 2, 0.9, 0, 0.009); } else for (const q of [0.9966, 1.0034]) schwinge(o, 'saege', f * q, 0.45, r(), 0.007); filter(o, 't', rock ? gleite(3600, 2600, 0.12) : (t) => 1400 + 1900 * min(1, t / 0.12), 1.1); huelle(o, 0.014, d * 0.88, 0.17); return o; }
    case 'chor': { const q = neu(d + 0.35), o = neu(d + 0.35); for (const e of [0.9955, 1, 1.0042]) schwinge(q, 'saege', f * e, 0.4, r(), 0.006); for (const [ff, a, g] of [[680, 1, 6], [1100, 0.6, 8], [2650, 0.3, 9]]) { const b = q.slice(); filter(b, 'b', ff, g); plus(o, b, a * 1.7); } huelle(o, min(0.12, d / 3), d * 0.88, 0.32); return o; }
    case 'klavier': { const lang = max(d, 0.3) + 0.4, o = neu(lang), z = max(0.55, 3.4 - (n.n - 36) / 24), auf = max(d, 0.2) * RATE; [1, 0.55, 0.34, 0.2, 0.13, 0.08, 0.05].forEach((a, k) => { const h = k + 1, ff = f * h * Math.sqrt(1 + 0.0005 * h * h); if (ff > 9000) return; const st = a * (k < 2 ? 1 : 0.35 + hell * 0.9), r0 = (0.7 + 0.45 * k) / (z * 0.3) / RATE / 1.6, i0 = (ZWEIPI * ff) / RATE, i1 = i0 * 1.0009; for (let i = 0; i < o.length; i++) o[i] += st * exp(-i * r0) * (sin(i * i0) + (k < 3 ? 0.5 * sin(i * i1 + 1) : 0)) * 0.45; });
      const k = rausch(0.03); filter(k, 't', 900 + 2200 * hell); abkling(k, 0.0005, 0.025, 0.25 * hell); plus(o, k); for (let i = 0; i < o.length; i++) o[i] *= min(1, i / 90) * (i < auf ? 1 : exp((-(i - auf) / RATE) * 11)); return o; }
    case 'streicher': { const o = neu(d + 0.32); for (const q of [-0.0058, -0.0017, 0.0024, 0.0063]) schwinge(o, 'saege', f * (1 + q), 0.26, r(), 0.004); filter(o, 't', 1200 + 1900 * hell, 0.7); huelle(o, min(0.09, d / 4), d * 0.9, 0.28); return o; }
  }
}
/** Wohin und wie laut: Pegel, Hallanteil, Echo, Breite. `platz` weicht der Bassdrum aus. */
const PULT: Record<Note['i'], { v: number; hall?: number; echo?: number; platz?: true; pan?: (n: number) => number }> = {
  kick: { v: 0.62 }, snare: { v: 0.34, hall: 0.6 }, clap: { v: 0.34, hall: 0.5 }, hat: { v: 0.2, pan: () => 0.25 }, offen: { v: 0.2, pan: () => 0.25, hall: 0.2 }, becken: { v: 0.26, hall: 0.4, pan: () => -0.3 }, rassel: { v: 0.17, pan: () => -0.4 }, tom: { v: 0.5, hall: 0.4, pan: (n) => (45 - n) / 16 },
  bass: { v: 0.26, platz: true }, sub: { v: 0.36, platz: true }, flaeche: { v: 0.09, hall: 1, platz: true, pan: (n) => ((n % 3) - 1) * 0.6 }, zupf: { v: 0.15, hall: 0.8, echo: 1, pan: (n) => ((n % 5) - 2) * 0.16 }, epiano: { v: 0.15, hall: 0.8, pan: (n) => (n - 62) / 40 },
  gitarre: { v: 0.42 }, stumm: { v: 0.42 }, melodie: { v: 0.17, hall: 0.9, echo: 1 }, chor: { v: 0.16, hall: 1, pan: (n) => ((n % 3) - 1) * 0.35 }, klavier: { v: 0.24, hall: 0.8, pan: (n) => (n - 62) / 45 }, streicher: { v: 0.26, hall: 1, pan: (n) => (62 - n) / 26 },
};

export function rechne(s: Stueck, a: Abschnitt): { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> } {
  const beat = 60 / s.bpm, N = Math.ceil((sekunden(s, a) + AUSKLANG) * RATE), bus = () => [new Float32Array(N), new Float32Array(N)] as const, trocken = bus(), platz = bus(), hall = bus(), echo = new Float32Array(N), r = zufall(a.noten.length + s.bpm), m = MISCHUNG[s.stil], amp = s.stil === 'rock' ? bus() : null, vorrat = new Map<string, Float32Array>();
  const pumpen = s.stil === 'synth' || s.stil === 'pop' ? new Float32Array(N).fill(1) : null; if (pumpen) for (const n of a.noten) if (n.i === 'kick') { const t = floor(n.t * beat * RATE), l = floor(min(0.3, beat * 0.8) * RATE); for (let i = 0; i < l && t + i < N; i++) pumpen[t + i] = min(pumpen[t + i], 0.38 + (0.62 * i) / l); }
  const misch = (z: Float32Array, o: Float32Array, t: number, v: number) => { if (!v) return; const bis = min(o.length, N - t); for (let i = 0; i < bis; i++) z[t + i] += o[i] * v; };
  for (const n of a.noten) {
    const d = n.d * beat, hell = Math.round(n.v * 6) / 6, hart = n.i === 'gitarre' || n.i === 'stumm', p = PULT[n.i], key = `${n.i}${n.n}|${d.toFixed(2)}|${hell}`, t = floor(n.t * beat * RATE);
    const hol = (k: string) => { let o = vorrat.get(k); if (!o) vorrat.set(k, o = ton(n, d, s.stil, hell, r)); return o; };
    if (amp && (hart || n.i === 'melodie')) { misch(amp[0], hol(key), t, n.v * p.v); misch(amp[1], hol(hart ? `${key}b` : key), t + (hart ? 380 : 0), n.v * p.v); if (n.i === 'melodie') misch(echo, hol(key), t, n.v * p.v * 0.6); continue; }
    const o = hol(key), pan = max(-0.8, min(0.8, p.pan?.(n.n) ?? 0)), v = n.v * p.v * (s.stil === 'lofi' && (n.i === 'kick' || n.i === 'sub') ? 0.5 : 1), vl = v * min(1, 1 - pan), vr = v * min(1, 1 + pan), ziel = p.platz && pumpen ? platz : trocken; misch(ziel[0], o, t, vl); misch(ziel[1], o, t, vr); if (p.hall) { misch(hall[0], o, t, vl * p.hall); misch(hall[1], o, t, vr * p.hall); } if (p.echo) misch(echo, o, t, v * p.echo);
  }
  if (amp) amp.forEach((o, k) => { filter(o, 'h', 95); const mitte = o.slice(); filter(mitte, 'b', 900, 0.8); for (let i = 0; i < N; i++) o[i] = tanh((o[i] - mitte[i] * 0.3) * 9); filter(o, 't', 4200, 0.9); filter(o, 't', 5200, 0.6); for (let i = 0; i < N; i++) { trocken[k][i] += o[i] * 0.2; hall[k][i] += o[i] * 0.12; } });
  if (pumpen) for (const k of [0, 1]) for (let i = 0; i < N; i++) { trocken[k][i] += platz[k][i] * pumpen[i]; }
  if (m.echo) { const D = floor(beat * 0.75 * RATE); let f = 0; for (const k of [0, 1]) { const z = new Float32Array(N); f = 0; const V = D * (k + 1); for (let i = V; i < N; i++) { f += (echo[i - V] + (i >= 2 * D ? z[i - 2 * D] : 0) * 0.4 - f) * 0.35; z[i] = f; trocken[k][i] += f * m.echo; } } }
  const raum = new Raum(); raum.rechne(hall[0], trocken[0], 0, m.hall); raum.rechne(hall[1], trocken[1], 1, m.hall);
  if (s.stil === 'lofi') { const ende = sekunden(s, a) * RATE; for (const k of [0, 1]) { filter(trocken[k], 't', 5200); let kn = 0; for (let i = 0; i < ende; i++) { if (r() < 0.00012) kn = (r() - 0.5) * 0.3; trocken[k][i] += kn + (r() - 0.5) * 0.006; kn *= 0.8; } } }
  for (const k of [0, 1]) for (let i = 0; i < N; i++) trocken[k][i] = tanh(trocken[k][i] * m.pegel);
  return { l: trocken[0], r: trocken[1] };
}
