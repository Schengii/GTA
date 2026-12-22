import { rayObb } from './hitbox';

type Car = { x: number; z: number; heading: number; spec: { width: number; length: number } };
/** So nah (m) am Beobachter hilft Ducken nicht mehr; so weit darf der Wagen höchstens vom Spieler weg stehen. */
export const COVER_MIN = 6, COVER_REACH = 2.5;

/** Hockt jemand bei (px, pz) hinter einem Wagen, der ihn für einen Beobachter bei (ax, az) verdeckt? */
export function carCover(ax: number, az: number, px: number, pz: number, cars: readonly Car[]): boolean {
  const dx = px - ax, dz = pz - az, d = Math.hypot(dx, dz);
  if (d < COVER_MIN) return false;
  const r = { ox: ax, oy: 1, oz: az, dx: dx / d, dy: 0, dz: dz / d };
  return cars.some((v) => Math.hypot(v.x - px, v.z - pz) < v.spec.length / 2 + COVER_REACH && Math.hypot(v.x - ax, v.z - az) > v.spec.length / 2 + 0.5 // nicht der Wagen des Beobachters
    && rayObb(r, v.x, v.z, v.heading, v.spec.width / 2, v.spec.length / 2, 0, 2, d) !== null);
}
