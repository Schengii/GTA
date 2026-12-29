import type { ShopKind } from './shops';

/**
 * Wer bei Fahndung durch welche Tür kommt (rein).
 * - `guarded`: Polizeiwache ab 4 Sternen, die Wachen sperren die Tür.
 * - `locked`: Läden und Wohnungen schließen bei Fahndung ab.
 * - `hide`: Garage und eigene Immobilie nehmen Flüchtige bis 4 Sterne auf (die Fahndung klingt dort ab).
 * - `closed`: nachts (22 bis 6 Uhr) sind Wohnhaus, Büro, Juwelier, Makler, Autohaus und die Bonner Läden außer Büdchen und Gaststätte zu; hinein geht es nur als Einbrecher (`burglary.ts`).
 * - `open`: ohne Fahndung überall; bei Fahndung Gefängnis (Kaution), Wache (sich stellen, bis 3 Sterne),
 *   Kommando, Kaserne, Waffenkammer und Sanitätsstation (Sperrgebiet mit Wachen) und Kopfgeldbüro.
 */
export type DoorAccess = 'open' | 'hide' | 'locked' | 'guarded' | 'closed';

const NIGHT_CLOSED: readonly ShopKind[] = ['house', 'office', 'jewelry', 'realtor', 'dealer', 'bakery', 'clothes', 'shoes', 'optician', 'pharmacy', 'grocery', 'books', 'flowers', 'bikes', 'tech', 'doctor', 'gifts'];
/** Nachts geschlossen? `t` = Tageszeit 0..1 (0,5 = Mittag). */
export const nightClosed = (t: number) => t >= 22 / 24 || t < 6 / 24;

const OPEN_WHEN_WANTED: readonly ShopKind[] = ['prison', 'military', 'barracks', 'armory', 'infirmary', 'bounty']; // im Kopfgeldbüro fragt niemand nach Sternen

/** Garage oder eigene Immobilie: Versteck bis 4 Sterne. */
export const canHide = (kind: ShopKind, stars: number, ownsProp: boolean) => stars < 5 && (kind === 'garage' || (kind === 'home' && ownsProp));

export function doorAccess(kind: ShopKind, stars: number, ownsProp: boolean, night = false): DoorAccess {
  if (kind === 'police' && stars >= 4) return 'guarded';
  if (stars <= 0) return night && NIGHT_CLOSED.includes(kind) ? 'closed' : 'open';
  if (canHide(kind, stars, ownsProp)) return 'hide';
  if (kind === 'police' || OPEN_WHEN_WANTED.includes(kind)) return 'open';
  return 'locked';
}
