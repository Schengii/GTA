/**
 * Bonner Weihnachtsmarkt (Jahreszeit Winter), reiner Plan ohne Szene: Hütten auf Münsterplatz, Friedensplatz, Bottlerplatz und in Vivatsgasse und Windeckstraße, Lichterbogen in der Poststraße.
 * Plätze, Öffnungszeit (12 bis 21 Uhr), Riesenrad und Baum mit Ausschank am Beethovendenkmal: Stadt Bonn, November 2026; Aussehen nach Fotos von 2023 bis 2025 (`docs/BONN-VORLAGEN.md`).
 * Wie viele Hütten wohin passen, entscheidet der Platz im Spiel (`frei`): Bäume, Bänke und Laufwege bleiben frei. Maße wie in `scripts/blender/bonn_weihnacht.py`.
 */
import { type Ding, type Frei, type Ort, type Platz, kurve, offen } from './alltagsplan';

const AUF = 12, ZU = 21;
interface Bau { m: string; hell: string; w: number; d: number; h: number; /** Höhe des Giebels, 0 = Pultdach */ g: number }
const HUETTE: Omit<Bau, 'm'> = { hell: 'huette', w: 3, d: 2.2, h: 2.35, g: 1 };
const FOLGE: Bau[] = [{ m: 'WM-huette-1', ...HUETTE }, { m: 'WM-imbiss', hell: 'imbiss', w: 4.4, d: 2.4, h: 2.45, g: 0 }, { m: 'WM-huette-2', ...HUETTE }, { m: 'WM-huette-3', ...HUETTE }, { m: 'WM-gluehwein', hell: 'gluehwein', w: 5.6, d: 2.8, h: 2.5, g: 0 }, { m: 'WM-huette-4', ...HUETTE }];
type Zeile = readonly [ax: number, az: number, bx: number, bz: number, /** 1: Theke links der Laufrichtung, −1: rechts */ seite: 1 | -1];
/** Mitte zwischen zwei Reihen, die sich ansehen. */
const gasse = (ax: number, az: number, bx: number, bz: number, halb: number): Zeile[] => { const l = Math.hypot(bx - ax, bz - az), nx = ((bz - az) / l) * halb, nz = (-(bx - ax) / l) * halb; return [[ax - nx, az - nz, bx - nx, bz - nz, 1], [ax + nx, az + nz, bx + nx, bz + nz, -1]]; };

