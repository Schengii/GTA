/**
 * Lagebild aus dem Funk in Bonn, rein und testbar: gemeldete Stellen (Brand, Unfall, Sperre, Stau …) und eingesetzte Wagen mit Status. Es füllt sich nur
 * mit dem, was gesprochen wurde; Minikarte, große Karte und Handy zeigen es an.
 */
import type { MapDot } from '../ui/minimap';
import { KANAL, type Kanal } from './funk';
import type { Status } from './funksprache';

export type Stellenart = 'brand' | 'unfall' | 'verletzt' | 'sperre' | 'stau' | 'kontrolle' | 'reinigung' | 'gesucht' | 'notruf' | 'tatort' | 'landeplatz' | 'gross';
/** Name, Buchstabe auf der Karte und Kanal je Art. */
export const STELLEN: Record<Stellenart, { name: string; glyph: string; kanal: Kanal }> = {
  brand: { name: 'Fahrzeugbrand', glyph: 'F', kanal: 'feuerwehr' }, unfall: { name: 'Bergung', glyph: 'A', kanal: 'abschlepp' }, verletzt: { name: 'Rettungseinsatz', glyph: 'R', kanal: 'rettung' },
  sperre: { name: 'Straßensperre', glyph: 'X', kanal: 'polizei' }, stau: { name: 'Stau', glyph: 'S', kanal: 'gemeinsam' }, kontrolle: { name: 'Verkehrskontrolle', glyph: 'K', kanal: 'polizei' },
  reinigung: { name: 'Straße wird gereinigt', glyph: 'B', kanal: 'stadt' }, gesucht: { name: 'Hier vermutet dich die Polizei', glyph: '?', kanal: 'zugriff' }, notruf: { name: 'Dein Notruf', glyph: 'N', kanal: 'gemeinsam' }, tatort: { name: 'Tatort', glyph: 'T', kanal: 'polizei' },
  landeplatz: { name: 'Landeplatz Rettungshubschrauber', glyph: 'H', kanal: 'rettung' }, gross: { name: 'Großschadenslage', glyph: '!', kanal: 'gemeinsam' },
};
export interface Stelle { art: Stellenart; x: number; z: number; ort: string; seit: number }
export interface Einheit { name: string; status: Status; x: number; z: number; kanal: Kanal; tut: string }

export class Lagebild {
  readonly stellen = new Map<object, Stelle>(); einheiten: Einheit[] = [];
  melde(k: object, art: Stellenart, x: number, z: number, ort: string, zeit: number) { const s = this.stellen.get(k); if (s) Object.assign(s, { art, x, z, ort }); else this.stellen.set(k, { art, x, z, ort, seit: zeit }); }
  /** Entfernt alles, was es nicht mehr gibt. */
  raeume(da: (k: object, s: Stelle) => boolean) { for (const [k, s] of this.stellen) if (!da(k, s)) this.stellen.delete(k); }
  leeren() { this.stellen.clear(); this.einheiten = []; }
  /** Punkte für beide Karten. */
  punkte(): MapDot[] { return [...this.stellen.values()].map((s) => { const a = STELLEN[s.art]; return { x: s.x, z: s.z, color: KANAL[a.kanal].farbe, r: 6, glyph: a.glyph, label: a.name }; }); }
}
