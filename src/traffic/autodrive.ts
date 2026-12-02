import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { pickHeading } from '../npc/police';

/** Zustand der einfachen Zielfahrt (Ausweichseite, Zeit ohne Fortschritt, Rückwärtsfahren). */
export interface DriveState { side: number; stuckT: number; reverseT: number; /** Rückwärts-Versuche in Folge ohne freie Fahrt */ jams?: number }

/** Verzögerung (m/s²), mit der ein Wagen vor dem Ziel einplant. */
export const APPROACH_DECEL = 7;
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Fährt ein Fahrzeug einen Schritt zum Ziel, weicht Hindernissen aus und hält `stop` Meter davor. Gibt die Entfernung zurück. */
export function driveTo(v: Vehicle, st: DriveState, tx: number, tz: number, stop: number, dt: number, world: ChunkManager | null, passSpeed?: number): number {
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
    // Vor dem Ziel rechtzeitig bremsen (sonst kreist ein Wagen mit Höchsttempo um den Haltepunkt): erlaubtes Tempo fällt mit der Reststrecke
    if (passSpeed !== undefined) { if (d < 30 && v.speed > passSpeed) throttle = -1; } // Zwischenpunkt: nur vor Kurven bremsen, nicht anhalten
    else if (d < 70 && d > stop && v.speed > Math.max(4, Math.sqrt(2 * APPROACH_DECEL * (d - stop)))) throttle = -1;
    if (v.speed < 1 && d > stop + 2) { st.stuckT += dt; if (st.stuckT > 1.5) {
        st.jams = (st.jams ?? 0) + 1;
        // Zweiter erfolgloser Rückwärtsgang: ein Stück frei in Zielrichtung versetzen (enge Kurve, Baumstamm, Mast am Rand)
        if (st.jams >= 2 && world) {
          const sx = Math.sin(want) * 2.5, sz = Math.cos(want) * 2.5;
          if (!world.pushOutCircle(v.x + sx, v.z + sz, v.spec.width * 0.5 + 0.1)) { v.x += sx; v.z += sz; v.heading = want; v.sync(); st.jams = 0; st.stuckT = 0; }
          else { st.reverseT = 1.4; st.stuckT = 0; }
        } else { st.reverseT = 1.4; st.stuckT = 0; }
      }
    } else { st.stuckT = 0; if (v.speed > 4) st.jams = 0; }
  }
  v.update(dt, { throttle, steer, handbrake: d <= stop }, world);
  return d;
}

import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from './trafficAI';
import { dirIndexOfHeading, netRoute } from './netRoute';

/** Zustand der Routenfahrt: Wegpunkte über Kreuzungen und das Ziel, für das sie berechnet wurden. */
export interface RouteState extends DriveState { /** Schon beim Losfahren in Richtung des ersten Wegpunkts gedreht? */ aligned?: boolean; route?: { x: number; z: number }[]; routeTo?: { x: number; z: number }; /** Sekunden, die das Fahrzeug schon dicht (unter ORBIT_DIST) am nächsten Wegpunkt kreist */ nearT?: number; /** Nächster Abstand zum aktuellen Wegpunkt und Sperrzeit fürs Neuplanen (verpasste Abbiegung) */ aimRef?: { x: number; z: number }; aimBest?: number; replanCd?: number }
/** Kreist ein Fahrzeug (enger Wendekreis) so lange um den Wegpunkt, wird er übersprungen. */
export const ORBIT_DIST = 30, ORBIT_TIME = 5;
/** Wie weit voraus der Wagen die Startkreuzung seiner Route sucht (m). */
export const ROUTE_LOOKAHEAD = 20;
/** Entfernt sich der Wagen so weit vom aktuellen Wegpunkt (verpasste Abbiegung), wird die Route ab hier neu geplant; höchstens alle MISS_COOLDOWN s. */
export const MISS_REPLAN = 15, MISS_COOLDOWN = 4;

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
 * Route über das Straßennetz (gesperrte Abschnitte und Sackgassen werden umfahren, `netRoute`). Der Start liegt an der Kreuzung 20 m voraus.
 * Steht der Wagen (`free`), wird er beim Losfahren ohnehin in Routenrichtung gedreht: dann zählt auch der Start 20 m hinter ihm,
 * es gewinnt der kürzere Gesamtweg. Ohne Ergebnis (nie im zusammenhängenden Netz) gilt das einfache Raster.
 */
