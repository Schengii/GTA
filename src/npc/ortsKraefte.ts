import type * as THREE from 'three';
import type { VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import type { Human, HumanOpts } from './human';
import type { Officer, PoliceManager } from './police';

/** Spezialeinheit, zu der ein Beamter oder Wagen gehört. */
export type KraftArt = 'sek' | 'gsg9';
interface Ort { x: number; z: number }
/** Was ein Beamter gerade tun soll: Ziel, Abstand davor, Tempo; `zielt` = Waffe im Anschlag, auch in Bewegung. */
export interface Auftrag extends Ort { halt: number; tempo: number; zielt: boolean }
/** Straßensperre auf einer beliebig verlaufenden Straße: Mitte, Fahrtrichtung des Spielers und Breite der Fahrbahn. */
export interface SperrOrt extends Ort { dx: number; dz: number; breite: number }
export interface Sperre { decor: THREE.Group; wagen: (Ort & { heading: number })[]; posten: Ort[]; hindernisse: (Ort & { r: number })[] }
/** Ermittler, die nach einer schweren Tat kommen. */
export interface Kripo { spec: VehicleSpec; ermittler: (seed: number) => HumanOpts; spuren: (seed: number) => HumanOpts; ausruesten: (h: Human, spuren: boolean) => void; banner: string }

/**
 * Eigene Kräfte einer Stadt anstelle von FBI und Militär. Startcode ist nur diese Schnittstelle; für Bonn trägt sich `bonn/behoerden.ts` ein,
 * sobald es geladen ist (SEK, GSG 9, BKA, LKA, Sperren, Suche und Funk).
 */
/** Schritte an der Einsatzstelle, die erst nach einer Absprache über Funk beginnen: Sanitäter ans Wrack, Abschleppwagen rufen, Absperrung abbauen, Rettungshubschrauber landen. */
export type Schritt = 'rettung' | 'abschleppen' | 'abbau' | 'landung';
export interface OrtsKraefte {
  gilt(x: number, z: number): boolean;
  /** Nächster Wagen bei dieser Fahndungsstufe; null = Streife. */
  wagen(stars: number, da: readonly VehicleSpec[]): VehicleSpec | null;
  figur(art: KraftArt, seed: number): Human;
  /** Einmal je Bild vor den Beamten: Trupps führen, Hubschrauber, gemeldete Lage. */
  lage(p: PoliceManager, dt: number, stars: number, tx: number, tz: number, speed: number, world: ChunkManager | null): void;
  /** Auftrag des Beamten; null = er handelt wie jede Streife. */
  auftrag(o: Officer): Auftrag | null;
  schiesst(o: Officer): boolean;
  /** Der Gesuchte sitzt in einem umstellten Haus: Niemand kommt an ihn heran. */
  umstellt?(): boolean;
  /** Haltung nach `animate`. */
  haltung(o: Officer, dt: number): void;
  /** Zuletzt über Funk gemeldeter Ort: Dorthin fahren Wagen ohne eigene Sicht. */
  funkOrt: Ort | null;
  suchpunkt(nr: number, von: number, cx: number, cz: number): Ort | null;
  sperrOrt(px: number, pz: number, vx: number, vz: number, voraus: number): SperrOrt | null;
  sperre(s: SperrOrt): Sperre | null;
  kripo(getoetet: boolean): Kripo;
  /** So viele Meter vor der Einsatzstelle wartet der Rettungsdienst, bis die Polizei sie freigibt (0 = frei). */
  /** Darf dieser Schritt beginnen? Kommt keine Absprache zustande, gibt eine Frist ihn frei. */
  freigabe(einsatz: object, schritt: Schritt): boolean;
  /** Wagen, der dem Flüchtigen den Weg abschneiden soll: sein Ziel; null = er fährt wie die anderen. */
  abfangOrt(wagen: object): Ort | null;
  /** Hat die Leitstelle diesen feststeckenden Wagen über Funk abgelöst? Gilt einmal: Ein anderer übernimmt von einer günstigeren Stelle. */
  umleiten?(wagen: object): boolean;
  bereitstellung(einsatz: object, x: number, z: number): number;
}
export const kraefte: { bonn: OrtsKraefte | null } = { bonn: null };
export const kraefteHier = (x: number, z: number): OrtsKraefte | null => (kraefte.bonn?.gilt(x, z) ? kraefte.bonn : null);
