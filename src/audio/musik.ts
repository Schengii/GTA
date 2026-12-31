/**
 * Musik der Radiosender als Noten, rein und testbar: Jedes Stück entsteht aus einem Startwert (Tonart, Akkordfolge, Motive, Aufbau aus Vers und Refrain).
 * Die Klassik-Stücke sind gemeinfrei und als Noten hinterlegt. Den Klang macht `klang.ts` daraus.
 */
export type Instrument = 'kick' | 'snare' | 'clap' | 'hat' | 'offen' | 'becken' | 'tom' | 'rassel' | 'bass' | 'sub' | 'flaeche' | 'zupf' | 'epiano' | 'gitarre' | 'stumm' | 'melodie' | 'chor' | 'klavier' | 'streicher';
/** `t` und `d` in Schlägen ab Beginn des Abschnitts, `n` MIDI-Ton, `v` Stärke 0..1. */
export interface Note { t: number; d: number; i: Instrument; n: number; v: number }
export interface Abschnitt { /** Gleiche Kennung = gleicher Klang, wird nur einmal berechnet */ id: string; schlaege: number; noten: Note[] }
export type Stil = 'pop' | 'synth' | 'lofi' | 'rock' | 'klassik' | 'bett';
export interface Stueck { stil: Stil; titel: string; interpret: string; bpm: number; abschnitte: Abschnitt[] }

export function zufall(seed: number) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type Rnd = () => number;
const aus = <T>(r: Rnd, l: readonly T[]): T => l[Math.floor(r() * l.length)];

const DUR = [0, 2, 4, 5, 7, 9, 11], MOLL = [0, 2, 3, 5, 7, 8, 10];
/** Akkordfolgen als Stufen (0 = Grundton), je Stil. */
const FOLGEN: Record<Exclude<Stil, 'klassik'>, readonly (readonly number[])[]> = {
  pop: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 0, 4, 5], [0, 2, 3, 4]], synth: [[0, 5, 2, 6], [0, 3, 5, 6], [0, 6, 5, 6], [5, 6, 0, 0], [0, 2, 6, 3]],
  lofi: [[1, 4, 0, 5], [3, 2, 1, 0], [0, 5, 1, 4], [3, 4, 2, 5]], rock: [[0, 5, 2, 6], [0, 6, 3, 0], [0, 2, 6, 3], [0, 3, 0, 6]], bett: [[0, 3, 5, 4], [0, 5, 3, 4]],
};
const TEMPO: Record<Exclude<Stil, 'klassik'>, [number, number]> = { pop: [100, 124], synth: [88, 116], lofi: [72, 86], rock: [122, 156], bett: [108, 108] };
/** Aufbau: Kürzel je Abschnitt; gleiche Kürzel klingen gleich. */
const AUFBAU: Record<Exclude<Stil, 'klassik'>, readonly string[]> = {
  pop: ['intro', 'vers', 'refrain', 'vers2', 'refrain', 'bruecke', 'refrain', 'ende'], synth: ['intro', 'vers', 'refrain', 'vers2', 'refrain', 'bruecke', 'refrain', 'ende'],
  lofi: ['intro', 'vers', 'refrain', 'vers2', 'refrain', 'ende'], rock: ['intro', 'vers', 'refrain', 'vers2', 'refrain', 'bruecke', 'refrain', 'refrain', 'ende'], bett: ['vers', 'vers2'],
};
const TITEL: Record<Exclude<Stil, 'klassik'>, readonly [readonly string[], readonly string[], readonly string[]]> = {
  pop: [['Sommer', 'Rhein', 'Lichter', 'Heimweh', 'Montag', 'Herz', 'Fenster', 'Regen', 'Abend', 'Insel'], ['tag', 'gold', 'ufer', 'melodie', 'blau', 'karussell', 'echo', 'brücke', 'kinder', 'licht'], ['Mara Lindt', 'Die Uferlosen', 'Jonte & die Nachbarn', 'Papierflieger', 'Hanna Vogtland', 'Halbe Stadt']],
  synth: [['Neon', 'Nacht', 'Chrom', 'Laser', 'Radar', 'Asphalt', 'Video', 'Signal', 'Kobalt', 'Stern'], ['fahrt', 'kino', 'herz', 'linie', 'welle', 'traum', 'jäger', 'strom', 'grenze', 'puls'], ['Kassette 84', 'Nachtbus', 'Polarkreis Süd', 'Modul Eins', 'Vega Tangente', 'Lena Lux']],
  lofi: [['Kaffee', 'Fenster', 'Staub', 'Regen', 'Sonntag', 'Bücher', 'Kreide', 'Balkon', 'Milch', 'Schlaf'], ['pause', 'platz', 'notiz', 'schleife', 'zimmer', 'schatten', 'glas', 'laden', 'faden', 'zug'], ['Tante Emma Trio', 'Herr Flimmer', 'Zimmer 12', 'Kleingarten', 'Moll & Söhne', 'Beiläufig']],
  rock: [['Donner', 'Beton', 'Feuer', 'Motor', 'Rost', 'Sturm', 'Schrott', 'Funken', 'Stahl', 'Kurven'], ['vogel', 'herz', 'straße', 'platz', 'nacht', 'könig', 'regen', 'schlag', 'wolf', 'flug'], ['Vollgas Südstadt', 'Die Zündkerzen', 'Rauhputz', 'Garage Sieben', 'Kaltstart', 'Eisenheinrich']],
  bett: [['Nachrichten'], ['bett'], ['Redaktion']],
};