class Bauplatz {
  dinge: Ding[] = []; plaetze: Platz[] = []; staende: Ort['staende'] = []; birnen: Ort['birnen'] = []; flecken: [number, number][] = []; private belegt: [number, number, number][] = []; private nr = 0; private gruppe = 0;
  constructor(private frei: Frei) {}
  geht(x: number, z: number, r: number) { return this.belegt.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r + 0.15) && this.frei(x, z, r); }
  belege(x: number, z: number, r: number) { this.belegt.push([x, z, r]); }
  /** Rechnet eine Stelle im Modell in die Welt um. */
  static an(x: number, z: number, ry: number) { const c = Math.cos(ry), s = Math.sin(ry); return (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c]; }
  /** `WM-hell-…` steht nur, solange geöffnet ist, sonst sind die Klappen zu. */
  licht(name: string, x: number, z: number, ry: number, klappe: boolean) { this.dinge.push({ m: `WM-hell-${name}`, x, z, ry, von: AUF - 0.1, bis: ZU, hart: [] }); if (klappe) for (const [von, bis] of [[0, AUF - 0.1], [ZU, 25]]) this.dinge.push({ m: `WM-laden-${name}`, x, z, ry, von, bis, hart: [] }); }

  huette(b: Bau, x: number, z: number, ry: number): boolean {
    const an = Bauplatz.an(x, z, ry), n = Math.ceil(b.w / 1.9), r = b.d / 2 + 0.1, stellen = Array.from({ length: n }, (_, i) => an((i / (n - 1) - 0.5) * (b.w - 1.7), 0));
    if (!stellen.every(([a, c]) => this.geht(a, c, r)) || !this.geht(...an(0, b.d / 2 + 1), 0.7)) return false; for (const [a, c] of stellen) this.belege(a, c, r); this.belege(...an(0, b.d / 2 + 1), 0.7);
    this.dinge.push({ m: b.m, x, z, ry, hart: Array.from({ length: n }, (_, i) => [(i / (n - 1) - 0.5) * (b.w - 1.7), 0, r, b.h + 0.6] as const) }); this.licht(b.hell, x, z, ry, true);
    const v: [number, number] = [Math.sin(ry), Math.cos(ry)], gerade = Math.abs(v[0]) < 1e-6; this.flecken.push(an(0, b.d / 2 + 1.1));
    if (gerade) this.staende.push({ x, z, back: v[1] > 0 ? -1 : 1, winter: true, von: AUF, bis: ZU, drin: { ab: 0.15, hoch: 0.12 } }); // Einkauf und Überfall wie am Wochenmarkt
    else { const [a, c] = an(0.2, -0.15); this.plaetze.push({ x: a, z: c, ry, art: 'steht', u: 0, gruppe: -1, weg: [-v[0], -v[1]] }); }
    for (const q of [-0.75, 0.55]) { const [a, c] = an(q, b.d / 2 + 0.95), u = 0.15 + ((this.nr * 0.618 + q) % 1 + 1) % 1 * 0.8; if (!gerade) this.plaetze.push({ x: a, z: c, ry: ry + Math.PI, art: 'steht', u, gruppe: -1, weg: v }); }
    const kette = (p: [number, number, number][], n2: number) => { for (let i = 0; i + 1 < p.length; i++) for (let k = i ? 1 : 0; k <= n2; k++) { const t = k / n2, q = p[i].map((o, j) => o + (p[i + 1][j] - o) * t), [a, c] = an(q[0], q[2]); this.birnen.push([a, q[1], c]); } };
    const vorn = b.d / 2 + 0.77; if (b.g) kette([[-b.w / 2 - 0.34, b.h - 0.2, vorn], [0, b.h + b.g - 0.02, vorn], [b.w / 2 + 0.34, b.h - 0.2, vorn]], 7); else kette([[-b.w / 2 - 0.2, b.h + 0.36, vorn + 0.14], [b.w / 2 + 0.2, b.h + 0.36, vorn + 0.14]], Math.round(b.w / 0.32));
    if (!b.g) for (const [q, t] of b.w > 5 ? [[-2, 3.6], [0.2, 4], [2.2, 3.6]] : [[0.8, 3.3]]) this.tisch(...an(q, b.d / 2 + t));
    return true;
  }
  tisch(x: number, z: number) {
    if (!this.geht(x, z, 0.95)) return; this.belege(x, z, 0.95); const g = this.gruppe++, w0 = (g * 2.4) % 6.28; this.dinge.push({ m: 'WM-tisch', x, z, ry: w0, hart: [[0, 0, 0.42, 1.05]] }); if (g % 2) this.flecken.push([x, z]);
    for (let k = 0; k < 2 + (g % 2); k++) { const w = w0 + k * (6.28 / (2 + (g % 2))), v: [number, number] = [Math.sin(w), Math.cos(w)]; this.plaetze.push({ x: x + v[0] * 0.78, z: z + v[1] * 0.78, ry: w + Math.PI, art: 'steht', u: 0.12 + ((g * 0.618) % 1) * 0.75 + k * 0.03, gruppe: g, weg: v }); }
  }
  zeile([ax, az, bx, bz, seite]: Zeile) {
    const l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, ry = Math.atan2(dz * seite, -dx * seite), glatt = Math.abs(dz) < 1e-6 ? (-dx * seite > 0 ? 0 : Math.PI) : ry;
    for (let s = 0; s < l; ) { const b = FOLGE[this.nr % FOLGE.length], m = s + b.w / 2; if (m + b.w / 2 > l + 0.5) { if (b.w > 3 && l - s > 3.5) { this.nr++; continue; } break; } if (this.huette(b, ax + dx * m, az + dz * m, glatt)) { this.nr++; s += b.w + 0.9; } else if (b.w > 3 && this.huette(FOLGE[(this.nr + 1) % FOLGE.length], ax + dx * (s + 1.5), az + dz * (s + 1.5), glatt)) { this.nr += 2; s += 3.9; } else s += 0.8; }
  }
  /** Nächste freie Stelle um einen Wunschort, geprüft an `punkte` (im Modell) mit Halbmesser `r`. */
  suche(x: number, z: number, ry: number, punkte: readonly (readonly [number, number])[], r: number, weit: number): [number, number] | null {
    for (let k = 0; k < 400; k++) { const d = 0.35 * Math.sqrt(k) * 1.6, w = k * 2.4; if (d > weit) return null; const a = x + d * Math.cos(w), b = z + d * Math.sin(w), an = Bauplatz.an(a, b, ry); if (punkte.every(([p, q]) => this.geht(...an(p, q), r))) { for (const [p, q] of punkte) this.belege(...an(p, q), r); return [a, b]; } } return null;
  }
  baum(x: number, z: number) {
    const ring = Array.from({ length: 8 }, (_, k) => [2.2 * Math.sin(k * 0.785), 2.2 * Math.cos(k * 0.785)] as const), p = this.suche(x, z, 0, [[0, 0], ...ring], 1.2, 14); if (!p) return; const [a, b] = p;
    this.dinge.push({ m: 'WM-baum', x: a, z: b, ry: 0, hart: [[0, 0, 2.85, 3]] }); this.licht('baum', a, b, 0, false);
    for (let k = 0; k <= 24; k++) this.birnen.push([a + 3.64 * Math.sin((k * Math.PI) / 12), 3.0, b + 3.64 * Math.cos((k * Math.PI) / 12)]);
    for (let k = 0; k < 420; k++) { const u = 1 - Math.sqrt(1 - k / 420), w = k * 2.4, r = 2 * (1 - u) + 0.45; this.birnen.push([a + r * Math.sin(w), 3.8 + 10.9 * u, b + r * Math.cos(w)]); }
    for (let k = 0; k < 6; k++) this.flecken.push([a + 3.6 * Math.sin(k * 1.047), b + 3.6 * Math.cos(k * 1.047)]);
    this.plaetze.push({ x: a + 1.8, z: b, ry: Math.PI / 2, art: 'steht', u: 0, gruppe: -1, weg: [-1, 0] }); for (let k = 0; k < 8; k++) { const w = 0.4 + k * 0.785, v: [number, number] = [Math.sin(w), Math.cos(w)]; this.plaetze.push({ x: a + v[0] * 3.35, z: b + v[1] * 3.35, ry: w + Math.PI, art: 'steht', u: 0.1 + k * 0.11, gruppe: -1, weg: v }); }
  }
  rad(x: number, z: number, ry: number) {
    const p = this.suche(x, z, ry, [-3.2, -1.6, 0, 1.6, 3.2].flatMap((a) => [[a, -0.7], [a, 0.7]] as const), 1.3, 22); if (!p) return; const [a, b] = p, an = Bauplatz.an(a, b, ry);
    this.dinge.push({ m: 'WM-rad', x: a, z: b, ry, hart: [-3.4, -1.7, 0, 1.7, 3.4].map((q) => [q, 0, 1.75, 3] as const) }); for (const m of ['WM-rad-lauf', 'WM-hell-lauf']) this.dinge.push({ m, x: a, z: b, ry, dreht: { hoch: 5, r: 0, w: 0 }, hart: [] });
    for (let k = 0; k < 8; k++) this.dinge.push({ m: 'WM-gondel', x: a, z: b, ry, dreht: { hoch: 5, r: 3.9, w: (k * Math.PI) / 4 }, hart: [] });
    for (const q of [-3, 0, 3]) this.flecken.push(an(q, 2.4)); [-1.2, 0, 1.1].forEach((q, i) => { const [c, d] = an(q, 2.7); this.plaetze.push({ x: c, z: d, ry: ry + Math.PI, art: 'steht', u: 0.2 + i * 0.2, gruppe: -1, weg: [Math.sin(ry), Math.cos(ry)] }); });
  }
  bogen(x: number, z: number, ry: number) {
    this.dinge.push({ m: 'WM-bogen', x, z, ry, hart: [[-3.8, 0, 0.45, 3.4], [3.8, 0, 0.45, 3.4]] }); this.licht('bogen', x, z, ry, false); const an = Bauplatz.an(x, z, ry);
    for (let k = 0; k <= 30; k++) { const w = (Math.PI * k) / 30, [a, b] = an(-3.8 * Math.cos(w), 0.24); this.birnen.push([a, 3.4 + 1.6 * Math.sin(w), b]); } for (const q of [-2.2, 2.2]) this.flecken.push(an(q, 0));
  }
  ort(name: string, x: number, z: number, r: number): Ort {
    const { dinge, plaetze, staende, birnen, flecken } = this;
    return { name, x, z, r, dinge, plaetze, staende, birnen, flecken, immerhell: true, von: AUF, bis: ZU, andrang: (h, regen) => (offen(h, AUF, ZU) ? kurve([[12, 0.35], [14, 0.55], [16, 0.8], [17.5, 1], [20, 1], [21, 0.5]], h) * (1 - 0.4 * regen) : 0) };
  }
}

