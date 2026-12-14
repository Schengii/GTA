/** Überfahren von Figuren, die nicht zu Passanten oder Polizei gehören (Kopfgeldjäger, Agenten, Werkspersonal); rein. */
import type { Vehicle } from '../vehicles/vehicle';

/** Ab diesem Tempo (m/s) wirft ein Wagen um. */
export const RUN_OVER_SPEED = 3;
/** Schaden je m/s Aufprall. */
export const RUN_OVER_DAMAGE = 8;
/** So lange bleibt liegen, wer den Aufprall überlebt. */
export const KNOCK_TIME = 2.5;

/** Das Fahrzeug, unter dessen Rädern die Figur bei (x, y, z) gerade ist, sonst null. */
export function underWheels(vehicles: readonly Vehicle[], x: number, y: number, z: number, skip?: (v: Vehicle) => boolean): Vehicle | null {
  for (const v of vehicles) {
    if (Math.abs(v.speed) < RUN_OVER_SPEED || v.wrecked || Math.abs(v.group.position.y - y) > 2.2) continue;
    const dx = x - v.x, dz = z - v.z;
    if (Math.abs(dx) > 8 || Math.abs(dz) > 8 || skip?.(v)) continue;
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    if (Math.abs(-dx * c + dz * s) < v.spec.width / 2 + 0.3 && Math.abs(dx * s + dz * c) < v.spec.length / 2 + 0.3) return v;
  }
  return null;
}

/** Wie weit der Körper in Fahrtrichtung mitgerissen wird. */
export function thrown(v: Vehicle): { x: number; z: number } {
  const d = Math.sign(v.speed) * Math.min(2.5, Math.abs(v.speed) * 0.15);
  return { x: Math.sin(v.heading) * d, z: Math.cos(v.heading) * d };
}
