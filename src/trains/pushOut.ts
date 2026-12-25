import type { Vehicle } from '../vehicles/vehicle';
import type { TramCar } from './tram';

/** Schiebt Fahrzeuge und den Spieler zu Fuß aus den Wagenkästen einer Straßenbahn (Breite `W`); `y`: nur, was auf gleicher Höhe steht (Brücken). */
export function pushOut(cars: readonly TramCar[], W: number, vehicles: readonly Vehicle[], foot: { x: number; z: number; y?: number } | null, onPlayer: (hit: boolean) => void, y = false) {
  const push = (px: number, pz: number, c: TramCar, hw: number) => {
    const s = Math.sin(c.heading), co = Math.cos(c.heading), dx = px - c.x, dz = pz - c.z;
    const along = dx * s + dz * co, across = dx * co - dz * s;
    if (Math.abs(along) > c.spec.length / 2 || Math.abs(across) >= hw) return null;
    const side = across >= 0 ? 1 : -1, need = side * hw - across;
    return { x: px + co * need, z: pz - s * need, side, along };
  };
  for (const v of vehicles) {
    for (const c of cars) {
      if (Math.abs(v.x - c.x) > 18 || Math.abs(v.z - c.z) > 18 || (y && Math.abs(v.group.position.y - c.group.position.y) > 3)) continue;
      const r = push(v.x, v.z, c, W / 2 + v.spec.width * 0.45);
      if (!r) continue;
      v.x = r.x; v.z = r.z;
      const tv = { x: Math.sin(c.heading) * c.speed, z: Math.cos(c.heading) * c.speed }, rel = Math.hypot(v.vx - tv.x, v.vz - tv.z);
      if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (c.speed > 2 ? 6 : 0));
      v.vx += (tv.x - v.vx) * 0.4; v.vz += (tv.z - v.vz) * 0.4;
      break;
    }
  }
  if (foot) for (const c of cars) {
    if (y && Math.abs(foot.y! - c.group.position.y) > 3) continue;
    const r = push(foot.x, foot.z, c, W / 2 + 0.35);
    if (r) { foot.x = r.x; foot.z = r.z; onPlayer(c.speed > 2 && c === c.tram.cars[0] && r.along > c.spec.length / 2 - 2); break; } // nur die Front erfasst, seitlich nur wegschieben
  }
}
