/**
 * Einsatzfahrten im Umland (rein): Anfahrt über die nächste Landstraße, die letzten Meter quer durchs Gelände.
 * In ummauerten Anlagen (Militärbasis, Flugplatz im Westen) startet der Wagen innerhalb der Mauer.
 */
import { CHUNK_SIZE } from '../world/dims';
import { bonnTown, inBonn } from '../bonn/region';
import { BASE, FIELD, HW_HALF, HW_Z, hwRest, ROAD_OFFSET, SEA_LEVEL, TUNNEL_COVER_HALF, TUNNEL_HALF, TUNNEL_X, TUNNEL_Z, WILD_ROAD_SPACING, isCityChunk, terrainHeight } from '../world/terrain';

type Pt = { x: number; z: number };

export const isWild = (x: number, z: number) => !isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
/** Trockener Boden (kein Meer, kein Fluss). */
export const onLand = (x: number, z: number) => !isWild(x, z) || terrainHeight(x, z) > SEA_LEVEL + 0.3;

/** Feste Hindernisse (Hallen, Mauern, Bäume), von `main.ts` gesetzt: dort startet kein Einsatzwagen. */
export const wildSolid: { hit: ((x: number, z: number, r: number) => boolean) | null } = { hit: null };
/** Freiraum am Startpunkt (m), auch für lange Wagen. */
const START_CLEAR = 3.5;

const WALLED = [BASE, FIELD];
const areaOf = (x: number, z: number) => WALLED.findIndex((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

/** Rasterweite der Wegsuche in ummauerten Anlagen, Rand außerhalb der Mauer (damit die Tore dazugehören) und Freiraum um den Wagen (m). */
const GRID = 3, MARGIN = 18, CLEAR = 1.7;
/**
 * Weg durch eine ummauerte Anlage (Militärbasis, Flugplatz): kürzester Weg auf einem Raster um Mauern, Hallen und Geräte herum, durch die
 * Tore, dann zu wenigen Wegpunkten geglättet. `hit(x, z, r)` prüft feste Hindernisse. null, wenn weder Start noch Ziel in einer Anlage liegt oder der Wagen noch weit weg ist.
 */
export function areaRoute(v: Pt, to: Pt, hit: (x: number, z: number, r: number) => boolean): Pt[] | null {
  const k = Math.max(areaOf(v.x, v.z), areaOf(to.x, to.z));
  if (k < 0) return null;
  const A = WALLED[k], away = (p: Pt) => Math.max(A.x0 - p.x, p.x - A.x1, A.z0 - p.z, p.z - A.z1);
  if (away(v) > MARGIN + 40) return null; // noch weit draußen: erst über die Landstraße heran
  const x0 = A.x0 - MARGIN, z0 = A.z0 - MARGIN, nx = Math.ceil((A.x1 - A.x0 + 2 * MARGIN) / GRID) + 1, nz = Math.ceil((A.z1 - A.z0 + 2 * MARGIN) / GRID) + 1;
  const cell = (p: Pt) => Math.max(0, Math.min(nx - 1, Math.round((p.x - x0) / GRID))) + nx * Math.max(0, Math.min(nz - 1, Math.round((p.z - z0) / GRID)));
  const pos = (c: number): Pt => ({ x: x0 + (c % nx) * GRID, z: z0 + Math.floor(c / nx) * GRID });
  const start = cell(v), goal = cell(to), g = pos(goal), far = (c: number) => Math.hypot((c % nx) * GRID + x0 - g.x, Math.floor(c / nx) * GRID + z0 - g.z);
  const cost = new Float32Array(nx * nz).fill(Infinity), prev = new Int32Array(nx * nz).fill(-1), inside = new Uint8Array(nx * nz), done = new Uint8Array(nx * nz), open = [start];
  cost[start] = 0;
  if (hit(pos(start).x, pos(start).z, CLEAR)) inside[start] = 1; // steht dicht an oder in einem Hindernis: erst auf kürzestem Weg heraus
  let best = start;
  while (open.length) {
    let m = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]] + far(open[i]) < cost[open[m]] + far(open[m])) m = i;
    const c = open[m]; open[m] = open[open.length - 1]; open.pop();
    if (done[c]) continue;
    done[c] = 1;
    if (far(c) < far(best)) best = c;
    if (c === goal) break;
    const cx = c % nx, cz = Math.floor(c / nx), stuck = inside[c] === 1;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const ax = cx + dx, az = cz + dz, a = ax + nx * az;
      if ((!dx && !dz) || ax < 0 || az < 0 || ax >= nx || az >= nz || done[a]) continue;
      const q = cost[c] + Math.hypot(dx, dz) * GRID;
      if (q >= cost[a]) continue;
      const p = pos(a);
      if (hit(p.x, p.z, CLEAR)) { if (!stuck) { done[a] = 1; continue; } inside[a] = 1; } else inside[a] = 0;
      cost[a] = q; prev[a] = c; open.push(a);
    }
  }
  const path: Pt[] = [];
  for (let c = best; c >= 0 && c !== start; c = prev[c]) path.unshift(pos(c));
  const free = (a: Pt, b: Pt) => { const d = Math.hypot(b.x - a.x, b.z - a.z); for (let s = 1.5; s < d; s += 1.5) if (hit(a.x + ((b.x - a.x) * s) / d, a.z + ((b.z - a.z) * s) / d, CLEAR)) return false; return true; };
  const out: Pt[] = [];
  let from: Pt = { x: v.x, z: v.z };
  for (let i = 0; i < path.length; i++) if (i === path.length - 1 || !free(from, path[i + 1])) { out.push(path[i]); from = path[i]; }
  out.push({ x: to.x, z: to.z });
  return out;
}

