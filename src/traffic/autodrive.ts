import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { pickHeading } from '../npc/police';

/** Zustand der einfachen Zielfahrt (Ausweichseite, Zeit ohne Fortschritt, Rückwärtsfahren). */
export interface DriveState { side: number; stuckT: number; reverseT: number }

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Fährt ein Fahrzeug einen Schritt zum Ziel, weicht Hindernissen aus und hält `stop` Meter davor. Gibt die Entfernung zurück. */
export function driveTo(v: Vehicle, st: DriveState, tx: number, tz: number, stop: number, dt: number, world: ChunkManager | null): number {
  const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
  let want = Math.atan2(dx, dz);
  if (world && v.speed > 2.5 && d > 12) {
    const look = Math.max(6, Math.min(24, v.speed * 0.9));
    const res = pickHeading((bx, bz) => !!world.pushOutCircle(bx, bz, 1.8), v.x, v.z, want, st.side, [look * 0.3, look * 0.6, look]);
    st.side = res.angle === want ? 0 : res.side; want = res.angle;
  }
  const delta = angleDelta(v.heading, want);
  let throttle = 0, steer = 0;
  if (st.reverseT > 0) { st.reverseT -= dt; throttle = -1; steer = -Math.sign(delta) * 0.8; }
  else {
    steer = THREE.MathUtils.clamp(delta * 2.2, -1, 1);
    throttle = d <= stop ? 0 : Math.abs(delta) > 1.9 ? 0.4 : d > 45 ? 0.9 : d > stop + 10 ? 0.5 : 0.25;
    if (v.speed < 1 && d > stop + 2) { st.stuckT += dt; if (st.stuckT > 1.5) { st.reverseT = 1.4; st.stuckT = 0; } } else st.stuckT = 0;
  }
  v.update(dt, { throttle, steer, handbrake: d <= stop }, world);
  return d;
}

import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from './trafficAI';

/** Zustand der Routenfahrt: Wegpunkte über Kreuzungen und das Ziel, für das sie berechnet wurden. */
export interface RouteState extends DriveState { route?: { x: number; z: number }[]; routeTo?: { x: number; z: number } }

/** Kreuzungsweg (erst in x-, dann in z-Richtung) von der Kreuzung nahe (ax, az) zu der nahe (bx, bz). */
export function gridRoute(ax: number, az: number, bx: number, bz: number): { x: number; z: number }[] {
  const i0 = Math.round((ax - ROAD_CENTER) / CELL), j0 = Math.round((az - ROAD_CENTER) / CELL);
  const i1 = Math.round((bx - ROAD_CENTER) / CELL), j1 = Math.round((bz - ROAD_CENTER) / CELL);
  const out: { x: number; z: number }[] = [];
  const horizFirst = Math.abs(bx - ax) >= Math.abs(bz - az);
  const push = (i: number, j: number) => out.push(intersectionCenter(i, j));
  let i = i0, j = j0;
  push(i, j);
  if (horizFirst) { while (i !== i1) { i += Math.sign(i1 - i); push(i, j); } while (j !== j1) { j += Math.sign(j1 - j); push(i, j); } }
  else { while (j !== j1) { j += Math.sign(j1 - j); push(i, j); } while (i !== i1) { i += Math.sign(i1 - i); push(i, j); } }
  return out;
}

/**
 * Fährt wie driveTo, aber über das Straßenraster: bei größerer Entfernung über Kreuzungen (statt Luftlinie durch Häuser),
 * auf den letzten 60 m direkt zum Ziel.
 */
export function driveRoute(v: Vehicle, st: RouteState, tx: number, tz: number, stop: number, dt: number, world: ChunkManager | null): number {
  const dist = Math.hypot(tx - v.x, tz - v.z);
  if (dist < 70) { st.route = undefined; return driveTo(v, st, tx, tz, stop, dt, world); }
  if (!st.route || !st.routeTo || Math.hypot(st.routeTo.x - tx, st.routeTo.z - tz) > 25) {
    st.route = gridRoute(v.x, v.z, tx, tz);
    st.routeTo = { x: tx, z: tz };
  }
  while (st.route.length > 0 && Math.hypot(st.route[0].x - v.x, st.route[0].z - v.z) < 12) st.route.shift();
  const aim = st.route[0];
  if (!aim) return driveTo(v, st, tx, tz, stop, dt, world);
  driveTo(v, st, aim.x, aim.z, 0.5, dt, world);
  return dist;
}
