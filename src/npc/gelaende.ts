/** Haken fürs Gelände: Polizei und Gegner klettern und gehen in Deckung, sobald `gameplay/npcTaktik.ts` nachgeladen ist (gehört nicht zum Start). */
import type { Human } from './human';

export interface Taktik {
  /** Klettert gerade: Höhe der Füße, sonst null */ y: number | null;
  /** Hockt hinter niedriger Deckung */ hockt: boolean;
}
export interface Kaempfer { x: number; z: number; taktik?: Taktik }
export interface Deckungsplatz { x: number; z: number; /** angekommen */ da: boolean; /** taucht auf und schießt */ auf: boolean }
export interface Gelaende {
  /** Zum Ziel (zx, zz) klettern: `klettert` (Ort und Haltung sind gesetzt), `gerade` (auf die überwindbare Mauer zu) oder null (normal gehen). */
  klettern(k: Kaempfer, h: Human, y: number, zx: number, zz: number, dt: number): 'klettert' | 'gerade' | null;
  /** Deckung vor dem Spieler (px, pz); mit `an` = false steht er auf und gibt den Platz frei. */
  deckung(k: Kaempfer, h: Human, y: number, px: number, pz: number, dt: number, an: boolean): Deckungsplatz | null;
}
export const gelaende: { an: Gelaende | null } = { an: null };
/** Trefferhöhe in der Hocke; Mündung beim Auftauchen (über das Autodach). */
export const HOCKE = 1.05, MUENDUNG = 1.62;
