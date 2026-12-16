/**
 * Fahrgäste auf den Bahnsteigen der Ring- und Regionalbahn-Haltestellen (nachgeladen): nahe dem Spieler warten ein paar Leute,
 * beim Halt steigen sie an der nächsten Tür ein, einige steigen aus und gehen zum Bahnsteigende. Der Hauptbahnhof (Gleis 3) hat `TrainPassengers`.
 */
import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import { lineCode, themedLook } from './passengers';
import { pathAt } from '../world/ringLine';
import type { RingLike } from './ringTrain';

const PLATFORM_HALF = 24, TOP = 0.62, SPEED = 1.6, NEAR = 110, FAR = 170;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

type State = 'wait' | 'board' | 'leave';
interface Person { human: Human; a: number; lat: number; ta: number; tl: number; state: State; drop: boolean; t: number }
interface StationState { people: Person[]; active: boolean; handled: boolean; refill: number }

export class PlatformPax {
  private st = new Map<string, StationState>();
  constructor(private scene: THREE.Scene) {}

  get count() { let n = 0; for (const s of this.st.values()) n += s.people.length; return n; }

  private remove(p: Person) { this.scene.remove(p.human.group); }
  private clear(s: StationState) { s.people.forEach((p) => this.remove(p)); s.people = []; s.active = false; s.handled = false; }

  update(dt: number, px: number, pz: number, trains: readonly RingLike[]) {
    trains.forEach((train) => train.stations.forEach((station, i) => {
      if ((station as { ground?: boolean }).ground) return; // Bahnsteig der Hauptbahn: dort gibt es `TrainPassengers`
      const key = `${train.label}:${i}`;
      let s = this.st.get(key);
      if (!s) this.st.set(key, s = { people: [], active: false, handled: false, refill: 0 });
      const d = Math.hypot(station.ex - px, station.ez - pz);
      if (d > FAR) { if (s.active) this.clear(s); return; }
      if (d > NEAR && !s.active) return;
      const path = train.path, sS = station.s, p0 = pathAt(path, sS);
      const inner = (station.ex - p0.x) * Math.cos(p0.heading) - (station.ez - p0.z) * Math.sin(p0.heading) >= 0 ? 1 : -1;
      const tx = Math.sin(p0.heading), tz = Math.cos(p0.heading);
      const pos = (a: number, lat: number) => { const q = pathAt(path, sS + a); return { x: q.x + Math.cos(q.heading) * inner * lat, y: q.y + TOP, z: q.z - Math.sin(q.heading) * inner * lat }; };
      const make = (a: number, lat: number, ta: number, tl: number, state: State, drop: boolean): Person => {
        const human = createHuman(themedLook(lineCode(train.label)));
        const q = pos(a, lat);
        human.group.position.set(q.x, q.y, q.z);
        this.scene.add(human.group);
        return { human, a, lat, ta, tl, state, drop, t: 0 };
      };
      if (!s.active) {
        s.active = true;
        for (let k = 0, n = 3 + Math.floor(Math.random() * 3) + (station.name.startsWith('Ring') ? 2 : 0); k < n; k++) { const a = rnd(-18, 18), l = rnd(2.4, 3.8); s.people.push(make(a, l, a, l, 'wait', false)); }
      }
      const here = train.waitingAt(i);
      const carA = (c: { x: number; z: number }) => (c.x - p0.x) * tx + (c.z - p0.z) * tz;
      if (here && !s.handled) { // Zug steht: Wartende gehen zur nächsten Tür, einige steigen aus
        s.handled = true;
        const cars = here.cars;
        for (const p of s.people) {
          if (p.state !== 'wait') continue;
          const c = cars.reduce((b, q) => (Math.abs(carA(q) - p.a) < Math.abs(carA(b) - p.a) ? q : b));
          p.ta = carA(c) + (Math.random() < 0.5 ? -1 : 1) * (c.spec.length / 2 - 1.9); p.tl = 1.7; p.state = 'board'; p.t = 0;
        }
        for (let k = 0, n = Math.floor(Math.random() * 4); k < n; k++) {
          const c = cars[Math.floor(Math.random() * cars.length)], a = carA(c) + (Math.random() < 0.5 ? -1 : 1) * (c.spec.length / 2 - 1.9);
          s.people.push(make(a, 1.7, (a < 0 ? -1 : 1) * rnd(PLATFORM_HALF - 3, PLATFORM_HALF), rnd(2.4, 3.6), 'leave', true));
        }
      } else if (!here && s.handled && train.speed > 1) {
        s.handled = false; s.refill = rnd(8, 18);
        s.people = s.people.filter((p) => { if (p.state !== 'board') return true; this.remove(p); return false; });
      }
      if (!here && s.refill > 0 && (s.refill -= dt) <= 0 && s.people.filter((p) => p.state === 'wait').length < 6) {
        const l = rnd(2.4, 3.8), a = rnd(-14, 14);
        s.people.push(make((Math.random() < 0.5 ? -1 : 1) * (PLATFORM_HALF - 1), l, a, l, 'leave', false));
      }
      for (let k = s.people.length - 1; k >= 0; k--) {
        const p = s.people[k], g = p.human.group;
        const q0 = pos(p.a, p.lat);
        p.human.setFar(Math.hypot(q0.x - px, q0.z - pz) > 40);
        if (p.state === 'wait') { p.human.animate(0, dt); continue; }
        p.t += dt;
        const da = p.ta - p.a, dl = p.tl - p.lat, dist = Math.hypot(da, dl);
        if (dist > 0.25) {
          const sp = Math.min(dist / Math.max(dt, 1e-3), SPEED);
          p.a += (da / dist) * sp * dt; p.lat += (dl / dist) * sp * dt;
          const q = pos(p.a, p.lat), n = pos(p.a + (da / dist) * 0.5, p.lat + (dl / dist) * 0.5);
          g.position.set(q.x, q.y, q.z);
          const want = Math.atan2(n.x - q.x, n.z - q.z);
          g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 8);
          p.human.animate(sp, dt);
        } else if (p.state === 'board' || p.drop) { this.remove(p); s.people.splice(k, 1); continue; }
        else { p.state = 'wait'; p.t = 0; }
        if (p.state === 'leave' && p.t > 25) { this.remove(p); s.people.splice(k, 1); }
      }
    }));
  }
}
