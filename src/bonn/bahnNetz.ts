/**
 * Stadt- und Straßenbahn in Bonn, der reine Teil ohne Bild (Test `bahnNetz.test.ts`): liest das Liniennetz (`public/bonn/bahn.bin`, `scripts/bonn/linien.mjs`),
 * kennt je Fahrtrichtung Verlauf, Schienenhöhe, Höchsttempo und Halte und lässt die Züge fahren. Alle Züge des Netzes laufen immer mit (Liste von Zahlen,
 * kaum Rechenzeit), nur um den Spieler herum achten sie auf Ampeln, Autos und Menschen.
 */
import { CHUNK_SIZE } from '../world/dims';
import { Reader } from './format';
import { bonnGround, bonnSurface } from './region';

/** Bits je Punkt des Verlaufs. */
export const Art = { tunnel: 1, bruecke: 2, pflaster: 4 } as const;
export interface Halt { s: number; /** Bahnsteig in Fahrtrichtung: 1 = links, -1 = rechts */ seite: 1 | -1; name: string; /** Haltestelle im Tunnel */ tief: boolean }
export interface Pt3 { x: number; y: number; z: number }

/** Zugarten: Wagenteile (Länge m), Lücke am Gelenk, Breite, Fußboden und Drehzapfen des Kopfs (Mitte = 0), wie `NF` und `SB` in `bonn_bahn.py`. */
export const WAGEN = {
  nf: { teile: ['kopf', 'mitte', 'kopf'], len: [10.6, 5.4, 10.6], gelenk: 0.7, breit: 2.4, boden: 0.4, zapfen: [3.35, -0.3], tueren: { kopf: [2.35, -2.9], mitte: [0] as number[] } },
  sb: { teile: ['kopf', 'kopf'], len: [13.2, 13.2], gelenk: 0.7, breit: 2.65, boden: 1.0, zapfen: [3.4, -6.95], tueren: { kopf: [2.3, -3.3], mitte: [] as number[] } },
} as const;
export type Bauart = keyof typeof WAGEN;
export const zugLaenge = (b: Bauart) => WAGEN[b].len.reduce((s: number, l) => s + l, 0) + WAGEN[b].gelenk * (WAGEN[b].len.length - 1);

/** Abstand der Stützpunkte (m), Bremsen und Beschleunigen (m/s²), Aufenthalt am Halt und am Ende der Fahrt (s), Folge der Züge je Linie und Richtung (s). */
const STEP = 4, BREMSE = 1.1, GAS = 1.0, NOT = 3.2, HALT = 16, WENDE = 24, TAKT = 270;
const V_STRASSE = 11, V_BAHN = 16.5, QUER = 0.9;
/** So weit (m) hinter dem Portal steht in den Kacheln noch eine Röhre; dahinter gilt allein der Verlauf. */
export const STUMPF = 62;
const hyp = Math.hypot;