const MARKTE: readonly { name: string; x: number; z: number; r: number; bau: (p: Bauplatz) => void }[] = [
  { name: 'Weihnachtsmarkt Münsterplatz', x: -10110, z: -285, r: 62, bau: (p) => { p.baum(-10154, -296); p.rad(-10126, -315, Math.PI / 4); for (const z of [-290, -273, -256]) for (const s of gasse(-10124, z, -10060, z, 4.6)) p.zeile(s); for (const s of gasse(-10170, -300, -10160, -322, 0)) p.zeile(s); } },
  { name: 'Weihnachtsmarkt Friedensplatz', x: -10229, z: -520, r: 52, bau: (p) => { for (const s of [...gasse(-10234, -562, -10231, -474, 4.3), ...gasse(-10222, -562, -10218, -474, 4)]) p.zeile(s); } },
  { name: 'Weihnachtsmarkt Bottlerplatz', x: -10212, z: -368, r: 45, bau: (p) => { for (const s of [...gasse(-10236, -346, -10190, -396, 5), ...gasse(-10186, -412, -10192, -462, 3.6), ...gasse(-10184, -294, -10224, -321, 3.8)]) p.zeile(s); } },
  { name: 'Lichterbogen Poststraße', x: -10220, z: -233, r: 12, bau: (p) => p.bogen(-10219.5, -233.5, Math.atan2(-15, 23) + Math.PI) },
];
export const WEIHNACHT = MARKTE.map((m) => ({ x: m.x, z: m.z, r: m.r, bau: (frei: Frei): Ort => { const p = new Bauplatz(frei); m.bau(p); return p.ort(m.name, m.x, m.z, m.r); } }));
