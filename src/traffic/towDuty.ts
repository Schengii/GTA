import type * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import { BED_REAR, BED_SLIDE, BED_TILT, BED_TOP, bedPoint, loadZ } from './flatbedDims';
import { FlatbedRig } from './flatbedAnim';
import { TowRig, towHitch, turnaroundLegs, type HookScene, type Leg } from './towAnim';
import { inTruck } from './towLoad';

/** Der Spieler wartet am Steuer: Der Kollege packt flotter zu als beim Wrack-Einsatz. Dauer der Szene (s) in diesem Tempo, für die Anzeige. */
export const DUTY_PACE = 1.35, DUTY_SCENE = 19.5, LIFT_SCENE = 21.5;
/** So weit (m) darf das Wrack hinter dem Wagen liegen und seitlich versetzt sein; so weit rückt der Wagen selbst noch vor. */
const BEHIND = [-13, -4.6], ASIDE = 3.6, GAP = 0.35;
/** Dasselbe für den kleinen Wagen mit Hubbrille; `STRAIGHT`: Kosinus des größten Winkels zwischen beiden Achsen. */
const NEAR = [-10, -3.6], BESIDE = 2.6, STRAIGHT = 0.6;

/** Steht der Wagen mit dem Heck zum Wrack? Liefert, welches Ende geladen wird, und das Stück, das er für die Rampe noch vorrückt. */
export function dutySpot(truck: Vehicle, wreck: Vehicle): { flip: number; legs: Leg[] } | null {
  const c = inTruck(truck, wreck.x, wreck.z), d = wreck.heading - truck.heading, cos = Math.cos(d);
  if (truck.spec.style !== 'flatbed') return c.z < NEAR[0] || c.z > NEAR[1] || Math.abs(c.x) > BESIDE || Math.abs(cos) < STRAIGHT ? null : turnaroundLegs({ x: truck.x, z: truck.z, h: truck.heading }, wreck, 0, towHitch(truck, wreck));
  if (c.z < BEHIND[0] || c.z > BEHIND[1] || Math.abs(c.x) > ASIDE) return null;
  const reach = Math.abs(cos) * wreck.spec.length / 2 + Math.abs(Math.sin(d)) * wreck.spec.width / 2;
  const go = c.z + reach + GAP - bedPoint(BED_REAR, BED_TOP, BED_TILT, BED_SLIDE).z, a = { x: truck.x, z: truck.z, h: truck.heading };
  return { flip: cos >= 0 ? 0 : Math.PI, legs: go < 0.1 ? [] : [{ a, b: { x: a.x + Math.sin(a.h) * go, z: a.z + Math.cos(a.h) * go, h: a.h }, rev: false, len: go }] };
}

/**
 * Aufladen und Absetzen im Dienst des Spielers: Er bedient Fläche und Winde vom Führerhaus aus, nur sein Kollege steigt aus, holt den Haken
 * von der Fläche, hängt ihn ein und weist ein.
 */
export class DutyRig extends FlatbedRig {
  constructor(scene: THREE.Scene, truck: Vehicle, wreck: Vehicle, readonly flip: number, legs: Leg[] = [], clear?: (x: number, z: number, r: number) => boolean) { super(scene, truck, wreck, { flip, legs }, clear); }
  /** Fortschritt des Aufladens (0..1) für die Anzeige. */
  get share() { return Math.min(0.99, this.t / DUTY_PACE / DUTY_SCENE); }
  protected loading() { return [this.hoist((clip, each) => this.auto(clip, each)), this.assist(false)]; }
  /** Vor dem Tor des Schrottplatzes: Das Wrack rollt an der Winde herunter und bleibt stehen. */
  protected unloading() { this.load.fixed = true; return [this.release((clip, each) => this.auto(clip, each))]; }
}

/** Dasselbe mit der Hubbrille des kleinen Wagens: Das Wrack bleibt eingehängt und rollt auf der Fahrt hinterher (`haulUpdate`). */
export class DutyLift extends TowRig {
  constructor(scene: THREE.Scene, truck: Vehicle, wreck: Vehicle, flip: number, legs: Leg[], clear?: (x: number, z: number, r: number) => boolean) { super(scene, truck, wreck, () => true, { flip, legs }, clear); }
  get share() { return Math.min(0.99, this.t / DUTY_PACE / LIFT_SCENE); }
  protected loading() { return [this.couple((clip, each) => this.auto(clip, each)), this.solo()]; }
  protected unloading() { return [this.release((clip, each) => this.auto(clip, each))]; }
}
export interface DutyScene extends HookScene { readonly flip: number; readonly share: number }
export const dutyScene = (scene: THREE.Scene, truck: Vehicle, wreck: Vehicle, s: { flip: number; legs: Leg[] }, clear: (x: number, z: number, r: number) => boolean): DutyScene =>
  new (truck.spec.style === 'flatbed' ? DutyRig : DutyLift)(scene, truck, wreck, s.flip, s.legs, clear);

/** Legt das geladene Wrack fest auf die Fläche; dort fährt es ohne eigenes Zutun mit. */
export function parkOnBed(slide: THREE.Object3D, wreck: Vehicle, flip: number) {
  const g = wreck.group;
  g.rotation.set(0, flip, 0); g.position.set(0, BED_TOP, loadZ(wreck.spec.length));
  slide.add(g);
}
/** Gegenstück: Wrack steht wieder für sich in der Szene, dort wo es gerade auf der Fläche liegt. */
export function takeOffBed(scene: THREE.Object3D, truck: Vehicle, wreck: Vehicle, flip: number) {
  const z = bedPoint(loadZ(wreck.spec.length), BED_TOP, 0, 0).z;
  wreck.heading = truck.heading + flip; wreck.x = truck.x + Math.sin(truck.heading) * z; wreck.z = truck.z + Math.cos(truck.heading) * z;
  scene.add(wreck.group);
}