export class Kurs {
  readonly n: number;
  readonly x: Float32Array; readonly y: Float32Array; readonly z: Float32Array; readonly s: Float32Array; readonly art: Uint8Array;
  /** Meter bis zum nächsten Portal, 0 im Freien. */
  readonly tief: Float32Array;
  /** Tempo je Punkt: Bögen, Straße, Bremsweg davor. */
  readonly v: Float32Array;
  readonly halte: Halt[];
  /** Fahrt der Gegenrichtung derselben Linie. */
  gegen: Kurs | null = null;
  /** Haltelinien mit Ampel und Übergänge über Straßen, sobald das Straßennetz da ist. */
  ampeln: { s: number; axis: 'x' | 'z' }[] = [];
  readonly bauart: Bauart;
  /** Gemessene Höhe des Gleises (NaN = Kachel fehlt noch). */
  private readonly mess: Float32Array;
  /** Fertig gemittelte Schienenhöhe (NaN = noch nicht alle Kacheln ringsum da). */
  private readonly fest: Float32Array;
  constructor(readonly linie: string, readonly von: string, readonly nach: string, readonly farbe: number, p: readonly number[], art: readonly number[], halte: readonly { s: number; seite: number; name: string }[]) {
    const X: number[] = [], Y: number[] = [], Z: number[] = [], S: number[] = [], A: number[] = []; let s = 0;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] / 100, y = p[i + 1] / 100, z = p[i + 2] / 100; if (!i) { X.push(x); Y.push(y); Z.push(z); S.push(0); A.push(art[0]); continue; }
      const ax = p[i - 3] / 100, ay = p[i - 2] / 100, az = p[i - 1] / 100, d = hyp(x - ax, z - az), n = Math.max(1, Math.ceil(d / STEP));
      for (let k = 1; k <= n; k++) { X.push(ax + ((x - ax) * k) / n); Y.push(ay + ((y - ay) * k) / n); Z.push(az + ((z - az) * k) / n); S.push(s + (d * k) / n); A.push(art[i / 3]); } s += d;
    }
    this.n = X.length; this.x = Float32Array.from(X); this.z = Float32Array.from(Z); this.s = Float32Array.from(S); this.art = Uint8Array.from(A); this.mess = new Float32Array(this.n).fill(NaN); this.fest = this.mess.slice(); this.bauart = /^6[125]$/.test(linie) ? 'nf' : 'sb';
    this.y = glatt(Y, S); this.tief = new Float32Array(this.n);
    for (const d of [1, -1]) { let t = 0; for (let i = d > 0 ? 0 : this.n - 1; i >= 0 && i < this.n; i += d) { t = A[i] & Art.tunnel ? t + Math.abs(S[i] - (S[i - d] ?? S[i])) : 0; this.tief[i] = d > 0 ? t : Math.min(this.tief[i], t); } }
    const L = zugLaenge(this.bauart), roh = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) { // Bogen über 12 m beiderseits
      const a = Math.max(0, i - 3), b = Math.min(this.n - 1, i + 3), h1 = Math.atan2(X[i] - X[a], Z[i] - Z[a]), h2 = Math.atan2(X[b] - X[i], Z[b] - Z[i]), k = a === i || b === i ? 0 : Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) / ((S[b] - S[a]) / 2 || 1);
      roh[i] = Math.max(3.6, Math.min(A[i] & Art.pflaster ? V_STRASSE : V_BAHN, k > 1e-4 ? Math.sqrt(QUER / k) : 99));
    }
    this.v = new Float32Array(this.n); let von0 = 0; for (let i = 0; i < this.n; i++) { while (S[i] - S[von0] > L) von0++; let m = Infinity; for (let j = von0; j <= i; j++) m = Math.min(m, roh[j]); this.v[i] = m; } // der letzte Wagen muss auch durch den Bogen
    for (let i = this.n - 2; i >= 0; i--) this.v[i] = Math.min(this.v[i], Math.sqrt(this.v[i + 1] ** 2 + 2 * BREMSE * (S[i + 1] - S[i])));
    this.halte = halte.map((h) => ({ s: Math.min(h.s, this.s[this.n - 1]), seite: h.seite === 1 ? -1 as const : 1 as const, name: h.name, tief: this.tief[this.index(h.s)] > STUMPF }));
  }
  get laenge() { return this.s[this.n - 1]; }
  /** Stützpunkt vor `s`. */
  index(s: number): number { let a = 0, b = this.n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (this.s[m] <= s) a = m; else b = m - 1; } return Math.max(0, a); }
  /** Schienenoberkante an einem Stützpunkt: Verlauf plus mittlere Abweichung der gebauten Gleise ringsum (einzelne Ausreißer an Trogrändern zählen nicht). */
  schiene(i: number): number {
    const f = this.fest[i]; if (f === f) return f; if (!this.tief[i] && !this.da(i)) return this.y[i];
    const y = this.mittel(i); let alle = true; for (let j = Math.max(0, i - 2); j <= Math.min(this.n - 1, i + 2); j++) if (this.tief[j] <= STUMPF && !this.da(j)) alle = false; if (alle && (this.tief[i] <= STUMPF || this.tief[i] > STUMPF + 90)) this.fest[i] = y; return y;
  }
  private da(i: number) { return !!bonnGround(Math.floor(this.x[i] / CHUNK_SIZE), Math.floor(this.z[i] / CHUNK_SIZE)); }
  private mittel(i: number): number {
    if (this.tief[i] > STUMPF) { // von der gebauten Röhre am Portal weich in den Verlauf hinüber
      const w = 1 - (this.tief[i] - STUMPF) / 90; if (w <= 0) return this.y[i]; const f = this.tief[Math.min(this.n - 1, i + 1)] < this.tief[i] ? 1 : -1; let j = i; while (this.tief[j] > STUMPF && this.art[j] & Art.tunnel && j + f >= 0 && j + f < this.n) j += f; return this.y[i] + (this.schiene(j) - this.y[j]) * w * w * (3 - 2 * w);
    }
    const d: number[] = []; for (let j = Math.max(0, i - 2); j <= Math.min(this.n - 1, i + 2); j++) d.push(this.boden(j) - this.y[j]); d.sort((a, b) => a - b); return this.y[i] + d[d.length >> 1];
  }
  /** Gleis in der geladenen Kachel, gelegt wie `tracks` in `buildParts.ts`; ohne Kachel und tief im Tunnel der Verlauf. */
  private boden(i: number): number {
    if (this.tief[i] > STUMPF) return this.y[i]; const m = this.mess[i]; if (m === m) return m;
    const x = this.x[i], z = this.z[i]; if (!this.da(i)) return this.y[i];
    const a = Math.max(0, i - 1), b = Math.min(this.n - 1, i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = hyp(dx, dz) || 1, q = this.art[i] & Art.pflaster ? 0.8 : 1.3, y0 = this.y[i];
    const tun = this.art[i] & Art.tunnel, at = (k: number) => bonnSurface(x - (dz / l) * k, z + (dx / l) * k, tun ? -99 : y0 + 2.2), h = at(0); let y = h; for (const k of [-q, q]) { const g = at(k); if (g < h + 0.35) y = Math.max(y, g); } // daneben steht oft ein Bahnsteig oder eine Trogwand
    if (Math.abs(h - y0) > (tun ? 5 : 3)) return this.mess[i] = y0;
    return this.mess[i] = y + (this.art[i] & Art.pflaster ? 0.014 : 0.2);
  }
  /** Punkt auf der Schiene bei `s` (vor dem Anfang und hinter dem Ende geradeaus weiter). */
  punkt(s: number, out: Pt3 = { x: 0, y: 0, z: 0 }): Pt3 {
    const i = this.index(s), d = this.s[i + 1] - this.s[i] || 1, u = (s - this.s[i]) / d, w = Math.max(0, Math.min(1, u)), h = (j: number) => { const a = Math.max(0, j - 1), b = Math.min(this.n - 1, j + 1); return (this.schiene(a) + 2 * this.schiene(j) + this.schiene(b)) / 4; }, y0 = h(i);
    out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * u; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * u; out.y = y0 + (h(i + 1) - y0) * w; return out;
  }
  tempo(s: number): number { return this.v[Math.min(this.n - 1, this.index(s) + 1)]; }
}

