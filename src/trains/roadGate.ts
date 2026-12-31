import * as THREE from 'three';
import type { Collider } from '../world/city';
import { railMaterial } from '../world/railScene';
import { GATE_LEN, GATE_OPEN, HIT_ANGLE, PIVOT_Y, geometries, off, on } from './crossing';

/** Halbschranke an schmalen Straßen: Fuß (x, y, z), `ry` = Drehung (Schild zeigt nach +z bei 0, der Baum nach −x), Länge des Baums. */
export interface GateSpot { x: number; y: number; z: number; ry: number; len: number }

/**
 * Schranken an den Übergängen der Güterbahn und an der Klappbrücke: je Zufahrt eine Halbschranke mit Blinklicht. Die Gegenspur
 * bleibt offen, damit niemand eingesperrt wird. Modelle teilen sie sich mit den Bahnübergängen der Stadt (`crossing.ts`).
 */
export class RoadGates {
  readonly group = new THREE.Group();
  angle = GATE_OPEN;
  private arms: THREE.Group[] = [];
  private leds: THREE.Mesh[] = [];
  private lamps: [THREE.Mesh, THREE.Mesh][] = [];
  private hit: Collider[] = [];
  private since = 0;

  constructor(scene: THREE.Scene, spots: readonly GateSpot[], extra: Collider[]) {
    const g = geometries(), mat = railMaterial();
    for (const s of spots) {
      const side = new THREE.Group(), post = new THREE.Mesh(g.post, mat), arm = new THREE.Group(), tilt = new THREE.Group(), boom = new THREE.Mesh(g.arm, mat), led = new THREE.Mesh(g.led, off);
      side.position.set(s.x, s.y, s.z); side.rotation.y = s.ry; post.castShadow = boom.castShadow = true;
      arm.position.set(0, PIVOT_Y, -0.36); arm.rotation.y = Math.PI; arm.scale.x = s.len / GATE_LEN;
      tilt.add(boom, led); arm.add(tilt);
      const pair: [THREE.Mesh, THREE.Mesh] = [new THREE.Mesh(g.lamp[0], off), new THREE.Mesh(g.lamp[1], off)];
      side.add(post, arm, ...pair); this.group.add(side);
      this.arms.push(tilt); this.leds.push(led); this.lamps.push(pair);
      const c = Math.cos(s.ry), n = Math.sin(s.ry), at = (lx: number, lz: number) => ({ x: s.x + lx * c + lz * n, z: s.z - lx * n + lz * c });
      for (let t = 0.5; t < s.len; t += 0.5) this.hit.push({ ...at(-t, -0.36), r: -1e3, h: 1.4, y: s.y });
      extra.push({ ...at(0, 0), r: 0.35, h: 1.4, y: s.y }, { ...at(-0.05, 0.75), r: 0.15, h: 3.3, y: s.y });
    }
    extra.push(...this.hit);
    scene.add(this.group);
    this.pose();
  }
  /** Baum unten: hält Fahrzeuge auf. */
  get down() { return this.angle < HIT_ANGLE; }
  private pose() {
    for (const a of this.arms) a.rotation.z = this.angle;
    for (const c of this.hit) c.r = this.down ? 0.2 : -1e3;
  }
  /** Beim Schließen blinkt erst das Licht, die Bäume folgen kurz danach. */
  update(dt: number, closed: boolean, clock: number) {
    this.since = closed ? this.since + dt : 0;
    const target = closed ? (this.since > 1.5 ? 0 : this.angle) : GATE_OPEN, step = dt * 0.55;
    if (target !== this.angle) { this.angle += Math.max(-step, Math.min(step, target - this.angle)); this.pose(); }
    const lit = closed || this.angle < GATE_OPEN - 0.05, phase = Math.floor(clock * 2) % 2;
    for (const [a, b] of this.lamps) { a.material = lit && phase === 0 ? on : off; b.material = lit && phase === 1 ? on : off; }
    for (const l of this.leds) l.material = lit ? on : off;
  }
}
