/**
 * Hindernisse im Fahrweg des KI-Verkehrs (rein, ohne Szene testbar): seitlicher Versatz zum Vorbeifahren, freie Gegenspur und
 * Absperrungen ohne eigene Kollision (Leitkegel, Flatterband, Gitter).
 *
 * Versatz: positiv = rechts der eigenen Spurmitte.
 */
export interface Hazard { x: number; z: number; r: number }
/** Aufgestellte Absperrungen je Besitzer (`CordonBuild`, Straßensperre, Bautrupp): Zivilautos fahren außen herum oder halten davor. */
export const roadHazards = new Map<object, Hazard[]>();

export function hazardAt(x: number, z: number, pad: number): boolean {
  for (const list of roadHazards.values()) for (const h of list) if (Math.abs(h.x - x) < h.r + pad && Math.hypot(h.x - x, h.z - z) < h.r + pad) return true;
  return false;
}

/** Versuchte Versätze: erst knapp neben der Spurmitte, dann links vorbei, zuletzt weit in die Gegenspur. */
export const SHIFTS = [0.5, -0.5, 0.9, -0.9, 1.4, -1.4, -2, 2, -2.7, 2.6, -3.4, -4.2, -5, -5.8] as const;

/** Grenzen des Versatzes auf der Straße: halbe Fahrbahn, Spurmitte, Mittelstreifen, Einbahnstraße. `soft`: ab hier braucht man die Gegenspur. */
export function shiftLimits(half: number, lane: number, width: number, median: boolean) {
  const w = width / 2;
  return { max: half - w - 0.2 - lane, min: (median ? 1 + w : -(half - w - 0.3)) - lane, soft: w - 0.1 - lane };
}

/** Meter Fahrstrecke je Meter Seitenversatz beim Spurwechsel. */
export const SHIFT_RATE = 0.38;
/** Versatz nach `s` m Fahrt auf dem Weg von `now` nach `goal`. */
export const shiftAt = (now: number, goal: number, s: number) => now + Math.max(-s * SHIFT_RATE, Math.min(s * SHIFT_RATE, goal - now));

/** Erster Versatz innerhalb der Grenzen, auf dem der Weg frei ist (`free` prüft die ganze Strecke samt Einscheren); sonst null. */
export function pickShift(free: (shift: number) => boolean, lim: { min: number; max: number }): number | null {
  for (const s of SHIFTS) if (s <= lim.max && s >= lim.min && free(s)) return s;
  return null;
}

interface Mover { x: number; z: number; vx: number; vz: number; spec: { length: number } }
/**
 * Ist die Gegenspur lange genug frei, um `dist` m weit an einem Hindernis vorbeizufahren (Dauer `time` s)? `lat` = Abstand der eigenen
 * Wagenmitte rechts der Straßenmitte, `half` = halbe Fahrbahn.
 */
export function oncomingFree(v: Mover, d: { dx: number; dz: number }, lat: number, half: number, dist: number, time: number, others: readonly Mover[]): boolean {
  for (const o of others) {
    if (o === v) continue;
    const rx = o.x - v.x, rz = o.z - v.z, along = rx * d.dx + rz * d.dz;
    if (along < -2 || along > 130) continue;
    const side = lat - rx * d.dz + rz * d.dx; // Lage des anderen rechts der Straßenmitte
    if (side > 0.4 || side < -half - 1) continue;
    const closing = -(o.vx * d.dx + o.vz * d.dz);
    if (closing > 0.5 && along - o.spec.length / 2 < dist + closing * time + 6) return false;
  }
  return true;
}