/** Glättet den Verlauf: nirgends steiler als 9 %, Sprünge an Brücken und Trögen verteilen sich auf beide Seiten. */
function glatt(y: number[], s: number[]): Float32Array {
  const hin = y.slice(), her = y.slice(), G = 0.09; for (let i = 1; i < y.length; i++) hin[i] = Math.max(hin[i - 1] - G * (s[i] - s[i - 1]), Math.min(hin[i - 1] + G * (s[i] - s[i - 1]), y[i])); for (let i = y.length - 2; i >= 0; i--) her[i] = Math.max(her[i + 1] - G * (s[i + 1] - s[i]), Math.min(her[i + 1] + G * (s[i + 1] - s[i]), y[i]));
  return Float32Array.from(y, (_, i) => (hin[i] + her[i]) / 2);
}

export function liesNetz(b: Uint8Array): Kurs[] {
  const r = new Reader(b); if (r.u8() !== 1) throw new Error('Unbekanntes Format: bahn.bin');
  const out = r.list(() => { const linie = r.text(), von = r.text(), nach = r.text(), farbe = r.u(), p = r.ring(3), art: number[] = []; while (art.length < p.length / 3) { const a = r.u8(); for (let n = r.u(); n > 0; n--) art.push(a); } return new Kurs(linie, von, nach, farbe, p, art, r.list(() => ({ s: r.u() / 10, seite: r.u8(), name: r.text() }))); });
  for (const k of out) k.gegen = out.find((g) => g !== k && g.linie === k.linie && g.von === k.nach) ?? null; return out;
}

