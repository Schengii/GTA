import { BLOCK, CELL, mod } from './city';

/** Parkplatz am Bordstein: Weltposition der Fahrzeugmitte und Fahrtrichtung (Heading) der Spur. */
export interface ParkingSpot { x: number; z: number; heading: number }

/**
 * Abstand der geparkten Fahrzeugmitte von der Blockkante (zwischen Bordstein und Fahrspur, die Spurmitte liegt
 * 3,5 m vom Bordstein; 1,15 m lässt einem vorbeifahrenden Pkw rund 30 cm Luft in der Kollision). Früher 5,5 m: Das war der Abstand zur Straßenmitte, Autos standen damit 1,5 m neben der
 * Mittellinie und auf dem Straßenbahngleis.
 */
export const CURB_OFFSET = 1.15;

/**
 * Nächster Bordsteinparkplatz zu einem Punkt auf einem Block (z. B. Ladentür):
 * Das Auto steht an der nächstgelegenen Blockkante, in Fahrtrichtung der rechten Spur (Rechtsverkehr).
 */
export function parkingSpot(x: number, z: number): ParkingSpot {
  const lx = mod(x, CELL), lz = mod(z, CELL);
  const bx = x - lx, bz = z - lz;
  const d = [lx, BLOCK - lx, lz, BLOCK - lz]; // West, Ost, Nord, Süd
  const side = d.indexOf(Math.min(...d));
  switch (side) {
    case 0: return { x: bx - CURB_OFFSET, z, heading: Math.PI }; // Westkante, Spur Richtung -z
    case 1: return { x: bx + BLOCK + CURB_OFFSET, z, heading: 0 }; // Ostkante, Richtung +z
    case 2: return { x, z: bz - CURB_OFFSET, heading: Math.PI / 2 }; // Nordkante, Richtung +x
    default: return { x, z: bz + BLOCK + CURB_OFFSET, heading: -Math.PI / 2 }; // Südkante, Richtung -x
  }
}

/** Prüft einen Kreis gegen feste Hindernisse (z. B. `ChunkManager.pushOutCircle(...) !== null`). */
export type Blocked = (x: number, z: number, r: number) => boolean;

/** Maße, für die ein Stellplatz geprüft wird (Standard: Lieferwagen, der größte Alltagswagen). */
export interface CarSize { length: number; width: number }
const VAN_SIZE: CarSize = { length: 5.2, width: 2.1 };

/**
 * Liegt ein Stellplatz frei von festen Hindernissen am Fahrbahnrand (Leitkegel einer Baustelle, Poller, Laternen)?
 * Geprüft werden die Kreise, mit denen `Vehicle.collideWorld` den Wagen aus Hindernissen schiebt (Mitte und
 * ±30 % der Länge, Radius halbe Breite), mit etwas Luft; sonst springt ein geparkter Wagen beim ersten Rempler weg.
 */
export function curbClear(s: ParkingSpot, blocked: Blocked, size: CarSize = VAN_SIZE): boolean {
  const sx = Math.sin(s.heading), cz = Math.cos(s.heading), r = size.width * 0.5 + 0.1;
  return [0, size.length * 0.3, -size.length * 0.3, size.length * 0.42, -size.length * 0.42].every((o) => !blocked(s.x + sx * o, s.z + cz * o, r));
}

/**
 * Wie parkingSpot, aber mit Ausweichplätzen entlang des Bordsteins, falls der Platz belegt ist.
 * `isFree` prüft einen Punkt (andere Fahrzeuge), `blocked` optional feste Hindernisse; null, wenn kein Platz in
 * Reichweite frei ist.
 */
export function freeParkingSpot(x: number, z: number, isFree: (x: number, z: number) => boolean, blocked?: Blocked): ParkingSpot | null {
  const base = parkingSpot(x, z);
  const alongX = Math.abs(Math.sin(base.heading)) > 0.5; // Heading ±90°: Straße verläuft in x-Richtung
  for (const off of [0, 6.5, -6.5, 13, -13, 19.5, -19.5]) {
    const sx = alongX ? base.x + off : base.x, sz = alongX ? base.z : base.z + off;
    const t = mod(alongX ? sx : sz, CELL);
    if (t < 3 || t > BLOCK - 3) continue; // nicht in die Kreuzung hineinparken
    const spot = { x: sx, z: sz, heading: base.heading };
    if (isFree(sx, sz) && (!blocked || curbClear(spot, blocked))) return spot;
  }
  return null;
}

/**
 * Bordsteinplatz nahe (x, z) auf einer bestimmten Straßenseite, verschoben entlang des Bordsteins, bis er frei von
 * Hindernissen ist (für fest gesetzte Fahrzeuge, z. B. am Spielstart). Ohne freien Platz bleibt es bei (x, z).
 */
export function clearCurbSpot(x: number, z: number, heading: number, blocked: Blocked, size: CarSize = VAN_SIZE): ParkingSpot {
  const sx = Math.sin(heading), cz = Math.cos(heading);
  for (let k = 0; k <= 20; k++) { // 0, 2, -2, 4, -4 … ±20 m (eine Baustelle ist bis 24 m lang)
    const o = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2;
    const s = { x: x + sx * o, z: z + cz * o, heading };
    const t = mod(Math.abs(sx) > 0.5 ? s.x : s.z, CELL);
    if (t < 3 || t > BLOCK - 3) continue; // nicht in die Kreuzung
    if (curbClear(s, blocked, size)) return s;
  }
  return { x, z, heading };
}
