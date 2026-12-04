/**
 * Wo steigt der Fahrer aus (rein)? Bevorzugt links neben der Fahrertür; steht dort etwas, ein Stück vor oder zurück
 * versetzt, sonst rechts. `blocked` prüft einen Kreis mit 0,6 m Radius (z. B. `ChunkManager.pushOutCircle`).
 * side: +1 = links (Fahrerseite), −1 = rechts; from: Punkt in der Tür (Start der Aussteige-Animation).
 */
export interface ExitSpot { x: number; z: number; side: 1 | -1; from: { x: number; z: number } }

const OFFSETS = [0, 1.6, -1.6, 3.2, -3.2];

export function exitSpot(car: { x: number; z: number; heading: number; width: number }, blocked: (x: number, z: number) => boolean): ExitSpot {
  const s = Math.sin(car.heading), c = Math.cos(car.heading), hw = car.width / 2;
  const at = (side: number, off: number) => ({ x: car.x + side * c * (hw + 1) + s * off, z: car.z - side * s * (hw + 1) + c * off });
  let side: 1 | -1 = 1, off = 0;
  search: for (const sd of [1, -1] as const) for (const o of OFFSETS) {
    const p = at(sd, o);
    if (!blocked(p.x, p.z)) { side = sd; off = o; break search; }
  }
  const p = at(side, off);
  return { x: p.x, z: p.z, side, from: { x: car.x + side * c * 0.3, z: car.z - side * s * 0.3 } };
}
