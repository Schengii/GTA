/**
 * Geräusche je Ort in Bonn (nachgeladen, alles erzeugt, keine Tondateien): Wellen am Rheinufer, Vögel im Wald und in Parks, nachts ein Kauz, Stundenschlag und Geläut
 * der Kirchen, Stimmengewirr auf Markt und in Biergärten, Pausenhof mit Gong, Lüftung in den U-Bahn-Stationen. Rein und testbar sind die Funktionen oben, `BonnKlang` spielt.
 */
export interface Kirche { x: number; z: number; /** Grundton der großen Glocke (Hz) */ ton: number }
/** Hörweite einer Kirche (m), eines Schulhofs und der Menschen an einem Ort. */
const GLOCKE_WEIT = 520, SCHULE_WEIT = 95; export const LEUTE_WEIT = 45;

/** Schlägt beim Wechsel von `vor` auf `jetzt` (Uhrzeit) eine Glocke? Von 7 bis 21 Uhr die Stunde, um 12 und 18 Uhr Geläut. */
export function schlag(vor: number, jetzt: number): { art: 'stunde' | 'gelaeut'; n: number } | null {
  const h = Math.floor(jetzt); if (Math.floor(vor) === h || jetzt < vor || jetzt - vor > 0.5 || h < 7 || h > 21) return null; return h === 12 || h === 18 ? { art: 'gelaeut', n: 14 } : { art: 'stunde', n: ((h + 11) % 12) + 1 };
}
export const glockeLaut = (d: number) => Math.max(0, 1 - d / GLOCKE_WEIT) ** 2;
/** Gesang der Vögel nach Uhrzeit: am frühen Morgen am stärksten, nachts keiner. */
export const vogelZeit = (h: number) => (h < 4.5 || h > 21 ? 0 : h < 6 ? (h - 4.5) / 1.5 : h < 9 ? 1 : h < 19 ? 0.6 : 0.6 * Math.max(0, (21 - h) / 2));
export const PAUSEN: readonly (readonly [number, number])[] = [[9.5, 10], [11.5, 12], [13, 13.5]];
/** Pausenhof 0..1: nur in den Pausen, mit Abstand leiser. */
export const pausenhof = (h: number, d: number) => (PAUSEN.some(([a, b]) => h >= a && h < b) ? Math.max(0, 1 - d / SCHULE_WEIT) ** 1.5 : 0);
/** Gong: vor acht, bei Beginn und Ende der Pausen. */
export const gong = (vor: number, jetzt: number) => jetzt > vor && jetzt - vor < 0.5 && [8, ...PAUSEN.flat()].some((t) => vor < t && jetzt >= t);
/** Wellen: Abstand zum Wasser (m) → Lautstärke. */
export const wellen = (d: number) => Math.max(0, 1 - d / 75) ** 1.6;
/** Abstand (m) zum nächsten Wasser, auf Ringen abgetastet. */
export function zumWasser(x: number, z: number, nass: (x: number, z: number) => boolean): number { for (const r of [0, 6, 12, 20, 30, 42, 56, 72]) for (let k = 0; k < (r ? 10 : 1); k++) if (nass(x + r * Math.cos(k * 0.6283), z + r * Math.sin(k * 0.6283))) return r; return Infinity; }

export interface OrtsLage { x: number; z: number; stunde: number; regen: number; /** In einem Raum oder Wagen: gedämpft */ dumpf: boolean; /** In einer U-Bahn-Station oder Röhre: nichts von oben */ unten: boolean; /** Wald und Park 0..1 */ gruen: number; wald: number; /** Abstand zum Rhein (m) */ wasser: number; /** Menschen im Umkreis `LEUTE_WEIT` */ leute: number; /** Abstand zur nächsten Schule (m) */ schule: number }

