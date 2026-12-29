/**
 * Bauteile aus Blender an Bonner Häusern (`fassaden.bin` aus `scripts/blender/bonn_fassaden.py`): rechnet je Fassade aus, welches Teil wohin gehört.
 * Reine Rechnung im Hintergrund (`buildHouses.ts`), aufgestellt in `fassadenScene.ts`. `raster` rechnet Geschosse, Achsen und Fenster des Wand-Shaders
 * (`wallMat` in `materials.ts`) nach: Wer dort daran dreht, muss es hier ebenso tun (`fassaden.test.ts`). In der Ferne bleibt die gemalte Fassade.
 */
import type { Ring } from '../world/partField';
import { FREIZEIT, type FreizeitTeil } from './freizeit';
import { GRABTEILE } from './friedhof';
import { PARKTEILE } from './parkbauten';
import { GARTENDINGE, type GartenTeil } from './gartendinge';
import { BAY, type BonnTile, FENSTER, Ground, type House, LOW, type Line, LineKind, STOREY, Side, Style, type Thing, ThingKind } from './format';

/** Modelle und ihre Sichtweite (`REACH` in `fassadenScene.ts`). */
export const TEILE = {
  'Stuckfenster-Gesims': 'fine', 'Stuckfenster-Giebel': 'fine', 'Stuckfenster-Segment': 'fine', 'Stuckfenster-Faschen': 'fine', 'Stuckfenster-Rund': 'fine', 'Stuckfenster-Jugend': 'fine', Quaderfenster: 'fine', 'Quaderfenster-Rund': 'fine',
  Stuckportal: 'mid', 'Stuckportal-Rund': 'mid', 'Stuckportal-Treppe': 'mid', 'Stuckportal-Rundtreppe': 'mid', Stuckgurt: 'mid', Stuckkranz: 'mid', Stucksockel: 'fine', Kellerfenster: 'fine', Stucklisene: 'fine', 'Stucklisene-R': 'fine', Fallrohr: 'mid',
  Steinbalkon: 'mid', Eisenbalkon: 'mid', Stuckerker: 'wide', 'Stuckerker-Sockel': 'wide', 'Stuckerker-Fuss': 'wide', 'Stuckerker-Austritt': 'mid', 'Stuckerker-Haube': 'wide',
  Ziergiebel: 'wide', Mansardgaube: 'wide', Giebelgaube: 'wide', Stichgaube: 'wide', Schleppgaube: 'wide',
  Vorgartengitter: 'mid', 'Vorgartengitter-Bogen': 'mid', Vorgartenpfeiler: 'mid', Vorgartentor: 'mid', Gartenweg: 'mid', Haustonnen: 'mid',
  // Wohnhäuser ab 1920 (`wohnhaus.ts`)
  Rollladenfenster: 'fine', 'Rollladenfenster-Halb': 'fine', Faschenfenster: 'fine', Klappladen: 'mid', Geranienkasten: 'fine', Gitterfenster: 'fine', Glasbausteinfeld: 'fine',
  'Haustuer-Holz': 'mid', 'Haustuer-Kassette': 'mid', 'Haustuer-Alu': 'mid', 'Haustuer-Modern': 'mid', 'Vordach-Beton': 'mid', 'Vordach-Glas': 'mid', 'Vordach-Ziegel': 'mid',
  Betonbalkon: 'wide', Stabbalkon: 'mid', Brettbalkon: 'wide', Glasbalkon: 'wide', Franzbalkon: 'mid', Balkontuer: 'mid', Wohnmarkise: 'mid', 'Treppenhaus-Glas': 'mid', 'Treppenhaus-Stahl': 'mid', 'Garagentor-Schwing': 'mid', 'Garagentor-Sektional': 'mid', Satellitenschuessel: 'mid', Terrasse: 'mid',
  // Ladenfronten (`ladenfront.ts`)
  'Ladenfenster-Metall': 'fine', 'Ladenfenster-Holz': 'fine', 'Ladenfenster-Stein': 'fine', 'Ladentuer-Metall': 'fine', 'Ladentuer-Holz': 'fine', Ladennische: 'fine', Frontpfeiler: 'mid', 'Frontpfeiler-Platten': 'mid', Schildkasten: 'mid', Schildtafel: 'mid', Frontgesims: 'mid', Schwanenhals: 'fine', Ladenvordach: 'wide', 'Ladenmarkise-Weit': 'wide', Markisenkasten: 'mid',
  'Ausleger-Kasten': 'mid', 'Ausleger-Rund': 'mid', 'Ausleger-Brezel': 'mid', 'Ausleger-Schere': 'mid', 'Ausleger-Brille': 'mid', 'Ausleger-Buch': 'mid', 'Ausleger-Tasse': 'mid', 'Ausleger-Krug': 'mid', 'Ausleger-Kreuz': 'mid', 'Ausleger-Uhr': 'mid', 'Ausleger-Blume': 'mid', 'Ausleger-Rad': 'mid', 'Ausleger-Fahne': 'wide',
  Kundenstopper: 'fine', Kleiderstaender: 'mid', Postkartenstaender: 'mid', Blumentreppe: 'fine', Obstauslage: 'fine', Strassencafe: 'mid', Cafeschirm: 'wide', 'Stehtisch-Imbiss': 'mid', Buecherwagen: 'fine', Pressestaender: 'mid', Buchskuebel: 'mid', 'Geldautomat-Wand': 'mid', Speisekarte: 'fine',
  // Gärten (`gartendinge.ts`)
  ...(Object.fromEntries(GARTENDINGE.map((g) => [g.name, g.ring])) as Record<GartenTeil, Ring>),
  // Tankstellen, Spiel- und Sportplätze, Freibäder, Schulhöfe (`freizeit.ts`)
  ...(Object.fromEntries(FREIZEIT.map((f) => [f.name, f.ring])) as Record<FreizeitTeil, Ring>), ...GRABTEILE, ...PARKTEILE,
} as const satisfies Record<string, Ring>;
export type Teil = keyof typeof TEILE;
export const NAMEN = Object.keys(TEILE) as Teil[];
/** Nennmaß der Fensteröffnung (Breite, Höhe) und des Obergeschosses, für die die Teile gebaut sind. */
export const NENN = { br: 1.06, ho: 2.05, geschoss: 3.75 } as const;
/** Platz (m), den die Verdachung über der Öffnung braucht, und halbe Breite des Teils. */
const HOCH: Partial<Record<Teil, number>> = { 'Stuckfenster-Gesims': 0.7, 'Stuckfenster-Giebel': 0.87, 'Stuckfenster-Segment': 0.81, 'Stuckfenster-Jugend': 0.7, 'Stuckfenster-Faschen': 0.25, 'Stuckfenster-Rund': 0.33 };

