/** Übersetzt den Spielstand in die Lage, aus der die Redaktion des Radios ihre Meldungen macht (rein, mit `sendung.ts` nachgeladen). */
import { tangent } from '../bonn/crossings';
import { richtung } from '../bonn/funk';
import { kurzort, ortsangabe, wagenText } from '../bonn/funksprache';
import type { Stelle, Stellenart } from '../bonn/lagebild';
import { Way, WayFlag } from '../bonn/mapFormat';
import { bonnTown, inBonn } from '../bonn/region';
import type { BonnTown } from '../bonn/town';
import type { Stau } from '../bonn/stau';
import type { Vehicle } from '../vehicles/vehicle';
import type { RadioLage, Stoerung, Vorfall } from './redaktion';

export interface RadioQuelle {
  stunde: number; regen: number; nebel: number; sand: number; jahr: number; flut: boolean; sterne: number; sicht: boolean; ende: RadioLage['ende']; x: number; z: number; /** Ortsname außerhalb von Bonn */ ort: string; v: Vehicle | null;
  staus: readonly Stau[]; stellen: ReadonlyMap<object, Stelle> | null; blitzer: readonly { name: string }[];
}
const ART: Partial<Record<Stellenart, Stoerung>> = { brand: 'brand', verletzt: 'unfall', unfall: 'unfall', sperre: 'sperre', reinigung: 'reinigung' };

/** Name der Autobahn oder Schnellstraße, auf der der Wagen gegen die Fahrtrichtung unterwegs ist. */
export function falschfahrt(t: Pick<BonnTown, 'drive' | 'data'>, x: number, z: number, vx: number, vz: number): string | null {
  const v = Math.hypot(vx, vz); if (v < 6) return null; let best: { d: number; c: number; name: string } | null = null;
  for (const e of t.drive.near(x, z, 14)) {
    const q = t.drive.edges[e], w = t.data.ways[q.way]; if (w.cls > Way.schnell || !(w.flags & WayFlag.einbahn)) continue; const p = t.drive.project(e, x, z); if (p.d > w.w / 20 + 1 || (best && p.d >= best.d)) continue;
    const a = tangent(q.pts, p.s); best = { d: p.d, c: ((a.x * vx + a.z * vz) / v) * (q.go === Infinity ? -1 : 1), name: w.name };
  }
  return best && best.c < -0.8 ? best.name || 'Autobahn' : null;
}

export function radioLage(q: RadioQuelle): RadioLage {
  const { x, z, v } = q, bonn = inBonn(x, z), karte = bonn ? bonnTown.map : null, vorfaelle: Vorfall[] = [], schon = new Set<string>();
  const rein = (k: object, art: Stoerung, px: number, pz: number, mehr: Partial<Vorfall> = {}) => { const name = mehr.name || kurzort(karte, px, pz); if (schon.has(`${art}|${name}`)) return; schon.add(`${art}|${name}`); const o = ortsangabe(karte, px, pz), teil = karte?.quarterAt(px, pz);
    vorfaelle.push({ k, art, ort: o.startsWith(name) ? o : teil ? `${name}, bei ${teil}` : name, d: Math.hypot(px - x, pz - z), ...mehr, name }); };
  if (karte) { for (const s of q.staus) rein(s, 'stau', s.x, s.z, { name: s.name, laenge: s.laenge }); for (const [k, s] of q.stellen ?? []) { const art = ART[s.art]; if (art && !(art === 'sperre' && q.sterne)) rein(k, art, s.x, s.z); } }
  return {
    stunde: q.stunde, bonn, regen: q.regen, nebel: q.nebel, sand: q.sand, jahr: q.jahr, flut: bonn && q.flut, sterne: q.sterne, sicht: q.sicht, ende: q.ende, ort: karte ? ortsangabe(karte, x, z) : q.ort,
    richtung: v ? richtung(Math.sin(v.heading), Math.cos(v.heading)) : '', wagen: v ? wagenText(v, v.paint, false) : null, vorfaelle, blitzer: bonn ? q.blitzer.map((b) => b.name) : [], falsch: karte && v && !v.spec.kind?.match(/boat|heli|plane/) ? falschfahrt(karte, x, z, v.vx, v.vz) : null,
  };
}