interface Satz { r: Rnd; stil: Exclude<Stil, 'klassik'>; grund: number; leiter: readonly number[]; folge: readonly number[]; folge2: readonly number[]; motiv: Motiv; motivR: Motiv; muster: number }
/** Rhythmus (Achtel) und Kontur eines zweitaktigen Motivs. */
interface Motiv { t: number[]; d: number[]; k: number[] }
const stufe = (s: Satz, grad: number) => { const n = s.leiter.length, o = Math.floor(grad / n); return s.grund + 12 * o + s.leiter[grad - o * n]; };

function motiv(r: Rnd, dicht: number): Motiv {
  const t: number[] = [], d: number[] = [], k: number[] = []; let lage = Math.floor(r() * 3) * 2;
  for (let p = r() < 0.4 ? 1 : 0; p < 15;) { const l = r() < dicht ? 1 : r() < 0.6 ? 2 : 3; if (r() > 0.16 || !t.length) { t.push(p); d.push(Math.min(l, 16 - p)); k.push(lage); lage = Math.max(-3, Math.min(6, lage + aus(r, [-2, -1, -1, 1, 1, 2, 0, r() < 0.3 ? 3 : -1]))); } p += l; }
  return { t, d, k };
}
/** Melodie über acht Takten: Motiv, Wiederholung, Motiv, Abschluss auf dem Grundton. */
function melodie(s: Satz, folge: readonly number[], m: Motiv, takte: number, lage: number, i: Instrument, v: number): Note[] {
  const out: Note[] = [];
  for (let b = 0; b < takte; b += 2) {
    const schluss = b + 2 >= takte && takte >= 8;
    m.t.forEach((t8, j) => {
      const takt = b + Math.floor(t8 / 8), akk = folge[takt % folge.length], stark = t8 % 4 === 0; let g = akk + m.k[j]; if (stark && (((g - akk) % 7) + 7) % 2) g -= 1; // auf den Schwerpunkten Akkordtöne
      while (g > 9) g -= 7; while (g < -2) g += 7; if (schluss && t8 >= 10) { if (t8 >= 12) return; g = folge[(takt) % folge.length]; while (g > 7) g -= 7; }
      out.push({ t: b * 4 + t8 / 2, d: (schluss && t8 >= 10 ? 4 : m.d[j]) / 2 * 0.94, i, n: stufe(s, g) + lage, v: v * (stark ? 1 : 0.8) });
    });
  }
  return out;
}
/** Akkord nah an der Mitte `um`. */
function griff(s: Satz, grad: number, um: number, sept = false): number[] { return [0, 2, 4, ...(sept ? [6] : [])].map((q) => { let n = stufe(s, grad + q); while (n > um + 6) n -= 12; while (n < um - 6) n += 12; return n; }).sort((a, b) => a - b); }