/** Wand, wie der Shader sie kennt: Breite und Traufhöhe (m), Bauweise, Seite, Geschosse laut Karte, Zufallszahl 0–255, verdeckte Höhe, Laden, Haustür. */
export interface Wand { st: number; side: number; L: number; H: number; levels: number; seed: number; low: number; shop: boolean; door: boolean }
/** Öffnung: Mitte `u` ab der linken Wandkante, Unterkante `y` über dem Hausfuß, Breite, Höhe (m). */
export interface Fenster { row: number; col: number; u: number; y: number; w: number; h: number; bogen: boolean; tuer: boolean; /** Bad- oder Brüstungsfenster */ klein: boolean; /** Treppenhausband über der Haustür, reicht über das ganze Geschoss */ treppe: boolean }
export interface Raster { gh: number; up: number; cnt: number; nb: number; bw: number; mg: number; fenster: Fenster[] }
/** Achse der Haustür: in Reihenhäusern der Gründerzeit und in Altbauten außen, sonst in der Mitte. */
export const tuerAchse = (st: number, nb: number, seed: number) => ((st === Style.gruenderzeit || st === Style.altbau) && nb > 2 ? (seed % 2 ? 0 : nb - 1) : Math.floor(nb * 0.5));

/** Achsen mit kleinerem Fenster: Bad und WC im Wohnhaus ab 1920, Brüstungsfenster zwischen bodentiefen im Neubau (dieselbe Rechnung im Shader). */
export const kleinSpalte = (st: number, col: number, nb: number, seed: number) => (st === Style.modern ? (col * 2 + seed) % 5 < 2 : (st === Style.nachkrieg || st === Style.einfamilien) && nb > 1 && (col * 3 + Math.floor(seed / 4)) % 5 === 0);
/** Garagentore einer Wand: Anzahl, Breite eines Feldes, Anfang (dieselbe Rechnung im Shader). */
export const garagen = (L: number) => { const n = Math.max(1, Math.floor((L - 0.1) / 2.9 + 0.1)), b = Math.min(2.9, (L - 0.1) / n); return { n, b, a: (L - n * b) / 2 }; };

