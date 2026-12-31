/**
 * Güterbahn (rein, im Start-Bundle): ein Gleis vom Umschlagbahnhof im Hafen nach Osten zum Kieswerk, gleichlaufend zur Landstraße
 * z = 799. Es quert vier Landstraßen auf Bahnübergängen. Höhe der Trasse: `freightY` in `terrain.ts`; Zug: `trains/freightTrain.ts`,
 * Bauwerk: `freightScene.ts`.
 */
export const FREIGHT = { z: 822, x0: 266, x1: 1706, quay: 404 } as const;
/** Straßenmitten (x) der Landstraßen, die das Gleis queren. */
export const FREIGHT_ROADS: readonly number[] = [427, 799, 1171, 1543];
/** Halt der Zugmitte: Umschlagbahnhof im Hafen und Kieswerk. */
export const FREIGHT_STOPS = [{ name: 'Hafen', x: 334 }, { name: 'Kieswerk', x: 1648 }] as const;
/** Höhe des Schotterbetts und der Schienenoberkante über der Trasse. */
export const FREIGHT_BED = 0.22, FREIGHT_RAIL = 0.38;
/** Haltelinie der Straße vor der Gleismitte (m) und halbe Breite des Übergangs entlang des Gleises. */
export const FREIGHT_STOP_LINE = 7.5, FREIGHT_CROSS_HALF = 5.5;

/** Zustand für den Verkehr: geschlossene Übergänge (x der Straße) und Lage der Wagen (Mitte, halbe Länge). */
export const freightState = { closed: new Set<number>(), cars: [] as { x: number; z: number; hl: number }[], speed: 0 };

export const freightDist = (x: number, z: number) => Math.hypot(Math.max(FREIGHT.x0 - x, 0, x - FREIGHT.x1), z - FREIGHT.z);
/** Straße, auf deren Übergang der Punkt liegt, sonst null. */
export const freightCrossing = (x: number): number | null => FREIGHT_ROADS.find((r) => Math.abs(x - r) <= FREIGHT_CROSS_HALF) ?? null;
/** Aufhöhung über der Trasse: Schotterbett, an den Übergängen flach angerampt; 0 daneben. Auf dem Kai liegen die Schienen bündig. */
export function freightLift(x: number, z: number): number {
  const d = Math.abs(z - FREIGHT.z);
  if (d > 6 || x < FREIGHT.quay || x > FREIGHT.x1) return 0;
  if (freightCrossing(x) !== null) return FREIGHT_RAIL * Math.max(0, Math.min(1, (6 - d) / 3.6));
  return d < 2.6 ? FREIGHT_BED * Math.min(1, (2.6 - d) / 0.8) : 0;
}
/** Abstand (m) bis zur Haltelinie vor einem geschlossenen Übergang für ein Auto auf der Straße `line` in Richtung `sign` (z), sonst null. */
export function freightStop(line: number, z: number, sign: number, front = 0): number | null {
  if (!freightState.closed.has(line)) return null;
  const d = (FREIGHT.z - z) * sign - FREIGHT_STOP_LINE - front;
  return d > -1 && d < 160 ? d : null;
}
