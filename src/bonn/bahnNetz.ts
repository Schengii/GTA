/**
 * Netz und Fahrbetrieb der Bahnen in Bonn (rein, testbar): liest `public/bonn/bahn.bin` (`scripts/bonn/linien.mjs`), teilt die Gleise in Stücke, die
 * immer nur ein Zug belegt, vergibt Weichen, Kreuzungen und eingleisige Abschnitte als Ganzes und bewegt alle Züge von Halt zu Halt. Was davon zu sehen ist,
 * zeichnet `bahnen.ts`.
 */
import { BAUARTEN, type Bauart } from './bahnWagen';
import { Reader } from './format';

/** Eigenschaften des Gleises an einem Punkt: im Tunnel, auf einer Brücke, Rillenschienen im Pflaster. */
export const Gleis = { tunnel: 1, bruecke: 2, eben: 4 } as const;
export interface Halt { /** Mitte des Bahnsteigs (m ab Beginn) */ s: number; /** Bahnsteig rechts in Fahrtrichtung */ rechts: boolean; name: string }
export interface Kurs {
  nr: number; linie: string; von: string; nach: string; farbe: number; bauart: Bauart; lang: number; halte: Halt[];
  x: Float64Array; y: Float32Array; z: Float64Array; s: Float32Array; /** erlaubtes Tempo (m/s), Bremsen vor langsamen Stellen eingerechnet */ v: Float32Array; art: Uint8Array;
  /** Gleisstücke alle `STUECK` m; `bis`: letztes Stück der Fahrstraße, zu der es gehört (Weichen, Kreuzungen, eingleisige Abschnitte), sonst es selbst */ stuecke: Int32Array; bis: Int32Array;
}
/** Haltelinie einer Ampel: Lage auf der Straßenmitte, Fahrtrichtung, Gruppe. */
export interface Ampellinie { x: number; z: number; dx: number; dz: number; axis: 'x' | 'z' }
/** Ampeln, an denen ein Kurs hält: Haltelinien neben oder über dem Gleis in Fahrtrichtung, nicht im Tunnel und nicht auf Brücken; `s` ein Meter davor. */
export function ampelnAn(k: Pick<Kurs, 'x' | 'z' | 's' | 'art'>, linien: Iterable<Ampellinie>): { s: number; axis: 'x' | 'z' }[] {
  const out: { s: number; axis: 'x' | 'z' }[] = [];
  for (const l of linien) {
    let best = 7.5, at = -1;
    for (let i = 0; i + 1 < k.x.length; i++) { const dx = k.x[i] - l.x, dz = k.z[i] - l.z; if (dx > 9 || dx < -9 || dz > 9 || dz < -9 || k.art[i] & (Gleis.tunnel | Gleis.bruecke)) continue; const tx = k.x[i + 1] - k.x[i], tz = k.z[i + 1] - k.z[i], t = Math.hypot(tx, tz) || 1, quer = Math.abs((dx * tz - dz * tx) / t); if ((tx * l.dx + tz * l.dz) / t < 0.85 || quer >= best) continue; best = quer; at = k.s[i] - (dx * tx + dz * tz) / t; }
    if (at > 0 && !out.some((a) => Math.abs(a.s - at) < 6)) out.push({ s: at - 1, axis: l.axis });
  }
  return out.sort((a, b) => a.s - b.s);
}
/** Bahnübergang: Mitte, Richtung der Straße und des Gleises, halbe Länge entlang der Straße zwischen den äußeren Gleisen, Fahrbahnbreite. */
export interface Uebergang {
  nr: number; x: number; z: number; dx: number; dz: number; gx: number; gz: number; halb: number; w: number;
  /** 0 ohne, 1 Halbschranke, 2 Halbschranken auf beiden Seiten, 3 Vollschranke, 4 nur Lichtzeichen, 5 Umlaufsperre */ art: number;
  /** Nur Fuß- oder Radweg, Bahn der Stadt (sonst Eisenbahn), Andreaskreuz */ weg: boolean; stadt: boolean; kreuz: boolean; name: string;
  spuren: { kurs: number; s: number }[];
}
export interface BahnDaten { kurse: Kurs[]; uebergaenge: Uebergang[]; /** Je Gleisstück die Stücke anderer Gleise, an denen kein Zug vorbeipasst */ nah: number[][] }
export interface Zug {
  nr: number; kurs: Kurs; /** Spitze (m ab Beginn; über die Enden hinaus, solange noch Wagen in der Stadt sind) */ s: number; v: number;
  /** Nächster Halt, Rest der Haltezeit, Türen 0..1 */ halt: number; warte: number; tueren: number; /** Türsignal vor der Abfahrt gegeben */ signal: boolean;
  /** Wartet außerhalb (s), sonst ≤ 0 */ pause: number; /** Steht am Ende der Strecke (s) */ ende: number; /** Steht vor belegtem Gleis (s) */ stau: number; /** So lange (s) wartet er dort höchstens */ geduld: number;
  /** Freie Strecke bis zu einem Hindernis (setzt `bahnen.ts`) */ frei: number; /** Belegte Stücke [von, bis] */ von: number; bis: number;
}

