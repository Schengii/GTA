/**
 * Begehbare U-Bahn-Stationen (nachgeladen mit den Bahnen): baut aus dem Grundriss (`stationsplan.ts`) die Netze der nächsten Station und beantwortet, wo man
 * darin steht, anstößt und hinsieht (`bonnTown.unten`). Das Licht steckt in den Farben, damit keine Lampe dazukommt. Farben der Platten, Bänder und Böden nach
 * Fotos (`docs/BONN-VORLAGEN.md`), Lage von Treppen und Gängen frei gewählt.
 */
import * as THREE from 'three';
import type { Ray } from '../combat/hitbox';
import { ownRandom } from '../ownRandom';
import { type Kurs, stelle } from './bahnNetz';
import { BANK, DECKE, type Flaeche, HALB, HOCH, type P2, SCHRITT, type Station, type Wand, type Wege, hoehe, planeStationen, stationsBoden, stationsStoss, stationsStrahl } from './stationsplan';
import wege from './stationswege.json';

type P3 = readonly [number, number, number];
/** Farben einer Station: Platten am Bahnsteig, Decke darüber, Boden, Platten und Decke der Gänge, Bänke. */
interface Farben { wand: number; decke: number; boden: number; gang: number; gangdecke: number; bank: number }
const FARBEN: Record<string, Farben> = {
  'Universität / Markt': { wand: 0x9dbb2c, decke: 0x86a326, boden: 0x77736c, gang: 0xa6c038, gangdecke: 0xb9bfa0, bank: 0x3b3d3f },
  Juridicum: { wand: 0x1f4fd0, decke: 0xd9d4c6, boden: 0x6b6a67, gang: 0x2a58cf, gangdecke: 0xd9d4c6, bank: 0x3b3d3f },
  'Heussallee/Museumsmeile': { wand: 0xe6d31f, decke: 0xb79c34, boden: 0x8d6250, gang: 0xdcca2c, gangdecke: 0xc9b254, bank: 0x3f9a4a },
  'Robert-Schuman-Platz': { wand: 0xe9591d, decke: 0xd44d18, boden: 0x5a5652, gang: 0xcdbb98, gangdecke: 0xb7391f, bank: 0x3b3d3f },
  Stadthalle: { wand: 0x419558, decke: 0x35784a, boden: 0xb9ab8e, gang: 0x4a9a60, gangdecke: 0x3c7f50, bank: 0x7c3f7e },
  'Bad Godesberg Bahnhof': { wand: 0xb9682f, decke: 0xcbb894, boden: 0x8b8171, gang: 0xc6b48f, gangdecke: 0xd8ccb2, bank: 0x3b3d3f },
  Hauptbahnhof: { wand: 0xe8e5dc, decke: 0x67645f, boden: 0x505356, gang: 0xe8e5dc, gangdecke: 0x6a6762, bank: 0xd9531e },
  'Museum Koenig': { wand: 0xab4a25, decke: 0xd9d4c6, boden: 0x5b5955, gang: 0xab4a25, gangdecke: 0x77736c, bank: 0x3b3d3f },
  'Plittersdorfer Straße': { wand: 0x3d8adc, decke: 0x35598f, boden: 0x625f5a, gang: 0xd6d2c6, gangdecke: 0x35598f, bank: 0xc89a56 },
  Wurzerstraße: { wand: 0xe6e2d6, decke: 0x8d3328, boden: 0x96504a, gang: 0xe6e2d6, gangdecke: 0xb5442e, bank: 0xc89a56 },
  'Bundesrechnungshof/Auswärtiges Amt': { wand: 0xe88a1c, decke: 0xd9d4c6, boden: 0x5b5955, gang: 0xe0761f, gangdecke: 0x77736c, bank: 0x3b3d3f },
};
/** Station ohne eigenen Eintrag: helle Platten. */
const HELL: Farben = { wand: 0xd6d2c6, decke: 0xc9c5ba, boden: 0x7d7a74, gang: 0xcfcbbf, gangdecke: 0xdad7cd, bank: 0x3b3d3f };
/** Ausgänge auf den Schildern, wo der Name des Modells nicht reicht. */
const AUSGANG: Record<string, string> = { 'U-Universitaet': 'Universität', 'U-Weberstrasse': 'Weberstraße', 'U-Faehrgasse-Sued': 'Fährgasse', 'U-Faehrgasse-Nord': 'Fährgasse', 'U-Arndtstrasse': 'Arndtstraße', 'U-Tempelstrasse': 'Tempelstraße', 'U-Kaiser-Friedrich': 'Kaiser-Friedrich-Str.', 'U-Simrockstrasse': 'Simrockstraße', 'U-Genscherallee-Nord': 'Genscherallee', 'U-Genscherallee-Sued': 'Genscherallee', 'U-Welckerstrasse': 'Welckerstraße', 'U-Heussallee-Treppe': 'Heussallee', 'U-Schuman-Platz': 'Robert-Schuman-Platz', 'U-Wurzerstrasse': 'Wurzerstraße', 'U-Elsaesser': 'Elsässer Straße', 'U-Roonstrasse': 'Roonstraße', 'U-Moltkestrasse': 'Moltkestraße', 'U-Loebestrasse': 'Löbestraße', 'U-Heydt-Strasse': 'Von-der-Heydt-Straße', 'U-Helmut-Kohl-Allee': 'Helmut-Kohl-Allee', 'U-Deutsche-Bahn': 'Bahnhof', Hauptbahnhof: 'Hauptbahnhof' };
const ausgang = (m: string) => AUSGANG[m] ?? m.replace(/^U-/, '').replace(/-/g, ' ');