export function planRoute(v: { x: number; z: number; heading: number }, tx: number, tz: number, free: boolean): { x: number; z: number }[] {
  const len = (r: { x: number; z: number }[], x0: number, z0: number) => { let s = r.length ? Math.hypot(r[0].x - x0, r[0].z - z0) : Infinity; for (let i = 1; i < r.length; i++) s += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return s; };
  const sn = Math.sin(v.heading), cs = Math.cos(v.heading), di = dirIndexOfHeading(v.heading);
  const ahead = netRoute(v.x + sn * ROUTE_LOOKAHEAD, v.z + cs * ROUTE_LOOKAHEAD, tx, tz, di);
  let best = ahead;
  if (free) {
    const behind = netRoute(v.x - sn * ROUTE_LOOKAHEAD, v.z - cs * ROUTE_LOOKAHEAD, tx, tz, di ^ 1);
    if (!ahead.length || (behind.length && len(behind, v.x, v.z) < len(ahead, v.x, v.z))) best = behind;
  }
  return best.length ? best : gridRoute(v.x + sn * ROUTE_LOOKAHEAD, v.z + cs * ROUTE_LOOKAHEAD, tx, tz);
}

/**
 * Fährt wie driveTo, aber über das Straßenraster: bei größerer Entfernung über Kreuzungen (statt Luftlinie durch Häuser),
 * auf den letzten 30 m direkt zum Ziel.
 */
export function driveRoute(v: Vehicle, st: RouteState, tx: number, tz: number, stop: number, dt: number, world: ChunkManager | null): number {
  const dist = Math.hypot(tx - v.x, tz - v.z);
  if (dist < 30) { st.route = undefined; return driveTo(v, st, tx, tz, stop, dt, world); }
  if (!st.route || !st.routeTo || Math.hypot(st.routeTo.x - tx, st.routeTo.z - tz) > 25) {
    // Start an der Kreuzung VOR dem Wagen (20 m in Fahrtrichtung), nicht an der nächsten: ein Wagen kurz hinter einer Kreuzung
    // würde sonst zuerst dorthin zurückfahren (Wenden, Umweg von 30 bis 60 m)
    st.route = planRoute(v, tx, tz, !st.aligned && v.speed < 2);
    st.routeTo = { x: tx, z: tz };
  }
  while (st.route.length > 0 && Math.hypot(st.route[0].x - v.x, st.route[0].z - v.z) < 12) st.route.shift();
  let aim = st.route[0];
  if (aim && Math.hypot(aim.x - v.x, aim.z - v.z) < ORBIT_DIST) { st.nearT = (st.nearT ?? 0) + dt; if (st.nearT > ORBIT_TIME && st.route.length > 1) { st.route.shift(); st.nearT = 0; aim = st.route[0]; } } else st.nearT = 0;
  if (!aim) return driveTo(v, st, tx, tz, stop, dt, world);
  st.replanCd = Math.max(0, (st.replanCd ?? 0) - dt);
  const da = Math.hypot(aim.x - v.x, aim.z - v.z);
  if (st.aimRef !== aim) { st.aimRef = aim; st.aimBest = da; }
  else if (da < st.aimBest!) st.aimBest = da;
  else if (da > st.aimBest! + MISS_REPLAN && st.replanCd === 0) { // Abbiegung verpasst: sonst steuert der Wagen quer durch Blöcke auf den Wegpunkt zu
    st.route = undefined; st.aimRef = undefined; st.replanCd = MISS_COOLDOWN;
    return driveRoute(v, st, tx, tz, stop, dt, world);
  }
  if (!st.aligned && v.speed < 2) { // Start mit dem Heck zum Ziel: einmal in Fahrtrichtung drehen, statt im großen Kreis zu kreisen
    st.aligned = true;
    const want = Math.atan2(aim.x - v.x, aim.z - v.z);
    if (Math.abs(angleDelta(v.heading, want)) > 1.9) { v.heading = want; v.sync(); }
  }
  let pass: number | undefined;
  if (st.route.length > 1) { // nicht der letzte Wegpunkt: durchfahren, vor einer Kurve auf Kurventempo
    const next = st.route[1], a1 = Math.atan2(aim.x - v.x, aim.z - v.z), a2 = Math.atan2(next.x - aim.x, next.z - aim.z);
    const turn = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)));
    pass = turn > 0.6 ? 9 : 40;
  }
  driveTo(v, st, aim.x, aim.z, 0.5, dt, world, pass);
  return dist;
}