/** Lage eines Wagenteils oder Gelenks: Mitte auf Schienenhöhe, Richtung der Nase, Neigung (Nase hoch > 0). */
export interface Teil { art: 'kopf' | 'mitte' | 'balg'; x: number; y: number; z: number; heading: number; pitch: number; len: number; /** Heckteil: Nase zeigt gegen die Fahrtrichtung */ heck: boolean }
/** Wagenteile eines Zugs, dessen Spitze bei `s` steht: Die Köpfe folgen ihren Drehgestellen, Mitte und Faltenbälge hängen dazwischen. */
export function zugTeile(k: Kurs, s: number): Teil[] {
  const w = WAGEN[k.bauart], L = w.len[0], [b1, b2] = w.zapfen, ges = zugLaenge(k.bauart), out: Teil[] = [];
  const kopf = (heck: boolean) => {
    const m = heck ? s - ges + L / 2 : s - L / 2, o = heck ? -1 : 1, f = k.punkt(m + o * b1), r = k.punkt(m + o * b2), dx = f.x - r.x, dy = f.y - r.y, dz = f.z - r.z, l = hyp(dx, dy, dz) || 1, h = hyp(dx, dz) || 1, g = L / 2 + w.gelenk / 2;
    const at = (d: number) => ({ x: f.x + (dx / l) * d, y: f.y + (dy / l) * d, z: f.z + (dz / l) * d }), t: Teil = { art: 'kopf', ...at(-b1), heading: Math.atan2(dx, dz), pitch: Math.atan2(dy, h), len: L, heck }; return { t, g: at(-b1 - g) };
  };
  const a = kopf(false), b = kopf(true); out.push(a.t); const dreh = (h: number) => h + Math.PI, mitt = (p: number, q: number) => p + Math.atan2(Math.sin(q - p), Math.cos(q - p)) / 2;
  if (w.teile.length === 3) {
    const dx = a.g.x - b.g.x, dy = a.g.y - b.g.y, dz = a.g.z - b.g.z, heading = Math.atan2(dx, dz), pitch = Math.atan2(dy, hyp(dx, dz));
    out.push({ art: 'mitte', x: (a.g.x + b.g.x) / 2, y: (a.g.y + b.g.y) / 2, z: (a.g.z + b.g.z) / 2, heading, pitch, len: w.len[1], heck: false }, b.t, { art: 'balg', ...a.g, heading: mitt(heading, a.t.heading), pitch, len: w.gelenk, heck: false }, { art: 'balg', ...b.g, heading: mitt(heading, dreh(b.t.heading)), pitch, len: w.gelenk, heck: false });
  } else out.push(b.t, { art: 'balg', x: (a.g.x + b.g.x) / 2, y: (a.g.y + b.g.y) / 2, z: (a.g.z + b.g.z) / 2, heading: mitt(a.t.heading, dreh(b.t.heading)), pitch: (a.t.pitch - b.t.pitch) / 2, len: w.gelenk, heck: false });
  return out;
}

