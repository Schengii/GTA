/**
 * Fahrgäste auf den Bahnsteigen der Ringbahn-Haltestellen (nachgeladen): nahe dem Spieler warten ein paar Leute, beim Halt
 * steigen erst einige aus, dann die Wartenden ein (`paxFlow.ts`). Der Hauptbahnhof hat `TrainPassengers`.
 */
import type * as THREE from 'three';
import { pathAt } from '../world/ringLine';
import { PaxFlow } from './paxFlow';
import type { RingLike } from './ringTrain';
import { DOOR_Z, FLOOR } from './train';

const PLATFORM_HALF = 24, TOP = 0.65, NEAR = 110, FAR = 170;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface StationState { flow: PaxFlow; active: boolean; handled: boolean; refill: number }

export class PlatformPax {
  private st = new Map<string, StationState>();
  constructor(private scene: THREE.Scene) {}

  get count() { let n = 0; for (const s of this.st.values()) n += s.flow.people.length; return n; }

  update(dt: number, px: number, pz: number, trains: readonly RingLike[]) {
    trains.forEach((train) => train.stations.forEach((station, i) => {
      if ((station as { ground?: boolean }).ground) return; // Bahnsteig der Hauptbahn: dort gibt es `TrainPassengers`
      const key = `${train.label}:${i}`, d = Math.hypot(station.ex - px, station.ez - pz);
      let s = this.st.get(key);
      if (d > FAR) { if (s?.active) { s.flow.clear(); s.active = s.handled = false; } return; }
      if (d > NEAR && !s?.active) return;
      const path = train.path, sS = station.s, p0 = pathAt(path, sS);
      if (!s) {
        const inner = (station.ex - p0.x) * Math.cos(p0.heading) - (station.ez - p0.z) * Math.sin(p0.heading) >= 0 ? 1 : -1;
        const flow = new PaxFlow(this.scene, (a, lat) => { const q = pathAt(path, sS + a); return { x: q.x + Math.cos(q.heading) * inner * lat, y: q.y + TOP, z: q.z - Math.sin(q.heading) * inner * lat }; }, (a) => pathAt(path, sS + a).y + FLOOR);
        this.st.set(key, s = { flow, active: false, handled: false, refill: 0 });
      }
      const { flow } = s;
      if (!s.active) {
        s.active = true;
        for (let k = 0, n = 3 + Math.floor(Math.random() * 3) + (station.name.startsWith('Ring') ? 2 : 0); k < n; k++) flow.waiting(rnd(-18, 18), rnd(2.4, 3.8));
      }
      const here = train.waitingAt(i);
      if (here && !s.handled) {
        s.handled = true;
        const tx = Math.sin(p0.heading), tz = Math.cos(p0.heading);
        flow.arrive(here.cars.flatMap((c) => { const a = (c.x - p0.x) * tx + (c.z - p0.z) * tz; return [a - DOOR_Z, a + DOOR_Z]; }), 2 + Math.floor(Math.random() * 3), (a) => [(a < 0 ? -1 : 1) * rnd(PLATFORM_HALF - 3, PLATFORM_HALF), rnd(2.4, 3.6)]);
      } else if (!here && s.handled && train.speed > 0.3) {
        s.handled = false; s.refill = rnd(8, 18);
        flow.depart();
      }
      if (!here && s.refill > 0 && (s.refill -= dt) <= 0 && flow.people.filter((p) => p.state === 'wait').length < 6) flow.comes((Math.random() < 0.5 ? -1 : 1) * (PLATFORM_HALF - 1), rnd(-14, 14), rnd(2.4, 3.8));
      flow.step(dt, here ? here.doors ?? 1 : 0);
    }));
  }
}
