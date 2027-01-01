import type { BizKind } from './business';

/** Alle Unternehmensarten (für den Fortschritt, ohne das große Unternehmens-Modul zu laden). */
export const BIZ_KINDS: readonly BizKind[] = ['food', 'kiosk', 'garage', 'office', 'jewelry', 'tavern'];
/** So viele Arten braucht der Gesamtfortschritt (die Bonner Gaststätte ist eine zusätzliche Möglichkeit, damit alte Spielstände nicht zurückfallen). */
export const BIZ_ZIEL = 5;

/** Inhaber-Vorteile (eigene kleine Datei, damit `main.ts` das große Unternehmens-Modul nachladen kann). */
/** Inhaber-Vorteile: Tuning-Preis in der Werkstatt, Fahrpreis im Taxi. */
export const TUNE_DISCOUNT = 0.75, TAXI_BONUS = 1.25;
/** Gratis-Artikel je Ladenart (Index wie in `SHOPS`): Burger, Kiosk außer der Tankrechnung, Reparatur und Lack, Ketten. */
export function perkFree(owns: (k: BizKind) => boolean, kind: string, index: number): boolean {
  if (kind === 'food') return owns('food');
  if (kind === 'kiosk') return owns('kiosk') && index >= 1;
  if (kind === 'garage') return owns('garage') && index <= 1;
  if (kind === 'jewelry') return owns('jewelry');
  if (kind === 'tavern') return owns('tavern');
  return false;
}
