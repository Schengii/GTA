import * as THREE from 'three';
import { createHuman, randomLook, type Human, type HumanOpts } from '../npc/human';

/** Ein aus dem Auto geworfener Fahrer: wird zur Seite geschleudert, bleibt kurz liegen, steht auf und rennt weg. */
export interface Ejected {
  human: Human;
  t: number;
  x: number; z: number; y: number;
  /** Wurfrichtung (Einheitsvektor) und Fluchtrichtung (Winkel) */
  dx: number; dz: number; flee: number;
}

/** So lange rennt der Fahrer nach dem Aufstehen noch mit erhobenen Händen. */
export const PANIC_TIME = 1.2;
export const THROW_TIME = 0.5, LIE_TIME = 1.2, GETUP_TIME = 0.6, FLEE_TIME = 4, THROW_DIST = 2.2;
export const TOTAL_TIME = THROW_TIME + LIE_TIME + GETUP_TIME + FLEE_TIME;

/** Verwaltet die Autoklau-Animation: Fahrer fliegt aus der Fahrertür und flieht. */
export class EjectedDrivers {
  readonly list: Ejected[] = [];
  constructor(private scene: THREE.Scene) {}

  /** Wirft einen Fahrer aus dem Auto bei (x, z) mit Fahrtrichtung `heading`; die Fahrertür liegt links. `look`: Aussehen des echten Fahrers (Beruf des Fahrzeugs), sonst zufällig. */
  spawn(x: number, z: number, y: number, heading: number, rnd: () => number = Math.random, look?: HumanOpts): Ejected {
    const human = createHuman(look ?? randomLook());
    const s = Math.sin(heading), c = Math.cos(heading);
    const e: Ejected = { human, t: 0, x, z, y, dx: c, dz: -s, flee: heading + Math.PI / 2 + (rnd() - 0.5) * 1.2 };
    human.group.position.set(x, y, z);
    human.group.rotation.y = Math.atan2(-c, s); // blickt zum Auto
    this.scene.add(human.group);
    this.list.push(e);
    return e;
  }

  update(dt: number, ground: (x: number, z: number, y: number) => number = (_x, _z, y) => y) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i], h = e.human;
      e.t += dt;
      if (e.t < THROW_TIME) {
        const k = e.t / THROW_TIME;
        e.x += e.dx * (THROW_DIST / THROW_TIME) * dt; e.z += e.dz * (THROW_DIST / THROW_TIME) * dt;
        h.fall(Math.min(1, k * 1.6));
        h.animate(0, dt);
      } else if (e.t < THROW_TIME + LIE_TIME) {
        h.fall(1);
      } else if (e.t < THROW_TIME + LIE_TIME + GETUP_TIME) {
        h.fall(1 - (e.t - THROW_TIME - LIE_TIME) / GETUP_TIME);
        h.handsUp((e.t - THROW_TIME - LIE_TIME) / GETUP_TIME); // steht mit erhobenen Händen auf
        h.animate(0, dt);
        h.group.rotation.y += (e.flee - h.group.rotation.y) * Math.min(1, dt * 6);
      } else {
        h.fall(0);
        h.handsUp(Math.max(0, 1 - (e.t - THROW_TIME - LIE_TIME - GETUP_TIME) / PANIC_TIME)); // rennt zuerst mit erhobenen Händen davon
        h.group.rotation.y = e.flee;
        e.x += Math.sin(e.flee) * 5 * dt; e.z += Math.cos(e.flee) * 5 * dt;
        h.animate(5, dt);
      }
      e.y = ground(e.x, e.z, e.y + 0.5);
      h.group.position.set(e.x, e.y, e.z);
      if (e.t >= TOTAL_TIME) { this.scene.remove(h.group); this.list.splice(i, 1); }
    }
  }

  clear() { for (const e of this.list) this.scene.remove(e.human.group); this.list.length = 0; }
}