/** Länge eines Gleisstücks (m) und größter Abstand zweier Verläufe auf demselben Gleis. */
export const STUECK = 4; const GLEICH = 2.2;
/** Näher (m) dürfen sich zwei Gleismitten nicht sein, wenn auf beiden ein Zug steht. */
const ENG = 2.75;
/** Abstand vor belegtem Gleis (m). */
const LUFT = 8;
/** Ungefährer Abstand der Bahnen einer Linie (m); Züge fahren je Linie und Richtung einzeln und machen dazwischen Pause. */
const FOLGE = 3200;
/** So lange (s) wartet ein Zug vor belegtem Gleis höchstens, dann verschwindet er außer Sicht; vor eingleisigen Strecken länger (`geduld`). */
const GEDULD = 90;
/** Längster Abschnitt (m), den immer nur ein Zug befahren darf, meist eingleisige Strecke (66 bei Rhöndorf, Drachenfelsbahn). */
const eng = (k: Kurs) => (k.bis.reduce((m, e, i) => Math.max(m, e - i), 0) * k.lang) / Math.max(1, k.stuecke.length);
/** Geduld (s) eines Zuges: Vor langer eingleisiger Strecke muss er den Gegenzug abwarten. */
export const geduld = (k: Kurs) => { const e = eng(k); return GEDULD + (e > 400 ? e / 5 : 0); };
/** Wer so lange (s) vor einer Fahrstraße steht, bekommt sie als Nächster: Kein anderer Zug fährt mehr davor hinein. */
const VORRANG = 20;

