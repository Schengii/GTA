import type * as THREE from 'three';
import { createHuman, randomLook, type Human } from '../npc/human';

/**
 * Ein- und Aussteigen am Bahnsteig (nachgeladen, gemeinsam für Regionalzug und Ringbahn). Koordinaten: `a` längs des Gleises,
 * `lat` Abstand von der Gleismitte zur Bahnsteigseite hin. Aussteiger stehen schon im Gang, warten, bis die Türen offen sind, und
 * gehen durch die Tür hinaus; Wartende stellen sich neben die Tür, lassen erst aussteigen und laufen dann in den Wagen.
 */
export interface Spot { x: number; y: number; z: number }
type Point = [a: number, lat: number];
export interface Walker { human: Human; a: number; lat: number; way: Point[]; state: 'wait' | 'board' | 'leave'; /** am Ziel verschwinden */ drop: boolean; delay: number; t: number; /** Tür (a) beim Ein- und Aussteigen */ door: number }

const SPEED = 1.6;
/** Ab dieser Türstellung geht jemand hindurch; Außenkante des Wagens und Platz neben der Tür (m von der Gleismitte); halbe Türbreite. */
export const DOOR_OPEN = 0.85, CAR_EDGE = 1.5, QUEUE_LAT = 2.35, DOOR_HALF = 0.55;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Höhe an der Kante: 0 = Bahnsteig, 1 = Wagenboden (weich über die Türschwelle). */
export const stepIn = (lat: number) => { const k = Math.max(0, Math.min(1, (CAR_EDGE + 0.35 - lat) / 0.5)); return k * k * (3 - 2 * k); };

export class PaxFlow {
  readonly people: Walker[] = [];
  /** `at`: Ort zu (a, lat), Höhe des Bahnsteigs; `floor`: Höhe des Wagenbodens dort. */
  constructor(private scene: THREE.Object3D, private at: (a: number, lat: number) => Spot, private floor: (a: number) => number) {}

