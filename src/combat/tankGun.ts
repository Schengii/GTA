/**
 * Kanone des Kampfpanzers für den Spieler (rein, ohne DOM): Turm folgt der Kamera, Nachladezeit, Einschlagpunkt entlang
 * des Rohrs (erste Wand, erstes Fahrzeug, ansteigendes Gelände oder die Reichweite). Die Explosion löst main.ts aus.
 */

/** Nachladezeit der Kanone (s). */
export const TANK_RELOAD = 2.4;
/** Fluggeschwindigkeit der Granate (m/s). */
export const TANK_SHELL_SPEED = 90;
/** Reichweite (m). */
export const TANK_RANGE = 170;
/** Höchste Drehgeschwindigkeit des Turms (rad/s). */
export const TURRET_RATE = 1.6;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Dreht den Turm (Winkel relativ zur Wanne) in Richtung `wantWorld` (Weltwinkel) mit begrenzter Geschwindigkeit.
 * Liefert den neuen Turmwinkel und die verbleibende Abweichung.
 */
export function turnTurret(turretYaw: number, hullHeading: number, wantWorld: number, dt: number): { yaw: number; err: number } {
  const err = wrap(wantWorld - hullHeading - turretYaw);
  const step = Math.max(-TURRET_RATE * dt, Math.min(TURRET_RATE * dt, err));
  return { yaw: wrap(turretYaw + step), err: err - step };
}

export interface ShellTarget { x: number; z: number; r: number }

/**
 * Einschlag der Granate auf dem waagerechten Strahl ab (ox, oy, oz) in Richtung (dx, dz):
 * `wall(len)` liefert den Abstand zur ersten Wand oder null, `targets` sind Fahrzeuge (Kreis um die Mitte),
 * `ground(x, z)` die Geländehöhe (Einschlag, sobald das Gelände über die Flughöhe steigt). Ergebnis: Abstand t.
 */
export function shellImpact(ox: number, oy: number, oz: number, dx: number, dz: number, range: number,
  wall: (len: number) => number | null, targets: Iterable<ShellTarget>, ground: (x: number, z: number) => number): number {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  let t = range;
  const w = wall(range);
  if (w !== null && w < t) t = w;
  for (const v of targets) { // Strahl gegen Kreis
    const px = v.x - ox, pz = v.z - oz, along = px * dx + pz * dz;
    if (along <= 0 || along - v.r > t) continue;
    const off2 = px * px + pz * pz - along * along;
    if (off2 > v.r * v.r) continue;
    t = Math.min(t, Math.max(0, along - Math.sqrt(v.r * v.r - off2)));
  }
  for (let s = 3; s < t; s += 3) if (ground(ox + dx * s, oz + dz * s) > oy) { t = s; break; }
  return t;
}
