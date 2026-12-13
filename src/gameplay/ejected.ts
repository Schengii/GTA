import * as THREE from 'three';
import { createHuman, randomLook, type Human, type HumanOpts } from '../npc/human';

/** Ein aus dem Auto geworfener Fahrer: wird zur Seite geschleudert, bleibt kurz liegen, steht auf und rennt weg. */
export interface Ejected {
  human: Human;
  t: number;
  x: number; z: number; y: number;
  /** Wurfrichtung (Einheitsvektor) und Fluchtrichtung (Winkel) */
  dx: number; dz: number; flee: number;
  /** Abwurf vom Zweirad: Flug in hohem Bogen mit Tempo (vx, vz) und Scheitelhöhe `h`, danach längeres Liegen. */
  fling?: { vx: number; vz: number; h: number };
}

/** So lange rennt der Fahrer nach dem Aufstehen noch mit erhobenen Händen. */
export const PANIC_TIME = 1.2;
export const THROW_TIME = 0.5, LIE_TIME = 1.2, GETUP_TIME = 0.6, FLEE_TIME = 4, THROW_DIST = 2.2;
export const FLING_TIME = 0.75, FLING_LIE_TIME = 2.6;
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

  /** Fahrer eines gerammten Zweirads: fliegt in Stoßrichtung durch die Luft. */
  fling(x: number, z: number, y: number, vx: number, vz: number, look?: HumanOpts, rnd: () => number = Math.random): Ejected {
    const speed = Math.hypot(vx, vz) || 1;
    const e = this.spawn(x, z, y, Math.atan2(vx, vz), rnd, look);
    e.dx = vx / speed; e.dz = vz / speed; e.flee = Math.atan2(vx, vz) + (rnd() - 0.5) * 2;
    const k = Math.min(1, speed / 25);
    e.fling = { vx: e.dx * (3 + 9 * k), vz: e.dz * (3 + 9 * k), h: 0.8 + 1.8 * k };
    e.human.group.rotation.y = Math.atan2(-e.dx, -e.dz); // fällt nach hinten, also in Stoßrichtung
    return e;
  }

  update(dt: number, ground: (x: number, z: number, y: number) => number = (_x, _z, y) => y) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i], h = e.human;
      e.t += dt;
      const air = e.fling ? FLING_TIME : THROW_TIME, lie = e.fling ? FLING_LIE_TIME : LIE_TIME;
      let lift = 0;
      if (e.t < air) {
        const k = e.t / air;
        e.x += (e.fling ? e.fling.vx : e.dx * (THROW_DIST / THROW_TIME)) * dt; e.z += (e.fling ? e.fling.vz : e.dz * (THROW_DIST / THROW_TIME)) * dt;
        if (e.fling) lift = 4 * e.fling.h * k * (1 - k) + 0.7 * (1 - k); // startet in Sattelhöhe
        h.fall(Math.min(1, k * 1.6));
        h.animate(0, dt);
      } else if (e.t < air + lie) {
        h.fall(1);
      } else if (e.t < air + lie + GETUP_TIME) {
        h.fall(1 - (e.t - air - lie) / GETUP_TIME);
        h.handsUp((e.t - air - lie) / GETUP_TIME); // steht mit erhobenen Händen auf
        h.animate(0, dt);
        h.group.rotation.y += (e.flee - h.group.rotation.y) * Math.min(1, dt * 6);
      } else {
        h.fall(0);
        h.handsUp(Math.max(0, 1 - (e.t - air - lie - GETUP_TIME) / PANIC_TIME)); // rennt zuerst mit erhobenen Händen davon
        h.group.rotation.y = e.flee;
        e.x += Math.sin(e.flee) * 5 * dt; e.z += Math.cos(e.flee) * 5 * dt;
        h.animate(5, dt);
      }
      e.y = ground(e.x, e.z, e.y + 0.5);
      h.group.position.set(e.x, e.y + lift, e.z);
      if (e.t >= air + lie + GETUP_TIME + FLEE_TIME) { this.scene.remove(h.group); this.list.splice(i, 1); }
    }
  }

  clear() { for (const e of this.list) this.scene.remove(e.human.group); this.list.length = 0; }
}
