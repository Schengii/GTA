/**
 * Bausteine an den Wohnhäusern von Friesdorf (`scripts/blender/bonn_hausteile.py` → `hausteile.bin`): Gauben, Solarfelder, Haustüren mit Vordach,
 * Balkone, Klappläden, Vorgärten und Gärten. Sie entstehen beim Bau der Kachel aus Wänden und Dächern der Häuser, ohne die Kacheldateien zu ändern.
 * `raster` rechnet Geschosse und Fensterachsen wie der Shader in `materials.ts`: Ändert sich dort eine Zahl, muss sie sich hier mitändern.
 */
import { BAY, type BonnTile, type Facade, Ground, type House, Side, STOREY, Style, ThingKind } from './format.ts';
import { FRIESDORF } from './friesdorf.ts';
import { dachfarbe, wandfarbe } from './hausfarben.ts';
import { landmarkOf } from './landmarks.ts';

/** Modell und Reichweite (m). */
export const HAUSFORMEN = {
  schlepp: ['Haus-Gaube-Schlepp', 230], sattel: ['Haus-Gaube-Sattel', 230], flach: ['Haus-Gaube-Flach', 230], breit: ['Haus-Gaube-Breit', 230], solar: ['Haus-Solarfeld', 170],
  tuerZiegel: ['Haus-Tuer-Ziegel', 95], tuerBeton: ['Haus-Tuer-Beton', 95], tuerGlas: ['Haus-Tuer-Glas', 95], tuerBlech: ['Haus-Tuer-Blech', 95],
  balkonBeton: ['Haus-Balkon-Beton', 170], balkonPlatten: ['Haus-Balkon-Platten', 170], balkonStab: ['Haus-Balkon-Stab', 150],
  laeden: ['Haus-Klapplaeden', 110], blumenRot: ['Haus-Blumenkasten-rot', 60], blumenLila: ['Haus-Blumenkasten-lila', 60], rohr: ['Haus-Fallrohr', 80], schuessel: ['Haus-Satellitenschuessel', 80],
  tonnen: ['Haus-Muelltonnen', 65], rad: ['Haus-Fahrrad-Hof', 50],
  buche: ['Haus-Hecke-Buche', 130], eibe: ['Haus-Hecke-Eibe', 120], holz: ['Haus-Zaun-Holz', 90], metall: ['Haus-Zaun-Metall', 75], klinker: ['Haus-Mauer-Klinker', 100], bruch: ['Haus-Mauer-Bruchstein', 100],
  tor: ['Haus-Gartentor', 75], platten: ['Haus-Trittplatten', 65], rosen: ['Haus-Beet-Rosen', 65], hortensien: ['Haus-Beet-Hortensien', 65],
  terrasseRot: ['Haus-Terrasse-rot', 80], terrasseGruen: ['Haus-Terrasse-gruen', 80], trampolin: ['Haus-Trampolin', 80], spinne: ['Haus-Waeschespinne', 60], schaukel: ['Haus-Schaukel-Garten', 75], sand: ['Haus-Sandkasten', 60], hochbeet: ['Haus-Hochbeet', 60], grill: ['Haus-Kugelgrill', 45],
} as const;
export type HausForm = keyof typeof HAUSFORMEN;
/** `tilt` kippt um die eigene x-Achse (Solarfelder liegen in der Dachfläche); `color` tönt Baustoffe ohne feste Farbe. */
export interface HausTeil { form: HausForm; x: number; y: number; z: number; ry: number; color: number; sx?: number; sy?: number; sz?: number; tilt?: number }
export interface HausSolid { base: number; top: number; ring: number[] }

