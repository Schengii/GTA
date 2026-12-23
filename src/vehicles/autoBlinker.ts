/**
 * Blinker am Wagen des Spielers (rein): setzt sich selbst. Er geht an, wenn die Route gleich abbiegt oder wenn der Spieler im
 * Stadttempo deutlich einlenkt (auch im Stand, also schon an der Ampel), und nach dem Abbiegen von selbst wieder aus.
 * Vorzeichen wie `Vehicle.setIndicator`: -1 links, 1 rechts. Beim Lenken ist positiv links.
 */
export type Side = -1 | 0 | 1;

export interface BlinkInput {
  /** Geglätteter Lenkeinschlag (-1 bis 1, positiv = links). */
  steer: number;
  /** Tempo in Fahrtrichtung in m/s (negativ = rückwärts). */
  speed: number;
  /** Seite der nächsten Abzweigung auf der Route (0 = keine in der Nähe). */
  route: Side;
}

/** Ab diesem Einschlag gilt das Lenken als Abbiegen, darunter wieder als geradeaus. */
export const STEER_ON = 0.35, STEER_OFF = 0.15;
/** Schneller als das (rund 65 km/h) ist Lenken Kurvenfahrt oder Spurwechsel in voller Fahrt. */
export const TURN_SPEED = 18;
/** So lange muss gelenkt werden: zum Einschalten, im Stand und zum Umschalten auf die andere Seite (Gegenlenken am Kurvenende). */
const HOLD = 0.14, HOLD_STILL = 0.35, HOLD_SWITCH = 0.4;
/** Nachlauf nach dem Geradestellen und kürzeste Blinkdauer (zwei Takte). */
const AFTER = 0.55, MIN_ON = 1.25;

export class AutoBlinker {
  side: Side = 0;
  /** Laufende Blinkzeit (beginnt mit dem Einschalten, damit die Lampe sofort aufleuchtet). */
  t = 0;
  private held = 0;
  private heldSide: Side = 0;
  private idle = 0;

  reset() { this.side = 0; this.t = this.held = this.idle = 0; this.heldSide = 0; }

  update(dt: number, i: BlinkInput): Side {
    const back = i.speed < -0.5;
    const steering: Side = back || i.speed > TURN_SPEED || Math.abs(i.steer) < STEER_ON ? 0 : i.steer > 0 ? -1 : 1;
    if (steering !== this.heldSide) { this.heldSide = steering; this.held = 0; }
    if (steering) this.held += dt;
    const need = this.side && this.side !== steering ? HOLD_SWITCH : i.speed < 0.5 ? HOLD_STILL : HOLD;
    let want: Side = steering && this.held >= need ? steering : 0;
    if (!want && !back && i.speed <= TURN_SPEED * 1.4) want = i.route;
    if (want && want !== this.side) { this.side = want; this.t = 0; this.idle = 0; return want; }
    if (!this.side) return 0;
    this.t += dt;
    // die Lenkung steht noch auf dieser Seite, oder die Route biegt gleich dahin ab: weiter blinken
    const still = want === this.side || (!back && Math.abs(i.steer) > STEER_OFF && (i.steer > 0 ? -1 : 1) === this.side);
    this.idle = still ? 0 : this.idle + dt;
    if (this.idle > AFTER && this.t > MIN_ON) this.reset();
    return this.side;
  }
}

/**
 * Seite der nächsten Abzweigung auf der Route (`path[0]` ist der Wagen), wenn sie höchstens `reach` Meter entfernt ist.
 * Die Anfahrt zur ersten Ecke zählt nach der Fahrtrichtung, weil der Wagen neben der Straßenmitte fährt.
 */
export function routeTurn(path: readonly { x: number; z: number }[] | null, x: number, z: number, heading: number, reach = 34): Side {
  if (!path || path.length < 3) return 0;
  let inX = Math.sin(heading), inZ = Math.cos(heading), px = x, pz = z, along = 0;
  for (let k = 1; k < path.length - 1; k++) {
    const a = path[k], b = path[k + 1];
    const leg = Math.hypot(a.x - px, a.z - pz);
    along += leg;
    if (along > reach) return 0;
    if (k > 1 && leg > 0.5) { inX = (a.x - px) / leg; inZ = (a.z - pz) / leg; }
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l > 10) {
      const ox = (b.x - a.x) / l, oz = (b.z - a.z) / l, dot = inX * ox + inZ * oz, cross = inZ * ox - inX * oz;
      if (dot < -0.75) return 0; // Wenden: keine Seite vorgeben
      if (Math.abs(cross) > 0.6) return cross > 0 ? -1 : 1;
    }
    px = a.x; pz = a.z;
  }
  return 0;
}
