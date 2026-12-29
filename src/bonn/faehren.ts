/**
 * Fähren über Rhein und Sieg (`scripts/blender/bonn_faehren.py` → `faehren.bin`): Lage der Anleger aus OpenStreetMap und dem amtlichen Luftbild. Die Fähren pendeln
 * im Wechsel zwischen Liegen und Überfahrt und legen erst ab, wenn kein Schiff kommt. Schiffsnamen erfunden.
 */
import type { Special } from '../world/specials';
import { at, type Solid, zug } from './aue.ts';
import type { Landmark } from './landmarks.ts';
import { RHEIN_Y, type Rheinschiffe } from './rhein.ts';

/** Pontons der breiten Fähre: Mitte (x, z), Ende der Brücke am Ufer, Höhe dort über dem Wasser; dieselben Zahlen wie `PONTON` im Skript. */
const PONTON = [[-3751.3, 6703.8, -3735.6, 6696.6, 3.1], [-3992.9, 6909, -4015, 6918, 3.5]] as const;
/** Stege der Siegfähre: Ende am Ufer, Kopf des Stegs, Höhe am Ufer; wie `STEG` im Skript. */
const STEG = [[-9492.5, -3730.6, -9486, -3729.6, 1.6], [-9437, -3724, -9448.5, -3723.6, 1.4]] as const;
/** Höhe des Wagendecks über dem Wasser. */
const D = 1.15;
function bruecke(model: string, px: number, pz: number, ax: number, az: number, h: number, breit: number, y0: number, z0: number, rund: number): Landmark {
  const L = Math.hypot(ax - px, az - pz), c = (ax - px) / L, d = (az - pz) / L, P = (a: number, b: number): [number, number] => [a * d + b * c, -a * c + b * d], solids: Solid[] = [];
  const zaun = (top: number, base: number, ...p: [number, number][]) => solids.push(...zug(top, 0.05, ...p.map(([a, b]) => P(a, b))).map((o) => ({ ...o, base }))), y = (z: number) => y0 + (h - y0) * Math.max(0, (z - 1) / (L - 1)), n = 5;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = 1 + ((L - 1) * i) / n, b = 1 + ((L - 1) * (i + 1)) / n; zaun(y(b) + 1.1, y(a) - 0.3, [s * breit, a], [s * breit, b]); }
  const pts = (...q: [number, number, number][]) => q.flatMap(([a, u, b]) => { const [x, z] = P(a, b); return [x, u, z]; }), decks = [{ w: breit * 2, pts: pts([0, y(1), z0], [0, y(1), 1], [0, h, L + 1]) }];
  if (rund) for (const s of [-1, 1]) { decks.push({ w: 5, pts: pts([s * 4.8, D - 0.08, -5.8], [s * 4.8, D - 0.08, 5.5]) }); zaun(D + 1.1, -0.6, ...[0.95, 0.6, 0.2, -0.2, -0.6].map((q): [number, number] => [s * rund * Math.cos(q), rund * Math.sin(q)])); }
  return at(px, pz, RHEIN_Y, model, 600, { file: 'faehren', decks, solids });
}
export const FAEHRANLEGER: readonly Landmark[] = [...PONTON.map(([px, pz, ax, az, h], i) => bruecke(`Faehranleger-${i + 1}`, px, pz, ax, az, h, 2.4, D + 0.05, -5.6, 8.35)), ...STEG.map(([ax, az, px, pz, h], i) => bruecke(`Siegsteg-${i + 1}`, px, pz, ax, az, h, 0.75, 0.5, -1.1, 0))];