/** Grenze des Ortsteils aus der Karte, auf 12 m vereinfacht [x, z, …]. */
const GRENZE = [-7899, 2955, -7881, 2937, -7767, 3098, -7283, 3903, -7767, 4209, -7677, 4338, -7654, 4419, -7620, 4439, -7701, 4578, -7716, 4651, -7702, 4727, -7617, 4839, -7632, 4875, -8066, 4685, -8188, 4946, -8910, 5548, -8948, 5541, -9206, 5372, -9635, 4932, -9521, 4510, -9401, 4449, -9407, 4314, -9252, 4280, -9224, 4153,
  -9184, 4101, -9225, 4053, -8895, 3764, -8944, 3719, -8768, 3606, -8746, 3587, -8759, 3572, -8639, 3463, -8622, 3477, -8394, 3271, -8367, 3298, -8210, 3074, -8238, 3045, -8207, 3026, -8145, 3124, -7926, 2916];
const drin = (r: readonly number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[j + 1] > z !== r[i + 1] > z && x < ((r[i] - r[j]) * (z - r[j + 1])) / (r[i + 1] - r[j + 1]) + r[j]) on = !on; return on; };
export const inFriesdorf = (x: number, z: number) => x > -9635 && x < -7283 && z > 2916 && z < 5548 && drin(GRENZE, x, z);

const hash = (x: number, z: number, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
const wahl = <T>(l: readonly T[], h: number) => l[Math.min(l.length - 1, Math.floor(h * l.length))];

/** Fensterraster einer Wand der Breite L und Höhe H (m) wie im Shader. */
export function raster(h: Pick<House, 'style' | 'levels' | 'base' | 'eave'>, L: number, H: number) {
  const fh = STOREY[h.style], ganz = (h.eave - h.base) / 100; let cnt = Math.max(1, h.levels || Math.max(1, Math.round((ganz - 0.4) / fh))); if (H / cnt < fh * 0.72 || H / cnt > fh * 1.45) cnt = Math.max(1, Math.floor((H - 0.4) / fh + 0.5));
  const gh = Math.min(H - 0.2, cnt < 1.5 ? H - 0.35 : (H / cnt) * 1.04 + 0.15), up = cnt > 1.5 ? (H - gh - 0.3) / (cnt - 1) : fh, nb = Math.max(1, Math.floor((L - 1.1) / BAY[h.style] + 0.3)), bw = (L - 1.1) / nb;
  return { cnt, gh, up, nb, bw, tuer: Math.floor(nb * 0.5), /** Mitte der Achse */ u: (c: number) => 0.55 + (c + 0.5) * bw, /** Boden des Geschosses */ boden: (r: number) => (r ? gh + (r - 1) * up : 0) };
}

/** Halbe Meter: 0 frei (Garten), 1 Straße und Stellplatz, 2 Gehweg und Hof, 3 Haus, 4 Wasser, Beet, Gebüsch, 5 schon belegt. */
const N = 496;
class Lage {
  private f = new Uint8Array(N * N);
  constructor(t: Pick<BonnTile, 'areas' | 'houses' | 'water' | 'things' | 'lines'>) {
    for (const a of t.areas) { const w = a.kind === Ground.asphalt || a.kind === Ground.parkplatz || a.kind === Ground.fahrpflaster || a.kind === Ground.kopfstein ? 1 : a.kind === Ground.rasen || a.kind === Ground.garten || a.kind === Ground.wiese || a.kind === Ground.grund || a.kind === Ground.erde ? 0 : a.kind === Ground.beet || a.kind === Ground.gebuesch || a.kind === Ground.wald ? 4 : 2; if (w) this.fuelle(a.rings, w); }
    for (const w of t.water) this.fuelle(w.rings, 4); for (const h of t.houses) for (const s of h.solids) this.fuelle([s.ring], 3);
    for (const o of t.things) { const r = o.kind === ThingKind.stellplatz ? 2.4 : o.kind === ThingKind.laubbaum || o.kind === ThingKind.nadelbaum ? 0.9 : 0.5; this.kreis(o.x / 100, o.z / 100, r, true); }
    for (const l of t.lines) if (l.kind >= 4 && l.kind <= 6) for (let i = 0; i + 3 < l.pts.length; i += 2) { const dx = l.pts[i + 2] - l.pts[i], dz = l.pts[i + 3] - l.pts[i + 1], n = Math.ceil(Math.hypot(dx, dz) / 50); for (let k = 0; k <= n; k++) this.kreis((l.pts[i] + (dx * k) / (n || 1)) / 100, (l.pts[i + 1] + (dz * k) / (n || 1)) / 100, 0.45, true); }
  }
  /** Fläche (cm) zeilenweise füllen, höhere Werte bleiben. */
  private fuelle(rings: readonly (readonly number[])[], w: number) {
    let z0 = Infinity, z1 = -Infinity; for (const r of rings) for (let i = 1; i < r.length; i += 2) { z0 = Math.min(z0, r[i]); z1 = Math.max(z1, r[i]); }
    for (let k = Math.max(0, Math.floor(z0 / 50)); k < Math.min(N, Math.ceil(z1 / 50)); k++) {
      const z = k * 50 + 25, xs: number[] = []; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[j + 1] > z !== r[i + 1] > z) xs.push(((r[i] - r[j]) * (z - r[j + 1])) / (r[i + 1] - r[j + 1]) + r[j]);
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let q = Math.max(0, Math.ceil(xs[i] / 50 - 0.5)); q < Math.min(N, xs[i + 1] / 50 - 0.5); q++) if (this.f[k * N + q] < w) this.f[k * N + q] = w;
    }
  }
  /** Kreis (m ab der Ecke) belegen; `nur`: allein freie Flächen. */
  kreis(x: number, z: number, r: number, nur = false) { for (let k = Math.max(0, Math.floor((z - r) * 2)); k <= Math.min(N - 1, (z + r) * 2); k++) for (let q = Math.max(0, Math.floor((x - r) * 2)); q <= Math.min(N - 1, (x + r) * 2); q++) if (Math.hypot(q / 2 + 0.25 - x, k / 2 + 0.25 - z) <= r && (!nur || !this.f[k * N + q])) this.f[k * N + q] = 5; }
  /** Wert an einer Stelle (m ab der Ecke), 9 außerhalb der Kachel. */
  an(x: number, z: number) { const q = Math.floor(x * 2), k = Math.floor(z * 2); return q < 0 || k < 0 || q >= N || k >= N ? 9 : this.f[k * N + q]; }
  /** Kreis ganz auf freiem Boden? */
  frei(x: number, z: number, r: number) { for (let a = -r; a <= r + 0.01; a += 0.5) for (let b = -r; b <= r + 0.01; b += 0.5) if (Math.hypot(a, b) <= r + 0.1 && this.an(x + a, z + b)) return false; return true; }
}

