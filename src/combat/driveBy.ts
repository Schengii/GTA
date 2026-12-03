/**
 * Freies Zielen aus dem Auto (rein): aus der Blickrichtung der Kamera folgt, aus welchem Fenster geschossen wird
 * und wie weit der Arm sich dreht. Nach hinten ist der Winkel begrenzt (man dreht sich nicht über die Kopfstütze).
 * Konvention wie `Vehicle`: Richtung (sin a, cos a); positive Winkel relativ zur Fahrtrichtung liegen links (+x bei Blick nach +z).
 */
import { angleDelta } from '../util/angle';

/** Halber Öffnungswinkel nach vorn (rad): darin schießt der Fahrer vorn aus dem Fenster nach vorn. */
export const FRONT_CONE = 0.5;
/** Größter Winkel zur Fahrtrichtung (rad), etwa 145°; weiter hinten wird auf diese Grenze geklemmt. */
export const REAR_LIMIT = 2.55;

export interface DriveByAim {
  /** 0 = vorn, -1 = links (wie Taste Z), 1 = rechts (wie Taste C). */
  side: -1 | 0 | 1;
  /** Schusswinkel relativ zur Fahrtrichtung nach dem Klemmen (rad, links positiv). */
  rel: number;
  /** Wurde nach hinten begrenzt? (Fadenkreuz zeigt das an.) */
  clamped: boolean;
  /** Schussrichtung in der Welt (waagerecht, Länge 1). */
  dx: number; dz: number;
}

export function driveByAim(heading: number, dx: number, dz: number): DriveByAim {
  const want = angleDelta(heading, Math.atan2(dx, dz));
  const clamped = Math.abs(want) > REAR_LIMIT;
  const rel = clamped ? Math.sign(want) * REAR_LIMIT : want;
  const side: -1 | 0 | 1 = Math.abs(rel) <= FRONT_CONE ? 0 : rel > 0 ? -1 : 1;
  const a = heading + rel;
  return { side, rel, clamped, dx: Math.sin(a), dz: Math.cos(a) };
}

/**
 * Mündung relativ zur Fahrzeugmitte (lokal: x links, z vorn) für Seite und Fahrzeugmaße; vorn sitzt sie am Fahrerfenster,
 * seitlich am Seitenfenster. Gleiche Lage wie der Arm in `playerFire.showCarArm`.
 */
export function driveByMuzzle(side: -1 | 0 | 1, rel: number, width: number, length: number): { x: number; z: number } {
  if (side === 0) return { x: 0.35 + Math.sin(rel) * 0.6, z: length / 2 - 0.9 + Math.cos(rel) * 0.6 };
  const hw = width / 2 - 0.1, armLen = 0.7;
  return { x: -side * hw + Math.sin(rel) * armLen, z: 0.3 + Math.cos(rel) * armLen };
}