const LICHT = 0xfff6e2, FUGE = 0x17171a, SCHOTTER = 0x4a4540, BETON = 0x6d6a65, STAHL = 0xa9aeb3, SCHIENE = 0xb7bcc0;
/** Decke über dem Bahnsteig, Beginn und Weite der Rundung zur Wand, Namensband (m über dem Bahnsteig). */
const HOEHE = 3, RUND = 2.15, WEIT = 0.85, BAND = [1.74, 2.06] as const, FELD = 1.25;

/** Sammelt Vierecke mit Farbe je Ecke; Lage bezogen auf die Mitte der Station. */
export class Netz {
  pos: number[] = []; col: number[] = []; uv: number[] = []; idx: number[] = []; private f = new THREE.Color();
  constructor(private o: P2) {}
  viereck(p: readonly [P3, P3, P3, P3], farbe: number, l: number | readonly [number, number, number, number] = 1, uv?: readonly [number, number, number, number]) {
    const i = this.pos.length / 3, h = typeof l === 'number' ? [l, l, l, l] : l; this.f.setHex(farbe);
    p.forEach((q, k) => { this.pos.push(q[0] - this.o[0], q[1], q[2] - this.o[1]); this.col.push(this.f.r * h[k], this.f.g * h[k], this.f.b * h[k]); if (uv) this.uv.push(k === 0 || k === 3 ? uv[0] : uv[2], k < 2 ? uv[1] : uv[3]); else this.uv.push(q[0] - this.o[0], q[2] - this.o[1]); }); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  vieleck(p: readonly P2[], y: (q: P2) => number, farbe: number, l: number) { const i = this.pos.length / 3; this.f.setHex(farbe).multiplyScalar(l); for (const q of p) { this.pos.push(q[0] - this.o[0], y(q), q[1] - this.o[1]); this.col.push(this.f.r, this.f.g, this.f.b); this.uv.push(q[0] - this.o[0], q[1] - this.o[1]); } for (let k = 2; k < p.length; k++) this.idx.push(i, i + k - 1, i + k); }
  /** Quader zwischen zwei Punkten auf gleicher Achse: Mitte unten, halbe Länge entlang `t`, halbe Breite, Höhe. */
  kiste(c: P3, t: P2, lang: number, breit: number, hoch: number, farbe: number, l = 0.9) {
    const e = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): P2 => [c[0] + t[0] * lang * a - t[1] * breit * b, c[2] + t[1] * lang * a + t[0] * breit * b]); for (let k = 0; k < 4; k++) { const p = e[k], q = e[(k + 1) % 4], s = l * (k % 2 ? 0.8 : 0.92); this.viereck([[p[0], c[1], p[1]], [q[0], c[1], q[1]], [q[0], c[1] + hoch, q[1]], [p[0], c[1] + hoch, p[1]]], farbe, s); } this.vieleck(e, () => c[1] + hoch, farbe, l); this.vieleck(e, () => c[1], farbe, l * 0.6);
  }
  /** Schräger Handlauf von p nach q. */
  stab(p: P3, q: P3, d: number, farbe: number) { const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, nx = (-(q[2] - p[2]) / l) * d, nz = ((q[0] - p[0]) / l) * d; for (const [a, b, c, e, h] of [[-1, 0, 1, 0, 1.1], [1, 0, 1, -2, 0.8], [-1, 0, -1, -2, 0.8], [-1, -2, 1, -2, 0.6]]) this.viereck([[p[0] + nx * a, p[1] + d * b, p[2] + nz * a], [q[0] + nx * a, q[1] + d * b, q[2] + nz * a], [q[0] + nx * c, q[1] + d * e, q[2] + nz * c], [p[0] + nx * c, p[1] + d * e, p[2] + nz * c]], farbe, h); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.idx); g.computeBoundingSphere(); return g; }
}

/** Schilder einer Station auf einem Blatt: je Zeile eine Schrift, oben das Namensband. */
class Blatt {
  zeilen: string[] = []; private breiten: number[] = []; static B = 1024; static H = 48;
  private g = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')!;
  /** Nummer der Zeile und Breite der Schrift in Pixeln. */
  zeile(t: string): { n: number; b: number } { let n = this.zeilen.indexOf(t); if (n < 0) { n = this.zeilen.push(t) - 1; if (this.g) this.g.font = Blatt.schrift(n); this.breiten.push(Math.min(Blatt.B, (this.g?.measureText(t).width ?? t.length * 15) + 44)); } return { n, b: this.breiten[n] }; }
  static schrift(n: number) { return n ? '600 29px "Segoe UI", Arial, sans-serif' : '700 34px "Segoe UI", Arial, sans-serif'; }
  /** Bildausschnitt [u0, v0, u1, v1] einer Zeile. */
  uv(n: number, b: number): [number, number, number, number] { const h = this.hoehe; return [0, 1 - ((n + 1) * Blatt.H - 1) / h, b / Blatt.B, 1 - (n * Blatt.H + 1) / h]; }
  hoehe = 1024;
  bild(): THREE.Texture | null {
    if (!this.g) return null; const c = this.g.canvas; c.width = Blatt.B; c.height = this.hoehe; const g = this.g; g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle';
    this.zeilen.forEach((t, n) => { const y = n * Blatt.H; if (n) { g.fillStyle = t.startsWith('Ausgang') ? '#e9e8e2' : '#1d4f9c'; g.fillRect(0, y, c.width, Blatt.H); } g.fillStyle = n && !t.startsWith('Ausgang') ? '#ffffff' : '#16181b'; g.font = Blatt.schrift(n); if (!n) { g.textAlign = 'center'; g.fillText(t, 512, y + 26, 900); g.textAlign = 'left'; g.fillRect(6, y + 21, 60, 6); g.fillRect(958, y + 21, 60, 6); } else { g.textAlign = 'left'; g.fillText(t, 22, y + 25, 980); } });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
}

/** Körnung der Böden mit Fugen alle 0,75 m, ohne Leinwand gerechnet. */
let koernung: THREE.DataTexture | null = null;
function korn(): THREE.DataTexture {
  if (koernung) return koernung; const n = 128, d = new Uint8Array(n * n * 4); let z = 7; for (let i = 0; i < n * n; i++) { z = (z * 1103515245 + 12345) & 0x7fffffff; const x = i % n, y = Math.floor(i / n), fuge = x % 64 < 1 || y % 64 < 1, v = fuge ? 150 : 205 + ((z >> 16) % 50); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  koernung = new THREE.DataTexture(d, n, n); koernung.wrapS = koernung.wrapT = THREE.RepeatWrapping; koernung.repeat.set(1 / 1.5, 1 / 1.5); koernung.magFilter = THREE.LinearFilter; koernung.minFilter = THREE.LinearMipmapLinearFilter; koernung.generateMipmaps = true; koernung.anisotropy = 4; koernung.needsUpdate = true; return koernung;
}
const wandMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
const bodenMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, map: korn() });
const schildMat = (map: THREE.Texture | null) => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...(map && { map }) });