export interface Zug {
  kurs: Kurs; /** Spitze des Zugs (m ab Beginn der Fahrt) */ s: number; speed: number;
  /** Restzeit am Halt; Türen 0..1; nächster Halt (`halte.length` = Ende der Fahrt). */
  dwell: number; doors: number; nextStop: number;
  /** Steht wegen etwas im Gleis; so lange schon (s); Klingelpause. */
  blocked: boolean; wartet: number; hornCd: number; chimed: boolean;
  /** Zug, auf den er wartet. */
  vor: Zug | null;
  nr: number; /** Lage der Spitze und des Endes. */ p: Pt3; e: Pt3; /** in Spielernähe */ nah: boolean; /** Zeit seit dem letzten Schritt (ferne Züge rechnen seltener). */ rest: number;
}
export interface Hindernis { x: number; z: number; y?: number; /** Tempo in Welt-Richtung (Autos) */ vx?: number; vz?: number; /** darf nach einer Weile weggeschoben werden */ wagen?: boolean }
export interface Lage { x: number; z: number; hindernisse: readonly Hindernis[]; /** Zeigt die Ampelgruppe Grün? */ gruen(axis: 'x' | 'z'): boolean; /** Sieht der Spieler diese Stelle? */ sichtbar(x: number, z: number): boolean }

/** So nah (m) am Spieler achtet ein Zug auf Ampeln, Autos und Menschen. */
const NAH = 420;
export class Betrieb {
  readonly zuege: Zug[] = [];
  /** Türen gehen auf oder zu, Klingel. */
  onDoors: ((auf: boolean, z: Zug) => void) | null = null;
  onHorn: ((z: Zug) => void) | null = null;
  constructor(readonly kurse: readonly Kurs[]) {
    for (const k of kurse) {
      const dauer = k.laenge / 10 + k.halte.length * (HALT + 8), n = Math.max(2, Math.round(dauer / TAKT)), L = zugLaenge(k.bauart);
      for (let i = 0; i < n; i++) { const z = this.zug(k, L + ((k.laenge - 2 * L) * (i + 0.5)) / n); for (let t = 0; t < 12 && this.enge(z, z.kurs, z.s); t++) { z.s = Math.max(L, z.s - 55); this.setze(z); } this.zuege.push(z); }
    }
  }
  private zug(kurs: Kurs, s: number): Zug { const z: Zug = { kurs, s, speed: 0, dwell: 0, doors: 0, nextStop: 0, blocked: false, wartet: 0, hornCd: 0, chimed: false, vor: null, nr: this.zuege.length, p: { x: 0, y: 0, z: 0 }, e: { x: 0, y: 0, z: 0 }, nah: false, rest: 0 }; this.setze(z); return z; }
  /** Lage nach einem Sprung: Halt voraus und Punkte neu. */
  setze(z: Zug) { const L = zugLaenge(z.kurs.bauart), i = z.kurs.halte.findIndex((h) => h.s + L / 2 > z.s + 0.5); z.nextStop = i < 0 ? z.kurs.halte.length : i; z.kurs.punkt(z.s, z.p); z.kurs.punkt(z.s - L, z.e); }
  /** Steht ein anderer Zug, wo dieser hinsoll? */
  private enge(z: Zug, k: Kurs, s: number): boolean { const p = k.punkt(s), e = k.punkt(s - zugLaenge(k.bauart)); return this.zuege.some((o) => o !== z && [o.p, o.e].some((a) => [p, e].some((b) => hyp(a.x - b.x, a.z - b.z) < 34 && Math.abs(a.y - b.y) < 4)) && (o.p.x - o.e.x) * (p.x - e.x) + (o.p.z - o.e.z) * (p.z - e.z) > 0); }
  /** Haltepunkt der Spitze am nächsten Halt, am Ende der Fahrt das Gleisende. */
  ziel(z: Zug): number { const h = z.kurs.halte[z.nextStop]; return h ? Math.min(z.kurs.laenge - 1, h.s + zugLaenge(z.kurs.bauart) / 2) : z.kurs.laenge - 1; }