interface Wand { f: Facade; /** Linker Fußpunkt (m ab der Ecke), Richtung, Außennormale */ x: number; z: number; dx: number; dz: number; nx: number; nz: number; L: number; H: number; low: number; ry: number }
/** Hauptfläche jeder Wand mit Tür- oder Fensterraster. */
function waende(h: House): Wand[] {
  const out: Wand[] = []; for (const f of h.facades) {
    if (!(f.side & 3) || f.side & Side.innen) continue; let p = f.polys[0], best = 0; for (const q of f.polys) { let a = Infinity, b = -Infinity; for (let i = 0; i < q.length; i += 2) { a = Math.min(a, q[i]); b = Math.max(b, q[i]); } if (b - a > best) { best = b - a; p = q; } }
    if (!p) continue; let s0 = Infinity, s1 = -Infinity; for (let i = 0; i < p.length; i += 2) { s0 = Math.min(s0, p[i]); s1 = Math.max(s1, p[i]); }
    let l = -Infinity, r = -Infinity, bl = Infinity, br = Infinity; for (let i = 0; i < p.length; i += 2) { if (p[i] < s0 + 8) { l = Math.max(l, p[i + 1]); bl = Math.min(bl, p[i + 1]); } if (p[i] > s1 - 8) { r = Math.max(r, p[i + 1]); br = Math.min(br, p[i + 1]); } }
    const dx = f.dx / 10000, dz = f.dz / 10000; out.push({ f, x: (f.x + dx * s0) / 100, z: (f.z + dz * s0) / 100, dx, dz, nx: -dz, nz: dx, L: (s1 - s0) / 100, H: Math.max(0.1, (Math.min(l, r) - h.base) / 100), low: Math.max(0, (Math.max(bl, br) - h.base) / 100), ry: Math.atan2(-dz, dx) });
  }
  return out;
}

