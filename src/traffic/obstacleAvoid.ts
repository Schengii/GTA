/**
 * Feste Hindernisse für den KI-Verkehr (Masten, Poller, Leitkegel mit Kollision, Straßenmöbel, die auf die Fahrbahn ragen):
 * vorausschauen, wenn möglich seitlich vorbeifahren, sonst davor anhalten. Rein, ohne Szene testbar.
 *
 * Seitenachse wie in `TrafficAI`: lx > 0 liegt rechts (bei Blick nach +z also Richtung -x).
 */
export type Blocked = (x: number, z: number) => boolean;

/** Schrittweite der Abtastung (m). */
const STEP = 1.2;
/** Seitliche Versätze für das Vorbeifahren: nur links (Gegenspur), rechts liegt der Gehweg mit Passanten. */
export const PASS_OFFSETS = [-2.4, -3.4] as const;

/** Abstand vom Fahrzeugmittelpunkt bis zum ersten blockierten Punkt auf der Linie in Richtung `h` (ab `front`, bis `look`), sonst Infinity. */
export function scanAhead(blocked: Blocked, x: number, z: number, h: number, front: number, look: number): number {
  const s = Math.sin(h), c = Math.cos(h);
  for (let d = front; d <= look; d += STEP) if (blocked(x + s * d, z + c * d)) return d;
  return Infinity;
}

/**
 * Seitlicher Versatz, auf dem die Strecke bis `dist + clear` frei ist (Einscheren schräg bis auf den Versatz am Hindernis, dann
 * parallel daran vorbei), oder null. Die Prüfung beginnt hinter der Fahrzeugfront.
 */
export function passOffset(blocked: Blocked, x: number, z: number, h: number, front: number, dist: number, clear = 5): number | null {
  const s = Math.sin(h), c = Math.cos(h), lx = -c, lz = s; // Seitenachse (rechts positiv)
  for (const off of PASS_OFFSETS) {
    let ok = true;
    for (let d = front; d <= dist + clear && ok; d += STEP) {
      const k = Math.min(1, (d - front) / Math.max(1, dist - front)); // schräg auf den Versatz
      const o = off * Math.max(0.35, k);
      if (blocked(x + s * d + lx * o, z + c * d + lz * o)) ok = false;
    }
    if (ok) return off;
  }
  return null;
}

/** Zielpunkt für das Vorbeifahren: neben dem Hindernis (Versatz `off`) und ein Stück dahinter. */
export function passTarget(ox: number, oz: number, h: number, off: number, beyond = 4) {
  const s = Math.sin(h), c = Math.cos(h);
  return { x: ox + s * beyond - c * off, z: oz + c * beyond + s * off };
}

/** Liegt der Punkt (ox, oz) schon hinter dem Wagen (Längsabstand kleiner als `-back`)? */
export function passedPoint(x: number, z: number, h: number, ox: number, oz: number, back: number) {
  return (ox - x) * Math.sin(h) + (oz - z) * Math.cos(h) < -back;
}
