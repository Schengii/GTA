/** Orte, an denen Polizei und Hubschrauber den Spieler nicht sehen (die Fahndung klingt dort schneller ab). */
export type HideSpot = 'Gebäude' | 'Tunnel' | 'Parkhaus' | 'Brücke';

export interface HideEnv {
  x: number; z: number; y: number;
  inInterior: boolean;
  /** Tunnelboden an (x, z) oder null */
  tunnelFloor: (x: number, z: number) => number | null;
  /** Steht (x, z) in oder an einem Parkhaus? */
  deck: (x: number, z: number) => boolean;
  /** Fahrbahnhöhe einer Überführung an (x, z) oder -1 */
  overpass: (x: number, z: number) => number;
}

/** Mindesthöhe der Brücke über dem Spieler, damit er darunter als verdeckt gilt. */
export const BRIDGE_CLEARANCE = 2.5;

/** Wo der Spieler gerade verborgen ist (oder null). */
export function hideSpot(e: HideEnv): HideSpot | null {
  if (e.inInterior) return 'Gebäude';
  const tf = e.tunnelFloor(e.x, e.z);
  if (tf !== null && Math.abs(e.y - tf) < 6) return 'Tunnel';
  if (e.deck(e.x, e.z)) return 'Parkhaus';
  const ob = e.overpass(e.x, e.z);
  if (ob >= BRIDGE_CLEARANCE && e.y < ob - BRIDGE_CLEARANCE) return 'Brücke'; // unter der Überführung
  return null;
}
