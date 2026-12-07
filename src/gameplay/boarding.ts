/**
 * Einsteigen zu Fuß (rein, ohne DOM testbar): Reichweite gemessen vom Fahrzeugrand statt von der Mitte, damit man
 * an einem langen Bus oder einem breiten Panzer genauso einsteigen kann wie an einem Pkw; dazu der Hinweis, wenn ein
 * Wagen in der Nähe, aber noch zu weit weg ist.
 */

/** Höchster Abstand vom Fahrzeugrand zum Einsteigen (m). Pkw seitlich ~3,1 m, vorn ~4,4 m von der Mitte. */
export const ENTER_REACH = 2.2;
/** Bis zu diesem Abstand vom Rand gilt ein Wagen als „in der Nähe“ (Hinweis „zu weit weg“ auf F). */
export const NEAR_REACH = 14;
/** Fahrende Wagen schneller als das (m/s) lassen sich nicht entern. */
export const BOARD_MAX_SPEED = 8;

export interface BoardCar { x: number; z: number; heading: number; speed: number; wrecked: boolean; spec: { length: number; width: number; name: string } }

/** Abstand eines Punkts vom Rechteck des Fahrzeugs (0 innen). */
export function bodyDistance(c: BoardCar, px: number, pz: number): number {
  const s = Math.sin(c.heading), co = Math.cos(c.heading), dx = px - c.x, dz = pz - c.z;
  const along = dx * s + dz * co, across = dx * co - dz * s; // längs (vorne +) und quer zur Fahrtrichtung
  const ox = Math.max(0, Math.abs(along) - c.spec.length / 2), oz = Math.max(0, Math.abs(across) - c.spec.width / 2);
  return Math.hypot(ox, oz);
}

/** Nächster einsteigbarer Wagen in Reichweite und der nächste in der Nähe (für den Hinweis), jeweils mit Abstand. */
export function boardingTargets<T extends BoardCar>(cars: Iterable<T>, px: number, pz: number, skip: (c: T) => boolean = () => false) {
  let near: T | null = null, nearD = ENTER_REACH, close: T | null = null, closeD = NEAR_REACH;
  for (const c of cars) {
    if (c.speed > BOARD_MAX_SPEED || c.wrecked || skip(c)) continue;
    const d = bodyDistance(c, px, pz);
    if (d < nearD) { near = c; nearD = d; }
    if (d < closeD) { close = c; closeD = d; }
  }
  return { near, close: near ? null : close, closeD };
}

/** Hinweistext, wenn F ohne erreichbaren Wagen gedrückt wurde, aber einer in der Nähe steht. */
export function tooFarText(c: BoardCar, d: number): string {
  return `Zu weit weg zum Einsteigen (${c.spec.name}): noch ${Math.max(1, Math.round(d - ENTER_REACH + 0.5))} m näher`;
}
