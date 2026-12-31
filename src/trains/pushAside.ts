import type { Vehicle } from '../vehicles/vehicle';

/** Wagen eines Zugs auf einem Gleis entlang x (Mitte, Länge). */
export interface RailCar { x: number; z: number; spec: { length: number } }

/**
 * Fahrzeuge und den Spieler zu Fuß aus den Wagenkästen schieben (Ringbahn am Boden, Güterzug). `trackZ` = Gleismitte, `width` =
 * Wagenbreite, `trainV` = Geschwindigkeit in +x; `onPlayer(true)`, wenn der Zug dabei fuhr.
 */
export function pushAside(cars: readonly RailCar[], trackZ: number, width: number, trainV: number, vehicles: readonly Vehicle[], foot: { x: number; z: number } | null, onPlayer: (deadly: boolean) => void) {
  const fast = Math.abs(trainV) > 2;
  for (const v of vehicles) {
    if (Math.abs(v.z - trackZ) > 17) continue;
    const hw = width / 2 + v.spec.width / 2 * 0.9;
    for (const c of cars) {
      if (Math.abs(v.x - c.x) < c.spec.length / 2 + v.spec.length / 2 * 0.5 && Math.abs(v.z - c.z) < hw) {
        const side = v.z >= c.z ? 1 : -1;
        v.z = c.z + side * (hw + 0.05);
        const rel = Math.hypot(v.vx - trainV, v.vz);
        if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (fast ? 8 : 0));
        v.vz = side * Math.abs(v.vz) * 0.2;
        v.vx += (trainV - v.vx) * 0.3;
        break;
      }
    }
  }
  if (foot) for (const c of cars) {
    if (Math.abs(foot.x - c.x) < c.spec.length / 2 + 0.3 && Math.abs(foot.z - c.z) < width / 2 + 0.3) {
      const side = foot.z >= c.z ? 1 : -1;
      foot.z = c.z + side * (width / 2 + 0.4);
      onPlayer(fast);
      break;
    }
  }
}
