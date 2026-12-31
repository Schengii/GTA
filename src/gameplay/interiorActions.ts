import { CLERK_Z, DOOR_Z } from '../world/interiorLayout';
import { PRIVATE_KINDS, SERVICE_KINDS, SHOPS, type ShopKind } from './shops';
import { interiorHint } from '../ui/shopMenu';
import { ROOM } from '../world/interiorLayout';
import { LIFTS, groundOf, nearLift, otherFloors, type Floor } from './floors';

/**
 * Was im Innenraum gerade passiert (rein, ohne DOM): aus der Lage des Spielers, der gezogenen Waffe, einem
 * laufenden Überfall und den gedrückten Tasten entsteht ein Hinweis und höchstens eine Aktion, die `main.ts`
 * ausführt. Reihenfolge wie im Spiel: Waffe in der Wache vor allem anderen, dann Überfall, dann E (Verkäufer, Tür).
 */
export interface InteriorView {
  kind: ShopKind;
  /** Lage des Spielers entlang der Raumachse (z relativ zur Raummitte; Verkäufer bei CLERK_Z, Tür bei DOOR_Z). */
  lz: number;
  /** Lage quer dazu (x relativ zur Raummitte), für den Aufzug an der rechten Wand. */
  lx?: number;
  /** Dienstausweis für gesicherte Aufzüge. */
  pass?: boolean;
  gunDown: boolean;
  /** Alarm in der Wache schon ausgelöst. */
  policeAlarmed: boolean;
  /** Kasse kürzlich ausgeraubt (Sperrfrist läuft). */
  emptyTill: boolean;
  holdup: { active: boolean; phase: string; progress: number };
  /** Bankalarm verriegelt die Türen. */
  locked: boolean;
  pressedH: boolean;
  pressedE: boolean;
}

export type InteriorAction =
  | { type: 'policeAlarm' }
  | { type: 'holdup'; bank: boolean }
  | { type: 'menu' }
  | { type: 'refuse' }
  | { type: 'doorLocked' }
  | { type: 'lift'; floors: Floor[] }
  | { type: 'noPass' }
  | { type: 'stairs'; kind: ShopKind }
  | { type: 'leave' };

export interface InteriorStep { hint: string; action: InteriorAction | null }

/** Tresen-Nähe: in Räumen mit Verkäufer; ohne Verkäufer hinten im Raum, wenn es dort etwas zu tun gibt (Büro: Taxi-Zentrale; Studio, Bibliothek, Kirche). */
export const nearClerkAt = (kind: ShopKind, lz: number) => lz < CLERK_Z + 3.2 && (kind === 'office' || !PRIVATE_KINDS.includes(kind) || SHOPS[kind].items.length > 0);
export const nearDoorAt = (lz: number) => lz > DOOR_Z - 1.4;

export function interiorStep(v: InteriorView): InteriorStep {
  const nearClerk = nearClerkAt(v.kind, v.lz), nearDoor = nearDoorAt(v.lz);
  if (v.kind === 'police' && v.gunDown && !v.policeAlarmed) return { hint: '', action: { type: 'policeAlarm' } };
  // Drohen lässt sich überall, wo eine Kasse steht: nicht zu Hause, in Einrichtungen nur in der Bank
  const armedAim = v.gunDown && v.kind !== 'home' && (!SERVICE_KINDS.includes(v.kind) || v.kind === 'bank');
  const hint = interiorHint({ kind: v.kind, nearClerk, nearDoor, armedAim, emptyTill: v.emptyTill });
  if (v.holdup.active) { // Überfall läuft: Fortschritt anzeigen, Menü gesperrt
    return { hint: v.holdup.phase === 'threat' ? 'Verkäufer: Hände hoch …' : `Kasse wird geleert … ${Math.round(v.holdup.progress * 100)} %  (nicht wegbewegen)`, action: null };
  }
  if (nearLift(v.kind, v.lx ?? 0, v.lz, ROOM.hx)) {
    const open = !LIFTS[v.kind]!.pass || !!v.pass;
    return { hint: open ? 'E: Aufzug' : 'Aufzug nur mit Dienstausweis', action: v.pressedE ? (open ? { type: 'lift', floors: otherFloors(v.kind) } : { type: 'noPass' }) : null };
  }
  if (nearClerk && armedAim && !v.emptyTill && v.pressedH && v.holdup.phase === 'idle') return { hint, action: { type: 'holdup', bank: v.kind === 'bank' } };
  if (v.pressedE) {
    if (nearClerk) return { hint, action: v.emptyTill && v.kind !== 'home' ? { type: 'refuse' } : { type: 'menu' } };
    const ground = groundOf(v.kind);
    if (nearDoor) return { hint, action: v.locked ? { type: 'doorLocked' } : ground ? { type: 'stairs', kind: ground } : { type: 'leave' } };
  }
  return { hint, action: null };
}