function abschnitt(s: Satz, art: string): Abschnitt {
  const { r, stil } = s, refrain = art === 'refrain', intro = art === 'intro', ende = art === 'ende', bruecke = art === 'bruecke', takte = intro || ende || bruecke ? 4 : 8, folge = refrain ? s.folge2 : s.folge, N: Note[] = [];
  const add = (i: Instrument, t: number, d: number, n: number, v: number) => { if (t < takte * 4) N.push({ i, t, d, n, v }); };
  const swing = stil === 'lofi' ? 0.09 : 0, volles = !intro && !bruecke;
  for (let b = 0; b < takte; b++) {
    const t0 = b * 4, akk = folge[b % folge.length], g = stufe(s, akk), bass = g - 12 * Math.round((g - 38) / 12), letzter = b === takte - 1, aus4 = ende && b >= 2;
    // Schlagzeug
    if (stil === 'pop' && !aus4) {
      if (volles) { for (const q of refrain ? [0, 1, 2, 3] : s.muster ? [0, 1.5, 2.5] : [0, 2, 2.5]) add('kick', t0 + q, 0.2, 0, 0.95); for (const q of [1, 3]) { add('snare', t0 + q, 0.2, 0, 0.75); if (refrain) add('clap', t0 + q, 0.2, 0, 0.6); } }
      for (let q = 0; q < 4; q += 0.5) add(refrain && q % 1 ? 'offen' : 'hat', t0 + q, 0.1, 0, q % 1 ? 0.5 : 0.35); if (refrain) for (let q = 0; q < 4; q += 0.25) add('rassel', t0 + q, 0.1, 0, q % 0.5 ? 0.2 : 0.32);
    }
    if (stil === 'synth' && !aus4) {
      if (!intro || b > 1) for (const q of bruecke ? [0] : [0, 1, 2, 3]) add('kick', t0 + q, 0.2, 0, 1); if (volles) for (const q of [1, 3]) add('snare', t0 + q, 0.4, 0, 0.9);
      for (let q = 0; q < 4; q += 0.25) if (q % 1) add(q % 1 === 0.5 && refrain ? 'offen' : 'hat', t0 + q, 0.1, 0, q % 0.5 ? 0.22 : 0.42);
    }
    if (stil === 'lofi' && !aus4 && !(intro && b < 2)) {
      for (const q of s.muster ? [0, 1.75, 2.5] : [0, 0.75, 2.25]) add('kick', t0 + q + (q % 0.5 ? swing : 0), 0.2, 0, 0.8); for (const q of [1, 3]) add('snare', t0 + q + 0.02, 0.2, 0, 0.5);
      for (let q = 0; q < 4; q += 0.5) add('hat', t0 + q + (q % 1 ? swing : 0), 0.1, 0, (q % 1 ? 0.24 : 0.36) * (0.8 + r() * 0.4));
    }
    if (stil === 'rock' && !aus4) {
      if (!(intro && b < 2)) { for (const q of refrain ? [0, 0.5, 2, 2.5] : s.muster ? [0, 1.5, 2] : [0, 2, 2.5]) add('kick', t0 + q, 0.2, 0, 1); for (const q of [1, 3]) add('snare', t0 + q, 0.2, 0, 1); }
      for (let q = 0; q < 4; q += 0.5) add(refrain ? 'offen' : 'hat', t0 + q, 0.1, 0, q % 1 ? 0.38 : 0.55);
      if (letzter && !ende) for (let q = 0; q < 8; q++) add('tom', t0 + 2 + q / 4, 0.2, 52 - q * 2, 0.7);
    }
    if (stil === 'bett') { add('kick', t0, 0.2, 0, 0.5); add('kick', t0 + 2, 0.2, 0, 0.4); for (let q = 0; q < 4; q += 0.5) add('hat', t0 + q, 0.1, 0, 0.25); }
    if (b === 0 && (refrain || ende) && stil !== 'lofi') add('becken', t0, 2, 0, 0.7);
    // Bass
    if (!intro || b > 1) {
      if (aus4) { if (b === 2) add(stil === 'lofi' ? 'sub' : 'bass', t0, 4, stufe(s, 0) - 24, 0.7); }
      else if (stil === 'lofi') { add('sub', t0, 1.6, bass, 0.85); add('sub', t0 + 2.25 + swing, 1.2, bass + (r() < 0.4 ? 7 : 0), 0.7); }
      else if (stil === 'synth') for (let q = 0; q < 4; q += 0.5) add('bass', t0 + q, 0.42, bass + (q % 1 ? 12 : 0), 0.8);
      else if (stil === 'rock') for (let q = 0; q < 4; q += 0.5) add('bass', t0 + q, 0.46, bass + (letzter && q >= 3 ? 2 : 0), 0.85);
      else if (stil === 'pop') for (const q of refrain ? [0, 0.75, 1.5, 2, 2.75, 3.5] : [0, 1.5, 2.5]) add('bass', t0 + q, refrain ? 0.6 : 0.9, bass + (q === 2.75 ? 12 : 0), 0.8);
      else add('bass', t0, 3.5, bass, 0.5);
    }
    // Harmonie
    const gr = griff(s, akk, stil === 'lofi' ? 62 : 60, stil === 'lofi');
    if (aus4) { if (b === 2) for (const n of griff(s, 0, 60)) add(stil === 'rock' ? 'gitarre' : stil === 'lofi' ? 'epiano' : 'flaeche', t0, 7, n - (stil === 'rock' ? 12 : 0), 0.7); continue; }
    if (stil === 'pop') { for (const n of gr) add('flaeche', t0, 3.9, n, refrain ? 0.55 : 0.35); if (!refrain) for (let q = 0; q < 8; q++) add('zupf', t0 + q / 2, 0.45, gr[[0, 1, 2, 1, 0, 2, 1, 2][q]] + 12, 0.45); else for (const q of [0, 1.5, 3]) for (const n of gr) add('klavier', t0 + q, 1.2, n, 0.5); if (refrain) for (const n of gr) add('chor', t0, 3.9, n, 0.35); }
    if (stil === 'synth') { for (const n of gr) add('flaeche', t0, 3.95, n, 0.6); if (!bruecke) for (let q = 0; q < 16; q++) add('zupf', t0 + q / 4, 0.22, gr[q % 3] + 12 * (1 + (q % 6 > 2 ? 1 : 0)), refrain ? 0.4 : 0.26); }
    if (stil === 'lofi') { const l = s.muster ? [0, 2.5] : [0, 1.5, 3]; for (const q of l) gr.forEach((n, j) => add('epiano', t0 + q + j * 0.03 + (q % 1 ? swing : 0), 1.6, n, 0.5 + r() * 0.12)); }
    if (stil === 'rock') { const p = bass + 12; if (refrain) for (const q of [0, 1.5, 2, 3]) for (const n of [p, p + 7, p + 12]) add('gitarre', t0 + q, q === 0 ? 1.45 : 0.95, n, 0.75); else if (bruecke) for (const n of [p, p + 7]) add('gitarre', t0, 3.9, n, 0.6); else for (let q = 0; q < 4; q += 0.5) for (const n of [p, p + 7]) add(q === 0 ? 'gitarre' : 'stumm', t0 + q, 0.4, n, 0.7); }
    if (stil === 'bett') { for (const n of gr) add('flaeche', t0, 3.9, n, 0.4); for (let q = 0; q < 8; q++) add('zupf', t0 + q / 2, 0.3, gr[q % 3] + 12, 0.3); }
  }
  // Melodie
  if (stil !== 'bett') {
    const lage = stil === 'rock' ? 0 : 12, inst: Instrument = stil === 'lofi' ? 'zupf' : 'melodie';
    if (refrain) N.push(...melodie(s, folge, s.motivR, takte, lage, inst, 0.75)); else if (art === 'vers2' || (art === 'vers' && stil !== 'rock')) N.push(...melodie(s, folge, s.motiv, takte, stil === 'synth' || stil === 'rock' ? 0 : lage, art === 'vers' && stil === 'pop' ? 'chor' : inst, 0.5)); else if (bruecke && stil !== 'synth') N.push(...melodie(s, folge, s.motiv, takte, lage, stil === 'pop' ? 'klavier' : inst, 0.55));
  }
  return { id: art, schlaege: takte * 4, noten: N.sort((a, b) => a.t - b.t) };
}