/** Geschosse, Achsen und Öffnungen einer Wand, Zahl für Zahl wie im Shader. */
export function raster(w: Wand): Raster {
  const { st, L, H } = w, fh = STOREY[st], bay = BAY[st], schmuck = st === Style.gruenderzeit || st === Style.prunk, street = w.side === Side.strasse, shop = w.shop && street && H > 3.2;
  let cnt = Math.max(1, w.levels); if (H / cnt < fh * 0.72 || H / cnt > fh * 1.45) cnt = Math.max(1, Math.floor((H - 0.4) / fh + 0.5));
  const gh = Math.min(H - 0.2, shop ? Math.max(3.7, (H / cnt) * 1.12) : cnt < 1.5 ? H - 0.35 : (H / cnt) * 1.04 + 0.15), up = cnt > 1.5 ? (H - gh - 0.3) / (cnt - 1) : fh;
  const mg = st === Style.buero || st === Style.glas ? 0.25 : 0.55, nb = Math.max(1, Math.floor((L - 2 * mg) / bay + 0.3)), bw = (L - 2 * mg) / nb, s01 = w.seed / 255, fenster: Fenster[] = [];
  if (w.side > 0 && st !== Style.schuppen && st !== Style.treibhaus && L > 1.7) for (let row = shop ? 1 : 0; row < cnt; row++) {
    const y0 = row ? gh + (row - 1) * up : 0, rh = row ? up : gh; if (rh <= 2 || (w.low > 0.1 && y0 < w.low - 0.4)) continue;
    for (let col = 0; col < nb; col++) {
      const mitte = w.door && street && col === tuerAchse(st, nb, w.seed) && st !== Style.kirche, tuer = mitte && !row, treppe = mitte && row > 0 && st === Style.nachkrieg && nb > 2, klein = !mitte && kleinSpalte(st, col, nb, w.seed);
      let [ww, sill, wh]: number[] = klein ? (st === Style.modern ? [1.1, 0.9, 1.45] : [0.74, 1.26, 0.98]) : [FENSTER.w[st], FENSTER.sill[st], FENSTER.h[st]]; ww = Math.min(ww, bw - 0.3); sill += row ? 0 : schmuck ? 0.55 : 0.2; wh = Math.min(wh, rh - sill - 0.28);
      if (treppe) { ww = Math.min(1.3, bw - 0.3); sill = 0; wh = rh - (row > cnt - 1.5 ? 0.4 : 0); }
      if (tuer) { ww = Math.min(bw - 0.2, schmuck ? 1.5 : 1.1); sill = 0; wh = Math.min(rh - 0.35, schmuck ? 2.9 : 2.25); }
      if (wh >= 0.7) fenster.push({ row, col, u: mg + (col + 0.5) * bw, y: y0 + sill, w: ww, h: wh, bogen: schmuck && (row ? row > cnt - 1.5 && s01 > 0.7 : s01 < 0.4), tuer, klein, treppe });
    }
  }
  return { gh, up, cnt, nb, bw, mg, fenster };
}

/** Klinker statt Putz (gleiche Schwelle im Shader), `c` = Wandfarbe linear. */
export const istKlinker = (st: number, c: readonly number[]) => c[0] > c[1] * (st === Style.gruenderzeit ? 1.5 : 1.75) && c[0] < (st === Style.gruenderzeit ? 0.6 : 0.5) && st !== Style.kirche;
/** Farbe von Stuck und Gewänden zur Wandfarbe (0–255), linear, wie `trim` im Shader. */
export function stuckfarbe(st: number, wand: readonly number[]): [number, number, number] {
  const b = wand.map((v) => (v / 255) ** 2.2), hell = b[0] * 0.3 + b[1] * 0.6 + b[2] * 0.1 > 0.6 ? 0.35 : 0.72; if (istKlinker(st, b)) return [0.76, 0.735, 0.68];
  return [0.72, 0.69, 0.62].map((v, i) => b[i] + (v - b[i]) * hell) as [number, number, number];
}

/** Ergebnis je Kachel: Wände (`WAND` Zahlen: Mitte, Umkreis, Außenrichtung, Stuckfarbe, erstes Teil, Anzahl, Winkel) und Teile (`TEIL`: Modell, Lage, Streckung, eigene Farbe oder 0 = Farbe der Wand). */
export interface FassadenDaten { waende: Float32Array; teile: Float32Array }
export const WAND = 12, TEIL = 8;
/** Ladentür: Standpunkt davor (Weltmeter), Außenrichtung, Bodenhöhe, Ladenart (`SHOPS`, ab 1) und Spielart. */
export interface Tuer { x: number; z: number; nx: number; nz: number; y: number; art: number; va: number }
export class Sammler {
  readonly tueren: Tuer[] = [];
  private w: number[] = []; private t: number[] = []; /** Eigene Farbe (0xRRGGBB) der folgenden Teile, 0 = Stuckfarbe der Wand */ farbe = 0;
  /** Beginnt eine Wand; alle folgenden Teile gehören dazu. Außenrichtung 0, 0 = von überall zu sehen (Dach), dann gilt `winkel`. */
  wand(x: number, y: number, z: number, r: number, nx: number, nz: number, c: readonly number[], winkel = 0) { this.zu(); this.w.push(x, y, z, r, nx, nz, c[0], c[1], c[2], this.t.length / TEIL, 0, winkel); }
  teil(m: Teil, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) { this.t.push(NAMEN.indexOf(m), x, y, z, sx, sy, sz, this.farbe); }
  private zu() { const k = this.w.length - WAND; if (k < 0) return; const n = this.t.length / TEIL - this.w[k + 9]; if (n) this.w[k + 10] = n; else this.w.length = k; }
  done(): FassadenDaten { this.zu(); return { waende: new Float32Array(this.w), teile: new Float32Array(this.t) }; }
}

