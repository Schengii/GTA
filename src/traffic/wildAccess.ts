/**
 * Einsatzfahrten im Umland (rein): Anfahrt über die nächste Landstraße, die letzten Meter quer durchs Gelände.
 * In ummauerten Anlagen (Militärbasis, Flugplatz im Westen) startet der Wagen innerhalb der Mauer.
 */
import { CHUNK_SIZE } from '../world/dims';
import { BASE, FIELD, HW_LEN, HW_Z, ROAD_OFFSET, SEA_LEVEL, TUNNEL_COVER_HALF, TUNNEL_HALF, TUNNEL_X, TUNNEL_Z, WILD_ROAD_SPACING, isCityChunk, terrainHeight } from '../world/terrain';

type Pt = { x: number; z: number };

export const isWild = (x: number, z: number) => !isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
/** Trockener Boden (kein Meer, kein Fluss). */
export const onLand = (x: number, z: number) => !isWild(x, z) || terrainHeight(x, z) > SEA_LEVEL + 0.3;

const WALLED = [BASE, FIELD];
const areaOf = (x: number, z: number) => WALLED.findIndex((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

/** Über der Tunnelröhre liegt der Berg: dort darf kein Wagen starten (er stünde oben drauf). */
const overTunnel = (x: number, z: number, pad: number) => Math.abs(x - TUNNEL_X) < TUNNEL_COVER_HALF + pad && Math.abs(z - TUNNEL_Z) < TUNNEL_HALF + pad;

/** Nächster Punkt auf einer Landstraße oder der Autobahn, mit der Richtung der Straße (`alongX`). */
export function nearestWildRoad(x: number, z: number): { x: number; z: number; alongX: boolean; d: number } {
  const line = (v: number) => ROAD_OFFSET + Math.round((v - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;
  const lx = line(x), lz = line(z);
  let best = { x: lx, z, alongX: false, d: Math.abs(x - lx) };
  if (Math.abs(z - lz) < best.d) best = { x, z: lz, alongX: true, d: Math.abs(z - lz) };
  if (Math.abs(x) < HW_LEN && Math.abs(z - HW_Z) < best.d) best = { x, z: HW_Z, alongX: true, d: Math.abs(z - HW_Z) };
  return best;
}

/**
 * Startpunkt eines Einsatzwagens für den Ort (ax, az) in `range` m Abstand: auf der Landstraße, sonst im Gelände Richtung Straße.
 * `free(x, z)` lehnt belegte Stellen ab, `rnd` ist der Zufall.
 */
export function wildSpawnSpot(ax: number, az: number, range: [number, number], free: (x: number, z: number) => boolean, rnd: () => number = Math.random): { x: number; z: number; heading: number } | null {
  if (overTunnel(ax, az, 0)) { // Ziel in der Röhre: Start vor einem Portal, zuerst vor dem näheren
    for (let tries = 0; tries < 6; tries++) {
      const side = (az < TUNNEL_Z ? -1 : 1) * (tries < 3 ? 1 : -1), z = TUNNEL_Z + side * (TUNNEL_HALF + 12 + rnd() * 30);
      if (free(TUNNEL_X, z)) return { x: TUNNEL_X, z, heading: Math.atan2(0, az - z) };
    }
    return null;
  }
  const area = areaOf(ax, az), road = nearestWildRoad(ax, az);
  const ok = (x: number, z: number) => areaOf(x, z) === area && onLand(x, z) && !overTunnel(x, z, 6) && free(x, z);
  for (let tries = 0; tries < 24; tries++) {
    const r = range[0] + rnd() * (range[1] - range[0]) * (tries < 12 ? 1 : 0.5);
    let x: number, z: number;
    if (tries < 8 && road.d < r) { // auf der Straße, von einer der beiden Seiten
      const s = Math.sqrt(r * r - road.d * road.d) * (tries % 2 ? 1 : -1);
      x = road.x + (road.alongX ? s : 0); z = road.z + (road.alongX ? 0 : s);
    } else { // im Gelände, möglichst von der Straßenseite her
      const toRoad = road.d > 1 ? Math.atan2(road.x - ax, road.z - az) : rnd() * Math.PI * 2;
      const a = toRoad + (tries < 12 ? (rnd() - 0.5) * 1.2 : rnd() * Math.PI * 2);
      const k = tries < 16 ? r : r * 0.55;
      x = ax + Math.sin(a) * k; z = az + Math.cos(a) * k;
    }
    if (!ok(x, z)) continue;
    const aim = Math.hypot(road.x - x, road.z - z) > 15 && road.d > 8 && tries < 8 ? road : { x: ax, z: az };
    return { x, z, heading: Math.atan2(aim.x - x, aim.z - z) };
  }
  return null;
}

/** Wegpunkte im Umland: fährt der Wagen auf der Zufahrtsstraße, bleibt er bis auf Höhe des Ziels darauf. */
export function wildRoute(v: Pt, tx: number, tz: number): Pt[] {
  const road = nearestWildRoad(tx, tz), onIt = road.alongX ? Math.abs(v.z - road.z) < 10 : Math.abs(v.x - road.x) < 10;
  const to = { x: tx, z: tz };
  return onIt && road.d > 12 && Math.hypot(road.x - v.x, road.z - v.z) > 20 ? [{ x: road.x, z: road.z }, to] : [to];
}
