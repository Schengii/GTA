/**
 * Sturz von Motorrad und Roller (rein): Wird ein Zweirad kräftig gerammt, kippt es, hüpft, rutscht aus und bleibt liegen.
 * Liegende Zweiräder halten niemanden auf, man fährt einfach darüber.
 */
/** Ab dieser Annäherungsgeschwindigkeit (m/s, rund 11 km/h) wirft ein Stoß das Zweirad um. */
export const KNOCK_SPEED = 3;
/** Kippwinkel des liegenden Zweirads, Dauer von Kippen und Hüpfer, Verzögerung beim Rutschen. */
export const LIE_ANGLE = 1.45, TIP_TIME = 0.35, HOP_TIME = 0.55, SLIDE_DECEL = 11;
/** Anteil des Tempos, den das Auto beim Umfahren verliert, und Dauer seines Rumpelns über die liegende Maschine. */
export const KNOCK_DRAG = 0.08, BUMP_TIME = 0.28, BUMP_HEIGHT = 0.13;

export interface Downed {
  t: number;
  side: 1 | -1;
  vx: number; vz: number;
  /** Drehgeschwindigkeit beim Rutschen (rad/s) */
  spin: number;
  /** Höhe des Hüpfers (m) */
  height: number;
}

/** Sturz aus einem Stoß mit Geschwindigkeit (vx, vz); `heading` bestimmt, auf welche Seite die Maschine kippt. */
export function makeDowned(heading: number, vx: number, vz: number): Downed {
  const cross = vx * Math.cos(heading) - vz * Math.sin(heading), speed = Math.hypot(vx, vz);
  const side: 1 | -1 = cross >= 0 ? -1 : 1;
  return { t: 0, side, vx: vx * 0.75, vz: vz * 0.75, spin: side * Math.min(7, speed * 0.45), height: Math.min(0.9, speed * 0.06) };
}

/** Einen Zeitschritt weiter: Verschiebung, Drehung, Kippwinkel und Höhe. `rest`: liegt still. */
export function stepDowned(d: Downed, dt: number) {
  d.t += dt;
  const speed = Math.hypot(d.vx, d.vz), next = Math.max(0, speed - SLIDE_DECEL * dt), k = speed > 0 ? next / speed : 0;
  const dx = d.vx * dt, dz = d.vz * dt, turn = d.spin * dt;
  d.vx *= k; d.vz *= k;
  d.spin *= Math.max(0, 1 - 3 * dt);
  const tip = Math.min(1, d.t / TIP_TIME), hop = Math.min(1, d.t / HOP_TIME);
  return { dx, dz, turn, lean: d.side * LIE_ANGLE * tip, y: 4 * d.height * hop * (1 - hop) + 0.16 * tip, rest: next === 0 && d.t >= HOP_TIME };
}
