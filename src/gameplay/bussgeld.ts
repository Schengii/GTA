/** Bußgelder für zu schnelles Fahren mit dem Pkw (rein): Sätze nach dem Anhang der Bußgeldkatalog-Verordnung (Tabelle 1 c), Stand Dezember 2026. */
/** Überschreitung bis (km/h), Euro innerorts, Euro außerorts. */
const SAETZE: readonly (readonly [bis: number, innen: number, aussen: number])[] = [[10, 30, 20], [15, 50, 40], [20, 70, 60], [25, 115, 100], [30, 180, 150], [40, 260, 200], [50, 400, 320], [60, 560, 480], [70, 700, 600], [Infinity, 800, 700]];
/** Vorwerfbares Tempo nach dem üblichen Abzug: 3 km/h, über 100 km/h 3 %. */
export const nachAbzug = (kmh: number) => Math.floor(kmh <= 100 ? kmh - 3 : kmh * 0.97);
export interface Verstoss { kmh: number; zuviel: number; betrag: number }
/** Verstoß an einer Messstelle, null = nicht zu schnell. */
export function verstoss(kmh: number, erlaubt: number, innerorts: boolean): Verstoss | null {
  const v = nachAbzug(kmh), zuviel = v - erlaubt; if (zuviel < 1) return null; const s = SAETZE.find((q) => zuviel <= q[0])!; return { kmh: v, zuviel, betrag: s[innerorts ? 1 : 2] };
}