const drin = (r: readonly number[], x: number, y: number, d = 2, k = 1) => { let on = false; for (let i = 0, j = r.length - d; i < r.length; j = i, i += d) if (r[i + k] > y !== r[j + k] > y && x < ((r[j] - r[i]) * (y - r[i + k])) / (r[j + k] - r[i + k]) + r[i]) on = !on; return on; };
type Kasten = [number, number, number, number]; const kasten = (r: readonly number[]): Kasten => { const b: Kasten = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); } return b; };
/** Beläge, hinter denen Vorgarten liegt: Dort dürfen Freitreppe und Erker auf dem Boden stehen. */
export const GARTEN: ReadonlySet<number> = new Set([Ground.rasen, Ground.wiese, Ground.garten, Ground.beet, Ground.gebuesch, Ground.kies, Ground.erde, Ground.grund]);
/** Was vor einer Wand liegt: Belag und Nachbarhäuser (Angaben in cm ab der Kachelecke). */
export class Umgebung {
  private flaechen: { kind: number; rings: number[][]; b: Kasten }[]; private haeuser: { ring: number[]; b: Kasten; top: number }[];
  constructor(private t: BonnTile) { this.flaechen = t.areas.map((a) => ({ kind: a.kind, rings: a.rings, b: kasten(a.rings[0]) })); this.haeuser = t.houses.flatMap((h) => h.solids.map((s) => ({ ring: s.ring, b: kasten(s.ring), top: s.top }))); }
  boden(x: number, z: number): number { for (const f of this.flaechen) if (x > f.b[0] && x < f.b[2] && z > f.b[1] && z < f.b[3]) { let on = false; for (const r of f.rings) if (drin(r, x, z)) on = !on; if (on) return f.kind; } return -1; }
  /** Verläuft hier schon eine Mauer, Hecke oder ein Zaun der Karte, höchstens `r` cm entfernt? */
  linie(x: number, z: number, r: number) { return this.t.lines.some((l) => { if (l.kind !== LineKind.mauer && l.kind !== LineKind.zaun && l.kind !== LineKind.hecke) return false; for (let i = 2; i < l.pts.length; i += 2) { const ax = l.pts[i - 2], az = l.pts[i - 1], dx = l.pts[i] - ax, dz = l.pts[i + 1] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * k - x, az + dz * k - z) < r) return true; } return false; }); }
  /** Steht hier ein Haus, das höher als `y` (cm) reicht? */
  bebaut(x: number, z: number, y: number) { return this.haeuser.some((s) => s.top > y && x > s.b[0] && x < s.b[2] && z > s.b[1] && z < s.b[3] && drin(s.ring, x, z)); }
}

/** Fassade in Metern: linke untere Ecke der Welt, Richtung, Außenrichtung und Umriss (`poly` in cm, Anfang bei `s0`). */
export interface Stelle { X: number; Z: number; dx: number; dz: number; nx: number; nz: number; s0: number; poly: readonly number[]; ox: number; oz: number; level: boolean }
/**
 * Gauben an ihren wirklichen Stellen (`scripts/bonn/gauben.mjs` liest sie aus dem Oberflächenmodell): schmale als Altbaugaube, breite als Schleppgaube,
 * im Altbau ein breiter Aufbau gleich an der Traufe als Ziergiebel.
 */
export function gaubenBauen(aus: Sammler, h: House, wand: readonly number[], ox: number, oz: number) {
  if (!h.gauben.length) return; const alt = h.style === Style.gruenderzeit || h.style === Style.prunk || h.style === Style.altbau, farbe = stuckfarbe(h.style, wand), w = zufall(h, 12), schmal: Teil = w < 0.4 ? 'Giebelgaube' : w < 0.72 ? 'Stichgaube' : 'Mansardgaube';
  for (const g of h.gauben) {
    const t = (g.w * Math.PI) / 1800, x = ox + g.x / 100, y = g.y / 100, z = oz + g.z / 100, b = g.b / 100, ho = g.h / 100, tan = Math.max(0.4, g.tan / 100); aus.wand(x, y + 1, z, 3, 0, 0, farbe, t);
    if (alt && b > 2.3 && ho > 1.75 && g.y - h.eave < 60) aus.teil('Ziergiebel', x, y, z, Math.min(1.25, b / 3.4), Math.min(1, ho / 2), Math.max(1, 1.05 / tan));
    else if (b > 2.2) aus.teil('Schleppgaube', x, y, z, Math.min(2.4, b / 2.7), ho / 1.75, Math.max(1, (ho / tan + 0.3) / 2.6));
    else { const m: Teil = alt ? schmal : 'Schleppgaube', sy = Math.max(0.75, ho / 1.95); aus.teil(m, x, y, z, m === 'Schleppgaube' ? b / 2.7 : Math.min(1.25, Math.max(0.8, b / 1.5)), sy, Math.max(1, (1.95 * sy) / tan / 2.2)); }
  }
}
/** Zufall je Haus (0..1), für alle Wände gleich. */
export const zufall = (h: House, k: number) => { const q = Math.sin(Math.abs(h.facades.length ? h.facades[0].x * 31 + h.facades[0].z * 17 + h.seed * 7919 : h.seed) * 0.0137 + k * 78.233) * 43758.5453; return q - Math.floor(q); };

