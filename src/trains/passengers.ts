import type * as THREE from 'three';
import { PLAT_H, RAIL_H, RAIL_TOP, STATIONS, boardSide, railGround, stationX } from '../world/rail';
import { PaxFlow } from './paxFlow';
import { DOOR_Z, FLOOR } from './train';
/** Was die Fahrgäste vom Zug wissen müssen (`TrainSystem`). */
export interface PaxTrain {
  trackZ: number; track: number; speed: number;
  service: { stops: readonly number[] };
  atStation: unknown;
  /** Türstellung 0..1. */
  doors?: number;
  cars: { x: number; z: number; spec: { length: number } }[];
}

interface StationState { flow: PaxFlow; active: boolean; handled: boolean; refill: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Fahrgäste auf den Bahnsteigen: Aussteiger verlassen den Zug durch die offenen Türen, dann steigen die Wartenden ein, Nachzügler kommen später. */
export class TrainPassengers {
  private st: StationState[] = [];
  get count() { return this.st.reduce((n, s) => n + s.flow.people.length, 0); }
  /** Alle Fahrgäste (für Tests und Bilder). */
  get people() { return this.st.flatMap((s) => s.flow.people); }

  /** `crowd`: mehr Andrang (Hauptbahnhof). */
  constructor(private scene: THREE.Scene, private crowd = 1) {}

  update(dt: number, px: number, pz: number, train: PaxTrain) {
    const TZ = train.trackZ;
    STATIONS.forEach((station, i) => {
      const side = boardSide(i), sx = stationX(station);
      const s = (this.st[i] ??= {
        flow: new PaxFlow(this.scene, (a, lat) => { const x = a, z = TZ + side * lat; return { x, z, y: lat < 2 ? RAIL_H + PLAT_H : Math.max(RAIL_H, railGround(x, z)) }; }, () => RAIL_H + RAIL_TOP + FLOOR),
        active: false, handled: false, refill: 0,
      });
      const { flow } = s, clear = () => { flow.clear(); s.active = false; s.handled = false; };
      if (!train.service.stops.includes(i)) { clear(); return; } // hier hält die Linie nicht
      const near = Math.abs(sx - px) < 200 && Math.abs(TZ - pz) < 200;
      if (!near) { if (Math.abs(sx - px) > 280) clear(); return; }
      if (!s.active) { // Bahnsteig besetzen, zwischen Leitstreifen und Möbeln
        s.active = true;
        for (let k = 0, n = Math.round((4 + Math.floor(Math.random() * 4)) * this.crowd); k < n; k++) flow.waiting(sx + rnd(-18, 18), rnd(2.7, 3.5));
      }
      const here = train.atStation === station;
      if (here && !s.handled) {
        s.handled = true;
        flow.arrive(train.cars.flatMap((c) => [c.x - DOOR_Z, c.x + DOOR_Z]), 2 + Math.floor(Math.random() * 4 * this.crowd), (a) => [sx + (a < sx ? -1 : 1) * 23.2, rnd(2.8, 3.5)]);
      } else if (!here && s.handled && train.speed > 0.3) {
        s.handled = false; s.refill = rnd(8, 18);
        flow.depart();
      }
      if (!here && s.refill > 0 && (s.refill -= dt) <= 0 && flow.people.filter((p) => p.state === 'wait').length < 7) flow.comes(sx + (Math.random() < 0.5 ? -23.2 : 23.2), sx + rnd(-16, 16), rnd(2.7, 3.5));
      flow.step(dt, here ? train.doors ?? 1 : 0);
    });
  }
}
