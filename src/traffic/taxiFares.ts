import * as THREE from 'three';
import { createHuman, strollLook, type Human } from '../npc/human';
import { groundHeight, SIDEWALK_H } from '../world/city';
import type { Vehicle } from '../vehicles/vehicle';
import { bonnTown, inBonn } from '../bonn/region';

/** Fahrer eines Taxis; `yieldT` lässt ihn rechts anhalten (`TrafficAI` in der Stadt, `BonnDriver` in Bonn). */
type TrafficAI = { vehicle: Vehicle; yieldT: number };
const boden = (x: number, z: number, y: number) => (inBonn(x, z) ? groundHeight(x, z, y + 1) : SIDEWALK_H);

/**
 * Fahrgäste für KI-Taxis: Ein Fahrgast tritt am Gehweg vor einem Taxi in der Nähe an die Bordsteinkante und winkt, das Taxi hält,
 * er geht zur hinteren rechten Tür, bückt sich und steigt ein. Nach einer Weile hält das Taxi wieder, der Fahrgast steigt aus und geht weg.
 * Reine Zufallsfreiheit: Entscheidungen aus Hash und Zeit, damit der Zufallsstrom der Tests nicht verschoben wird.
 */
type Phase = 'hail' | 'stop' | 'board' | 'ride' | 'halt' | 'exit' | 'leave';
interface Fare { ai: TrafficAI; human: Human; phase: Phase; x: number; z: number; tx: number; tz: number; t: number; ride: number }

const hash = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const SPEED = 1.8, MAX_FARES = 2, HAIL_AHEAD = 34, RIDE_TIME = 28;

export class TaxiFares {
  fares: Fare[] = [];
  private busy = new WeakSet<TrafficAI>();
  private checkT = 2;
  constructor(private scene: THREE.Scene) {}
  get count() { return this.fares.length; }
  get phases() { return this.fares.map((f) => f.phase); }

  private right(ai: TrafficAI) { const h = ai.vehicle.heading; return { x: -Math.cos(h), z: Math.sin(h) }; }
  private fwd(ai: TrafficAI) { const h = ai.vehicle.heading; return { x: Math.sin(h), z: Math.cos(h) }; }
  /** Punkt vor der hinteren rechten Tür. */
  private door(ai: TrafficAI) { const v = ai.vehicle, r = this.right(ai), f = this.fwd(ai), o = v.spec.width / 2 + 0.55; return { x: v.x + r.x * o - f.x * 0.5, z: v.z + r.z * o - f.z * 0.5 }; }

  private spawn(ai: TrafficAI, at: { x: number; z: number }, tx: number, tz: number, phase: Phase): Fare {
    const human = createHuman(strollLook());
    human.group.position.set(at.x, boden(at.x, at.z, ai.vehicle.group.position.y), at.z);
    human.group.rotation.y = Math.atan2(tx - at.x, tz - at.z);
    this.scene.add(human.group);
    this.busy.add(ai);
    const f: Fare = { ai, human, phase, x: at.x, z: at.z, tx, tz, t: 0, ride: 0 };
    this.fares.push(f);
    return f;
  }

  private drop(f: Fare) { f.human.wave(false); f.human.crouch(0); this.scene.remove(f.human.group); this.busy.delete(f.ai); }

