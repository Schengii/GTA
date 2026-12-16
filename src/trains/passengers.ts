import * as THREE from 'three';
import { createHuman, randomLook, type Human, type HumanOpts } from '../npc/human';
import { RAIL_H, STATIONS, stationX } from '../world/rail';
/** Was die Fahrgäste vom Zug wissen müssen (`TrainSystem` und, für Gleis 3 im Hauptbahnhof, der Regionalzug der Bodenstrecke). */
/** Aussehen der Fahrgäste je Linie: Strand sommerlich, Militärbasis Uniform, Nordberge Outdoorjacken, sonst gemischt. */
export function themedLook(code: string | undefined): HumanOpts {
  const look = randomLook();
  if (code === 'R3') return { ...look, shortSleeves: true, shorts: Math.random() < 0.6, shirt: [0xf2c14e, 0x4cc3d9, 0xf08a1c, 0xf2f2f2][Math.floor(Math.random() * 4)] };
  if (code === 'R2') return { ...look, shirt: 0x4a5a32, pants: 0x3b4a2a, shoes: 0x1c1c1c, shortSleeves: false, shorts: false };
  if (code === 'R5') return { ...look, shirt: [0xd04a4a, 0xe8892b, 0x2f6f4a, 0x2b4a7a][Math.floor(Math.random() * 4)], shortSleeves: false, shorts: false, shoes: 0x3a2a1a };
  return look;
}
/** Linienkürzel aus der Zugbezeichnung ("R3 → Strand"), sonst undefined. */
export const lineCode = (label: string) => /^R\d/.test(label) ? label.slice(0, 2) : undefined;

export interface PaxTrain {
  /** Linie, für die die Wartenden angezogen sind (Regionallinien). */
  code?: string;
  trackZ: number; track: number; speed: number;
  service: { stops: readonly number[] };
  atStation: unknown;
  cars: { x: number; z: number; spec: { length: number } }[];
}

type State = 'wait' | 'board' | 'leave';
interface Person { human: Human; x: number; z: number; tx: number; tz: number; state: State; /** nach der Ankunft: weg oder stehen bleiben */ then: 'drop' | 'wait'; t: number }
interface StationState { people: Person[]; active: boolean; handled: boolean; refill: number }

const SPEED = 1.6;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Fahrgäste auf den Bahnsteigen: Wartende steigen beim Halt ein, Aussteiger verlassen den Bahnsteig, Nachzügler kommen später. */
export class TrainPassengers {
  private st: StationState[] = STATIONS.map(() => ({ people: [], active: false, handled: false, refill: 0 }));
  get count() { return this.st.reduce((n, s) => n + s.people.length, 0); }

  private code: string | undefined;
  /** Mehr Andrang (Hauptbahnhof). */
  constructor(private scene: THREE.Scene, private crowd = 1) {}

  private make(x: number, z: number, tx: number, tz: number, state: State, then: 'drop' | 'wait'): Person {
    const human = createHuman(themedLook(this.code));
    human.group.position.set(x, RAIL_H + 0.05, z);
    human.group.rotation.y = Math.atan2(tx - x, tz - z);
    this.scene.add(human.group);
    return { human, x, z, tx, tz, state, then, t: 0 };
  }

  private drop(p: Person) { this.scene.remove(p.human.group); }

  update(dt: number, px: number, pz: number, train: PaxTrain) {
    this.code = train.code;
    const TZ = train.trackZ, pick = () => (train.track > 0 ? -1 : 1); // immer auf der Seite des Mittelbahnsteigs (Gleis 1 hält an Gleis 1 und 2)n nur auf der Seite des Mittelbahnsteigs
    STATIONS.forEach((station, i) => {
      const s = this.st[i], sx = stationX(station);
      if (!train.service.stops.includes(i)) { s.people.forEach((p) => this.drop(p)); s.people = []; s.active = false; return; } // hier hält die Linie nicht
      const near = Math.abs(sx - px) < 200 && Math.abs(TZ - pz) < 200;
      if (!near && Math.abs(sx - px) > 280) { s.people.forEach((p) => this.drop(p)); s.people = []; s.active = false; return; }
      if (!near) return;
      if (!s.active) { // Bahnsteig besetzen
        s.active = true;
        for (let k = 0, n = Math.round((4 + Math.floor(Math.random() * 4)) * this.crowd); k < n; k++) {
          const x = sx + rnd(-18, 18), z = TZ + pick() * rnd(3.3, 4.6);
          s.people.push(this.make(x, z, x, z + (z > TZ ? -1 : 1), 'wait', 'wait'));
        }
      }
      const here = train.atStation === station;
      if (here && !s.handled) { // Zug steht: Wartende gehen zur nächsten Tür, einige steigen aus
        s.handled = true;
        for (const p of s.people) {
          if (p.state !== 'wait') continue;
          const car = train.cars.reduce((b, c) => (Math.abs(c.x - p.x) < Math.abs(b.x - p.x) ? c : b));
          const side = p.z > car.z ? 1 : -1;
          p.tx = car.x + (Math.random() < 0.5 ? -1 : 1) * (car.spec.length / 2 - 1.9); p.tz = car.z + side * 1.7; p.state = 'board'; p.t = 0;
        }
        for (let k = 0, n = Math.floor(Math.random() * 4 * this.crowd); k < n; k++) {
          const car = train.cars[Math.floor(Math.random() * train.cars.length)], side = TZ + pick() * 4 > car.z ? 1 : -1; // zum Bahnsteig hin
          const dx = car.x + (Math.random() < 0.5 ? -1 : 1) * (car.spec.length / 2 - 1.9);
          s.people.push(this.make(dx, car.z + side * 1.7, sx + (Math.random() < 0.5 ? -1 : 1) * 25, car.z + side * rnd(3.4, 4.4), 'leave', 'drop'));
        }
      } else if (!here && s.handled && train.speed > 1) {
        s.handled = false;
        s.refill = rnd(8, 18);
        s.people = s.people.filter((p) => { if (p.state !== 'board') return true; this.drop(p); return false; }); // Zug fährt ab: wer noch unterwegs war, ist weg
      }
      if (!here && s.refill > 0 && (s.refill -= dt) <= 0 && s.people.filter((p) => p.state === 'wait').length < 7) {
        const side = pick(), z = TZ + side * rnd(3.3, 4.6), x = sx + rnd(-16, 16);
        s.people.push(this.make(sx + (Math.random() < 0.5 ? -26 : 26), z, x, z, 'leave', 'wait'));
      }
      for (let k = s.people.length - 1; k >= 0; k--) {
        const p = s.people[k], g = p.human.group;
        const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
        p.human.setFar(Math.hypot(p.x - px, p.z - pz) > 40);
        if (p.state === 'wait') { p.human.animate(0, dt); continue; }
        p.t += dt;
        if (d > 0.25) {
          const sp = Math.min(d / Math.max(dt, 1e-3), SPEED);
          p.x += (dx / d) * sp * dt; p.z += (dz / d) * sp * dt;
          g.position.set(p.x, RAIL_H + 0.05, p.z);
          const want = Math.atan2(dx, dz);
          g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 8);
          p.human.animate(sp, dt);
        } else if (p.state === 'board' || p.then === 'drop') { this.drop(p); s.people.splice(k, 1); continue; }
        else { p.state = 'wait'; p.t = 0; }
        if (p.state === 'leave' && p.t > 25) { this.drop(p); s.people.splice(k, 1); }
      }
    });
  }
}