interface Dach { /** Ring in m ab der Ecke [x, y, z, …] */ p: number[]; nx: number; ny: number; nz: number; /** Unter- und Oberkante */ y0: number; y1: number }
/** Geneigte Dachflächen von 24° bis 56°, groß genug für Gauben. */
function daecher(h: House): Dach[] {
  const out: Dach[] = []; for (const r of h.roofs) {
    if (r.rings.length !== 1) continue; const p = r.rings[0].map((v) => v / 100), n = p.length / 3; let nx = 0, ny = 0, nz = 0, y0 = Infinity, y1 = -Infinity;
    for (let i = 0, j = n - 1; i < n; j = i++) { nx += (p[j * 3 + 1] - p[i * 3 + 1]) * (p[j * 3 + 2] + p[i * 3 + 2]); ny += (p[j * 3 + 2] - p[i * 3 + 2]) * (p[j * 3] + p[i * 3]); nz += (p[j * 3] - p[i * 3]) * (p[j * 3 + 1] + p[i * 3 + 1]); y0 = Math.min(y0, p[i * 3 + 1]); y1 = Math.max(y1, p[i * 3 + 1]); }
    const l = Math.hypot(nx, ny, nz); if (l < 24) continue; const s = ny < 0 ? -1 / l : 1 / l; nx *= s; ny *= s; nz *= s; if (ny > 0.914 || ny < 0.56) continue; out.push({ p, nx, ny, nz, y0, y1 });
  }
  return out;
}

const LADEN = [0x2f4a38, 0x5a2f24, 0x2c4668, 0x6a4a2e, 0xe6e2d6, 0x7a2f2c], TAFEL = [0x3f6a9a, 0xd8a83a, 0xb84a36, 0x5a8a5a, 0xe0ddd2, 0x7a8a94], RAD = [0xb0322c, 0x2c5a9a, 0x2f6a44, 0x26282c, 0xd8d6d0];
/** Mindestgrößen: Gaube [halbe Breite, Höhe]. */
const GAUBE = { schlepp: [1.35, 1.5], sattel: [1.05, 2.05], flach: [1.55, 1.6], breit: [2.35, 1.5] } as const;