/** Netze einer Station; `stutzen`: die schwarz auslaufenden Röhren an den Enden (beim Mitfahren baut `roehre.ts` eigene). */
export function baueStation(st: Station): { gruppe: THREE.Group; stutzen: THREE.Object3D } {
  const F = FARBEN[st.name] ?? HELL, wand = new Netz(st.o), boden = new Netz(st.o), bild = new Netz(st.o), tief = new Netz(st.o), blatt = new Blatt(); blatt.zeile(st.name.replace(/\s*\/\s*/g, ' / ').toUpperCase());
  const W = (s: number, q: number): P2 => [st.o[0] + st.d[0] * s + st.r[0] * q, st.o[1] + st.d[1] * s + st.r[1] * q], P = (p: P2, y: number): P3 => [p[0], y, p[1]], mitte = (HALB / SCHRITT) | 0, direkt = st.ebene === st.steig;
  /** Schild: Mitte, Blickrichtung des Lesers, Unterkante, Höhe. */
  const schild = (c: P2, blick: P2, y: number, h: number, text: string, max = 9) => { const { n, b } = blatt.zeile(text); let w = (b / Blatt.H) * h; if (w > max) { h *= max / w; w = max; } const rx = -blick[1], rz = blick[0], x = c[0] - blick[0] * 0.04, z = c[1] - blick[1] * 0.04; bild.viereck([[x - (rx * w) / 2, y, z - (rz * w) / 2], [x + (rx * w) / 2, y, z + (rz * w) / 2], [x + (rx * w) / 2, y + h, z + (rz * w) / 2], [x - (rx * w) / 2, y + h, z - (rz * w) / 2]], 0xffffff, 1, blatt.uv(n, b)); return w; };
  /** Kasten hinter einem Schild, an zwei Stangen unter der Decke. */
  const kasten = (c: P2, blick: P2, y: number, h: number, w: number, decke: number) => { const t: P2 = [-blick[1], blick[0]]; wand.kiste([c[0], y - 0.02, c[1]], t, w / 2 + 0.03, 0.035, h + 0.04, 0x2a2c2f, 0.9); for (const e of [-0.35, 0.35]) wand.kiste([c[0] + t[0] * w * e, y + h, c[1] + t[1] * w * e], t, 0.012, 0.012, decke - y - h, STAHL, 0.8); };

  /** Platten mit dunklen Fugen: Wand von a nach b, Unterkanten, Oberkanten, Farbe; `rund`: läuft oben in die Decke. */
  const platten = (w: Wand, oa: number, ob: number, farbe: number, rund = false, dunkel = 1) => {
    const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), m = Math.max(1, Math.round(l / FELD)), at = (k: number, ein = 0): P2 => [w.a[0] + ((w.b[0] - w.a[0]) * k) / m + w.n[0] * ein, w.a[1] + ((w.b[1] - w.a[1]) * k) / m + w.n[1] * ein], u = (k: number) => w.ya[0] + ((w.yb[0] - w.ya[0]) * k) / m, o = (k: number) => oa + ((ob - oa) * k) / m;
    for (let k = 0; k < m; k++) {
      const a = at(k), b = at(k + 1), stufe = [0, 0.14, 1.25, 99], hell = [0.62, 0.7, 0.92, 1];
      for (let i = 0; i < 3; i++) { const y0 = Math.min(u(k) + stufe[i], o(k)), y1 = Math.min(u(k) + stufe[i + 1], o(k)), z0 = Math.min(u(k + 1) + stufe[i], o(k + 1)), z1 = Math.min(u(k + 1) + stufe[i + 1], o(k + 1)); if (y1 - y0 < 0.005 && z1 - z0 < 0.005) continue; wand.viereck([P(a, y0), P(b, z0), P(b, z1), P(a, y1)], i ? farbe : 0x3a3937, [hell[i] * dunkel, hell[i] * dunkel, hell[i + 1] * dunkel, hell[i + 1] * dunkel]); }
      const f = at(k, 0.006), g = at(k + 0.03 / FELD, 0.006), q0 = at(k, 0.006), q1 = at(k + 1, 0.006); if (l > 0.6) wand.viereck([P(f, u(k)), P(g, u(k)), P(g, o(k)), P(f, o(k))], FUGE, 1); if (o(k) - u(k) > 1.5) wand.viereck([P(q0, u(k) + 1.24), P(q1, u(k + 1) + 1.24), P(q1, u(k + 1) + 1.265), P(q0, u(k) + 1.265)], FUGE, 1);
      if (rund) for (let i = 0; i < 5; i++) { const [c, d] = [i, i + 1].map((j) => { const v = (j / 5) * (Math.PI / 2); return [WEIT * (1 - Math.cos(v)), st.steig + RUND + (HOEHE - RUND) * Math.sin(v)]; }), hc = 1 - i * 0.035; wand.viereck([P(at(k, c[0]), c[1]), P(at(k + 1, c[0]), c[1]), P(at(k + 1, d[0]), d[1]), P(at(k, d[0]), d[1])], farbe, hc); const e = 0.03 / FELD, v = 0.008; wand.viereck([P(at(k, c[0] + v), c[1] - v), P(at(k + e, c[0] + v), c[1] - v), P(at(k + e, d[0] + v), d[1] - v), P(at(k, d[0] + v), d[1] - v)], FUGE, 1); }
    }
    if (rund) for (let k = 0, n = Math.max(1, Math.round(l / 6.8)); k < n; k++) { const p = (j: number): P2 => [w.a[0] + ((w.b[0] - w.a[0]) * j) / n + w.n[0] * 0.02, w.a[1] + ((w.b[1] - w.a[1]) * j) / n + w.n[1] * 0.02], rechts = (w.b[0] - w.a[0]) * w.n[1] - (w.b[1] - w.a[1]) * w.n[0] > 0, a = p(rechts ? k : k + 1), b = p(rechts ? k + 1 : k); bild.viereck([P(a, st.steig + BAND[0]), P(b, st.steig + BAND[0]), P(b, st.steig + BAND[1]), P(a, st.steig + BAND[1])], 0xffffff, 1, blatt.uv(0, Blatt.B)); }
  };
  // Lange Bahnsteigwände liegen als viele Stücke vor: gerade Nachbarn zusammenfassen, damit Fugen und Namensband durchlaufen
  const lang: Wand[] = []; for (const w of st.waende) { const v = lang.find((q) => q.art === 0 && w.art === 0 && q.von === 'steig' && w.von === 'steig' && Math.abs(q.n[0] - w.n[0]) + Math.abs(q.n[1] - w.n[1]) < 0.01 && q.ya[0] === w.ya[0] && (Math.hypot(q.b[0] - w.a[0], q.b[1] - w.a[1]) < 0.02 || Math.hypot(q.a[0] - w.b[0], q.a[1] - w.b[1]) < 0.02)); if (!v) lang.push({ ...w }); else if (Math.hypot(v.b[0] - w.a[0], v.b[1] - w.a[1]) < 0.02) { v.b = w.b; v.yb = w.yb; } else { v.a = w.a; v.ya = w.ya; } }
  for (const w of lang) {
    if (w.art === 3) continue; const quad = (y0: number, y1: number, farbe: number, l: number) => wand.viereck([P(w.a, y0), P(w.b, y0), P(w.b, y1), P(w.a, y1)], farbe, l);
    if (w.art === 2) { quad(st.y0 + 4.05, st.y0 + DECKE, 0x1d1e20, 1); continue; }
    if (w.art === 1) { if (w.von === 'gleis') quad(w.ya[0], w.ya[1], BETON, 0.55); else if (w.von !== 'steig') wand.viereck([P(w.a, w.ya[0]), P(w.b, w.yb[0]), P(w.b, w.yb[1]), P(w.a, w.ya[1])], w.stufe ? F.boden : F.gangdecke, 0.9); continue; }
    if (w.von === 'gleis') { platten(w, st.y0 + 3.9, st.y0 + 3.9, F.wand, false, 0.72); wand.viereck([P(w.a, st.y0 + 3.9), P(w.b, st.y0 + 3.9), P(w.b, w.yb[1]), P(w.a, w.ya[1])], 0x1b1c1e, 1); } else if (w.von === 'steig') { const seite = Math.abs(w.n[0] * st.r[0] + w.n[1] * st.r[1]) > 0.7; platten(w, st.steig + (seite ? RUND : HOEHE), st.steig + (seite ? RUND : HOEHE), F.wand, seite); } else { const farbe = w.von === 'treppe' ? F.wand : F.gang; platten(w, w.ya[1], w.yb[1], farbe); for (const [u, o] of [[w.ya[1], w.yb[1]], [w.ya[0] - 0.5, w.yb[0] - 0.5]]) wand.viereck([P(w.a, u), P(w.b, o), P(w.b, o + 0.5), P(w.a, u + 0.5)], farbe, 0.8); } // etwas über Decke und Boden hinaus: Wo zwei Rampen spitz zusammenlaufen, bliebe sonst ein Spalt
  }
  // Böden und Decken; Treppen bekommen Stufen
  const flach = (f: Flaeche, e: Flaeche['boden']) => (q: P2) => hoehe(e, f.p[0], ...q);
  for (const f of st.flaechen) {
    if (f.art === 'gleis') { boden.vieleck(f.p, flach(f, f.boden), SCHOTTER, 0.55); wand.vieleck(f.p, flach(f, f.decke), 0x1b1c1e, 1); continue; }
    if (f.art === 'steig') { boden.vieleck(f.p, flach(f, f.boden), F.boden, 1); continue; }
    wand.vieleck(f.p, flach(f, f.decke), F.gangdecke, 0.86); if (f.art !== 'treppe') { boden.vieleck(f.p, flach(f, f.boden), F.boden, 1.05); continue; }
    const g = Math.hypot(f.boden[1], f.boden[2]), t: P2 = [f.boden[1] / g, f.boden[2] / g], v: P2 = [-t[1], t[0]], o = f.p[0], S = f.p.map((q) => (q[0] - o[0]) * t[0] + (q[1] - o[1]) * t[1]), V = f.p.map((q) => (q[0] - o[0]) * v[0] + (q[1] - o[1]) * v[1]), s0 = Math.min(...S), s1 = Math.max(...S), v0 = Math.min(...V), v1 = Math.max(...V), n = Math.round((s1 - s0) / 0.31), at = (s: number, q: number, y: number): P3 => [o[0] + t[0] * s + v[0] * q, y, o[1] + t[1] * s + v[1] * q], Y = (s: number) => f.boden[0] + g * s;
    for (let i = 0; i < n; i++) { const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n, h = Y(b), h0 = i ? Y(a) : Y(s0) - 0.02; wand.viereck([at(a, v0, h0), at(a, v1, h0), at(a, v1, h), at(a, v0, h)], F.boden, 0.62); boden.viereck([at(a, v0, h), at(a, v1, h), at(b, v1, h), at(b, v0, h)], F.boden, 1); wand.viereck([at(a, v0, h + 0.004), at(a, v1, h + 0.004), at(a + 0.045, v1, h + 0.004), at(a + 0.045, v0, h + 0.004)], 0xf0ede2, 1); }
    for (const q of v1 - v0 > 3 ? [v0 + 0.09, (v0 + v1) / 2, v1 - 0.09] : [v0 + 0.09, v1 - 0.09]) { wand.stab(at(s0 - 0.2, q, Y(s0) + 0.95), at(s1 + 0.2, q, Y(s1) + 0.95), 0.024, STAHL); if (v1 - v0 > 3 && Math.abs(q - (v0 + v1) / 2) < 0.01) for (let s = s0; s <= s1 + 0.01; s += (s1 - s0) / 6) wand.kiste(at(s, q, Y(s) - 0.05), t, 0.018, 0.018, 0.98, STAHL, 0.85); }
    for (let s = s0 + 1; s < s1; s += 2.4) { const q = (v0 + v1) / 2, D = (x: number) => hoehe(f.decke, o, o[0] + t[0] * x + v[0] * q, o[1] + t[1] * x + v[1] * q) - 0.02; wand.viereck([at(s, q - 0.7, D(s)), at(s, q + 0.7, D(s)), at(s + 0.16, q + 0.7, D(s + 0.16)), at(s + 0.16, q - 0.7, D(s + 0.16))], LICHT, 1.5); }
  }
  // Bahnsteige: weiße Kante, gelber Streifen, abgehängte Decke mit Lichtband über der Kante
  for (const g of st.steige) {
    const kante = (r: number[]) => st.gleise.some((t) => Math.abs(Math.abs(t.q[mitte] - r[mitte]) - 1.45) < 0.12), ka = kante(g.a), kb = kante(g.b), y = st.steig, dy = y + HOEHE; for (const i of [0, g.a.length - 1]) { const s = i ? HALB : -HALB; wand.viereck([P(W(s, g.a[i]), dy - 0.06), P(W(s, g.b[i]), dy - 0.06), P(W(s, g.b[i]), st.y0 + DECKE), P(W(s, g.a[i]), st.y0 + DECKE)], F.decke, 0.7); } // Blende bis zur höheren Decke hinter dem Bahnsteig
    for (let i = 0; i < g.a.length - 1; i++) {
      const s = -HALB + i * SCHRITT, e = s + SCHRITT, streif = (n: Netz, a0: number, a1: number, b0: number, b1: number, h: number, farbe: number, l: number) => n.viereck([P(W(s, a0), h), P(W(e, a1), h), P(W(e, b1), h), P(W(s, b0), h)], farbe, l), a0 = g.a[i] + (ka ? 0 : WEIT), a1 = g.a[i + 1] + (ka ? 0 : WEIT), b0 = g.b[i] - (kb ? 0 : WEIT), b1 = g.b[i + 1] - (kb ? 0 : WEIT);
      streif(wand, a0, a1, b0, b1, dy, F.decke, 0.86);
      for (const [on, r, n] of [[ka, g.a, 1], [kb, g.b, -1]] as const) { if (!on) continue; const q0 = r[i], q1 = r[i + 1]; streif(wand, q0, q1, q0 + n * 0.16, q1 + n * 0.16, y + 0.006, 0xf3f1ea, 1); streif(wand, q0 + n * 0.72, q1 + n * 0.72, q0 + n * 1.0, q1 + n * 1.0, y + 0.006, 0xe0b92c, 1); streif(wand, q0 + n * 0.28, q1 + n * 0.28, q0 + n * 0.5, q1 + n * 0.5, dy - 0.03, LICHT, 1.6); wand.viereck([P(W(s, q0), dy), P(W(e, q1), dy), P(W(e, q1), st.y0 + DECKE), P(W(s, q0), st.y0 + DECKE)], F.decke, 0.7); }
      if (g.insel && i % 2 === 0) for (const [r, n] of [[g.a, -1], [g.b, 1]] as const) { const x = W(s + SCHRITT / 2, (r[i] + r[i + 1]) / 2 + n * 0.02), blick: P2 = [-st.r[0] * n, -st.r[1] * n], t: P2 = [-blick[1], blick[0]], h = SCHRITT / 2 - 0.05; bild.viereck([[x[0] - t[0] * h, dy + 0.2, x[1] - t[1] * h], [x[0] + t[0] * h, dy + 0.2, x[1] + t[1] * h], [x[0] + t[0] * h, dy + 0.4, x[1] + t[1] * h], [x[0] - t[0] * h, dy + 0.4, x[1] - t[1] * h]], 0xffffff, 1, blatt.uv(0, Blatt.B)); }
    }
  }
  for (const { s, q, n } of st.baenke) { const c = W(s, q + n * 0.32); wand.kiste([c[0], st.steig + 0.4, c[1]], st.d, BANK, 0.22, 0.05, F.bank, 0.95); const l = W(s, q + n * 0.06); wand.kiste([l[0], st.steig + 0.5, l[1]], st.d, BANK, 0.025, 0.36, F.bank, 0.85); for (const e of [-0.9, 0.9]) { const f = W(s + e, q + n * 0.3); wand.kiste([f[0], st.steig, f[1]], st.d, 0.03, 0.16, 0.4, 0x54585c, 0.7); } }
  // Schienen und Schwellen, in den Stutzen weiter bis ins Schwarze
  const schienen = (n: Netz, a: P2, b: P2, q: P2, y0: number, y1: number, l0: number, l1: number) => { for (const v of [-0.72, 0.72]) { const e = (p: P2, w: number, y: number): P3 => [p[0] + q[0] * w, y, p[1] + q[1] * w]; n.viereck([e(a, v - 0.035, y0), e(b, v - 0.035, y1), e(b, v + 0.035, y1), e(a, v + 0.035, y0)], SCHIENE, [l0, l1, l1, l0]); for (const w of [-0.036, 0.036]) n.viereck([e(a, v + w, y0 - 0.14), e(b, v + w, y1 - 0.14), e(b, v + w, y1), e(a, v + w, y0)], 0x5b4f46, [l0 * 0.8, l1 * 0.8, l1 * 0.8, l0 * 0.8]); } };
  for (const g of st.gleise) {
    for (let i = 0; i < g.q.length - 1; i++) schienen(wand, W(-HALB + i * SCHRITT, g.q[i]), W(-HALB + (i + 1) * SCHRITT, g.q[i + 1]), st.r, st.y0, st.y0, 0.9, 0.9);
    for (let s = -HALB + 0.3; s < HALB; s += 0.65) { const f = (s + HALB) / SCHRITT, i = Math.min(g.q.length - 2, Math.floor(f)), c = W(s, g.q[i] + (g.q[i + 1] - g.q[i]) * (f - i)); wand.kiste([c[0], st.y0 - 0.17, c[1]], st.d, 0.12, 1.2, 0.05, 0x5d5953, 0.6); }
    const { k, s: s0, vor } = g.kurse[0]; for (const e of [-1, 1]) {
      const i = e < 0 ? 0 : g.q.length - 1, la = g.a[i] - g.q[i], lb = g.b[i] - g.q[i], punkt = (j: number) => { const s = s0 + (HALB + j * 3) * e * vor, p = stelle(k, s), a = stelle(k, s - 1), b = stelle(k, s + 1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; let rx = -(b.z - a.z) / l, rz = (b.x - a.x) / l; if (rx * st.r[0] + rz * st.r[1] < 0) { rx = -rx; rz = -rz; } return j ? { c: [p.x, p.z] as P2, r: [rx, rz] as P2, y: p.y, l: Math.max(0, 0.75 - j * 0.15) } : { c: W(e * HALB, g.q[i]), r: st.r, y: st.y0, l: 0.75 }; };
      for (let j = 0; j < 5; j++) { const A = punkt(j), B = punkt(j + 1), a = (q: number, y: number): P3 => [A.c[0] + A.r[0] * q, A.y + y, A.c[1] + A.r[1] * q], b = (q: number, y: number): P3 => [B.c[0] + B.r[0] * q, B.y + y, B.c[1] + B.r[1] * q], teil = (q0: number, y0: number, q1: number, y1: number, farbe: number) => tief.viereck([a(q0, y0), b(q0, y0), b(q1, y1), a(q1, y1)], farbe, [A.l, B.l, B.l, A.l]); teil(la, -0.15, lb, -0.15, SCHOTTER); teil(la, 4.1, lb, 4.1, 0x4a4947); teil(la, -0.15, la, 4.1, 0x5e5c58); teil(lb, -0.15, lb, 4.1, 0x5e5c58); /* auch zwischen zwei Gleisen: Laufen sie auseinander, klafft dort sonst ein Spalt */ schienen(tief, A.c, B.c, A.r, A.y, B.y, A.l, B.l); if (j === 4) tief.viereck([b(la, -0.2), b(lb, -0.2), b(lb, 4.2), b(la, 4.2)], 0, 1); }
    }
  }
  // Schilder: Ausgänge an den Gängen, Gleise über den Treppen
  const am: { c: P2; blick: P2; namen: Set<string> }[] = []; for (const w of st.wege) {
    const n = w.p.length, [a, b] = [w.p[n - 2], w.p[n - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], z = Math.min(l * 0.6, 4.5), c: P2 = [b[0] - t[0] * z, b[1] - t[1] * z], da = am.find((q) => Math.hypot(q.c[0] - c[0], q.c[1] - c[1]) < 3); if (da) da.namen.add(ausgang(w.zu)); else am.push({ c, blick: [-t[0], -t[1]], namen: new Set([ausgang(w.zu)]) });
    const f = st.tore.reduce((x, y) => (Math.hypot(y.p[0] - w.p[0][0], y.p[1] - w.p[0][1]) < Math.hypot(x.p[0] - w.p[0][0], x.p[1] - w.p[0][1]) ? y : x)), e: P2 = [f.p[0] + f.u[0] * 1.5 - f.u[1] * ((f.innen[0] + f.innen[1]) / 2), f.p[1] + f.u[1] * 1.5 + f.u[0] * ((f.innen[0] + f.innen[1]) / 2)], y = (stationsBoden(st, e[0], e[1], st.ebene + 1.5) ?? st.ebene) + st.licht - 0.4, r: P2 = [-f.u[0], -f.u[1]], breite = f.innen[1] - f.innen[0] - 0.3, q = Math.max(schild(e, f.u, y, 0.3, `Zu den Bahnen`, breite), schild(e, r, y, 0.3, `Ausgang ${ausgang(w.zu)}`, breite)); kasten(e, f.u, y, 0.3, q, y + 0.4);
  }
  for (const { c, blick, namen } of am) { // schmaler als der Gang; mehr als zwei Ausgänge stehen in zwei Zeilen
    const l = [...namen], z = l.length > 2 ? [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))] : [l], h = z.length > 1 ? 0.22 : 0.3, y = st.ebene + st.licht - 0.1 - h * z.length, w = Math.max(...z.map((n, i) => schild(c, blick, y + h * (z.length - 1 - i), h, `Ausgang ${n.join(' · ')}`, 2.8)), schild(c, [-blick[0], -blick[1]], y, h * z.length, 'Zu den Bahnen', 2.8)); kasten(c, blick, y, h * z.length, w, st.ebene + st.licht); }
  const offen = new Set(st.wege.map((w) => { const p = w.p.at(-1)!; return Math.sign((p[0] - st.o[0]) * st.d[0] + (p[1] - st.o[1]) * st.d[1]); })), lauf = direkt ? 0 : (st.ebene - st.steig) * 1.9;
  st.steige.forEach((g) => { for (const e of offen) {
    const i = e < 0 ? 0 : g.a.length - 1, c = (g.a[i] + g.b[i]) / 2, hin: P2 = [-st.d[0] * e, -st.d[1] * e], weg: P2 = [st.d[0] * e, st.d[1] * e], text = st.gleise.flatMap((t, n) => { if (Math.abs(Math.abs(t.q[mitte] - g.a[mitte]) - 1.45) > 0.12 && Math.abs(Math.abs(t.q[mitte] - g.b[mitte]) - 1.45) > 0.12) return []; const linien = [...new Set(t.kurse.map((x) => x.k.linie))].sort(), nach = [...new Set(t.kurse.map((x) => x.k.nach))].slice(0, 2); return [`Gleis ${n + 1}  ${linien.join(' ')}  ${nach.join(' · ')}`]; });
    text.forEach((t, k) => { const p = W(e * (HALB + lauf + 0.15), c), y = st.ebene + st.licht - 0.39 - k * 0.32 + (direkt ? 0.25 : 0); schild(p, hin, y, 0.29, t, 4.2); }); if (!direkt) { const p = W(e * (HALB - 0.4), c), y = st.steig + 2.45; kasten(p, weg, y, 0.32, schild(p, weg, y, 0.32, `Ausgang ${[...new Set(st.wege.filter((w) => { const z = w.p.at(-1)!; return Math.sign((z[0] - st.o[0]) * st.d[0] + (z[1] - st.o[1]) * st.d[1]) === e; }).map((w) => ausgang(w.zu)))].slice(0, 3).join(' · ')}`, 4), st.steig + HOEHE); }
  } });
  // Lichtbänder quer in den Gängen und im Verteiler
  for (const w of st.wege) for (let i = 1; i < w.p.length; i++) { const [a, b] = [w.p[i - 1], w.p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; for (let s = 1.3; s < l; s += 2.8) { const c: P2 = [a[0] + t[0] * s, a[1] + t[1] * s], y = (stationsBoden(st, c[0], c[1], st.ebene + 1.4) ?? st.ebene) + st.licht - 0.025, e = (x: number, z: number): P3 => [c[0] + t[0] * x - t[1] * z, y, c[1] + t[1] * x + t[0] * z]; wand.viereck([e(-0.08, -0.65), e(0.08, -0.65), e(0.08, 0.65), e(-0.08, 0.65)], LICHT, 1.5); } }
  for (const f of st.flaechen) if (f.art === 'verteiler') { const q = f.p.map((p) => (p[0] - st.o[0]) * st.r[0] + (p[1] - st.o[1]) * st.r[1]), s = f.p.reduce((x, p) => x + (p[0] - st.o[0]) * st.d[0] + (p[1] - st.o[1]) * st.d[1], 0) / 4, y = hoehe(f.decke, f.p[0], ...f.p[0]) - 0.022; for (let v = Math.min(...q) + 1.6; v < Math.max(...q) - 1; v += 2.6) wand.viereck([P(W(s - 0.9, v), y), P(W(s + 0.9, v), y), P(W(s + 0.9, v + 0.16), y), P(W(s - 0.9, v + 0.16), y)], LICHT, 1.5); }

  const gruppe = new THREE.Group(), netz = (n: Netz, m: THREE.Material) => { const q = new THREE.Mesh(n.geo(), m); q.position.set(st.o[0], 0, st.o[1]); q.updateMatrix(); q.matrixAutoUpdate = false; gruppe.add(q); return q; };
  netz(wand, wandMat); netz(boden, bodenMat); netz(bild, schildMat(blatt.bild())); return { gruppe, stutzen: netz(tief, wandMat) };
}

