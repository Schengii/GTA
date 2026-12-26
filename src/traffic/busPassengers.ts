import * as THREE from 'three';
import { createHuman, strollLook, type Human } from '../npc/human';
import { SIDEWALK_H } from '../world/city';

/** `n`: Zahl der Wartenden (sonst nach Haltestelle gewürfelt), `y`: Standhöhe (sonst Gehweg). */
interface Stop { x: number; z: number; dx: number; dz: number; n?: number; y?: number; /** Abstand der Wartenden vom Haltepunkt (m) */ q?: number }
/** Bus, der an einer Haltestelle hält. */
export interface BusAnHalt { vehicle: { x: number; z: number; speed: number }; dwell: number }
type State = 'wait' | 'board' | 'leave';
/** `then`: was nach der Ankunft am Ziel passiert (Aussteiger verschwinden, Nachzügler warten). */
interface Person { y: number; human: Human; state: State; x: number; z: number; tx: number; tz: number; t: number; then: 'drop' | 'wait' }
interface StopState { key: string; stop: Stop; people: Person[]; bus: BusAnHalt | null; refill: number }

const hash = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Seite des Gehwegs (rechts der Fahrtrichtung, Rechtsverkehr). */
export const sideOf = (s: { dx: number; dz: number }) => ({ x: -s.dz, z: s.dx });
/** Wartepunkt auf dem Gehweg neben dem Haltepunkt (Spur liegt 3,5 m vor der Kante). */
export const waitSpot = (s: Stop, k = 0) => { const r = sideOf(s), along = (k - 0.5) * 1.1, q = s.q ?? 5.1; return { x: s.x + r.x * q + s.dx * along, z: s.z + r.z * q + s.dz * along }; };
/** Zahl der Wartenden an einer Haltestelle (0 bis 2). */
export const waitersAt = (s: Stop) => Math.floor(hash(s.x, s.z) * 3);

const SPEED = 1.7;

/** Fahrgäste an Bushaltestellen: Wartende steigen beim Halt ein, Aussteiger gehen weg. */
export class BusPassengers {
  private stops = new Map<string, StopState>();
  constructor(private scene: THREE.Scene) {}

  get count() { let n = 0; for (const s of this.stops.values()) n += s.people.length; return n; }

  private make(x: number, z: number, state: State, tx: number, tz: number, then: 'drop' | 'wait' = 'drop', y = SIDEWALK_H): Person {
    const human = createHuman(strollLook());
    human.group.position.set(x, y, z);
    human.group.rotation.y = Math.atan2(tx - x, tz - z);
    this.scene.add(human.group);
    return { y, human, state, x, z, tx, tz, t: 0, then };
  }

  private drop(p: Person) { this.scene.remove(p.human.group); }

  update(dt: number, px: number, pz: number, stopsNear: readonly Stop[], buses: readonly BusAnHalt[]) {
    for (const s of stopsNear) {
      const key = `${Math.round(s.x)},${Math.round(s.z)}`;
      if (this.stops.has(key)) continue;
      const st: StopState = { key, stop: s, people: [], bus: null, refill: 0 };
      for (let k = 0; k < (s.n ?? waitersAt(s)); k++) { const w = waitSpot(s, k); st.people.push(this.make(w.x, w.z, 'wait', w.x + sideOf(s).x, w.z + sideOf(s).z, 'wait', s.y)); }
      this.stops.set(key, st);
    }
    for (const [key, st] of [...this.stops]) {
      const s = st.stop;
      if (Math.hypot(s.x - px, s.z - pz) > 130) { st.people.forEach((p) => this.drop(p)); this.stops.delete(key); continue; }
      // Hält ein Bus an dieser Haltestelle?
      const at = buses.find((b) => b.dwell > 0 && Math.hypot(b.vehicle.x - s.x, b.vehicle.z - s.z) < 7 && b.vehicle.speed < 1.5) ?? null;
      if (at && st.bus !== at) {
        st.bus = at;
        const door = { x: at.vehicle.x + sideOf(s).x * 1.4, z: at.vehicle.z + sideOf(s).z * 1.4 };
        for (const p of st.people) if (p.state === 'wait') { p.state = 'board'; p.tx = door.x; p.tz = door.z; p.t = 0; }
        const n = Math.floor(hash(s.x + at.vehicle.x * 0.01, s.z + at.vehicle.z * 0.01) * 3);
        for (let k = 0; k < n; k++) { // Aussteiger vor der Tür
          const w = waitSpot(s, k + 2 + Math.floor(hash(k, s.x) * 2));
          st.people.push(this.make(door.x + s.dx * (k - 0.5) * 0.6, door.z + s.dz * (k - 0.5) * 0.6, 'leave', w.x + s.dx * (k + 1) * 2.5 + sideOf(s).x * 4, w.z + s.dz * (k + 1) * 2.5 + sideOf(s).z * 4, 'drop', s.y));
        }
      } else if (!at && st.bus) { st.bus = null; st.refill = 15 + hash(s.z, s.x) * 20; }
      if (!st.bus && st.refill > 0 && (st.refill -= dt) <= 0 && st.people.filter((p) => p.state === 'wait').length < (s.n ?? 2)) {
        const w = waitSpot(s, 0.5); // Nachzügler kommt den Gehweg entlang und bleibt wartend stehen
        st.people.push(this.make(w.x - s.dx * 8, w.z - s.dz * 8, 'leave', w.x, w.z, 'wait', s.y));
      }
      for (let i = st.people.length - 1; i >= 0; i--) {
        const p = st.people[i], g = p.human.group;
        const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
        if (p.state === 'wait') { p.human.animate(0, dt); continue; }
        p.t += dt;
        if (d > 0.25) {
          const sp = Math.min(d / Math.max(dt, 1e-3), SPEED);
          p.x += (dx / d) * sp * dt; p.z += (dz / d) * sp * dt;
          g.position.set(p.x, p.y, p.z);
          g.rotation.y += Math.atan2(Math.sin(Math.atan2(dx, dz) - g.rotation.y), Math.cos(Math.atan2(dx, dz) - g.rotation.y)) * Math.min(1, dt * 8);
          p.human.animate(sp, dt);
        } else if (p.state === 'board' || p.then === 'drop') { this.drop(p); st.people.splice(i, 1); continue; } // eingestiegen bzw. weggegangen
        else { p.state = 'wait'; p.t = 0; }
        if (p.state === 'leave' && p.t > 14) { this.drop(p); st.people.splice(i, 1); }
      }
    }
  }
}
