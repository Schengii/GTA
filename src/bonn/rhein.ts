/**
 * Rheinufer in Bonn: Anleger an den echten Stellen (OpenStreetMap), Fahrrinnentonnen, Kilometertafeln und Schiffe, die auf der Flussmitte fahren
 * (`scripts/blender/bonn_rhein.py` → `rhein.bin`). Name und Reederei der Schiffe sind erfunden.
 */
import type { Special } from '../world/specials';
import { at, type Solid, zug } from './aue.ts';
import type { Landmark } from './landmarks.ts';

/** Wasserspiegel des Rheins (m), y = 0 der Modelle. */
export const RHEIN_Y = -1.5;
/** Anfang am Ufer (x, z, Höhe über dem Wasser) und Mitte des Pontons, dieselben Zahlen wie `ANLEGER` im Skript. */
const ANLEGER = [
  [-8053.4, 1450.2, 4.6, -8045, 1428.1], [-7952.3, 1492.3, 4.2, -7941, 1462.4], [-8149.1, 1412.9, 5.7, -8141, 1392.9],
  [-9524.8, -572, 6.1, -9502.4, -575.7], [-9535.9, -641.1, 6.1, -9516.6, -643.9], [-9549.4, -722.3, 5.9, -9528.5, -726],
] as const;
const FREIBORD = 0.9;
/** Ponton mit Zugangsbrücke: begehbar, Geländer zu den Seiten, zum Schiff hin offen. */
function anleger(nr: number): Landmark {
  const [ax, az, h, px, pz] = ANLEGER[nr], L = Math.hypot(ax - px, az - pz), c = (ax - px) / L, d = (az - pz) / L, P = (a: number, b: number): [number, number] => [a * d + b * c, -a * c + b * d], solids: Solid[] = [];
  const zaun = (top: number, base: number, ...p: [number, number][]) => solids.push(...zug(top, 0.05, ...p.map(([a, b]) => P(a, b))).map((o) => ({ ...o, base })));
  for (const s of [-1, 1]) {
    zaun(FREIBORD + 1.1, -0.6, [s * 1.2, 3.1], [s * 10.9, 3.1], [s * 10.9, -3.1], [s * 9.4, -3.1]);
    const n = 6; for (let i = 0; i < n; i++) { const y = (t: number) => FREIBORD + 0.08 + (h - FREIBORD - 0.08) * t, z = (t: number) => 2.4 + (L - 2.4) * t; zaun(y((i + 1) / n) + 1.1, y(i / n) - 0.3, [s * 1.02, z(i / n)], [s * 1.02, z((i + 1) / n)]); }
  }
  const [x0, z0] = P(-10.9, 0), [x1, z1] = P(10.9, 0), [g0, k0] = P(0, 2.2), [g1, k1] = P(0, L + 1.2);
  return at(px, pz, RHEIN_Y, `Rhein-Anleger-${nr + 1}`, 420, { file: 'rhein', decks: [{ w: 6.3, pts: [x0, FREIBORD + 0.02, z0, x1, FREIBORD + 0.02, z1] }, { w: 1.95, pts: [g0, FREIBORD + 0.06, k0, g1, h + 0.02, k1] }], solids });
}
export const RHEINUFER: readonly Landmark[] = ANLEGER.map((_, i) => anleger(i));

