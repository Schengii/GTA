import type * as THREE from 'three';
import { LOOKS } from '../npc/driverLook';
import { createHuman, uniformTraits, type Human } from '../npc/human';
import { pose } from '../npc/pose';
import { ownRandom } from '../ownRandom';
import { smooth } from './towGear';
import { towClip } from './towModels';

export interface Pt { x: number; z: number }
/** Ablauf einer Figur oder Maschine: ein `yield` je Bild, bekommt die Zeitspanne. */
export type Task = Generator<void, void, number>;
/** Gehtempo (m/s), Anlauf (m/s²) und Drehung (rad/s) der Mannschaft. */
export const WALK = 2.1, PICKUP = 4, TURN = 6;
const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Einer der beiden Leute vom Abschleppdienst: läuft Wegpunkte ab und spielt die Körperhaltungen aus Blender (`figur-…`). */
export class Worker {
  readonly h: Human;
  x = 0; z = 0; heading = 0;
  private v = 0;
  /** `mate`: der zweite Mann, mit eigenem Gesicht (eigener Zufallsstrom, damit er die Browsertests mit festem Seed nicht verschiebt). */
  constructor(private scene: THREE.Scene, mate: boolean, at: number, private floor: (x: number, z: number) => number) {
    this.h = mate ? ownRandom(() => createHuman({ ...LOOKS.tow, ...uniformTraits(at), hairStyle: 3, hair: 0xe0b400 })) : createHuman({ ...LOOKS.tow });
    this.h.group.visible = false;
    scene.add(this.h.group);
  }
  get shown() { return this.h.group.visible; }
  /** Steigt an diesem Punkt aus. */
  enter(p: Pt, heading: number) { this.x = p.x; this.z = p.z; this.heading = heading; this.v = 0; this.h.group.visible = true; this.stand(); }
  leave() { this.h.group.visible = false; }
  dispose() { this.scene.remove(this.h.group); }
  private stand() { const g = this.h.group; g.position.set(this.x, this.floor(this.x, this.z), this.z); g.rotation.y = this.heading; }
  private turn(to: number, dt: number) { const d = delta(this.heading, to); this.heading += Math.max(-TURN * dt, Math.min(TURN * dt, d)); return Math.abs(d); }
  /** Haltung aus einem Ablauf über die laufende Animation legen; Hocke und Knien wirken vor `animate`. */
  private strike(name: string | undefined, t: number, k: number, speed: number, dt: number) {
    const c = name ? towClip(name) : null, h = this.h;
    h.kneel(c ? c.at('knee', t) * k : 0); h.crouch(c ? c.at('down', t) * k : 0);
    h.animate(speed, dt);
    if (!c) return;
    pose(h, [c.at('lx', t), c.at('lz', t), c.at('le', t)], k, 'L'); pose(h, [c.at('rx', t), c.at('rz', t), c.at('re', t)], k, 'R');
    const spine = h.group.getObjectByName('spine')!;
    spine.rotation.x += (c.at('lean', t) - spine.rotation.x) * k;
  }
  /** Wegpunkte ablaufen (Ecken werden geschnitten), dabei wahlweise eine Haltung (`clip`, z. B. Seil ziehen). */
  *walk(path: readonly Pt[], clip?: string): Task {
    let t = 0;
    for (const [i, p] of path.entries()) for (;;) {
      const dt = yield, dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), last = i === path.length - 1;
      if (d < (last ? 0.05 : 0.35)) break;
      t += dt;
      const off = this.turn(Math.atan2(dx, dz), dt), want = Math.min(WALK, last ? Math.sqrt(2 * PICKUP * d) + 0.15 : WALK) * (off > 1.2 ? 0.25 : 1);
      this.v += Math.max(-2 * PICKUP * dt, Math.min(PICKUP * dt, want - this.v));
      const s = Math.min(d, this.v * dt);
      this.x += dx / d * s; this.z += dz / d * s;
      this.stand();
      this.strike(clip, t, Math.min(1, t * 4), this.v, dt);
    }
    this.v = 0;
  }
  /** Auf der Stelle eine Haltung spielen, `dur` Sekunden oder bis `until`; Blick auf `face`; `each` läuft je Bild mit (Maschine bewegen, Gurt zeigen). */
  *play(clip: string | undefined, face: Pt | (() => Pt), o: { dur?: number; pace?: number; until?: () => boolean; each?: (t: number) => void } = {}): Task {
    const dur = o.dur ?? (o.until || !clip ? Infinity : towClip(clip).dur / (o.pace ?? 1));
    for (let t = 0, out = 0; t < dur && out < 0.25;) {
      const dt = yield, f = typeof face === 'function' ? face() : face;
      t += dt;
      if (o.until?.()) out += dt; else if (o.until) out = 0;
      this.turn(Math.atan2(f.x - this.x, f.z - this.z), dt);
      this.stand();
      this.strike(clip, t * (o.pace ?? 1), Math.min(smooth(t * 4), smooth((dur - t) * 4), 1 - out * 4), 0, dt);
      o.each?.(Math.min(t, dur));
    }
  }
}
/** Mehrere Abläufe nebeneinander weiterführen; true, wenn alle fertig sind. */
export class Jobs {
  private list: Task[] = [];
  start(...t: Task[]) { for (const j of t) { j.next(0); this.list.push(j); } }
  step(dt: number) { const now = this.list; this.list = []; const left = now.filter((j) => !j.next(dt).done); this.list.unshift(...left); return !this.list.length; } // ein Ablauf darf weitere starten
}