/** Liegeplatz: Mitte der Fähre und Drehung (vorn = +z des Modells). */
interface Platz { x: number; z: number; ry: number }
/** Liegeplatz der breiten Fähre am Ponton: Sie legt mit der Klappe ihrer Längsseite an (`seite` 1 = rechte Seite am rechten Ufer). */
function laengs(i: number, seite: 1 | -1): Platz {
  const [px, pz, ax, az] = PONTON[i], L = Math.hypot(ax - px, az - pz), ux = (ax - px) / L, uz = (az - pz) / L, ry = Math.atan2(-uz * seite, ux * seite), s = Math.sin(ry), c = Math.cos(ry); return { x: px - ux * 15.9 - s * 13, z: pz - uz * 15.9 - c * 13, ry };
}
interface Linie { model: string; a: Platz; b: Platz; /** Tempo (m/s) und Liegezeit (s). */ v: number; pause: number; mass: readonly [number, number]; /** Quert die Fahrrinne des Rheins. */ rhein: boolean; dreht: boolean }
export const FAEHREN: readonly Linie[] = [
  { model: 'Faehre-breit', a: laengs(0, 1), b: laengs(1, -1), v: 2.6, pause: 45, mass: [8.6, 21.7], rhein: true, dreht: false }, // Königswinter – Mehlem
  { model: 'Faehre-lang', a: { x: -5166.9, z: 4539.7, ry: 2.99 }, b: { x: -4888, z: 4370, ry: 1.62 }, v: 2.8, pause: 50, mass: [4.9, 22], rhein: true, dreht: true }, // Bad Godesberg – Niederdollendorf
  { model: 'Faehre-blau', a: { x: -12210.2, z: -4174.4, ry: 3.25 }, b: { x: -12104, z: -4506, ry: 3.34 }, v: 2.8, pause: 50, mass: [4.9, 22], rhein: true, dreht: true }, // Graurheindorf – Mondorf
  { model: 'Faehre-Kahn', a: { x: -9483.7, z: -3729.3, ry: 0.05 }, b: { x: -9450.9, z: -3723.6, ry: 0.05 }, v: 0.7, pause: 30, mass: [1.2, 4.4], rhein: false, dreht: false }, // Siegfähre
];
const WEIT = 900;
export class Faehren {
  /** Hochwasser: Fährbetrieb eingestellt. */
  ruht = false;
  private stand = FAEHREN.map((l, i) => ({ l, /** 0 = Platz a, 1 = Platz b. */ t: 0, nach: 1 as 1 | 0, rest: 8 + i * 14, s: [`${l.model}-liegt`, l.model, `${l.model}-zurueck`].map((model): Special => ({ model, x: l.a.x, y: RHEIN_Y, z: l.a.z, ry: l.a.ry, color: 0xffffff, frei: true })), /** Welche Fassung gerade gilt. */ w: 0 }));
  private nah: Special[] = [];
  private schiffe: Pick<Rheinschiffe, 'kreuzt'>;
  constructor(schiffe: Pick<Rheinschiffe, 'kreuzt'>) { this.schiffe = schiffe; } // ohne Kurzform: der Kachelbau lädt diese Datei in Node

  /** Fähren weiterfahren; gibt zurück, was im Umkreis zu sehen ist. */
  update(dt: number, px: number, pz: number): readonly Special[] {
    if (this.ruht) return (this.nah = []);
    for (const f of this.stand) {
      const { l } = f, T = Math.hypot(l.a.x - l.b.x, l.a.z - l.b.z) / l.v;
      if (f.rest > 0) { if ((f.rest -= dt) <= 0 && l.rhein && this.schiffe.kreuzt((l.a.x + l.b.x) / 2, (l.a.z + l.b.z) / 2, T)) f.rest = 4; } else { f.t = Math.max(0, Math.min(1, f.t + ((f.nach ? 1 : -1) * dt) / T)); if (f.t === f.nach) { f.rest = l.pause; f.nach = f.nach ? 0 : 1; } }
      const u = f.t - Math.sin(f.t * 2 * Math.PI) / (2 * Math.PI) * 0.8, k = f.t * f.t * (3 - 2 * f.t), x = l.a.x + (l.b.x - l.a.x) * u, z = l.a.z + (l.b.z - l.a.z) * u, ry = l.a.ry + (l.b.ry - l.a.ry) * k; for (const s of f.s) { s.x = x; s.z = z; s.ry = ry; } // sanft an- und ablegen
      f.w = l.model === 'Faehre-Kahn' ? 1 : f.rest > 0 ? 0 : l.dreht && !f.nach ? 2 : 1;
    }
    return (this.nah = this.stand.map((f) => f.s[f.w]).filter((s) => Math.hypot(s.x - px, s.z - pz) < WEIT));
  }
  /** Schiebt einen Kreis aus den Rümpfen. */
  push(x: number, z: number, r: number, y = 0): { x: number; z: number } | null {
    if (y > 6) return null; for (const { s: fassung, w, l } of this.stand) { const t = fassung[w]; if (!this.nah.includes(t) || Math.hypot(t.x - x, t.z - z) > 40) continue; const c = Math.cos(t.ry), s = Math.sin(t.ry), dx = x - t.x, dz = z - t.z, a = dx * c - dz * s, b = dx * s + dz * c, u = l.mass[0] + r - Math.abs(a), v = l.mass[1] + r - Math.abs(b); if (u > 0 && v > 0) return u < v ? { x: Math.sign(a || 1) * u * c, z: -Math.sign(a || 1) * u * s } : { x: Math.sign(b || 1) * v * s, z: Math.sign(b || 1) * v * c }; } return null;
  }
}