export function readBahn(b: Uint8Array): BahnDaten {
  const r = new Reader(b); if (r.u8() !== 2) throw new Error('bahn.bin: unbekanntes Format');
  const laeufe = (n: number) => { const o: number[] = []; for (let k = r.u(); k > 0; k--) { const v = r.u(); for (let m = r.u(); m > 0; m--) o.push(v); } return o.length === n ? o : Array.from({ length: n }, (_, i) => o[i] ?? 0); };
  const spots = new Map<number, number[]>(), ort: number[] = [], key = (x: number, z: number) => (Math.floor(x / 4) + 8192) * 16384 + Math.floor(z / 4) + 8192;
  /** Alle Stücke im Umkreis von höchstens 4 m, nur aus den Feldern, die er berührt. */
  const um = (x: number, z: number, r: number, f: (i: number) => void) => { const k0 = key(x - r, z - r), k1 = key(x + r, z - r), n = key(x + r, z + r) - k1; for (let a = k0; a <= k1; a += 16384) for (let c = 0; c <= n; c++) { const l = spots.get(a + c); if (l) for (const i of l) f(i); } };
  /** Nummer des Gleisstücks an einer Stelle; Verläufe auf demselben Gleis treffen dieselben Stücke. */
  const stueck = (x: number, y: number, z: number) => {
    let best = -1, d0 = GLEICH * GLEICH; um(x, z, GLEICH, (i) => { const dx = ort[i * 3] - x, dz = ort[i * 3 + 2] - z, d = dx * dx + dz * dz; if (d < d0 && Math.abs(ort[i * 3 + 1] - y) < 3.5) { d0 = d; best = i; } });
    if (best >= 0) return best; const i = ort.length / 3, k = key(x, z), l = spots.get(k); ort.push(x, y, z); if (l) l.push(i); else spots.set(k, [i]); return i;
  };
  const kurse = Array.from({ length: r.u() }, (_, nr): Kurs => {
    const linie = r.text(), von = r.text(), nach = r.text(), farbe = r.u(), bauart = BAUARTEN[r.u8()], p = r.ring(3), n = p.length / 3, x = new Float64Array(n), y = new Float32Array(n), z = new Float64Array(n), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { x[i] = p[i * 3] / 100; y[i] = p[i * 3 + 1] / 100; z[i] = p[i * 3 + 2] / 100; if (i) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); }
    const art = Uint8Array.from(laeufe(n)), v = Float32Array.from(laeufe(n), (q) => q / 2), halte = Array.from({ length: r.u() }, (): Halt => ({ s: r.u() / 10, rechts: r.u8() === 1, name: r.text() }));
    const k: Kurs = { nr, linie, von, nach, farbe, bauart, lang: s[n - 1], halte, x, y, z, s, v, art, stuecke: new Int32Array(0), bis: new Int32Array(0) }, m = Math.floor(k.lang / STUECK) + 1; k.stuecke = new Int32Array(m);
    for (let i = 0, j = 1; i < m; i++) { while (j < n - 1 && s[j] < i * STUECK) j++; const q = stelle(k, i * STUECK, j); k.stuecke[i] = stueck(q.x, q.y, q.z); }
    return k;
  });
  const uebergaenge = Array.from({ length: r.u() }, (_, nr): Uebergang => {
    const x = r.i() / 100, z = r.i() / 100, a = (r.u() / 4096) * Math.PI * 2, g = (r.u() / 4096) * Math.PI * 2, halb = r.u() / 100, w = r.u() / 10, c = r.u8(), name = r.text();
    const u: Uebergang = { nr, x, z, dx: Math.sin(a), dz: Math.cos(a), gx: Math.sin(g), gz: Math.cos(g), halb, w, art: c & 7, weg: !!(c & 8), stadt: !!(c & 16), kreuz: !!(c & 32), name, spuren: [] };
    for (const k of kurse) { const q = naechste(k, x, z, halb + 3); if (q !== null) u.spuren.push({ kurs: k.nr, s: q }); } return u;
  });
  const nah = Array.from({ length: ort.length / 3 }, (_, i) => { const x = ort[i * 3], y = ort[i * 3 + 1], z = ort[i * 3 + 2], l: number[] = []; um(x, z, ENG, (j) => { const dx = ort[j * 3] - x, dz = ort[j * 3 + 2] - z; if (j !== i && Math.abs(ort[j * 3 + 1] - y) < 3.5 && dx * dx + dz * dz < ENG * ENG) l.push(j); }); return l; });
  fahrstrassen(kurse, nah); return { kurse, uebergaenge, nah };
}
/** Stellen, an denen sich Verläufe trennen, treffen, kreuzen oder entgegenkommen: Ein Zug bekommt dort sein ganzes Stück Weg auf einmal oder wartet davor. */
function fahrstrassen(kurse: readonly Kurs[], nah: readonly number[][]) {
  const wer: number[][] = nah.map(() => []), WEIT = 5, stempel = new Int32Array(kurse.length); let nr = 0; for (const k of kurse) for (let i = 0; i < k.stuecke.length; i++) { const l = wer[k.stuecke[i]]; if (l[l.length - 2] !== k.nr) l.push(k.nr, i); } // je Stück: Verlauf, Stelle, …
  const in_ = (l: readonly number[], o: number) => { for (let i = 0; i < l.length; i += 2) if (l[i] === o) return l[i + 1]; return -1; };
  /** Stelle von `o` am Stück `q` oder dicht daneben, -1 = dort fährt er nicht. */
  const dort = (q: number, o: number) => { let a = in_(wer[q], o); for (let i = 0; a < 0 && i < nah[q].length; i++) a = in_(wer[nah[q][i]], o); return a; };
  for (const k of kurse) {
    const m = k.stuecke.length, eng = new Uint8Array(m); k.bis = Int32Array.from({ length: m }, (_, i) => i);
    pruefen: for (let i = 0; i < m; i++) {
      const q = k.stuecke[i], N = nah[q]; stempel[k.nr] = ++nr; for (let h = -1; h < N.length; h++) for (let l = wer[h < 0 ? q : N[h]], g = 0; g < l.length; g += 2) {
        const o = l[g], j = l[g + 1]; if (stempel[o] === nr) continue; stempel[o] = nr; const n = kurse[o].stuecke.length; let ab = false; for (const d of [WEIT, -WEIT]) if (i + d >= 0 && i + d < m && j + d >= 0 && j + d < n) { const c = dort(k.stuecke[i + d], o); if (c < 0 || Math.sign(c - j) !== Math.sign(d)) ab = true; } if (ab) { eng.fill(1, Math.max(0, i - 2), Math.min(m, i + 3)); continue pruefen; }
      }
    }
    const luecke = Math.ceil((k.bauart.lang + 2 * LUFT) / STUECK); let i = 0; while (i < m) { // kurze Lücken schließen: Ein Zug, der dort wartet, stünde hinten noch auf der Weiche
      if (!eng[i]) { i++; continue; } let j = i, e = i; while (j < m && j - e <= luecke) { if (eng[j]) e = j; j++; } k.bis.fill(e, i, e + 1); i = e + 1;
    }
  }
}
/** Wegmeter der Stelle eines Verlaufs, die (x, z) am nächsten liegt; null, wenn sie weiter als `max` m weg ist. */
export function naechste(k: Kurs, x: number, z: number, max: number): number | null {
  let best: number | null = null, d0 = max; for (let i = 1; i < k.s.length; i++) {
    const ax = k.x[i - 1], az = k.z[i - 1], ex = k.x[i] - ax, ez = k.z[i] - az; if (Math.abs(ax - x) > 30 + max || Math.abs(az - z) > 30 + max) continue; const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(ax + ex * u - x, az + ez * u - z);
    if (d < d0) { d0 = d; best = k.s[i - 1] + (k.s[i] - k.s[i - 1]) * u; } } return best;
}
export interface Stelle { x: number; y: number; z: number; /** Index des Punkts dahinter */ i: number }
/** Lage bei `s` Metern; vor dem Anfang und hinter dem Ende geht es geradeaus weiter. `i`: bekannter Punkt dahinter (spart die Suche). */
export function stelle(k: Kurs, s: number, i = 0): Stelle {
  const n = k.s.length; if (!i) { let a = 1, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (k.s[m] < s) a = m + 1; else b = m; } i = a; }
  const u = (s - k.s[i - 1]) / (k.s[i] - k.s[i - 1] || 1); return { x: k.x[i - 1] + (k.x[i] - k.x[i - 1]) * u, y: k.y[i - 1] + (k.y[i] - k.y[i - 1]) * Math.max(0, Math.min(1, u)), z: k.z[i - 1] + (k.z[i] - k.z[i - 1]) * u, i };
}
/** Etwas im Gleis: Mitte, Höhe (null = unbekannt), Drehung, halbe Länge und Breite, Tempo. */
export interface Hindernis { x: number; z: number; y: number | null; heading: number; l: number; b: number; v: number; wer: unknown }
/** Freie Meter vor der Spitze bis zum ersten Hindernis (höchstens `weit`, sonst unendlich) und wer dort steht. `halb`: halbe Zugbreite. */
export function freieStrecke(k: Kurs, s: number, weit: number, halb: number, liste: readonly Hindernis[]): { d: number; wer: unknown } {
  const o = { d: Infinity, wer: null as unknown }, p0 = stelle(k, s), nah = liste.filter((h) => Math.abs(h.x - p0.x) < weit + 12 && Math.abs(h.z - p0.z) < weit + 12); if (!nah.length) return o; const DS = 2.5;
  for (let m = 0, i = p0.i; m <= weit && m < o.d + 8 && s + m <= k.lang; m += DS) {
    while (i < k.s.length - 1 && k.s[i] < s + m) i++; const p = stelle(k, s + m, i); if (k.art[i] & Gleis.tunnel) break; const ex = k.x[i] - k.x[i - 1], ez = k.z[i] - k.z[i - 1], l = Math.hypot(ex, ez) || 1, tx = ex / l, tz = ez / l;
    for (const h of nah) {
      const dx = h.x - p.x, dz = h.z - p.z, laengs = dx * tx + dz * tz; if (Math.abs(laengs) > DS / 2 + 0.05) continue; const c = Math.abs(Math.sin(h.heading) * tx + Math.cos(h.heading) * tz), q = Math.sqrt(Math.max(0, 1 - c * c)), frei = halb + h.l * q + h.b * c + (h.wer ? 0.22 : 0.08); if (Math.abs(dx * tz - dz * tx) > frei) continue;
      if (h.y === null ? k.art[i] & Gleis.bruecke : Math.abs(h.y - p.y) > 2.4) continue; const tief = h.l * c + h.b * q, d = m + laengs - tief; if (d + 2 * tief < 0.2 || (d > 45 && (h.v > 2 || !h.wer))) continue; if (d < o.d) { o.d = Math.max(0, d); o.wer = h.wer; } // was noch in Bewegung ist, räumt das Gleis meist selbst
    }
  }
  return o;
}
const brems = (d: number, b: number) => (d <= 0 ? 0 : Math.sqrt(2 * b * d) + (d > 0.3 ? 0.25 : 0));

