import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { BLOCK, CELL, ROAD } from '../world/dims';
import { driveTo, footprintFree, type DriveState } from './autodrive';

/** Halteplatz am rechten Fahrbahnrand: Mitte des Wagens und Fahrtrichtung (Achse und Vorzeichen). */
export interface KerbSpot { x: number; z: number; dx: number; dz: number }

const ROAD_MID = BLOCK + ROAD / 2, HALF = ROAD / 2;
/** Abstand zum Bordstein, zur Kreuzungsmitte, Weg zum Einscheren (m); so weit seitlich der Straße darf der Einsatzort liegen. */
const KERB_GAP = 0.35, CORNER = 13, MERGE = 12, SCENE_SIDE = 18;
/** Spätestens nach so vielen Sekunden hält der Wagen, wo er ist. */
export const KERB_LIMIT = 9;

/**
 * Platz am rechten Rand der Straße, auf der `v` gerade fährt, `stop` m vor dem Einsatzort (x, z), notfalls etwas früher.
 * Dort bleibt die Spur frei, auch für breite Wagen. `null`: Kreuzung, Rand belegt oder der Ort liegt an einer anderen Straße.
 */
export function kerbSpot(v: Vehicle, x: number, z: number, stop: number, world: ChunkManager | null, others: readonly Vehicle[]): KerbSpot | null {
  const sx = Math.sin(v.heading), cz = Math.cos(v.heading), alongX = Math.abs(sx) > Math.abs(cz);
  if (Math.max(Math.abs(sx), Math.abs(cz)) < 0.94) return null; // steht schräg: fährt gerade um eine Ecke
  const dx = alongX ? Math.sign(sx) : 0, dz = alongX ? 0 : Math.sign(cz), across = alongX ? v.z : v.x;
  const line = ROAD_MID + Math.round((across - ROAD_MID) / CELL) * CELL;
  if (Math.abs(across - line) > HALF || Math.abs((alongX ? z : x) - line) > SCENE_SIDE) return null;
  const side = HALF - v.spec.width / 2 - KERB_GAP, h = Math.atan2(dx, dz), L = v.spec.length / 2;
  for (const back of [0, 4, 8, 12]) {
    const p = (alongX ? x * dx : z * dz) - stop - back, along = p * (alongX ? dx : dz); // Lage auf der Achse
    if (p - (alongX ? v.x * dx : v.z * dz) < MERGE) return null;
    if (Math.abs(along - ROAD_MID - Math.round((along - ROAD_MID) / CELL) * CELL) < CORNER) continue;
    const s = alongX ? { x: along, z: line + dx * side } : { x: line - dz * side, z: along };
    if (world && [-L * 0.8, 0, L * 0.8].some((k) => world.pushOutCircle(s.x + dx * k, s.z + dz * k, v.spec.width / 2, v.group.position.y))) continue;
    if (footprintFree(v, h, others.filter((o) => o !== v), s.x, s.z)) return { ...s, dx, dz };
  }
  return null;
}

/** Fährt den Wagen einen Schritt an den Rand; true, sobald er dort steht. */
export function driveToKerb(v: Vehicle, st: DriveState, s: KerbSpot, dt: number, world: ChunkManager | null, others: readonly Vehicle[]): boolean {
  const rest = (s.x - v.x) * s.dx + (s.z - v.z) * s.dz;
  if (rest < 0.8) { v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); return v.speed < 0.6; }
  const ahead = Math.max(5, v.speed * 0.9); // Punkt auf der Randlinie: schert sanft ein und steht am Ende gerade
  const off = rest - ahead;
  driveTo(v, st, s.x, s.z, 0.8, dt, world, undefined, others, others, { x: s.x - s.dx * off, z: s.z - s.dz * off, max: Infinity });
  return false;
}