/** Mitte des Flusses von Süden (oberhalb) nach Norden, aus den Wasserflächen der Kacheln gemessen: x, z, … */
const MITTE = [-3007, 8282, -3101, 8060, -3228, 7856, -3377, 7662, -3545, 7393, -3704, 7120, -3855, 6841, -4014, 6535, -4157, 6253, -4298, 5969, -4422, 5764, -4575, 5645, -4658, 5353, -4864, 5076, -4911, 4746, -5059, 4614, -5097, 4316, -5121, 4016, -5261, 3728, -5327, 3431, -5322, 3258, -5475, 2999, -5651, 2753, -5830, 2512, -6038, 2295, -6260, 2093, -6503, 1917, -6759, 1760, -7028, 1626, -7312, 1527, -7590, 1413, -7868, 1301, -8141, 1174, -8395, 1013, -8632, 828, -8841, 612, -9021, 372, -9153, 101, -9239, -187, -9310, -479, -9356, -775, -9393, -1076, -9485, -1362, -9568, -1652, -9635, -1944, -9717, -2234, -9855, -2501, -10027, -2748, -10254, -2947, -10511, -3102, -10770, -3255, -11004, -3443, -11173, -3581, -11343, -3735, -11527, -3869, -11832, -4138, -12088, -4291, -12338, -4455, -12576, -4624];
const SCHRITT = 20;
/** Geglättete Flussmitte, alle `SCHRITT` Meter ein Punkt. */
const LAUF: number[] = (() => {
  const dicht: number[] = [], n = MITTE.length / 2, p = (i: number, k: number) => MITTE[Math.max(0, Math.min(n - 1, i)) * 2 + k];
  for (let i = 0; i < n - 1; i++) for (let q = 0; q < 40; q++) { const t = q / 40; for (const k of [0, 1]) { const a = p(i - 1, k), b = p(i, k), c = p(i + 1, k), d = p(i + 2, k); dicht.push(b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))); } }
  for (let lauf = 0; lauf < 60; lauf++) for (let i = 2; i < dicht.length - 2; i++) dicht[i] = (dicht[i - 2] + 2 * dicht[i] + dicht[i + 2]) / 4; // Knicke der Messpunkte
  const out = [dicht[0], dicht[1]]; let rest = SCHRITT;
  for (let i = 2; i < dicht.length; i += 2) { let ax = dicht[i - 2], az = dicht[i - 1]; for (;;) { const dx = dicht[i] - ax, dz = dicht[i + 1] - az, l = Math.hypot(dx, dz); if (l < rest) { rest -= l; break; } ax += (dx * rest) / l; az += (dz * rest) / l; out.push(ax, az); rest = SCHRITT; } }
  return out;
})();
/** Länge der befahrenen Strecke (m). */
export const RHEIN_LANG = (LAUF.length / 2 - 1) * SCHRITT;
const punkt = (s: number): [number, number] => { const f = Math.max(0, Math.min(LAUF.length / 2 - 1.001, s / SCHRITT)), i = Math.floor(f), u = f - i; return [LAUF[i * 2] + (LAUF[i * 2 + 2] - LAUF[i * 2]) * u, LAUF[i * 2 + 1] + (LAUF[i * 2 + 3] - LAUF[i * 2 + 1]) * u]; };
/** Stelle `s` m flussab, `q` m rechts der Mitte (in Fließrichtung), dazu die Richtung flussab. */
export function rheinPunkt(s: number, q = 0): { x: number; z: number; dx: number; dz: number } {
  const [ax, az] = punkt(s - 45), [bx, bz] = punkt(s + 45), l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l, [x, z] = punkt(s); return { x: x - dz * q, z: z + dx * q, dx, dz };
}

/** Strömung (m/s) an einer Stelle im Rhein, am Ufer schwächer, dazu die Richtung zum nächsten Ufer; null abseits des Flusses. */
export function rheinStrom(x: number, z: number): { x: number; z: number; ufer: [number, number] } | null {
  let best = 0, bd = Infinity; for (let i = 0; i < LAUF.length; i += 2) { const d = Math.hypot(LAUF[i] - x, LAUF[i + 1] - z); if (d < bd) { bd = d; best = i / 2; } } if (bd > 320) return null;
  const p = rheinPunkt(best * SCHRITT), q = (x - p.x) * -p.dz + (z - p.z) * p.dx, v = STROEMUNG * Math.max(0.25, 1 - (Math.abs(q) / 220) ** 2), s = q < 0 ? -1 : 1; return { x: p.dx * v, z: p.dz * v, ufer: [-p.dz * s, p.dx * s] };
}
/** Strömung in der Flussmitte (m/s). */
const STROEMUNG = 1.1;

/** Halbe Breite und Länge je Schiff. */
const MASS: Record<string, readonly [number, number]> = { 'Rhein-Frachter': [5.9, 53], 'Rhein-Container': [5.9, 53], 'Rhein-Tanker': [5.9, 53], 'Rhein-Fahrgastschiff': [4.5, 25], 'Rhein-Fahrgastschiff-liegt': [4.5, 25] };
/** So weit (m) sind Schiffe zu sehen; Tonnen und Tafeln `KLEIN`. */
const WEIT = 900, KLEIN = 420;
/** Alle in einer Richtung fahren gleich schnell, so läuft keins auf: flussab zügig, gegen den Strom langsam und deshalb dichter. */
const AB = ['Rhein-Tanker', 'Rhein-Frachter', 'Rhein-Fahrgastschiff', 'Rhein-Container', 'Rhein-Frachter', 'Rhein-Container'], AUF = ['Rhein-Frachter', 'Rhein-Tanker', 'Rhein-Fahrgastschiff', 'Rhein-Container', 'Rhein-Frachter', 'Rhein-Fahrgastschiff', 'Rhein-Tanker', 'Rhein-Frachter', 'Rhein-Container', 'Rhein-Tanker'];
const TAL = 5.4, BERG = 2.9, SPUR = 40;
const teil = (model: string, x: number, z: number, ry: number, y = RHEIN_Y): Special => ({ model, x, y, z, ry, color: 0xffffff });

/** Rhein-Kilometer 651 liegt 300 m oberhalb der Südbrücke (dort 651,3). */
const KM = (() => { let best = 0, bd = 1e9; for (let s = 0; s < RHEIN_LANG; s += 10) { const p = rheinPunkt(s), d = Math.hypot(p.x + 7063.2, p.z - 1633.6); if (d < bd) { bd = d; best = s; } } return best - 300; })();