  update(dt: number, px: number, pz: number, taxis: readonly TrafficAI[], time: number) {
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 3;
      if (this.fares.length < MAX_FARES) {
        for (const ai of taxis) {
          const v = ai.vehicle, d = Math.hypot(v.x - px, v.z - pz), bonn = inBonn(v.x, v.z); // in Bonn fahren weniger Taxis, dafür winkt dort öfter jemand
          if (this.busy.has(ai) || d < 20 || d > (bonn ? 100 : 80) || v.speed < 4 || v.wrecked) continue;
          if (hash(Math.floor(time / 3), v.x * 0.37 + v.z) > (bonn ? 0.6 : 0.12)) continue; // seltener Anlass
          const f = this.fwd(ai), r = this.right(ai), s = HAIL_AHEAD + 4;
          const at = { x: v.x + f.x * s + r.x * 4.4, z: v.z + f.z * s + r.z * 4.4 }; // Gehweg rechts vor dem Taxi
          if (bonn) { // auf dem Gehweg vor dem Taxi, nah genug an seiner Spur
            const w = bonnTown.walk?.point(at.x, at.z); if (!w) continue; const dx = w.x - v.x, dz = w.z - v.z, l = dx * f.x + dz * f.z, q = dx * r.x + dz * r.z; if (l < s - 12 || l > s + 14 || q < 1.6 || q > 7) continue;
            this.spawn(ai, w, w.x, w.z, 'hail'); break;
          }
          this.spawn(ai, at, v.x + f.x * s + r.x * 2, v.z + f.z * s + r.z * 2, 'hail');
          break;
        }
      }
    }
    for (let i = this.fares.length - 1; i >= 0; i--) {
      const f = this.fares[i], v = f.ai.vehicle, g = f.human.group;
      f.t += dt;
      const drin = f.phase === 'ride' || f.phase === 'halt'; // im Wagen: Die Figur steht noch, wo sie eingestiegen ist
      if (v.wrecked || (drin ? Math.hypot(v.x - px, v.z - pz) > 220 : Math.hypot(g.position.x - px, g.position.z - pz) > 140)) { this.drop(f); this.fares.splice(i, 1); continue; }
      const step = (tx: number, tz: number, sp: number) => {
        const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
        if (d <= 0.2) return true;
        const s = Math.min(sp, d / Math.max(dt, 1e-3));
        f.x += (dx / d) * s * dt; f.z += (dz / d) * s * dt;
        g.position.set(f.x, boden(f.x, f.z, v.group.position.y), f.z);
        const want = Math.atan2(dx, dz);
        g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 8);
        f.human.animate(s, dt);
        return false;
      };
      switch (f.phase) {
        case 'hail': { // geht zur Kante und winkt, das Taxi bremst
          const there = step(f.tx, f.tz, 1.2);
          if (there) { f.human.animate(0, dt); f.human.wave(true); g.rotation.y += Math.atan2(Math.sin(Math.atan2(v.x - f.x, v.z - f.z) - g.rotation.y), Math.cos(Math.atan2(v.x - f.x, v.z - f.z) - g.rotation.y)) * Math.min(1, dt * 6); }
          const d = Math.hypot(v.x - f.x, v.z - f.z);
          if (d < 40 && v.speed * v.speed / 11 > d - 9) { f.ai.yieldT = Math.max(f.ai.yieldT, 0.5); } // bremst vor dem Fahrgast
          if (d < 16 && v.speed < 1.2) { f.phase = 'stop'; f.t = 0; f.human.wave(false); const dr = this.door(f.ai); f.tx = dr.x; f.tz = dr.z; }
          else if (f.t > 40 || (d < 4 && v.speed > 3)) { this.drop(f); this.fares.splice(i, 1); }
          break;
        }
        case 'stop': { // Taxi wartet, Fahrgast geht zur Tür
          f.ai.yieldT = Math.max(f.ai.yieldT, 0.5);
          const dr = this.door(f.ai); f.tx = dr.x; f.tz = dr.z;
          if (step(f.tx, f.tz, SPEED)) { f.phase = 'board'; f.t = 0; }
          break;
        }
        case 'board': { // bückt sich und steigt ein
          f.ai.yieldT = Math.max(f.ai.yieldT, 0.5);
          f.human.animate(0, dt); f.human.crouch(Math.min(0.8, f.t * 1.6));
          const r = this.right(f.ai); g.rotation.y += Math.atan2(Math.sin(Math.atan2(-r.x, -r.z) - g.rotation.y), Math.cos(Math.atan2(-r.x, -r.z) - g.rotation.y)) * Math.min(1, dt * 8);
          if (f.t > 0.9) { f.human.crouch(0); g.visible = false; f.phase = 'ride'; f.t = 0; f.ride = RIDE_TIME + hash(f.x, f.z) * 20; }
          break;
        }
        case 'ride': {
          if (f.t > f.ride && v.speed > 4) {
            const fw = this.fwd(f.ai); void fw;
            f.phase = 'halt'; f.t = 0;
          }
          break;
        }
        case 'halt': { // Taxi hält am Ziel, Fahrgast steigt aus
          f.ai.yieldT = Math.max(f.ai.yieldT, 0.5);
          if (v.speed < 0.8 && f.t > 1.5) {
            const dr = this.door(f.ai); f.x = dr.x; f.z = dr.z;
            g.visible = true; g.position.set(f.x, boden(f.x, f.z, v.group.position.y), f.z); f.human.crouch(0.8);
            f.phase = 'exit'; f.t = 0;
          } else if (f.t > 12) { f.t = 0; f.phase = 'ride'; f.ride = 10; } // kein Platz zum Halten: weiter
          break;
        }
        case 'exit': {
          f.ai.yieldT = Math.max(f.ai.yieldT, 0.5);
          f.human.animate(0, dt); f.human.crouch(Math.max(0, 0.8 - f.t * 1.6));
          if (f.t > 0.9) { f.human.crouch(0); const r = this.right(f.ai), fw = this.fwd(f.ai); f.tx = f.x + r.x * 3 + fw.x * 8; f.tz = f.z + r.z * 3 + fw.z * 8; f.phase = 'leave'; f.t = 0; f.ai.yieldT = 0; }
          break;
        }
        case 'leave': {
          if (step(f.tx, f.tz, SPEED) || f.t > 14) { this.drop(f); this.fares.splice(i, 1); }
          break;
        }
      }
    }
  }
}