export class BahnBetrieb {
  readonly zuege: Zug[] = [];
  private belegt: Int32Array;
  /** Je Stück der Zug, der am längsten darauf wartet (0 = keiner). */
  private vorgemerkt: Int32Array;
  constructor(readonly daten: BahnDaten, private rnd: () => number = Math.random) {
    this.belegt = new Int32Array(daten.nah.length); this.vorgemerkt = new Int32Array(daten.nah.length);
    for (const k of daten.kurse) for (let n = k.bauart.zug ? 1 : Math.max(1, Math.min(Math.round(k.lang / FOLGE), Math.round((0.4 * k.lang) / Math.max(1, eng(k))))), g = geduld(k), i = 0; i < n; i++) {
      const z: Zug = { nr: this.zuege.length + 1, kurs: k, s: 0, v: 0, halt: 0, warte: 0, tueren: 0, signal: false, pause: 5 + this.rnd() * 60, ende: 0, stau: 0, geduld: g, frei: Infinity, von: 0, bis: -1 }; this.zuege.push(z);
      for (let t = 0; t < 6 && z.pause > 0; t++) this.stelleAuf(z, k.bauart.lang + ((i + this.rnd()) / n) * Math.max(0, k.lang - k.bauart.lang - 60));
    }
  }
  /** Wo die Spitze steht, wenn die Zugmitte am Bahnsteig hält. */
  ziel(z: Zug, h = z.halt) { const k = z.kurs, l = k.bauart.lang; return Math.max(Math.min(l, k.lang) - 0.5, Math.min(k.halte[h].s + l / 2, k.lang - 0.5)); }
  /** Setzt einen Zug mit der Spitze bei `s` aufs Gleis, wenn dort frei ist. */
  private stelleAuf(z: Zug, s: number): boolean {
    const k = z.kurs; z.s = s; z.v = this.tempo(z) * 0.8; z.von = Math.max(0, Math.floor((s - k.bauart.lang) / STUECK)); z.bis = z.von - 1; const bis = Math.min(k.stuecke.length - 1, Math.ceil((s + LUFT + (z.v * z.v) / (1.6 * k.bauart.brems)) / STUECK));
    while (z.bis < bis) if (!this.nimm(z)) { this.gib(z, z.bis + 1); return false; }
    z.pause = 0; z.halt = k.halte.findIndex((_, i) => this.ziel(z, i) > s + 2); if (z.halt < 0) z.halt = k.halte.length; z.warte = z.tueren = z.ende = z.stau = 0; z.frei = Infinity; return true;
  }
  /** Belegt das nächste Stück samt seiner Fahrstraße; falsch, wenn etwas davon ein anderer hat. */
  private nimm(z: Zug): boolean {
    const { stuecke, bis } = z.kurs, a = z.bis + 1, e = bis[a], frei = (q: number) => !this.belegt[q] || this.belegt[q] === z.nr;
    for (let i = a; i <= e; i++) if (!frei(stuecke[i]) || !this.daten.nah[stuecke[i]].every(frei)) return false;
    if (e > a) for (let i = a; i <= e; i++) for (const q of [stuecke[i], ...this.daten.nah[stuecke[i]]]) { const w = this.vorgemerkt[q]; if (w && w !== z.nr && this.zuege[w - 1].stau > z.stau && !this.imWeg(z, this.zuege[w - 1])) return false; }
    if (z.stau > VORRANG) this.merke(z, z.nr, 0); for (let i = a; i <= e; i++) this.belegt[stuecke[i]] = z.nr; z.bis = e; return true;
  }
  /** Hält `z` selbst etwas, worauf `w` wartet, oder steht dort ein anderer, der auch nicht weiterkommt? Dann muss er weiterfahren dürfen, sonst warten alle aufeinander. */
  private imWeg(z: Zug, w: Zug): boolean {
    const { stuecke, bis } = w.kurs, a = w.bis + 1; const klemmt = (q: number) => { const o = this.belegt[q]; return o === z.nr || (o > 0 && o !== w.nr && this.zuege[o - 1].stau > 0); };
    for (let i = a; i <= bis[a]; i++) if (klemmt(stuecke[i]) || this.daten.nah[stuecke[i]].some(klemmt)) return true; return false;
  }
  /** Merkt die nächste Fahrstraße vor oder löscht den Vermerk (`alt` → `neu`). */
  private merke(z: Zug, alt: number, neu: number) { const { stuecke, bis } = z.kurs, a = z.bis + 1; for (let i = a; i <= bis[a]; i++) if (this.vorgemerkt[stuecke[i]] === alt) this.vorgemerkt[stuecke[i]] = neu; }
  /** Gibt die Stücke vor `bis` frei. */
  private gib(z: Zug, bis: number) {
    const { stuecke } = z.kurs; while (z.von < bis && z.von <= z.bis) { const q = stuecke[z.von++]; if (this.belegt[q] === z.nr && stuecke[z.von] !== q) this.belegt[q] = 0; }
  }
  private raus(z: Zug) { if (z.stau > VORRANG) this.merke(z, z.nr, 0); z.stau = 0; this.gib(z, z.bis + 1); z.v = 0; z.warte = z.tueren = 0; z.pause = z.kurs.bauart.zug ? 70 + this.rnd() * 150 : 12 + this.rnd() * 40; }
  /** Erlaubtes Tempo an der Spitze. */
  tempo(z: Zug) { const k = z.kurs, s = Math.max(0, Math.min(k.lang, z.s)), { i } = stelle(k, s), u = (s - k.s[i - 1]) / (k.s[i] - k.s[i - 1] || 1); return k.v[i - 1] + (k.v[i] - k.v[i - 1]) * u; }
  /** Ist der Zug in der Stadt unterwegs? */
  da(z: Zug) { return z.pause <= 0; }

