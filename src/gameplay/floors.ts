/**
 * Stockwerke begehbarer Gebäude (rein, nachgeladen mit den Innenräumen): Jedes Stockwerk ist ein eigener Innenraum (`ShopKind`),
 * ein Aufzug an der rechten Wand verbindet sie, die Tür der oberen und unteren Räume führt über das Treppenhaus ins Erdgeschoss.
 */
import type { ShopKind } from './shops';

export interface Floor { kind: ShopKind; label: string; desc: string }
export interface Lift {
  /** Stockwerke, das Erdgeschoss zuerst. */
  floors: readonly Floor[];
  /** Fährt nur mit Dienstausweis (FBI, siehe `Quests.pass`). */
  pass: boolean;
}

const FBI: Lift = {
  pass: true,
  floors: [
    { kind: 'fbi', label: 'Erdgeschoss', desc: 'Empfang und Ausgang' },
    { kind: 'fbi2', label: '3. Stock', desc: 'Ermittlungsabteilung und Einsatzbesprechung' },
    { kind: 'fbi3', label: 'Untergeschoss', desc: 'Asservatenkammer' },
  ],
};
export const LIFTS: Partial<Record<ShopKind, Lift>> = { fbi: FBI, fbi2: FBI, fbi3: FBI };

/** Aufzugtür (lokal): Mitte der rechten Wand; so nah (m) muss man davor stehen. */
export const LIFT_Z = 1.0, LIFT_REACH = 1.7;
export const nearLift = (kind: ShopKind, lx: number, lz: number, hx: number) => !!LIFTS[kind] && Math.hypot(lx - (hx - 0.6), lz - LIFT_Z) < LIFT_REACH;
/** Erdgeschoss eines anderen Stockwerks; null, wenn der Raum selbst den Ausgang hat. */
export const groundOf = (kind: ShopKind): ShopKind | null => { const g = LIFTS[kind]?.floors[0].kind; return g && g !== kind ? g : null; };
/** Die übrigen Stockwerke (Auswahl im Aufzug). */
export const otherFloors = (kind: ShopKind): Floor[] => (LIFTS[kind]?.floors ?? []).filter((f) => f.kind !== kind);