/** Kilometertafeln am Ufer: Kilometer, Abstand zur Mitte (rechts positiv), Bodenhöhe. */
const TAFELN = [[651, -196, 2.3], [651, 187, 3.4], [652, -193, 2.2], [652, 212, 1.9]] as const;

export class Rheinschiffe {
  /** Hochwasser: Die Schifffahrt ruht, Tonnen und Anleger sind überspült. */
  ruht = false;
  private fahren = [...AB.map((model, i) => ({ s: ((i + 0.35) / AB.length) * RHEIN_LANG, v: TAL, t: teil(model, 0, 0, 0) })), ...AUF.map((model, i) => ({ s: ((i + 0.1) / AUF.length) * RHEIN_LANG, v: -BERG, t: teil(model, 0, 0, 0) }))];
  private fest: Special[] = [];
  private nah: Special[] = [];
  constructor() {
    for (const f of this.fahren) f.t.frei = true;
    for (const nr of [0, 4]) { const [ax, az, , px, pz] = ANLEGER[nr], L = Math.hypot(ax - px, az - pz), ux = (px - ax) / L, uz = (pz - az) / L, p = rheinPunkt(this.stelle(px, pz)); this.fest.push(teil('Rhein-Fahrgastschiff-liegt', px + ux * 8.2, pz + uz * 8.2, Math.atan2(-uz * Math.sign(-uz * -p.dx + ux * -p.dz), ux * Math.sign(-uz * -p.dx + ux * -p.dz)))); } // Bug gegen den Strom
    for (const [km, q, y] of TAFELN) { const p = rheinPunkt(KM + (km - 651) * 1000, q), k = -Math.sign(q); this.fest.push(teil(`Rheinkilometer-${km}`, p.x, p.z, Math.atan2(-p.dz * k, p.dx * k), y)); } // Blick zum Fluss
    for (let s = 260, i = 0; s < RHEIN_LANG - 200; s += 430, i++) { const p = rheinPunkt(s, i % 2 ? -88 : 88); this.fest.push(teil(i % 2 ? 'Rhein-Tonne-gruen' : 'Rhein-Tonne-rot', p.x, p.z, 0)); } // rot = rechts der Fahrrinne, flussab gesehen
  }
  /** Kommt in den nächsten `dauer` Sekunden ein Schiff an der Stelle (x, z) vorbei? */
  kreuzt(x: number, z: number, dauer: number): boolean { if (this.ruht) return false; const s = this.stelle(x, z); return this.fahren.some((f) => { const t = (s - f.s) / f.v, l = 150 / Math.abs(f.v); return t > -l && t < dauer + l; }); }
  private stelle(x: number, z: number) { let best = 0, bd = 1e9; for (let s = 0; s < RHEIN_LANG; s += 20) { const [a, b] = punkt(s), d = Math.hypot(a - x, b - z); if (d < bd) { bd = d; best = s; } } return best; }
  /** Schiffe weiterfahren; gibt zurück, was im Umkreis zu sehen ist. */
  update(dt: number, px: number, pz: number): readonly Special[] {
    for (const f of this.fahren) { f.s = (f.s + f.v * dt + RHEIN_LANG) % RHEIN_LANG; const p = rheinPunkt(f.s, f.v > 0 ? SPUR : -SPUR), k = Math.sign(f.v); f.t.x = p.x; f.t.z = p.z; f.t.ry = Math.atan2(p.dx * k, p.dz * k); }
    return this.nah = (this.ruht ? this.fest.filter((t) => t.model.startsWith('Rheinkilometer')) : [...this.fahren.map((f) => f.t), ...this.fest]).filter((t) => Math.hypot(t.x - px, t.z - pz) < (MASS[t.model] ? WEIT : KLEIN));
  }
  /** Schiebt einen Kreis aus den Rümpfen in der Nähe. */
  push(x: number, z: number, r: number, y = 0): { x: number; z: number } | null {
    if (y > 9) return null;
    for (const t of this.nah) {
      const m = MASS[t.model]; if (!m || Math.abs(t.x - x) > 60 + r || Math.abs(t.z - z) > 60 + r) continue; const c = Math.cos(t.ry), s = Math.sin(t.ry), dx = x - t.x, dz = z - t.z, a = dx * c - dz * s, b = dx * s + dz * c, u = m[0] + r - Math.abs(a), v = m[1] + r - Math.abs(b);
      if (u > 0 && v > 0) return u < v ? { x: Math.sign(a || 1) * u * c, z: -Math.sign(a || 1) * u * s } : { x: Math.sign(b || 1) * v * s, z: Math.sign(b || 1) * v * c };
    }
    return null;
  }
}