/** Über der Tunnelröhre liegt der Berg: dort darf kein Wagen starten (er stünde oben drauf). */
const overTunnel = (x: number, z: number, pad: number) => Math.abs(x - TUNNEL_X) < TUNNEL_COVER_HALF + pad && Math.abs(z - TUNNEL_Z) < TUNNEL_HALF + pad;

/** Nächster Punkt auf einer Landstraße oder der Autobahn, mit der Richtung der Straße (`alongX`). */
export function nearestWildRoad(x: number, z: number): { x: number; z: number; alongX: boolean; d: number } {
  const line = (v: number) => ROAD_OFFSET + Math.round((v - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;
  const lx = line(x), lz = line(z);
  let best = { x: lx, z, alongX: false, d: Math.abs(x - lx) };
  if (Math.abs(z - lz) < best.d) best = { x, z: lz, alongX: true, d: Math.abs(z - lz) };
  if (hwRest(x) > 0 && Math.abs(z - HW_Z) < best.d) best = { x, z: HW_Z, alongX: true, d: Math.abs(z - HW_Z) };
  return best;
}

/** Mitte einer Richtungsfahrbahn der Autobahn, von der Mittellinie aus (m). Auf der Mittellinie selbst steht die Schutzwand, am Rand die Leitplanke. */
const HW_BAHN = 5.65;
/** Richtungsfahrbahn am Punkt: 1 nach Osten (Seite +z), -1 nach Westen, 0 nicht auf der Autobahn. */
const hwSeite = (x: number, z: number) => (hwRest(x) > 0 && Math.abs(z - HW_Z) < HW_HALF && !inBonn(x, z) ? (z < HW_Z ? -1 : 1) : 0);
/**
 * Ziel eines Einsatzwagens, der vom Unfallort `from` auf der Autobahn abrückt: in Fahrtrichtung weiter. Wenden kann er dort nicht, und ein
 * Startpunkt im Gelände liegt hinter der Leitplanke. Sonst null (zurück zum Startpunkt).
 */
export function hwAbfahrt(from: Pt, v: Pt, origin: Pt): Pt | null {
  const s = hwSeite(v.x, v.z); if (!s || s !== hwSeite(from.x, from.z)) return null;
  if (hwSeite(origin.x, origin.z) === s && (origin.x - v.x) * s > 60) return null; // liegt schon voraus
  return { x: Math.max(from.x * s, v.x * s) * s + s * 130, z: HW_Z + s * HW_BAHN };
}

/**
 * Startpunkt eines Einsatzwagens für den Ort (ax, az) in `range` m Abstand: auf der Landstraße, sonst im Gelände Richtung Straße.
 * `free(x, z)` lehnt belegte Stellen ab, `rnd` ist der Zufall.
 */
export function wildSpawnSpot(ax: number, az: number, range: [number, number], free: (x: number, z: number) => boolean, rnd: () => number = Math.random): { x: number; z: number; heading: number; /** nur auf Brücken in Bonn */ y?: number } | null {
  if (inBonn(ax, az) && bonnTown.map) return bonnTown.spawn!(bonnTown.map, ax, az, range, free, rnd);
  if (overTunnel(ax, az, 0)) { // Ziel in der Röhre: Start vor einem Portal, zuerst vor dem näheren
    for (let tries = 0; tries < 6; tries++) {
      const side = (az < TUNNEL_Z ? -1 : 1) * (tries < 3 ? 1 : -1), z = TUNNEL_Z + side * (TUNNEL_HALF + 12 + rnd() * 30);
      if (free(TUNNEL_X, z)) return { x: TUNNEL_X, z, heading: Math.atan2(0, az - z) };
    }
    return null;
  }
  const area = areaOf(ax, az), road = nearestWildRoad(ax, az), seite = road.alongX && road.z === HW_Z ? hwSeite(ax, az) : 0;
  const clear = (x: number, z: number) => area < 0 || (x > WALLED[area].x0 + 8 && x < WALLED[area].x1 - 8 && z > WALLED[area].z0 + 8 && z < WALLED[area].z1 - 8); // nicht in der Mauer
  const ok = (x: number, z: number) => areaOf(x, z) === area && clear(x, z) && onLand(x, z) && !overTunnel(x, z, 6) && !wildSolid.hit?.(x, z, START_CLEAR) && free(x, z);
  for (let tries = 0; tries < 60; tries++) {
    const r = range[0] + rnd() * (range[1] - range[0]) * (tries < 12 ? 1 : 0.5);
    let x: number, z: number;
    if (tries < 8 && road.d < r) { // auf der Straße, von einer der beiden Seiten
      const s = Math.sqrt(r * r - road.d * road.d) * (seite ? (tries < 5 ? -seite : seite) : tries % 2 ? 1 : -1); // Autobahn: auf der Fahrbahn des Unfalls, möglichst in Fahrtrichtung
      x = road.x + (road.alongX ? s : 0); z = road.z + (road.alongX ? seite * HW_BAHN : s);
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
export function wildRoute(v: Pt, tx: number, tz: number, heading: number | null = null): Pt[] {
  if (inBonn(tx, tz) && bonnTown.map) return bonnTown.drive!(bonnTown.map, v, { x: tx, z: tz }, heading);
  const road = nearestWildRoad(tx, tz), onIt = road.alongX ? Math.abs(v.z - road.z) < 10 : Math.abs(v.x - road.x) < 10;
  const to = { x: tx, z: tz };
  return onIt && road.d > 12 && Math.hypot(road.x - v.x, road.z - v.z) > 20 ? [{ x: road.x, z: road.z }, to] : [to];
}