  private takt = 0;
  update(schritt: number, lage: Lage) {
    this.takt++;
    for (const z of this.zuege) {
      z.rest += schritt; if (!z.nah && z.rest < 0.4 && (this.takt + z.nr) % 12) continue; const dt = z.rest; z.rest = 0;
      const k = z.kurs, ziel = this.ziel(z), ende = z.nextStop >= k.halte.length || ziel >= k.laenge - 1.5; z.hornCd = Math.max(0, z.hornCd - dt); z.nah = Math.min(hyp(z.p.x - lage.x, z.p.z - lage.z), hyp(z.e.x - lage.x, z.e.z - lage.z)) < NAH;
      if (z.dwell > 0) {
        z.dwell -= dt; const zu = z.dwell < 1.6; z.doors = zu ? Math.max(0, Math.min(z.doors, z.dwell - 0.4)) : Math.min(1, z.doors + dt * 0.9); if (z.dwell < 3.2 && !z.chimed) { z.chimed = true; this.onDoors?.(false, z); }
        if (z.dwell <= 0) { z.dwell = z.doors = 0; if (ende) this.wende(z, lage); else z.nextStop++; } continue;
      }
      let v = Math.min(k.tempo(z.s), Math.sqrt(2 * BREMSE * Math.max(0, ziel - z.s)) + (ziel - z.s > 0.25 ? 0.25 : 0)); z.blocked = false; z.vor = null;
      if (z.nah) v = Math.min(v, this.ampel(z, lage), this.gleis(dt, z, lage)); v = Math.min(v, this.abstand(z));
      z.speed = Math.max(0, z.speed + Math.max(-NOT * dt, Math.min(GAS * dt, v - z.speed))); z.s = Math.min(k.laenge - 1, z.s + z.speed * dt); k.punkt(z.s, z.p); k.punkt(z.s - zugLaenge(k.bauart), z.e);
      if (ziel - z.s < 0.4 && z.speed < 0.7) { z.speed = 0; z.dwell = z.nextStop < k.halte.length ? HALT + (z.nr % 5) : WENDE; z.chimed = false; if (z.nextStop < k.halte.length) this.onDoors?.(true, z); }
    }
  }
  /** Ende der Fahrt: dieselbe Garnitur fährt in Gegenrichtung zurück, wenn dort frei ist und niemand zusieht (oder das Gleis dasselbe ist). */
  private wende(z: Zug, lage: Lage) {
    const g = z.kurs.gegen ?? z.kurs, L = zugLaenge(g.bauart), s = L + 0.5, p = g.punkt(s), e = g.punkt(0.5), gleich = hyp(p.x - z.e.x, p.z - z.e.z) < 6 && hyp(e.x - z.p.x, e.z - z.p.z) < 6;
    if (this.enge(z, g, s) || (!gleich && z.nah && (lage.sichtbar(z.p.x, z.p.z) || lage.sichtbar(p.x, p.z)))) { z.dwell = 3; z.chimed = true; return; }
    z.kurs = g; z.s = s; z.speed = 0; this.setze(z); if (z.nextStop < g.halte.length && this.ziel(z) - z.s < 3) z.nextStop++;
  }
  private ampel(z: Zug, lage: Lage): number {
    for (const a of z.kurs.ampeln) { const d = a.s - z.s; if (d < 0.3 || d > 90 || lage.gruen(a.axis)) continue; if (d < (z.speed * z.speed) / (2 * NOT) - 0.5) continue; return Math.sqrt(2 * BREMSE * Math.max(0, d - 1)); } return Infinity;
  }
  /** Autos, Menschen und Spieler im Gleis voraus. */
  private gleis(dt: number, z: Zug, lage: Lage): number {
    const k = z.kurs, weit = 9 + (z.speed * z.speed) / (2 * BREMSE), breit = WAGEN[k.bauart].breit / 2 + 0.75, q = { x: 0, y: 0, z: 0 }; const fern = (k.art[k.index(z.s)] & (Art.tunnel | Art.bruecke)) !== 0; let v = Infinity, schieb = true; // `fern`: Menschen ohne Höhenangabe stehen über oder unter dem Zug
    for (const h of lage.hindernisse) {
      if (Math.abs(h.x - z.p.x) > weit + 5 || Math.abs(h.z - z.p.z) > weit + 5 || (h.y === undefined ? fern : Math.abs(h.y - z.p.y) > 5)) continue;
      for (let d = 0.6; d < weit; d += 1.6) { k.punkt(z.s + d, q); if (hyp(h.x - q.x, h.z - q.z) > breit + (h.wagen ? 0.35 : 0)) continue; const mit = h.vx === undefined ? 0 : Math.max(0, (h.vx * (q.x - z.p.x) + h.vz! * (q.z - z.p.z)) / (hyp(q.x - z.p.x, q.z - z.p.z) || 1)), w = Math.sqrt(2 * BREMSE * Math.max(0, d - (h.wagen ? 4.2 : 2.6))) + mit * 0.9; if (w < v) v = w; if (d < 14 && mit < 1) { z.blocked = true; if (!h.wagen) schieb = false; } break; }
    }
    z.wartet = z.blocked && z.speed < 0.6 ? z.wartet + dt : z.speed > 2.5 || !z.blocked ? 0 : z.wartet; if (z.blocked && z.hornCd <= 0 && z.speed < 6) { z.hornCd = 6; this.onHorn?.(z); }
    return schieb && z.wartet > 14 ? Math.max(v, 1.4) : v; // nach einer Weile schiebt er stehende Autos im Schritt beiseite
  }
  /** Der Zug voraus auf demselben Gleis, auch von einer anderen Linie; an Weichen geht vor, wer schon dort ist. */
  private abstand(z: Zug): number {
    const k = z.kurs, weit = 22 + (z.speed * z.speed) / (2 * BREMSE), q = { x: 0, y: 0, z: 0 }; let v = Infinity;
    for (const o of this.zuege) {
      const ax = o.p.x - z.p.x, az = o.p.z - z.p.z; if (ax > weit + 60 || ax < -weit - 60 || az > weit + 60 || az < -weit - 60 || o === z || (o.vor === z && z.nr < o.nr)) continue; const lx = o.p.x - o.e.x, lz = o.p.z - o.e.z; if (Math.min(hyp(o.p.x - z.p.x, o.p.z - z.p.z), hyp(o.e.x - z.p.x, o.e.z - z.p.z)) > weit + 30 || Math.abs(o.p.y - z.p.y) > 5) continue;
      const ll = lx * lx + lz * lz || 1; if (lx * (z.p.x - z.e.x) + lz * (z.p.z - z.e.z) < -0.7 * Math.sqrt(ll) * hyp(z.p.x - z.e.x, z.p.z - z.e.z)) continue; // Gegenzug
      for (let d = 1; d < weit; d += 3) { k.punkt(z.s + d, q); const u = Math.max(0, Math.min(1, ((q.x - o.e.x) * lx + (q.z - o.e.z) * lz) / ll)); if (hyp(o.e.x + lx * u - q.x, o.e.z + lz * u - q.z) < 2.1) { const w = Math.sqrt(2 * BREMSE * Math.max(0, d - 9)) + o.speed * 0.8; if (w < v) { v = w; z.vor = o; } break; } }
    }
    return v;
  }
  /** Sekunden bis zur Abfahrt am Halt `i` eines Kurses, nächste zuerst (0 = steht dort). */
  ankunft(k: Kurs, i: number): number {
    let best = Infinity; for (const z of this.zuege) { if (z.kurs !== k || z.nextStop > i) continue; if (z.nextStop === i && z.dwell > 0) return 0; best = Math.min(best, (k.halte[i].s + zugLaenge(k.bauart) / 2 - z.s) / 9.5 + (i - z.nextStop) * (HALT + 8) + z.dwell); } return best;
  }
}