  /** Bewegt alle Züge. `sicht`: Sieht der Spieler diese Stelle? Am Ende der Strecke wechselt ein Zug erst außer Sicht oder nach einer Weile. */
  step(dt: number, sicht: (x: number, z: number) => boolean = () => false, meldet?: (z: Zug, was: 'auf' | 'zu') => void) {
    for (const z of this.zuege) {
      const k = z.kurs, a = k.bauart, h = k.halte;
      if (z.pause > 0) { if ((z.pause -= dt) > 0) continue; const start = h.length && h[0].s < a.lang / 2 + 40 ? this.ziel(z, 0) : 0; if (!this.stelleAuf(z, start)) { z.pause = 3 + this.rnd() * 4; continue; } if (start) { z.halt = 0; z.v = 0; z.warte = a.halt; z.signal = false; } }
      if (z.warte > 0) { // am Halt: Türen auf, warten, Türen zu
        z.warte -= dt; z.tueren = Math.min(1, z.tueren + dt * 0.7); if (z.warte < 4 && !z.signal) { z.signal = true; meldet?.(z, 'zu'); } if (z.warte < 1.6) z.tueren = Math.min(z.tueren, Math.max(0, z.warte / 1.6 - 0.05));
        if (z.warte <= 0) { z.tueren = 0; z.halt++; } continue;
      }
      if (z.halt >= h.length && h.length && this.ziel(z, h.length - 1) > k.lang - a.lang / 2 - 40) { z.ende += dt; const q = stelle(k, z.s - a.lang / 2); if (z.ende > 35 || !sicht(q.x, q.z)) this.raus(z); continue; } // Endstation
      let v = this.tempo(z); if (z.halt < h.length) v = Math.min(v, brems(this.ziel(z) - z.s, a.brems * 0.85)); v = Math.min(v, brems(z.frei, a.brems * 1.3));
      // Gleis voraus belegen, so weit der Bremsweg reicht; was ein anderer hat, bleibt zu
      const weit = Math.min(k.stuecke.length - 1, Math.ceil((z.s + (z.v * z.v) / (2 * a.brems * 0.8) + z.v * 1.5 + LUFT + STUECK) / STUECK)); let zu = false; while (z.bis < weit) if (!this.nimm(z)) { zu = true; break; }
      if (zu) { v = Math.min(v, brems((z.bis + 1) * STUECK - LUFT - z.s, a.brems)); if (z.v < 0.3 && (z.stau += dt) > VORRANG) this.merke(z, 0, z.nr); if (z.v < 0.3 && z.stau > z.geduld) { z.stau = z.geduld - 5; const p = stelle(k, z.s); if (!sicht(p.x, p.z)) { this.raus(z); continue; } } } else z.stau = 0;
      z.v = Math.max(0, z.v + Math.max(-2.4 * dt, Math.min(a.an * Math.max(0.35, 1 - z.v / 60) * dt, v - z.v))); z.s += z.v * dt; this.gib(z, Math.max(0, Math.floor((z.s - a.lang - 3) / STUECK)));
      if (z.halt < h.length && this.ziel(z) - z.s < 0.4 && z.v < 0.8) { z.v = 0; z.warte = a.halt * (0.85 + this.rnd() * 0.3); z.signal = false; meldet?.(z, 'auf'); }
      if (z.s - a.lang > k.lang) this.raus(z);
    }
  }

  /** Sekunden, bis die Spitze bei `at` ist (0 = der Zug steht oder fährt gerade darüber, unendlich = er kommt nicht oder hält vorher noch länger). */
  ankunft(z: Zug, at: number, rand = 0): number {
    if (z.pause > 0) return Infinity; const k = z.kurs, a = k.bauart, d = at - rand - z.s; if (z.s - a.lang > at + rand) return Infinity; if (d <= 0) return 0; if (d > 1600 || at > k.lang) return Infinity;
    let warte = 0; if (z.halt < k.halte.length) { if (z.warte > 0) warte = z.warte; else if (this.ziel(z) < z.s + d + 1) { const e = this.ziel(z) - z.s; if (e > 60) return Infinity; warte = e / Math.max(2, z.v / 2) + a.halt * 0.85; } }
    const v = warte ? 0 : z.v, vm = Math.max(v, this.tempo(z), k.v[stelle(k, Math.min(at, k.lang)).i]), t1 = (vm - v) / a.an, d1 = ((vm + v) / 2) * t1; return warte + (d < d1 ? (Math.sqrt(v * v + 2 * a.an * d) - v) / a.an : t1 + (d - d1) / vm);
  }
}
