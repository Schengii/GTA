/**
 * Genaue Angaben für den Funk in Bonn, rein und testbar: Ort mit nächster Querstraße, Beschreibung eines Wagens, Entfernung und Anfahrtszeit.
 * Status 1 bis 8 wie im Funkmeldesystem der Einsatzkräfte (bundesweit gleich).
 */
import type { Vehicle } from '../vehicles/vehicle';
import { plateText } from '../vehicles/kennzeichen';
import { richtung } from './funk';
import type { BonnTown } from './town';

type Karte = Pick<BonnTown, 'streetAt' | 'quarterAt' | 'drive' | 'data'>;
/** Weiteste Querstraße (m), die noch als Ortsangabe taugt. */
const QUER = 140;
/** Nächste Kreuzung der Straße `name` mit einer anders benannten Straße. */
export function querstrasse(t: Karte, name: string, x: number, z: number): { name: string; d: number } | null {
  const g = t.drive; let best: { name: string; d: number } | null = null;
  for (const e of g.near(x, z, QUER)) { if (t.data.ways[g.edges[e].way].name !== name) continue;
    for (const n of [g.edges[e].a, g.edges[e].b]) { const k = g.nodes[n], d = Math.hypot(k.x - x, k.z - z); if (d > QUER || (best && d >= best.d)) continue;
      for (const f of k.e) { const q = t.data.ways[g.edges[f].way].name; if (q && q !== name) { best = { name: q, d }; break; } } } }
  return best;
}
/** „Weberstraße, Höhe Kaiserstraße“, „Ecke“ direkt an der Kreuzung; ohne Querstraße der Ortsteil dazu. */
export function ortsangabe(t: Karte | null, x: number, z: number): string {
  if (!t) return 'Stadtgebiet'; const s = t.streetAt(x, z), o = t.quarterAt(x, z); if (!s) return o || 'Stadtgebiet';
  const q = querstrasse(t, s, x, z); return q ? `${s}, ${q.d < 18 ? 'Ecke' : 'Höhe'} ${q.name}` : o && o !== s ? `${s} in ${o}` : s;
}
/** Nur Straße oder Ortsteil, für kurze Meldungen. */
export const kurzort = (t: Karte | null, x: number, z: number) => t?.streetAt(x, z) || t?.quarterAt(x, z) || 'Stadtgebiet';

/** Farbe eines Wagens in Worten. */
export function farbname(c: number): string {
  const r = (c >> 16 & 255) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
  if (d < 0.12 || d / (hi || 1) < 0.17) return hi < 0.2 ? 'schwarz' : hi < 0.55 ? 'grau' : hi < 0.86 ? 'silbern' : 'weiß';
  const h = ((hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) * 60;
  if (h < 14 || h >= 340) return 'rot'; if (h < 45) return hi < 0.62 ? 'braun' : hi > 0.85 && d / hi < 0.4 ? 'beige' : 'orange'; if (h < 68) return d / hi < 0.4 ? 'beige' : 'gelb'; if (h < 165) return 'grün'; if (h < 195) return 'türkis'; if (h < 260) return 'blau'; return h < 300 ? 'violett' : 'rosa';
}
/** „Kombi, Farbe silbern, Kennzeichen BN-K 123“. */
export function wagenText(v: Pick<Vehicle, 'spec' | 'tag'>, farbe: number, kennzeichen: boolean): string {
  return `${v.spec.name}, Farbe ${farbname(farbe)}${kennzeichen && v.spec.kind !== 'boat' ? `, Kennzeichen ${plateText(v.tag, v.spec.style).trim()}` : ''}`;
}
/** Kennzeichen ohne Füllzeichen. */
export const kennzeichen = (v: Pick<Vehicle, 'spec' | 'tag'>) => plateText(v.tag, v.spec.style).trim();
/** Buchstabiertafel, wie sie im Funk noch üblich ist; „zwo“, damit es nicht wie „drei“ klingt. */
const TAFEL: Record<string, string> = { A: 'Anton', B: 'Berta', C: 'Cäsar', D: 'Dora', E: 'Emil', F: 'Friedrich', G: 'Gustav', H: 'Heinrich', I: 'Ida', J: 'Julius', K: 'Kaufmann', L: 'Ludwig', M: 'Martha', N: 'Nordpol', O: 'Otto', P: 'Paula', Q: 'Quelle', R: 'Richard', S: 'Samuel', T: 'Theodor', U: 'Ulrich', V: 'Viktor', W: 'Wilhelm', X: 'Xanthippe', Y: 'Ypsilon', Z: 'Zacharias' };
const ZIFFER = ['null', 'eins', 'zwo', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
/** „BN-K 123“ → „Berta Nordpol, Kaufmann, eins zwo drei“. */
export const buchstabiert = (k: string) => k.split(/[-\s]+/).filter(Boolean).map((t) => [...t].map((c) => TAFEL[c] ?? ZIFFER[+c] ?? c).join(' ')).join(', ');
/** Entfernung in Worten, auf 10, 50 oder 100 m gerundet. */
export function meter(d: number): string { const r = d < 100 ? 10 : d < 400 ? 50 : 100, m = Math.max(10, Math.round(d / r) * r); return m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} Kilometer` : `${m} Meter`; }
/** Tempo (m/s), mit dem eine Einsatzfahrt im Schnitt vorankommt, und Umweg gegenüber der Luftlinie. */
const FAHRT = 11, UMWEG = 1.35;
export const anfahrtszeit = (d: number) => (d * UMWEG) / FAHRT;
/** „kommen von Norden, noch 250 Meter“. */
export function anfahrt(vx: number, vz: number, x: number, z: number, ueber = ''): string {
  const d = Math.hypot(vx - x, vz - z); if (d < 35) return 'sind gleich da'; const s = anfahrtszeit(d), t = s < 50 ? `noch ${meter(d * UMWEG)}` : `etwa ${s < 90 ? 'eine Minute' : `${Math.round(s / 60)} Minuten`}`;
  return `kommen von ${richtung(vx - x, vz - z)}${ueber && ` über ${ueber}`}, ${t}`;
}
/** Anzahl in Worten mit Beugung: eine Person, zwei Personen. */
export const zahl = (n: number, eins: string, viele: string) => (n === 1 ? `eine ${eins}` : `${['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][n] ?? n} ${viele}`);

export type Status = 1 | 2 | 3 | 4 | 7 | 8;
export const STATUS: Record<Status, string> = { 1: 'frei über Funk', 2: 'frei auf Wache', 3: 'auf Anfahrt', 4: 'am Einsatzort', 7: 'Patient an Bord', 8: 'am Zielort' };