export class BonnKlang {
  private rausch: AudioBuffer; private sammel: GainNode; private daempfer: BiquadFilterNode; private welle: GainNode; private luft: GainNode; private stimmen: { g: GainNode; soll: number; hoch: boolean }[] = [];
  private uhr = 0; private vor = -1; private reihe: { t: number; f: () => void }[] = []; private vogelT = 2; private kauzT = 12; private silbe = 0; private hier = { x: 0, z: 0 };
  constructor(private ctx: AudioContext, out: AudioNode, private kirchen: readonly Kirche[], private rnd: () => number = Math.random) {
    const n = ctx.sampleRate * 3, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let a = 0; for (let i = 0; i < n; i++) { a = 0.92 * a + 0.08 * (rnd() * 2 - 1); d[i] = a * 2.6; } this.rausch = buf;
    this.daempfer = ctx.createBiquadFilter(); this.daempfer.type = 'lowpass'; this.daempfer.frequency.value = 9000; this.sammel = ctx.createGain(); this.sammel.gain.value = 1; this.daempfer.connect(this.sammel).connect(out);
    this.welle = this.dauer('lowpass', 620, 0.6); this.luft = this.dauer('lowpass', 190, 0.8);
    for (const [f, q, hoch] of [[420, 3, false], [640, 4, false], [930, 5, false], [1250, 5, true], [1750, 5, true]] as const) this.stimmen.push({ g: this.dauer('bandpass', f, q), soll: 0, hoch });
  }
  /** Dauerndes gefiltertes Rauschen mit eigener Lautstärke. */
  private dauer(art: BiquadFilterType, f: number, q: number): GainNode { const { ctx } = this, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.rausch; s.loop = true; b.type = art; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(this.daempfer); s.start(0, this.rnd() * 2.5); return g; }
  /** Ton mit weichem Einsatz und Ausklang; `ende`: Tonhöhe am Schluss. */
  private ton(f: number, laut: number, dauer: number, ab = 0, ende = f, an = 0.012) {
    if (laut < 0.0006) return; const { ctx } = this, t = ctx.currentTime + ab, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); if (ende !== f) o.frequency.exponentialRampToValueAtTime(ende, t + dauer);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(laut, t + an); g.gain.exponentialRampToValueAtTime(0.0004, t + dauer); o.connect(g).connect(this.daempfer); o.start(t); o.stop(t + dauer + 0.03);
  }
  /** Kirchenglocke: Unterton, Grundton, Mollterz, Quinte, Oktave. */
  glocke(ton: number, laut: number) { for (const [k, l, d] of [[0.5, 0.5, 4.2], [1, 1, 3], [1.19, 0.6, 2.2], [1.5, 0.35, 1.6], [2, 0.7, 1.8], [2.67, 0.25, 0.8]] as const) this.ton(ton * k, 0.09 * laut * l, d, 0, ton * k, 0.006); }
  private vogel(laut: number) { const f = 2600 + this.rnd() * 2600, n = 2 + Math.floor(this.rnd() * 5), art = this.rnd(); for (let i = 0; i < n; i++) { const g = f * (1 + (this.rnd() - 0.5) * 0.25); this.ton(g, laut * (0.5 + 0.5 * this.rnd()), 0.07 + 0.09 * this.rnd(), i * (0.11 + 0.07 * art), g * (art < 0.4 ? 1.35 : art < 0.75 ? 0.72 : 1.08)); } }
  private kauz(laut: number) { this.ton(720, laut, 0.55, 0, 690, 0.08); this.ton(700, laut * 0.6, 0.18, 1.3, 690, 0.03); this.ton(740, laut, 1.1, 1.6, 640, 0.1); }

  tick(dt: number, u: OrtsLage) {
    this.uhr += dt; this.hier = u; const oben = u.unten ? 0 : 1, zu = (g: GainNode, v: number, s = 0.4) => g.gain.setTargetAtTime(v, this.ctx.currentTime, s); this.daempfer.frequency.setTargetAtTime(u.dumpf ? 700 : 9000, this.ctx.currentTime, 0.2); zu(this.sammel, u.dumpf ? 0.45 : 1);
    if (this.vor >= 0 && oben) {
      const s = schlag(this.vor, u.stunde); if (s) this.kirchen.map((k) => ({ k, d: Math.hypot(k.x - u.x, k.z - u.z) })).filter((q) => q.d < GLOCKE_WEIT).sort((a, b) => a.d - b.d).slice(0, 2).forEach(({ k, d }, i) => {
        const laut = () => glockeLaut(Math.hypot(k.x - this.hier.x, k.z - this.hier.z)), ab = d / 340 + i * 0.7; for (let j = 0; j < s.n; j++) this.reihe.push({ t: this.uhr + ab + j * (s.art === 'stunde' ? 1.35 : 0.72), f: () => this.glocke(k.ton * (s.art === 'gelaeut' ? [1, 1.19, 1.5][j % 3] : 1), laut()) });
      });
      if (gong(this.vor, u.stunde) && u.schule < SCHULE_WEIT) { const l = 0.05 * (1 - u.schule / SCHULE_WEIT); [523, 415, 466, 311].forEach((f, i) => this.ton(f, l, 1.3, i * 0.55)); }
    }
    this.vor = u.stunde; if (!oben) this.reihe.length = 0; for (let i = this.reihe.length - 1; i >= 0; i--) if (this.reihe[i].t <= this.uhr) this.reihe.splice(i, 1)[0].f();
    zu(this.welle, oben * wellen(u.wasser) * (0.16 + 0.07 * Math.sin(this.uhr * 0.9) + 0.05 * Math.sin(this.uhr * 2.3 + 1)), 0.25); zu(this.luft, u.unten ? 0.2 : 0, 0.6);
    if ((this.silbe -= dt) <= 0) { // Stimmen: jedes Band schwillt im Silbentakt an und ab
      this.silbe = 0.11 + this.rnd() * 0.08; const l = oben * Math.min(1, u.leute / 22) * 0.17, p = oben * pausenhof(u.stunde, u.schule) * (1 - u.regen) * 0.2;
      for (const s of this.stimmen) { s.soll = (s.hoch ? p + l * 0.35 : l + p * 0.25) * (0.25 + 0.75 * this.rnd() ** 1.5); zu(s.g, s.soll, 0.06); }
    }
    const v = oben * u.gruen * vogelZeit(u.stunde) * (1 - 0.85 * u.regen); if (v > 0.05 && (this.vogelT -= dt) <= 0) { this.vogelT = (0.5 + this.rnd() * 3) / (0.35 + v); this.vogel(0.028 * v * (0.3 + 0.7 * this.rnd())); }
    if (oben && u.wald > 0.4 && (u.stunde > 22 || u.stunde < 4) && u.regen < 0.3 && (this.kauzT -= dt) <= 0) { this.kauzT = 14 + this.rnd() * 25; this.kauz(0.03 * (0.4 + 0.6 * this.rnd())); }
  }
}