/** Vorgärten: Linien (Sockel, Hecke, Mauer, Zaun) und Sträucher, die wie die Einträge der Karte weiterverarbeitet werden. */
export interface Vorgaerten { lines: Line[]; things: Thing[]; /** Stellen [x, z] (cm), an denen ein Weg zur Haustür die Einfriedung der Karte quert */ luecken: [number, number][] }
/**
 * Vorgarten zwischen Hauswand und Gehweg, wo die Karte dort Garten zeigt: Einfriedung an der Grenze, Plattenweg zur Haustür, Sträucher, manchmal Mülltonnen.
 * Welche Einfriedung, richtet sich nach der Bauweise (Gründerzeit: Eisengitter auf Steinsockel oder Hecke; Nachkrieg: niedrige Mauer, Hecke oder offen).
 */
export function vorgarten(aus: Sammler, um: Umgebung, h: House, s: Stelle, v: Wand, boden: (x: number, z: number) => number, ziel: Vorgaerten) {
  const { st, L } = v; if (v.side !== Side.strasse || v.shop || v.low > 0.5 || L < 3 || !(st === Style.gruenderzeit || st === Style.prunk || st === Style.altbau || st === Style.nachkrieg || st === Style.modern || st === Style.einfamilien || st === Style.fachwerk)) return;
  const lx = (u: number, o: number) => s.X - s.ox + s.dx * (s.s0 + u) + s.nx * o, lz = (u: number, o: number) => s.Z - s.oz + s.dz * (s.s0 + u) + s.nz * o, gruen = (u: number, o: number) => GARTEN.has(um.boden(lx(u, o) * 100, lz(u, o) * 100));
  const tiefe = (u: number) => { let o = 0.4; while (o < 9 && gruen(u, o)) o += 0.15; return o < 1.1 || o >= 9 || um.boden(lx(u, o) * 100, lz(u, o) * 100) < 0 || um.bebaut(lx(u, o) * 100, lz(u, o) * 100, h.base) ? 0 : o; };
  const us = [0.06, 0.28, 0.5, 0.72, 0.94].map((k) => k * L), t = us.map(tiefe); if (t.some((q) => !q)) return; const a = t[0], b = t[4]; if (t.some((q, i) => Math.abs(q - (a + ((b - a) * (us[i] - us[0])) / (us[4] - us[0]))) > 0.35) || Math.abs(a - b) > 2.5) return;
  const knapp = LOW.has(um.boden(lx(L / 2, (a + b) / 2 + 0.3) * 100, lz(L / 2, (a + b) / 2 + 0.3) * 100)) ? 0.5 : 0; if (knapp && Math.min(a, b) < 1.6) return; // ohne Gehweg davor bleibt ein Schrammbord frei
  const rand = (u: number) => a + ((b - a) * (u - us[0])) / (us[4] - us[0]) - 0.24 - knapp, w = (k: number) => zufall(h, k), alt = st === Style.gruenderzeit || st === Style.prunk, wahl = w(20), tuer = v.door ? raster(v).fenster.find((q) => q.tuer) : undefined;
  const p = (u: number, o: number): [number, number] => [Math.round(lx(u, o) * 100), Math.round(lz(u, o) * 100)], linie = (kind: number, hoch: number, zahl: number, u0: number, u1: number, o = 0) => { if (u1 - u0 > 0.5) ziel.lines.push({ kind, a: Math.round(hoch * 100), b: zahl, pts: [...p(u0, rand(u0) - o), ...p(u1, rand(u1) - o)] }); };
  const steht = um.linie(...p(L / 2, rand(L / 2)), 130), halb = alt ? 0.62 : 0.7, stuecke: [number, number][] = tuer ? [[0.02, tuer.u - halb], [tuer.u + halb, L - 0.02]] : [[0.02, L - 0.02]], mitte = [lx(L / 2, a / 2), lz(L / 2, a / 2)], y = boden(mitte[0], mitte[1]);
  const art = steht ? 'offen' : alt ? (wahl < 0.52 ? 'gitter' : wahl < 0.8 ? 'hecke' : wahl < 0.96 ? 'mauer' : 'offen') : st === Style.fachwerk ? (wahl < 0.35 ? 'mauer' : wahl < 0.65 ? 'zaun' : wahl < 0.95 ? 'hecke' : 'offen') : st === Style.altbau ? (wahl < 0.28 ? 'gitter' : wahl < 0.6 ? 'hecke' : wahl < 0.95 ? 'mauer' : 'offen') : st === Style.einfamilien ? (wahl < 0.4 ? 'hecke' : wahl < 0.58 ? 'mauer' : wahl < 0.93 ? 'zaun' : 'offen') : wahl < 0.38 ? 'hecke' : wahl < 0.64 ? 'mauer' : wahl < 0.86 ? 'zaun' : 'offen';
  aus.wand(s.ox + mitte[0], y + 0.6, s.oz + mitte[1], Math.hypot(L, a) / 2 + 1, 0, 0, [0.6, 0.55, 0.45], Math.atan2(s.nx, s.nz)); const teil = (m: Teil, u: number, o: number, hoch = 0, sx = 1, sy = 1, sz = 1) => { const x = lx(u, o), z = lz(u, o); aus.teil(m, s.ox + x, boden(x, z) + hoch, s.oz + z, sx, sy, sz); };
  for (const [u0, u1] of stuecke) {
    if (art === 'gitter') { linie(LineKind.mauer, 0.34, 3, u0, u1); const n = Math.max(1, Math.round((u1 - u0) / 2)), g = (u1 - u0) / n; if (u1 - u0 > 0.6) for (let k = 0; k < n; k++) { const u = u0 + (k + 0.5) * g; teil(w(21) < 0.62 ? 'Vorgartengitter' : 'Vorgartengitter-Bogen', u, rand(u), 0.4, g / 2); } }
    else if (art === 'hecke') { if (alt) linie(LineKind.mauer, 0.28, 3, u0, u1); linie(LineKind.hecke, (alt ? 1.05 : 0.8) + w(22) * 0.5, 60, u0, u1, alt ? 0.42 : 0.15); }
    else if (art === 'mauer') linie(LineKind.mauer, alt ? 0.8 : 0.4 + w(22) * 0.35, w(23) < 0.25 ? 2 : 3, u0, u1);
    else if (art === 'zaun') linie(LineKind.zaun, 0.95, w(23) < 0.5 ? 1 : 0, u0, u1);
  }
  if (tuer) {
    if (steht) ziel.luecken.push(p(tuer.u, rand(tuer.u)));
    if (alt && art !== 'offen' && a > 1.6) for (const q of [-1, 1]) { const u = tuer.u + q * (halb + 0.16); if (u > 0.2 && u < L - 0.2) teil('Vorgartenpfeiler', u, rand(u)); } if (alt && art === 'gitter' && a > 2 && w(24) < 0.6) teil('Vorgartentor', tuer.u, rand(tuer.u) - 0.1);
    const o1 = rand(tuer.u) + 0.24, n = Math.max(1, Math.round(o1 - 0.1)); for (let k = 0; k < n; k++) { const l = o1 / n; teil('Gartenweg', tuer.u, (k + 1) * l, 0, 1, 1, l); }
  }
  // Grenze zum Nachbargarten, Sträucher, Mülltonnen
  if (w(25) < 0.55 && gruen(L + 0.5, 1) && !um.linie(...p(L, a / 2), 100)) ziel.lines.push({ kind: w(26) < 0.6 ? LineKind.hecke : LineKind.zaun, a: 85, b: w(26) < 0.6 ? 45 : 1, pts: [...p(L - 0.04, 0.25), ...p(L - 0.04, rand(L) - 0.35)] });
  const n = Math.min(3, Math.floor((L * a) / 9 + w(27))); for (let k = 0; k < n; k++) { const u = 0.5 + w(30 + k) * (L - 1), tief = 0.55 + w(35 + k) * Math.max(0, a - 1.6); if (tuer && Math.abs(u - tuer.u) < 1.25) continue; const [x, z] = p(u, tief); ziel.things.push({ kind: ThingKind.busch, x, z, ry: 0, n: Math.round(6 + w(40 + k) * 7) }); }
  if (w(28) < 0.32 && a > 1.9 && L > 5) { const u = tuer ? (tuer.u < L / 2 ? tuer.u + 2 : tuer.u - 2) : 1.4; if (u > 1.25 && u < L - 1.25) teil('Haustonnen', u, rand(u) - 0.75); }
}

