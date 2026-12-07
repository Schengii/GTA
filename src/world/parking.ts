import { BLOCK, CELL, mod } from './city';

/** Parkplatz am Bordstein: Weltposition der Fahrzeugmitte und Fahrtrichtung (Heading) der Spur. */
export interface ParkingSpot { x: number; z: number; heading: number }

/**
 * Abstand der geparkten Fahrzeugmitte von der Blockkante (zwischen Bordstein und Fahrspur, die Spurmitte liegt
 * 3,5 m vom Bordstein). Früher 5,5 m: Das war der Abstand zur Straßenmitte, Autos standen damit 1,5 m neben der
 * Mittellinie und auf dem Straßenbahngleis.
 */
export const CURB_OFFSET = 1.4;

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

/**
 * Wie parkingSpot, aber mit Ausweichplätzen entlang des Bordsteins, falls der Platz belegt ist.
 * `isFree` prüft einen Punkt; null, wenn kein Platz in Reichweite frei ist.
 */
export function freeParkingSpot(x: number, z: number, isFree: (x: number, z: number) => boolean): ParkingSpot | null {
  const base = parkingSpot(x, z);
  const alongX = Math.abs(Math.sin(base.heading)) > 0.5; // Heading ±90°: Straße verläuft in x-Richtung
  for (const off of [0, 6.5, -6.5, 13, -13, 19.5, -19.5]) {
    const sx = alongX ? base.x + off : base.x, sz = alongX ? base.z : base.z + off;
    const t = mod(alongX ? sx : sz, CELL);
    if (t < 3 || t > BLOCK - 3) continue; // nicht in die Kreuzung hineinparken
    if (isFree(sx, sz)) return { x: sx, z: sz, heading: base.heading };
  }
  return null;
}