  private place(p: Walker) {
    const q = this.at(p.a, p.lat), k = stepIn(p.lat);
    p.human.group.position.set(q.x, k > 0 ? q.y + (this.floor(p.a) - q.y) * k : q.y, q.z);
    return q;
  }
  private face(p: Walker, a: number, lat: number, k = 1) {
    const d = Math.hypot(a - p.a, lat - p.lat) || 1, q = this.at(p.a, p.lat), n = this.at(p.a + (a - p.a) / d * 0.5, p.lat + (lat - p.lat) / d * 0.5);
    const g = p.human.group, turn = Math.atan2(n.x - q.x, n.z - q.z) - g.rotation.y;
    g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
  }
  private make(a: number, lat: number, way: Point[], state: Walker['state'], drop: boolean, door = NaN, delay = 0): Walker {
    const p: Walker = { human: createHuman(randomLook()), a, lat, way, state, drop, delay, t: 0, door };
    this.place(p);
    if (way.length) this.face(p, way[0][0], way[0][1]); else this.face(p, a, 0);
    this.scene.add(p.human.group);
    this.people.push(p);
    return p;
  }
  private remove(p: Walker) { this.scene.remove(p.human.group); const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1); }
  clear() { for (const p of [...this.people]) this.remove(p); }

  /** Wartender am Bahnsteig, Blick zum Gleis. */
  waiting(a: number, lat: number) { this.make(a, lat, [], 'wait', false); }
  /** Nachzügler: kommt vom Bahnsteigende und wartet. */
  comes(from: number, a: number, lat: number) { this.make(from, lat, [[a, lat]], 'leave', false); }

  /** Der Zug steht: `doors` = Lage der Türen, `out` = Zahl der Aussteiger, `exit` = Weg vom Bahnsteig für jemanden, der bei `a` aussteigt, `board`: Darf jemand einsteigen (nicht an der Endstation)? */
  arrive(doors: readonly number[], out: number, exit: (a: number) => Point, board = true) {
    if (!doors.length) return;
    for (const p of this.people) {
      if (p.state !== 'wait' || !board) continue;
      const door = doors.reduce((b, d) => (Math.abs(d - p.a) < Math.abs(b - p.a) ? d : b)), side = p.a < door ? -1 : 1, inside = Math.random() < 0.5 ? -1 : 1;
      p.state = 'board'; p.t = 0; p.door = door; p.drop = true;
      p.way = [[door + side * rnd(0.95, 1.5), QUEUE_LAT + rnd(0, 0.35)], [door, QUEUE_LAT - 0.25], [door, 0.2], [door + inside * rnd(1.2, 2), 0]];
    }
    const start = Math.floor(Math.random() * doors.length);
    for (let k = 0; k < out; k++) {
      const door = doors[(start + k) % doors.length], side = Math.random() < 0.5 ? -1 : 1, nth = Math.floor(k / doors.length);
      this.make(door + side * (0.35 + nth * 0.7), nth ? 0 : 0.35, [[door, 0.3], [door, QUEUE_LAT + 0.3], exit(door)], 'leave', true, door, nth * 1.1 + rnd(0, 0.5));
    }
  }

  /** Der Zug fährt ab: Wer drin ist, fährt mit; wer es nicht geschafft hat, tritt zurück und wartet weiter. */
  depart() {
    for (const p of [...this.people]) {
      if (p.lat < CAR_EDGE + 0.1) { this.remove(p); continue; }
      if (p.state === 'board') { p.state = 'leave'; p.drop = false; p.t = 0; p.way = [[p.a, rnd(2.8, 3.4)]]; p.door = NaN; }
    }
  }

  /** Darf `p` jetzt durch die Tür? Türen offen, erst aussteigen lassen, immer nur einer in der Öffnung. */
  private mayPass(p: Walker, doors: number) {
    if (doors < DOOR_OPEN) return false;
    return !this.people.some((q) => q !== p && q.door === p.door && ((q.state === 'leave' && p.state === 'board' && q.lat < QUEUE_LAT) || (q.lat > 0.5 && q.lat < QUEUE_LAT - 0.3 && q.lat !== p.lat)));
  }

  step(dt: number, doors: number) {
    for (const p of [...this.people]) {
      if (p.state === 'wait') { p.human.animate(0, dt); continue; }
      p.t += dt;
      if (p.state === 'leave' && !Number.isNaN(p.door) && p.lat < CAR_EDGE && doors >= DOOR_OPEN) p.delay -= dt;
      const next = p.way[0];
      if (!next) { if (p.drop) this.remove(p); else { p.state = 'wait'; p.t = 0; this.face(p, p.a, 0); } continue; }
      const da = next[0] - p.a, dl = next[1] - p.lat, d = Math.hypot(da, dl), outside = p.lat >= CAR_EDGE + 0.1, goesIn = next[1] < CAR_EDGE;
      // an der Schwelle warten: draußen vor dem Einsteigen, drinnen vor dem Aussteigen
      const crosses = !Number.isNaN(p.door) && outside === goesIn, before = p.state === 'board' && p.way.length === 3 && Math.abs(p.a - p.door) > 0.4;
      if ((crosses && !(p.lat < QUEUE_LAT - 0.4 && p.lat > 0.6) && !this.mayPass(p, doors)) || (before && !this.mayPass(p, doors)) || (p.state === 'leave' && p.delay > 0)) {
        this.face(p, crosses ? next[0] : p.door, before ? 0 : next[1], Math.min(1, dt * 6)); p.human.animate(0, dt); this.place(p); continue;
      }
      if (d < 0.12) { p.way.shift(); continue; }
      const sp = Math.min(d / Math.max(dt, 1e-3), SPEED);
      this.face(p, next[0], next[1], Math.min(1, dt * 8));
      p.a += (da / d) * sp * dt; p.lat += (dl / d) * sp * dt;
      this.place(p);
      p.human.animate(sp, dt);
      if (p.state === 'leave' && p.t > 45) this.remove(p);
    }
  }
}
