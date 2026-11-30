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
