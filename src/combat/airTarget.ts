/** Fliegende Ziele, die sich abschießen lassen (Hubschrauber, Verkehrsflugzeuge): Trefferzylinder und Schadensannahme (rein). */
export interface AirTarget {
  x: number; y: number; z: number;
  /** Halbmesser (waagerecht) und halbe Höhe des Trefferzylinders um die Mitte. */
  r: number; h: number;
  kind: 'police' | 'army' | 'heli' | 'plane';
  /** Schon getroffen und im Absturz (oder zerstört): kein Ziel mehr, raucht. */
  down: boolean;
  /** Schaden; `killed` nur beim Treffer, der den Absturz auslöst. */
  hit(dmg: number): 'hit' | 'killed';
}

/** Lebenspunkte: Hubschrauber halten mehrere Gewehrsalven aus, Raketen und Granaten fällen sie in ein bis zwei Treffern. */
export const AIR_HP = { heli: 240, army: 480, plane: 360 } as const;
/** Sprengkraft von Raketen gegen Flieger (Explosionsmitte bis `AIR_BLAST_R` m). */
export const AIR_BLAST = 300, AIR_BLAST_R = 9;
/** Fallbeschleunigung beim Absturz (m/s²). */
export const CRASH_G = 20;