/** Handwerkszeug für eine Wandfläche: Lage `u` ab der linken Kante, `o` nach außen, Höhen über dem Hausfuß. */
export function werk(aus: Sammler, um: Umgebung, h: House, s: Stelle) {
  const base = h.base / 100, px = (u: number, o = 0) => s.X + s.dx * (s.s0 + u) + s.nx * o, pz = (u: number, o = 0) => s.Z + s.dz * (s.s0 + u) + s.nz * o, put = (m: Teil, u: number, y: number, sx = 1, sy = 1, sz = 1, o = 0) => aus.teil(m, px(u, o), base + y, pz(u, o), sx, sy, sz);
  /** Liegt der Punkt in der Wandfläche, und ganz das Stück von `y0` bis `y1`, `b` nach beiden Seiten? */
  const da = (u: number, y: number) => drin(s.poly, (s.s0 + u) * 100, h.base + y * 100), frei = (u: number, y0: number, y1: number, b: number) => [-b, 0, b].every((e) => da(u + e, y0 + 0.05) && da(u + e, y1 - 0.05));
  const davor = (u: number, o: number) => [(px(u, o) - s.ox) * 100, (pz(u, o) - s.oz) * 100] as const, luft = (u: number, o: number, y: number, b: number) => [-b, 0, b].every((e) => !um.bebaut(...davor(u + e, o), h.base + y * 100)), garten = (u: number, o: number) => GARTEN.has(um.boden(...davor(u, o)));
  return { px, pz, put, da, frei, luft, garten };
}
/** Schmuck einer Fassade: `wand` = Wandfarbe (0–255). Aufgerufen je Wandfläche aus `buildHouses.ts`. */
export function schmuecken(aus: Sammler, um: Umgebung, h: House, s: Stelle, v: Wand, wand: readonly number[]) {
  const { st, L, H } = v, strasse = v.side === Side.strasse; if (L < 2.4 || H < 2.6 || st === Style.schuppen || st === Style.kirche || st === Style.treibhaus || st === Style.halle) return;
  const r = raster(v), base = h.base / 100, farbe = stuckfarbe(st, wand), { px, pz, put, da, frei, luft, garten } = werk(aus, um, h, s), schmuck = strasse && (st === Style.gruenderzeit || st === Style.prunk), schief = h.roofs.some((q) => { let a = Infinity, b = -Infinity; for (let i = 1; i < q.rings[0].length; i += 3) { a = Math.min(a, q.rings[0][i]); b = Math.max(b, q.rings[0][i]); } return b - a > 60; });
  const w = (k: number) => zufall(h, k);
  aus.wand(px(L / 2), base + H / 2, pz(L / 2), Math.hypot(L, H) / 2 + 1.2, s.nx, s.nz, farbe);
  const rohr = () => { if (schief && s.level && v.low < 1 && H < 24 && da(L - 0.16, H * 0.5) && da(L - 0.16, 0.6)) put('Fallrohr', L - 0.16, 0, 1, (H - 0.06) / 10, 1, 0.03); };
  if (schmuck && v.low < 1.5) {
    // Haustyp: klassischer Stuck, Segmentgiebel, Jugendstil, schlicht
    const art = w(1), haupt: Teil = art < 0.42 ? 'Stuckfenster-Gesims' : art < 0.62 ? 'Stuckfenster-Segment' : art < 0.8 ? 'Stuckfenster-Jugend' : 'Stuckfenster-Faschen', mitte = (r.nb - 1) / 2, tuer = r.fenster.find((q) => q.tuer), schluss = v.shop, linien = [...Array(Math.max(1, r.cnt - 1)).keys()].filter((k) => k < 2 || st === Style.prunk || v.seed > 127).map((k) => r.gh + k * r.up).filter((y) => y < H - 1.4);
    for (const y of linien) if (frei(L / 2, y - 0.1, y + 0.1, L / 2 - 0.15)) put('Stuckgurt', L / 2, y, L, 1, 1);
    // Erker: über mehrere Geschosse; am Gehweg erst ab dem ersten Stock
    const spalten = [...Array(r.nb).keys()].filter((c) => c !== tuer?.col), mittig = spalten.reduce((a, c) => (Math.abs(c - mitte) < Math.abs(a - mitte) ? c : a), spalten[0] ?? 0); let ek = -1, e0 = 0, e1 = -1;
    if (r.nb > 2 && r.bw > 2 && r.up > 3 && w(2) < (art >= 0.62 && art < 0.8 ? 0.6 : 0.3) && L > 6) {
      const c = w(3) < 0.6 ? mittig : spalten[tuer && tuer.col === 0 ? spalten.length - 1 : 0], u = r.mg + (c + 0.5) * r.bw, boden = !schluss && garten(u, 1.3) && garten(u - 1, 1.1) && garten(u + 1, 1.1); e0 = boden && w(4) < 0.75 ? 0 : 1; e1 = Math.min(r.cnt - 1, e0 + (w(5) < 0.4 ? 0 : w(5) < 0.8 ? 1 : 2));
      if (e0 <= e1 && luft(u, 1.6, e0 ? r.gh : 0.5, 1.4) && (e0 === 0 || r.gh > 3.3) && frei(u, e0 ? r.gh - 1 : 0.3, r.gh + e1 * r.up - 0.4, 1.2)) ek = c;
    }
    if (ek >= 0) {
      const u = r.mg + (ek + 0.5) * r.bw, k = Math.min(1.05, r.bw / 2.2), oben = r.gh + e1 * r.up; if (e0) put('Stuckerker-Fuss', u, r.gh, k); else { put('Stuckerker-Sockel', u, 0, k, 0.62 / 0.85); put('Stuckerker', u, 0.62, k, (r.gh - 0.62) / NENN.geschoss); }
      for (let q = Math.max(1, e0); q <= e1; q++) put('Stuckerker', u, r.gh + (q - 1) * r.up, k, r.up / NENN.geschoss); if (e1 < r.cnt - 1 && w(6) < 0.75) put('Stuckerker-Austritt', u, oben, k); else put('Stuckerker-Haube', u, oben, k, Math.min(1, (H - oben + 1.2) / 1.95));
    }
    // Balkon der Beletage
    const bk = ek < 0 && r.nb > 1 && r.cnt > 1 && r.up > 3 && r.bw > 1.9 && w(8) < 0.5 && (r.nb % 2 || w(3) < 0.5) ? Math.floor(mitte + (r.nb % 2 ? 0 : w(9))) : -1; if (bk >= 0) { const u = r.mg + (bk + 0.5) * r.bw; if (r.gh > 3.4 && luft(u, 1.2, r.gh, 1.2) && frei(u, r.gh - 0.9, r.gh + 1.5, 1)) { put(w(10) < 0.55 ? 'Steinbalkon' : 'Eisenbalkon', u, r.gh + 0.1); } }
    // Öffnungen
    let hoechste = r.gh;
    for (const q of r.fenster) {
      if (q.col === ek && q.row >= e0 && q.row <= e1) continue; if (!frei(q.u, q.y, q.y + q.h, q.w / 2)) continue; hoechste = Math.max(hoechste, q.y + q.h + 0.27);
      if (q.tuer) {
        const treppe = garten(q.u, 2.4) && garten(q.u, 1.6) && luft(q.u, 2.6, 0.5, 1) && r.gh > 3.75 && !da(q.u, -0.5), rund = w(14) < 0.4, teil: Teil = treppe ? (rund ? 'Stuckportal-Rundtreppe' : 'Stuckportal-Treppe') : rund ? 'Stuckportal-Rund' : 'Stuckportal', hoch = treppe ? 3.86 : 3.36, sy = Math.min(1, (r.gh - 0.16) / hoch), sx = Math.min(1.08, r.bw / 2.05); if (sy > 0.72 && q.w > 1.1) put(teil, q.u, 0, sx, sy); continue;
      }
      const sx = q.w / NENN.br, sy = q.h / NENN.ho; if (sy < 0.55 || sx < 0.7) continue;
      if (!q.row) { put(q.bogen ? 'Quaderfenster-Rund' : 'Quaderfenster', q.u, q.y, sx, sy); if (w(15) < 0.7 && q.y > 1.1) put('Kellerfenster', q.u, 0, Math.min(1, sx)); continue; }
      const platz = r.up - (q.y - (r.gh + (q.row - 1) * r.up)) - q.h - (q.row < r.cnt - 1 ? 0.13 : -0.3); let m: Teil = q.bogen ? 'Stuckfenster-Rund' : q.row === 1 ? haupt : q.row < r.cnt - 1 && w(16) < 0.5 ? (haupt === 'Stuckfenster-Jugend' ? haupt : 'Stuckfenster-Segment') : 'Stuckfenster-Faschen';
      if (m === 'Stuckfenster-Gesims' && Math.abs(q.col - mitte) < 0.6 && r.nb % 2 && r.bw > 1.95 && platz > HOCH['Stuckfenster-Giebel']! * sy) m = 'Stuckfenster-Giebel'; if (HOCH[m]! * sy > platz || (m !== 'Stuckfenster-Faschen' && r.bw < 1.72)) m = 'Stuckfenster-Faschen'; if (HOCH[m]! * sy <= platz + 0.06) { put(m, q.u, q.y, sx, sy); if (q.row === r.cnt - 1) hoechste = Math.max(hoechste, q.y + q.h + HOCH[m]! * sy); }
    }
    // Hauptgesims mit Konsolen, soweit über den Fenstern Platz ist
    const luecke = (H - hoechste) / 1.06; if (s.level && luecke > 0.42 && frei(L / 2, H - 0.6, H - 0.05, L / 2 - 0.2)) { const n = Math.max(2, Math.round(L / 1.2)); for (let k = 0; k < n; k++) put('Stuckkranz', ((k + 0.5) * L) / n, H, L / n / 1.2, Math.min(1, luecke), 1); }
    if (!v.shop) { // Sockel, an der Haustür unterbrochen
      const teile: [number, number][] = tuer ? [[0, tuer.u - 0.95], [tuer.u + 0.95, L]] : [[0, L]]; for (const [a, b] of teile) if (b - a > 0.3 && da((a + b) / 2, 0.4)) put('Stucksockel', (a + b) / 2, 0, b - a);
    }
    if (w(17) < 0.6) for (let q = v.shop ? 1 : 0; q < r.cnt; q++) { const y = q ? r.gh + (q - 1) * r.up + 0.14 : 0.68, hh = (q ? r.up : r.gh - 0.54) - 0.28; if (hh > 1.5 && y + hh < H - 0.3 && da(0.2, y + hh / 2) && da(L - 0.2, y + hh / 2)) { put('Stucklisene', 0, y, 1, hh / NENN.geschoss); put('Stucklisene-R', L, y, 1, hh / NENN.geschoss); } }
    rohr();
  } else {
    rohr(); // Fenster, Türen und Balkone: `wohnhaus.ts`
  }
}