/** Teile und Hindernisse (cm ab der Ecke) einer Kachel; `Y` = Bodenhöhe ab der Ecke. */
export function hausteile(t: Pick<BonnTile, 'areas' | 'houses' | 'water' | 'things' | 'lines'>, ox: number, oz: number, size: number, Y: (x: number, z: number) => number): { teile: HausTeil[]; solids: HausSolid[] } {
  const teile: HausTeil[] = [], solids: HausSolid[] = []; if (ox + size < -9635 || ox > -7283 || oz + size < 2916 || oz > 5548) return { teile, solids };
  const wohnen = t.houses.filter((h) => { const r = h.solids[0]?.ring; return !!r && (h.style === Style.nachkrieg || h.style === Style.einfamilien || h.style === Style.altbau || h.style === Style.modern) && inFriesdorf(ox + r[0] / 100, oz + r[1] / 100) && !landmarkOf(h.solids, ox, oz); });
  if (!wohnen.length) return { teile, solids };
  const lage = new Lage(t), sperre = FRIESDORF.map((l) => [(l.a[0] + l.b[0]) / 2 - ox, (l.a[1] + l.b[1]) / 2 - oz, l.over.length ? Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / 2 : l.model === 'Klufterplatz' ? 24 : 3.2] as const).filter(([x, z, r]) => x > -r && x < size + r && z > -r && z < size + r);
  const stelle = (form: HausForm, x: number, y: number, z: number, ry: number, more: Partial<HausTeil> = {}) => { if (x < 0 || z < 0 || x >= size || z >= size || sperre.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) return false; teile.push({ form, x: ox + x, y, z: oz + z, ry, color: 0xffffff, ...more }); return true; };
  const fest = (x: number, z: number, ry: number, hx: number, hz: number, y: number, top: number) => { const c = Math.cos(ry), s = Math.sin(ry); solids.push({ base: Math.round((y - 0.6) * 100), top: Math.round((y + top) * 100), ring: [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].flatMap(([a, b]) => [Math.round((x + a * c + b * s) * 100), Math.round((z - a * s + b * c) * 100)]) }); };
  for (const h of wohnen) {
    const r0 = h.solids[0].ring, hx = ox + r0[0] / 100, hz = oz + r0[1] / 100, z = (k: number) => hash(hx, hz, k), base = h.base / 100, putz = wandfarbe(h), waende_ = waende(h);
    dach(h, z, putz);
    let tuer: Wand | null = null, best = 0; for (const w of waende_) { const g = w.L * ((w.f.side & 3) === Side.strasse ? 10 : 1); if (g > best) { best = g; tuer = w; } }
    const ganz = (h.eave - h.base) / 100, reihe = h.style === Style.einfamilien || ganz < 7.2; // Einfamilien- und Reihenhaus oder Mietshaus
    const laden = z(20) < 0.24 && h.style !== Style.modern && h.style !== Style.altbau ? wahl(LADEN, z(21)) : 0, kasten = z(22) < 0.4;
    for (const w of waende_) {
      if (w.L < 2.4 || w.H < 2.3 || w.low > 0.5) continue; const g = raster(h, w.L, w.H), P = (u: number, o: number): [number, number] => [w.x + w.dx * u + w.nx * o, w.z + w.dz * u + w.nz * o], strasse = (w.f.side & 3) === Side.strasse, laeden = w.f.shops.length > 0, haustuer = w === tuer && strasse;
      const frei = (u: number, o: number) => { const [x, y] = P(u, o); return lage.an(x, y) !== 3; }, zu = new Set<string>(); // schon besetzte Fenster „Achse,Geschoss“
      if (haustuer && !laeden && g.bw > 1.3 && [0.7, 1.2].every((o) => frei(g.u(g.tuer), o))) {
        const [x, y] = P(g.u(g.tuer), 0.02), art: HausForm = h.style === Style.modern ? 'tuerGlas' : !reihe ? (z(1) < 0.6 ? 'tuerBeton' : 'tuerGlas') : wahl(['tuerZiegel', 'tuerZiegel', 'tuerBeton', 'tuerGlas', 'tuerBlech', 'tuerBlech'] as const, z(1));
        const [vx, vz] = P(g.u(g.tuer), 1.1); if (lage.an(vx, vz) !== 1) stelle(art, x, base, y, w.ry, { color: dachfarbe(h, 0.6) });
      }
      // Balkone: Mietshäuser in ganzen Reihen übereinander, Einfamilienhäuser höchstens einer zum Garten
      if (g.cnt > 1.5 && g.bw > 2.35 && w.L > 6.5 && (strasse ? !reihe && z(2) < 0.3 : z(3) < (reihe ? 0.4 : 0.75))) {
        const art = wahl(['balkonBeton', 'balkonPlatten', 'balkonStab'] as const, z(4)), farbe = art === 'balkonPlatten' ? wahl(TAFEL, z(5)) : putz, spalten = reihe ? [Math.floor(z(6) * g.nb)] : Array.from({ length: g.nb }, (_, c) => c).filter((c) => c % 3 === Math.floor(z(6) * 3) && c !== g.tuer);
        for (const c of spalten) if (g.u(c) > 1.5 && g.u(c) < w.L - 1.5 && frei(g.u(c), 1.6) && frei(g.u(c) - 1.3, 1.2) && frei(g.u(c) + 1.3, 1.2)) for (let r = 1; r < g.cnt - 0.5; r++) { const [x, y] = P(g.u(c), 0.02); if (g.boden(r) + 2.5 < w.H + 0.1 && stelle(art, x, base + g.boden(r) + 0.02, y, w.ry, { color: farbe })) zu.add(`${c},${r}`); }
      }
      if (h.style === Style.nachkrieg || h.style === Style.einfamilien) for (let r = laeden ? 1 : 0; r < g.cnt - 0.5; r++) for (let c = 0; c < g.nb; c++) {
        if ((haustuer && r === 0 && c === g.tuer) || zu.has(`${c},${r}`) || !frei(g.u(c), 0.5)) continue; const ein = h.style === Style.einfamilien, sill = (ein ? 0.9 : 0.88) + (r ? 0 : 0.2), hoch = Math.min(ein ? 1.32 : 1.36, (r ? g.up : g.gh) - sill - 0.28), [x, y] = P(g.u(c), 0.01); if (hoch < 0.9) continue;
        if (laden && strasse && g.bw > 2.72 && g.u(c) > 1.45 && g.u(c) < w.L - 1.45) stelle('laeden', x, base + g.boden(r) + sill, y, w.ry, { color: laden, sy: hoch / 1.34 });
        if (kasten && strasse && hash(x + r, y, 23) < 0.5) stelle(z(24) < 0.6 ? 'blumenRot' : 'blumenLila', x, base + g.boden(r) + sill - 0.02, y, w.ry);
      }
      if (h.style !== Style.modern && w.L > 4 && w.H > 2.6) for (const [u, an] of [[0.14, z(25) < 0.7], [w.L - 0.14, z(25) >= 0.7 || w.L > 14]] as const) if (an && frei(u, 0.4)) { const [x, y] = P(u, 0); stelle('rohr', x, base - 0.1, y, w.ry, { sy: w.H - 0.05 }); }
      if (!strasse && z(26) < 0.35 && w.L > 5) { const [x, y] = P(w.L - 0.75, 0.02); if (frei(w.L - 0.75, 0.6)) stelle('schuessel', x, base + Math.min(w.H - 1.1, g.boden(Math.max(0, g.cnt - 1)) + 0.9), y, w.ry); }
      if (haustuer && !laeden) vorgarten(w, g, P, z, reihe);
      if (w.L > 4.5 && !strasse && reihe) garten(w, P, z, h);
    }
  }
  return { teile, solids };

  /** Gauben auf den Fensterachsen der Dachfläche, sonst Solarfelder auf Süddächern. */
  function dach(h: House, z: (k: number) => number, putz: number) {
    const art = wahl(['schlepp', 'schlepp', 'sattel', 'sattel', 'flach', 'breit'] as const, z(10)), will = z(11) < (h.seed > 90 ? 0.3 : 0.62), solar = z(12) < 0.2;
    for (const d of daecher(h)) {
      const q = Math.hypot(d.nx, d.nz), ax = d.nx / q, az = d.nz / q, tx = az, tz = -ax, tan = q / d.ny, plan: number[] = []; let t0 = Infinity, t1 = -Infinity, v0 = -Infinity; // t entlang der Traufe, v bergab
      for (let i = 0; i < d.p.length; i += 3) { plan.push(d.p[i], d.p[i + 2]); const t = d.p[i] * tx + d.p[i + 2] * tz, v = d.p[i] * ax + d.p[i + 2] * az; t0 = Math.min(t0, t); t1 = Math.max(t1, t); v0 = Math.max(v0, v); }
      const at = (t: number, v: number): [number, number] => [tx * t + ax * v, tz * t + az * v], in_ = (t: number, v: number) => { const [x, y] = at(t, v); return drin(plan, x, y); }, ry = Math.atan2(ax, az), rise = d.y1 - d.y0, L = t1 - t0;
      if (will && rise > 2.4 && L > 3.4) {
        const form = rise < GAUBE[art][1] + 0.95 || L < 2 * GAUBE[art][0] + 1.4 ? (rise > 3 && z(13) < 0.5 ? 'sattel' : 'schlepp') : art, [b, hoch] = GAUBE[form], fuss = Math.min(1.05, rise - hoch - 0.45); if (fuss < 0.35) continue;
        const n = Math.max(1, Math.min(4, Math.floor((L - 1) / (2 * b + 1.1)))), v = v0 - fuss / tan, oben = v - hoch / tan, tief = Math.min(1, (hoch + 0.3) / tan / 3);
        for (let i = 0; i < n; i++) { const t = t0 + (L * (i + 0.5)) / n; if (![[t - b, v + 0.25], [t + b, v + 0.25], [t - b, oben], [t + b, oben]].every(([a, c]) => in_(a, c))) continue; const [x, y] = at(t, v); stelle(form, x, d.y0 + fuss, y, ry, { color: form === 'flach' ? putz : dachfarbe(h, q), sz: tief }); }
      } else if (solar && az > 0.35 && rise > 2.2) {
        const sl = Math.acos(d.ny), lang = rise / q, n = Math.min(3, Math.floor((L - 1) / 3.3)), m = Math.min(3, Math.floor((lang - 0.9) / 1.76));
        for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const t = (t0 + t1) / 2 + (i - (n - 1) / 2) * 3.26, w = 0.6 + 0.88 + k * 1.76, v = v0 - w * d.ny; if (![[-1.6, 0.8], [1.6, 0.8], [-1.6, -0.8], [1.6, -0.8]].every(([a, c]) => in_(t + a, v + c * d.ny))) continue; const [x, y] = at(t, v); stelle('solar', x, d.y0 + w * q, y, ry, { tilt: sl }); }
      }
    }
  }

  /** Vorgarten: Weg zur Tür, Zaun oder Hecke am Gehweg, Beet, Tonnen und Rad; nur wo zwischen Wand und Gehweg freier Boden liegt. */
  function vorgarten(w: Wand, g: ReturnType<typeof raster>, P: (u: number, o: number) => [number, number], z: (k: number) => number, reihe: boolean) {
    const ut = g.u(g.tuer), weit = (u: number) => { for (let o = 1; o < 9; o += 0.25) { const [x, y] = P(u, o), a = lage.an(x, y); if (a === 1 || a === 2) return o; if (a === 9 || a === 3 || a === 4) return 0; } return 0; }, dt = weit(ut);
    const boden = (x: number, y: number) => Y(x, y);
    if (dt > 1.8) for (let o = 1.05; o < dt - 0.25; o += 1) { const [x, y] = P(ut, o); if (lage.an(x, y) === 0 || lage.an(x, y) === 5) stelle('platten', x, boden(...P(ut, o + 0.5)), y, w.ry); }
    if (dt > 2.2) {
      const art = wahl(reihe ? (['buche', 'buche', 'eibe', 'holz', 'metall', 'klinker', 'bruch', ''] as const) : (['eibe', '', ''] as const), z(30)), steif = art !== '';
      let zaun = 0; if (steif) for (let u = 1; u <= w.L; u += 2) {
        if (Math.abs(u - ut) < 1.75) continue; const a = weit(u - 0.9), b = weit(u + 0.9), m = weit(u); if (!a || !b || !m || Math.max(a, b, m) - Math.min(a, b, m) > 0.8) continue; const o = Math.min(a, b, m) - 0.4; if (o < 1.5) continue;
        const [x, y] = P(u, o); if (![-0.8, 0, 0.8].every((q) => { const [c, e] = P(u + q, o - 0.1); return lage.an(c, e) === 0; })) continue;
        const [ax, az] = P(u - 1, o), [bx, bz] = P(u + 1, o); if (Math.abs(boden(ax, az) - boden(bx, bz)) > 0.5) continue; const yb = Math.min(boden(x, y), (boden(ax, az) + boden(bx, bz)) / 2); if (stelle(art, x, yb, y, w.ry) && ++zaun) fest(x, y, w.ry, 1, art === 'buche' || art === 'eibe' ? 0.24 : 0.1, yb, art === 'eibe' || art === 'metall' || art === 'holz' ? 0.85 : art === 'buche' ? 1.05 : 0.48);
      }
      const [x, y] = P(ut, dt - 0.4); if (zaun && art !== 'eibe' && z(31) < 0.55 && lage.an(x, y) !== 1) stelle('tor', x, boden(x, y), y, w.ry);
    }
    for (const [u, k] of [[ut - 2.6, 32], [ut + 2.7, 33]] as const) { if (u < 1.1 || u > w.L - 1.1) continue; const [x, y] = P(u, 0.75); if (z(k) < 0.45 && lage.frei(x, y, 0.5)) { stelle(z(k + 4) < 0.5 ? 'rosen' : 'hortensien', x, boden(x, y), y, w.ry); lage.kreis(x, y, 0.9, true); } }
    for (const [form, u, k, wahr] of [['tonnen', z(34) < 0.5 ? 1.1 : w.L - 1.1, 35, 0.5], ['rad', ut + (z(34) < 0.5 ? 2.6 : -2.6), 36, 0.3]] as const) { if (u < 0.9 || u > w.L - 0.9 || Math.abs(u - ut) < 1.9 || z(k) > wahr) continue; const [x, y] = P(u, 0.45), a = lage.an(x, y); if (a === 0 || a === 2) { const [p, q] = P(u, 0.15); stelle(form, p, boden(x, y) + 0.01, q, w.ry, { color: wahl(RAD, z(37)) }); lage.kreis(x, y, 0.9, true); } }
  }

  /** Garten hinter dem Haus: Terrasse an der Wand, ein bis zwei Dinge auf dem Rasen. */
  function garten(w: Wand, P: (u: number, o: number) => [number, number], z: (k: number) => number, h: House) {
    const u = w.L * (0.35 + 0.3 * z(40)), [x, y] = P(u, 1.7), y0 = Y(x, y); if (Math.abs(y0 - h.base / 100) > 0.7) return;
    if (z(41) < 0.6 && lage.frei(x, y, 1.6)) { const [a, b] = P(u, 0.02); if (stelle(z(42) < 0.5 ? 'terrasseRot' : 'terrasseGruen', a, y0, b, w.ry)) { lage.kreis(x, y, 2.4, true); fest(...P(u, 1.67), w.ry, 0.8, 0.45, y0, 0.8); const [p, q] = P(u + 2.9, 1.2); if (z(43) < 0.4 && lage.frei(p, q, 0.5)) stelle('grill', p, Y(p, q), q, w.ry); } }
    const dinge = ['trampolin', 'spinne', 'spinne', 'schaukel', 'sand', 'hochbeet', 'hochbeet'] as const, R = { trampolin: 1.7, spinne: 1.4, schaukel: 1.8, sand: 1, hochbeet: 1.1 };
    for (const k of [44, 47]) { if (z(k) > 0.55) continue; const form = wahl(dinge, z(k + 1)), r = R[form]; for (let i = 0; i < 5; i++) { const [p, q] = P(w.L * hash(x + i, y, k), 4.5 + 7 * hash(x, y + i, k + 1)); if (!lage.frei(p, q, r + 0.3) || Math.abs(Y(p + r, q) - Y(p - r, q)) > 0.4 || Math.abs(Y(p, q + r) - Y(p, q - r)) > 0.4) continue; if (stelle(form, p, Y(p, q), q, w.ry + (hash(p, q) - 0.5) * 0.8)) { lage.kreis(p, q, r + 0.8, true); if (form !== 'spinne' && form !== 'schaukel') fest(p, q, w.ry, r * 0.8, form === 'hochbeet' ? 0.45 : r * 0.8, Y(p, q), form === 'sand' ? 0.25 : 0.75); } break; } }
  }
}
