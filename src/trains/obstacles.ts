/**
 * Hinderniserkennung der Züge (rein): Fahrzeuge und die Spielfigur im Fahrschlauch voraus. Der Zug bremst so, dass er
 * `STOP_GAP` m davor steht, hupt und fährt erst nach `CREEP_AFTER` s Wartezeit auf Sicht (im Schritttempo) weiter.
 */

/** Fahrschlauch: halbe Wagenbreite plus Lichtraum (m), Sichtweite (m) und Haltabstand vor dem Hindernis (m). */
export const CLEARANCE = 0.9, LOOK_AHEAD = 260, STOP_GAP = 9;
/** Bremsverzögerung für die Berechnung (m/s²), Wartezeit bis zur Sichtfahrt (s) und deren Tempo (m/s). */
export const OBSTACLE_BRAKE = 1.0, CREEP_AFTER = 25, CREEP_SPEED = 1.4;
/** Fahrzeuge, die schneller fahren, räumen den Schlauch selbst; erst im Nahbereich zählen sie trotzdem. */
export const MOVING_SPEED = 3, MOVING_NEAR = 45;
/** Wartezeit (s) vor einem stehenden Fahrzeug, nach der es von den Gleisen geräumt wird (der Zug schiebt nichts weg und fährt unter 3 m Abstand nicht mehr an). */
export const CLEAR_AFTER = 40;
/** Wracks räumt zuerst der Abschleppdienst; erst nach dieser Zeit (s) verschwinden sie von selbst vom Gleis. */
export const CLEAR_WRECK_AFTER = 150;

export interface Blocker {
  x: number; z: number;
  /** halbe Länge entlang der Gleise und halbe Breite quer dazu (m) */
  hl: number; hw: number;
  /** Tempo (m/s), `Infinity` für Hindernisse, die immer zählen (Spielfigur) */
  speed: number;
  /** Das Hindernis selbst (für `blockerAhead`) */
  ref?: unknown;
}

/** Freie Strecke (m) von der Zugspitze `front` in Fahrtrichtung `dir` bis zum nächsten Hindernis im Schlauch um `trackZ`, sonst unendlich. */
export function blockerRoom(front: number, dir: 1 | -1, trackZ: number, items: readonly Blocker[], halfWidth: number): number {
  return blockerAhead(front, dir, trackZ, items, halfWidth).room;
}

/** Wie `blockerRoom`, dazu das nächste Hindernis selbst. */
export function blockerAhead(front: number, dir: 1 | -1, trackZ: number, items: readonly Blocker[], halfWidth: number): { room: number; item: Blocker | null } {
  let room = Infinity, item: Blocker | null = null;
  for (const b of items) {
    if (Math.abs(b.z - trackZ) > halfWidth + CLEARANCE + b.hw) continue;
    const d = (b.x - dir * b.hl - front) * dir; // Abstand zur nahen Kante
    if (d < -2 || d > LOOK_AHEAD) continue;
    if (b.speed > MOVING_SPEED && b.speed !== Infinity && d > MOVING_NEAR) continue; // fährt selbst weg
    if (Math.max(0, d) < room) { room = Math.max(0, d); item = b; }
  }
  return { room, item };
}

/** Höchsttempo (m/s), mit dem der Zug noch `STOP_GAP` vor dem Hindernis in `room` m steht; nach langem Warten Sichtfahrt. */
export function obstacleSpeed(room: number, waited: number): number {
  if (!Number.isFinite(room)) return Infinity;
  const v = Math.sqrt(2 * OBSTACLE_BRAKE * Math.max(0, room - STOP_GAP));
  return waited > CREEP_AFTER && room > 3 ? Math.max(v, CREEP_SPEED) : v;
}
