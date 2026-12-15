import * as THREE from 'three';
import { createHuman, randomLook, type Human } from '../npc/human';
import { SIDEWALK_H } from '../world/city';
import { TRAM_STOPS, TRAM_STOP_SIDE, tramPoint } from '../world/tramRoute';
import type { Tram } from './tram';

/** Fahrgäste an den Straßenbahnhaltestellen (nachgeladen): Wartende steigen beim Halt ein, Aussteiger gehen weg, Nachzügler kommen. */

type State = 'wait' | 'board' | 'leave';
interface Person { human: Human; state: State; x: number; z: number; tx: number; tz: number; t: number }
interface StopState { people: Person[]; tram: Tram | null; refill: number }

const hash = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const SPEED = 1.6, NEAR = 120, FAR = 150, MAX_WAIT = 3;

/** Lage der Haltestelle i: Gleismitte, Fahrtrichtung (Einheitsvektor), Seitenvektor zur Türseite (rechts). */
function frame(i: number) {
  const p = tramPoint(TRAM_STOPS[i].s), h = p.heading;
  return { x: p.x, z: p.z, ax: Math.sin(h), az: Math.cos(h), sx: -Math.cos(h), sz: Math.sin(h) };
}

export class TramPassengers {
  private stops = new Map<number, StopState>();
  constructor(private scene: THREE.Scene) {}

  get count() { let n = 0; for (const s of this.stops.values()) n += s.people.length; return n; }

  private make(x: number, z: number, state: State, tx: number, tz: number): Person {
    const human = createHuman(randomLook());
    human.group.position.set(x, SIDEWALK_H, z);
    human.group.rotation.y = Math.atan2(tx - x, tz - z);
    this.scene.add(human.group);
    return { human, state, x, z, tx, tz, t: 0 };
  }
  private drop(p: Person) { this.scene.remove(p.human.group); }

  /** Wartestelle k an Haltestelle i (auf dem Gehweg, entlang der Strecke aufgereiht). */
  private spot(i: number, k: number) {
    const f = frame(i), off = (k - 1) * 1.3, side = TRAM_STOP_SIDE - 0.6;
    return { x: f.x + f.sx * side + f.ax * off, z: f.z + f.sz * side + f.az * off, f };
  }

  update(dt: number, px: number, pz: number, trams: readonly Tram[]) {
    TRAM_STOPS.forEach((_, i) => {
      const f = frame(i);
      const d = Math.hypot(f.x - px, f.z - pz);
      let st = this.stops.get(i);
      if (d > FAR) { if (st) { st.people.forEach((p) => this.drop(p)); this.stops.delete(i); } return; }
      if (d > NEAR) return;
      if (!st) {
        st = { people: [], tram: null, refill: 0 };
        this.stops.set(i, st);
        for (let k = 0, n = 1 + Math.floor(hash(f.x, f.z) * 3); k < n; k++) {
          const w = this.spot(i, k);
          st.people.push(this.make(w.x, w.z, 'wait', f.x, f.z));
        }
      }
      // Hält eine Bahn hier?
      const at = trams.find((t) => t.dwell > 0.5 && t.nextStop === i && t.speed < 0.5) ?? null;
      if (at && st.tram !== at) {
        st.tram = at;
        const door = (x: number, z: number) => { // Tür des nächsten Wagens auf der Türseite
          const c = at.cars.reduce((b, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(b.x - x, b.z - z) ? q : b));
          return { x: c.x + f.sx * 1.7, z: c.z + f.sz * 1.7, c };
        };
        for (const p of st.people) if (p.state === 'wait') { const dr = door(p.x, p.z); p.state = 'board'; p.tx = dr.x; p.tz = dr.z; p.t = 0; }
        for (let k = 0, n = Math.floor(hash(f.x + at.s, f.z) * 3) + 1; k < n; k++) { // Aussteiger
          const c = at.cars[Math.floor(hash(k, f.x + at.s) * at.cars.length)] ?? at.cars[0];
          const away = 7 + k * 2.5, dir = hash(k, f.z) < 0.5 ? -1 : 1;
          st.people.push(this.make(c.x + f.sx * 1.7 + f.ax * (k - 0.5) * 0.6, c.z + f.sz * 1.7 + f.az * (k - 0.5) * 0.6, 'leave', f.x + f.sx * (TRAM_STOP_SIDE + 3) + f.ax * dir * away, f.z + f.sz * (TRAM_STOP_SIDE + 3) + f.az * dir * away));
        }
      } else if (!at && st.tram) { // Bahn ist weg: wer noch unterwegs zur Tür war, ist mitgefahren; Nachzügler kommen später
        st.tram = null;
        st.refill = 12 + hash(f.z, d) * 14;
        st.people = st.people.filter((p) => { if (p.state !== 'board') return true; this.drop(p); return false; });
      }
      if (!at && st.refill > 0 && (st.refill -= dt) <= 0 && st.people.filter((p) => p.state === 'wait').length < MAX_WAIT) {
        const k = st.people.length % MAX_WAIT, w = this.spot(i, k);
        st.people.push(this.make(w.x + f.ax * 20, w.z + f.az * 20, 'leave', w.x, w.z)); // kommt gelaufen und bleibt stehen
        st.people[st.people.length - 1].t = -1; // Merker: Nachzügler (bleibt am Ziel stehen)
      }
      for (let k = st.people.length - 1; k >= 0; k--) {
        const p = st.people[k], g = p.human.group;
        p.human.setFar(Math.hypot(p.x - px, p.z - pz) > 40);
        if (p.state === 'wait') { p.human.animate(0, dt); continue; }
        const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
        if (p.t >= 0) p.t += dt;
        if (dist > 0.25) {
          const sp = Math.min(dist / Math.max(dt, 1e-3), SPEED);
          p.x += (dx / dist) * sp * dt; p.z += (dz / dist) * sp * dt;
          g.position.set(p.x, SIDEWALK_H, p.z);
          const want = Math.atan2(dx, dz);
          g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 8);
          p.human.animate(sp, dt);
        } else if (p.state === 'board' || p.t >= 0) { this.drop(p); st.people.splice(k, 1); continue; } // eingestiegen bzw. Aussteiger weit genug weg
        else { p.state = 'wait'; p.t = 0; p.human.animate(0, dt); } // Nachzügler steht an der Haltestelle
        if (p.state === 'leave' && p.t > 30) { this.drop(p); st.people.splice(k, 1); }
      }
    });
  }
}