export function komponiere(stil: Stil, seed: number): Stueck {
  if (stil === 'klassik') return KLASSIK[Math.abs(seed) % KLASSIK.length]();
  const r = zufall(seed + stil.length * 7919), [t0, t1] = TEMPO[stil], folge = aus(r, FOLGEN[stil]), folge2 = aus(r, FOLGEN[stil].filter((f) => f !== folge).concat(FOLGEN[stil].length < 2 ? [folge] : [])), moll = stil === 'synth' || stil === 'rock';
  const s: Satz = { r, stil, grund: 60 + Math.floor(r() * 8) - 4, leiter: moll ? MOLL : DUR, folge, folge2, motiv: motiv(r, 0.4), motivR: motiv(r, 0.55), muster: Math.floor(r() * 2) };
  const fertig = new Map<string, Abschnitt>(), [a, b, wer] = TITEL[stil];
  return { stil, titel: aus(r, a) + aus(r, b), interpret: aus(r, wer), bpm: Math.round(t0 + r() * (t1 - t0)), abschnitte: AUFBAU[stil].map((k) => { let q = fertig.get(k); if (!q) fertig.set(k, q = abschnitt(s, k)); return q; }) };
}

// ------------------------------------------------------------ Klassik (gemeinfrei)
/** Notenfolge „E5 D#5 …“ mit Dauer nach dem Doppelpunkt (Schläge, sonst `d`); `r` = Pause, `+` verbindet Töne. */
export function noten(text: string, d: number, i: Instrument, v: number, t = 0): Note[] {
  const out: Note[] = []; for (const w of text.split(/\s+/).filter(Boolean)) { const [ton, l] = w.split(':'), dauer = l ? Number(l) : d; if (ton !== 'r') for (const q of ton.split('+')) out.push({ t, d: dauer, i, n: midi(q), v }); t += dauer; } return out;
}
export function midi(name: string): number { const m = /^([A-H])([#b]?)(-?\d)$/.exec(name); if (!m) throw new Error(`Note: ${name}`); return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11, B: 11 }[m[1]]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1); }
/** Nach Schlägen in Abschnitte teilen, damit keiner lange berechnet wird. */
function teile(noten: Note[], schlaege: number, lang: number): Abschnitt[] {
  const out: Abschnitt[] = []; for (let t = 0; t < schlaege; t += lang) { const bis = Math.min(schlaege, t + lang); out.push({ id: `t${t}`, schlaege: bis - t, noten: noten.filter((n) => n.t >= t - 1e-6 && n.t < bis - 1e-6).map((n) => ({ ...n, t: Math.max(0, n.t - t) })).sort((a, b) => a.t - b.t) }); } while (out[out.length - 1].noten.length < 4) out.pop(); return out; // Reste klingen im Ausklang nach
}
/** Ode an die Freude (9. Sinfonie, Opus 125): Thema dreimal, erst allein, dann mit Begleitung, zuletzt voll. */
function ode(): Stueck {
  const A = (s: string) => `F#4 F#4 G4 A4 A4 G4 F#4 E4 D4 D4 E4 F#4 ${s}`, thema = `${A('F#4:1.5 E4:0.5 E4:2')} ${A('E4:1.5 D4:0.5 D4:2')} E4 E4 F#4 D4 E4 F#4:0.5 G4:0.5 F#4 D4 E4 F#4:0.5 G4:0.5 F#4 E4 D4 E4 A3 F#4 F#4 F#4 G4 A4 A4 G4 F#4 E4 D4 D4 E4 F#4 E4:1.5 D4:0.5 D4:2`;
  const bass = 'D3 A2 D3 A2 D3 A2 A2 A2 D3 A2 D3 A2 G2 A2 A2 D3 A2 D3 A2 D3 A2 A2 E3 A2 D3 A2 D3 A2 G2 A2 A2 D3'.split(' ').map((n) => `${n}:2`).join(' '), akk = 'D4+F#4 E4+G4 D4+F#4 C#4+E4 D4+F#4 E4+G4 C#4+E4 D4+F#4 C#4+E4 D4+F#4 C#4+E4 C#4+E4 D4+F#4 E4+G4 D4+F#4 C#4+D4'.split(' ').map((n) => `${n}:4`).join(' '), N: Note[] = [];
  N.push(...noten(thema, 1, 'streicher', 0.55).map((n) => ({ ...n, n: n.n - 12 })), ...noten(thema, 1, 'streicher', 0.7, 64), ...noten(bass, 2, 'streicher', 0.5, 64), ...noten(thema, 1, 'streicher', 0.8, 128).map((n) => ({ ...n, n: n.n + 12 })), ...noten(thema, 1, 'chor', 0.45, 128), ...noten(bass, 2, 'streicher', 0.7, 128), ...noten(akk, 4, 'streicher', 0.35, 128));
  return { stil: 'klassik', titel: 'Ode an die Freude, Thema aus der 9. Sinfonie', interpret: 'Ludwig van Beethoven', bpm: 116, abschnitte: teile(N, 192, 32) };
}
/** Für Elise (WoO 59), Hauptthema und Mittelteil. */
function elise(): Stueck {
  const auf = 'E5 D#5', a1 = 'E5 D#5 E5 H4 D5 C5 A4:0.75 C4 E4 A4 H4:0.75 E4 G#4 H4', a2 = `C5:0.75 E4 ${auf}`, b = 'H4 C5 D5 E5:0.75 G4 F5 E5 D5:0.75 F4 E5 D5 C5:0.75 E4 D5 C5 H4:0.5 E4 E5 r E5 E6 r D#5 E5 r';
  const l1 = 'r:1.5 A2 E3 A3 r:0.75 E2 E3 G#3 r:0.75 A2 E3 A3 r:0.75', l2 = 'r:1.5 A2 E3 A3 r:0.75 E2 E3 G#3 r:0.75 A2 E3 A3 r:0.25', lb = 'r:0.75 C3 G3 C4 r:0.75 G2 G3 H3 r:0.75 A2 E3 A3 r:0.75 E2 E3 r:3';
  const N: Note[] = []; let t = 0; const satz = (r: string, l: string) => { const R = noten(r, 0.25, 'klavier', 0.62, t); N.push(...R, ...noten(l, 0.25, 'klavier', 0.42, t).map((n) => ({ ...n, d: 1 }))); t += dauer(r); };
  const vor = `${a1} ${a2}`, nach = a1.replace('H4:0.75 E4 G#4 H4', 'H4:0.75 E4 C5 H4'); satz(auf, ''); for (let k = 0; k < 2; k++) { satz(vor, l1); satz(`${nach} ${k ? 'A4:0.75' : `A4:1 ${auf}`}`, l2); } for (let k = 0; k < 2; k++) { satz(b, lb); satz('D#5 E5 D#5', ''); satz(vor, l1); satz(`${nach} ${k ? 'A4:3' : 'A4:0.75'}`, l2); }
  function dauer(s: string) { return s ? s.trim().split(/\s+/).reduce((n, w) => n + (Number(w.split(':')[1]) || 0.25), 0) : 0; }
  return { stil: 'klassik', titel: 'Für Elise', interpret: 'Ludwig van Beethoven', bpm: 66, abschnitte: teile(N, Math.ceil(t), 16) };
}
/** Mondscheinsonate (Opus 27 Nr. 2), Beginn des ersten Satzes. */
function mond(): Stueck {
  const T = 1 / 3, dr = (s: string, n: number) => Array(n).fill(s).join(' '), a = 'G#3 C#4 E4';
  const rechts = [dr(a, 4), dr(a, 4), `${dr('A3 C#4 E4', 2)} ${dr('A3 D4 F#4', 2)}`, `G#3 C4 F#4 ${a} G#3 C#4 D#4 F#3 C4 D#4`, `E3 G#3 C#4 ${dr(a, 3)}`, dr('G#3 D#4 F#4', 4), dr(a, 4), dr('A3 C#4 F#4', 4), `${dr('G#3 H3 E4', 2)} ${dr('A3 H3 D#4', 2)}`, dr('G#3 H3 E4', 4)].join(' ');
  const bass = 'C#2+C#3:4 H1+H2:4 A1+A2:2 F#1+F#2:2 G#1+G#2:2 G#1+G#2:2 C#2+C#3:4 C2+C3:4 C#2+C#3:4 F#1+F#2:4 H1+H2:4 E2+E3:4', oben = 'r:16 r:3 G#4:0.75 G#4:0.25 G#4:3 G#4:0.75 G#4:0.25 G#4:4 A4:4 G#4:2 F#4:1 H4:1 E4:4', N: Note[] = [];
  for (const t of [0, 40]) N.push(...noten(rechts, T, 'klavier', 0.34, t).map((n) => ({ ...n, d: 0.9 })), ...noten(bass, 4, 'klavier', 0.46, t), ...noten(oben, 1, 'klavier', 0.66, t)); N.push(...noten(`${dr(a, 4)}`, T, 'klavier', 0.3, 80).map((n) => ({ ...n, d: 1 })), ...noten('C#2+C#3:4', 4, 'klavier', 0.4, 80));
  return { stil: 'klassik', titel: 'Mondscheinsonate, Adagio', interpret: 'Ludwig van Beethoven', bpm: 54, abschnitte: teile(N, 84, 12) };
}
/** Präludium C-Dur (BWV 846): je Takt fünf Töne, immer dieselbe Brechung. */
function praeludium(): Stueck {
  const T = '60 64 67 72 76|60 62 69 74 77|59 62 67 74 77|60 64 67 72 76|60 64 69 76 81|60 62 66 69 74|59 62 67 74 79|59 60 64 67 72|57 60 64 67 72|50 57 62 66 72|55 59 62 67 71|55 58 64 67 73|53 57 62 69 74|53 56 62 65 71|52 55 60 67 72|52 53 57 60 65|50 53 57 60 65|43 50 55 59 65|48 52 55 60 64|48 55 58 60 64|41 53 57 60 64|42 48 57 60 63|44 53 59 60 62|43 53 55 59 62|43 52 55 60 64|43 50 55 60 65|43 50 55 59 65|43 51 57 60 66|43 52 55 60 67|43 50 55 60 65|43 50 55 59 65|36 48 55 58 64'.split('|').map((z) => z.split(' ').map(Number)), N: Note[] = [];
  T.forEach((a, b) => { for (let h = 0; h < 2; h++) [0, 1, 2, 3, 4, 2, 3, 4].forEach((k, j) => N.push({ i: 'klavier', t: b * 4 + h * 2 + j / 4, d: k === 0 ? 2 : k === 1 ? 1.75 : 0.5, n: a[k], v: (k ? 0.42 : 0.55) + 0.08 * Math.sin(b / 5) })); });
  for (const n of [36, 48, 52, 55, 60]) N.push({ i: 'klavier', t: 128, d: 4, n, v: 0.42 }); return { stil: 'klassik', titel: 'Präludium in C-Dur', interpret: 'Johann Sebastian Bach', bpm: 70, abschnitte: teile(N, 132, 16) };
}
const KLASSIK = [ode, elise, mond, praeludium];
/** Dauer eines Abschnitts in Sekunden. */
export const sekunden = (s: Stueck, a: Abschnitt) => (a.schlaege * 60) / s.bpm;