/** Ab diesem Abstand (m) über den Umkreis hinaus wird eine Station gebaut, ab dem zweiten abgebaut. */
const BAU = 90, AB = 170;
/** Alle Stationen: baut die nächste auf und beantwortet Fragen nach Boden und Wänden unter der Erde. */
export class Stationen {
  readonly liste: Station[]; /** Station, in der oder in deren Zugang der Spieler gerade ist */ in: Station | null = null; private da = new Map<Station, ReturnType<typeof baueStation>>();
  /** Zieht die Gleise in `kurse` auf die Höhe der Stationen. */
  constructor(private scene: THREE.Object3D, kurse: readonly Kurs[]) { this.liste = planeStationen(kurse, wege as unknown as Wege); }
  /** `mit`: Der Spieler fährt gerade in einer Bahn. */
  update(x: number, y: number, z: number, mit: boolean) {
    let neu = false; this.in = null; for (const st of this.liste) {
      const d = Math.hypot(x - st.o[0], z - st.o[1]) - st.kreis, n = this.da.get(st); if (d < 0 && !mit && this.drin(x, y, z, st)) this.in = st;
      if (!n && d < BAU && !neu) { neu = true; const g = ownRandom(() => baueStation(st)); this.scene.add(g.gruppe); this.da.set(st, g); } else if (n && d > AB) { n.gruppe.removeFromParent(); n.gruppe.traverse((o) => { if (o instanceof THREE.Mesh) { (o.geometry as THREE.BufferGeometry).dispose(); const m = o.material as THREE.MeshBasicMaterial; if (m !== wandMat && m !== bodenMat) { m.map?.dispose(); m.dispose(); } } }); this.da.delete(st); } else if (n) n.stutzen.visible = !mit;
    }
  }
  /** Sichtbare Gruppen (beim Mitfahren unter der Erde wird sonst nichts gezeichnet). */
  get gruppen(): THREE.Object3D[] { return [...this.da.values()].map((g) => g.gruppe); }
  private drin(x: number, y: number, z: number, st: Station) { return stationsBoden(st, x, z, y) !== null; }
  /** Station an dieser Stelle; knapp neben einer Wand zählt noch dazu, vor einer Öffnung zum Schacht nicht. */
  private bei(x: number, y: number, z: number): Station | null {
    for (const st of this.liste) {
      if (Math.abs(x - st.o[0]) > st.kreis || Math.abs(z - st.o[1]) > st.kreis || y > st.ebene + 6 || y < st.y0 - 3) continue; if (this.drin(x, y, z, st)) return st;
      if (st.tore.some((t) => { const dx = x - t.p[0], dz = z - t.p[1], s = dx * t.u[0] + dz * t.u[1], q = dz * t.u[0] - dx * t.u[1]; return s <= 0 && s > -3 && q > t.innen[0] - 0.5 && q < t.innen[1] + 0.5; })) continue;
      for (const [a, b] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) if (this.drin(x + a, y, z + b, st)) return st;
    } return null;
  }
  boden(x: number, z: number, y: number): number | null { for (const st of this.liste) { const b = stationsBoden(st, x, z, y); if (b !== null) return b; } return null; }
  innen(x: number, y: number, z: number): boolean { return this.bei(x, y, z) !== null; }
  /** Verschiebung aus den Wänden; undefined = nicht unter der Erde, dann gelten die Körper der Kachel. */
  stoss(x: number, z: number, r: number, y: number): { x: number; z: number } | null | undefined { const st = this.bei(x, y, z); return st ? stationsStoss(st, x, z, r, y) : undefined; }
  /** Treffer an Wand, Boden oder Decke, wenn der Strahl in einer Station oder am Fuß eines Schachts beginnt. */
  strahl(r: Ray, maxT: number): number | null {
    for (const st of this.liste) { if (r.oy > st.ebene + 6 || r.oy < st.y0 - 3 || Math.abs(r.ox - st.o[0]) > st.kreis + 12 || Math.abs(r.oz - st.o[1]) > st.kreis + 12) continue; if (this.drin(r.ox, r.oy, r.oz, st) || st.tore.some((t) => { const dx = r.ox - t.p[0], dz = r.oz - t.p[1], s = dx * t.u[0] + dz * t.u[1], q = dz * t.u[0] - dx * t.u[1]; return s <= 0 && s > -14 && q > t.innen[0] && q < t.innen[1]; })) return stationsStrahl(st, r, maxT); } return null;
  }
  /** Abschnitte [von, bis] eines Kurses, die in einer Halle liegen. */
  hallen(k: Kurs): [number, number][] { const l = this.hallenListe.get(k); if (l) return l; const out = this.liste.flatMap((st) => st.gleise.flatMap((g) => g.kurse.filter((c) => c.k === k).map((c): [number, number] => [c.s - HALB, c.s + HALB]))); this.hallenListe.set(k, out); return out; }
  private hallenListe = new Map<Kurs, [number, number][]>();
  /** Station eines Halts. */
  zu(name: string): Station | undefined { return this.liste.find((s) => s.name === name); }
}
/** Je ein winziges Netz mit jedem Material, nur zum Vorbereiten der Shader. */
export function stationsMuster(): THREE.Group { const g = new THREE.Group(), n = new Netz([0, 0]); n.viereck([[0, 0, 0], [0.01, 0, 0], [0.01, 0.01, 0], [0, 0.01, 0]], 0xffffff); const t = korn(); for (const m of [wandMat, bodenMat, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, map: t })]) g.add(new THREE.Mesh(n.geo(), m)); return g; }
export { HOCH };
