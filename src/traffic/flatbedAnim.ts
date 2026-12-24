import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import { BED_REAR, BED_TILT, BED_TOP, bedPoint } from './flatbedDims';
import { TowScene, type Leg, type Machine } from './towAnim';
import type { Task, Worker } from './towCrew';
import { BedLoad, inTruck, mountOf } from './towLoad';
import { towClip } from './towModels';

const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Aufladen auf die Kippfläche: Der Wagen setzt rückwärts an das Wrack, der Fahrer schiebt und kippt am Pult die Fläche, bis sie auf dem
 * Boden aufsitzt. Sein Kollege geht die Rampe hinauf, zieht das Seil herunter und hängt es mit zwei Ketten an die Achse. Die Winde zieht
 * das Wrack hinauf, die Fläche fährt ein, beide zurren die Räder fest. Auf der Fahrt steht das Wrack auf der Fläche; beim Schrottplatz
 * lässt die Winde es wieder hinunter.
 */
export class FlatbedRig extends TowScene {
  protected load: BedLoad;
  private down = false; private hooked = false; private up = false;

  constructor(scene: THREE.Scene, truck: Vehicle, wreck: Vehicle, plan: { flip?: number; legs: Leg[] } | null, clear: (x: number, z: number, r: number) => boolean = () => true) {
    super(scene, truck, wreck, plan?.legs ?? [], clear);
    // Wrack steht mit der Front (0) oder dem Heck (π) zur Rampe: Das zählt, wenn der Wagen steht (nach dem Rangierweg)
    const end = plan?.legs[plan.legs.length - 1]?.b.h ?? truck.heading;
    this.load = new BedLoad(scene, truck, wreck, plan?.flip ?? (Math.abs(delta(end, wreck.heading)) <= Math.PI / 2 ? 0 : Math.PI));
  }
  get straps() { return this.load.lash.count; }
  protected begin() { this.load.begin(); }
  protected idle() { if (this.load.held) this.load.draw(); }
  protected loading() { return [this.drive(), this.assist()]; }
  /** Auf der Fläche stehen die Leute auf dem Blech, davor auf der Straße. */
  protected floor(x: number, z: number) {
    if (!this.down) return null;
    const l = this.load, q = inTruck(this.truck, x, z), a = bedPoint(BED_REAR, BED_TOP, l.tilt, l.slide);
    return q.z < a.z || Math.abs(q.x) > 1.2 || q.z > a.z + 6 ? null : this.truck.group.position.y + a.y + (q.z - a.z) * Math.tan(l.tilt);
  }
  /** Rad auf der eingefahrenen Fläche von der Straße aus festzurren. */
  private *lash(w: Worker, side: number): Task {
    const { body, lash } = this.load, e = body.end, x = side * (this.truck.spec.width / 2 + 0.45), band = towClip('figur-gurt-hoch'), pace = 1.25;
    for (const near of side > 0 ? [true, false] : [false, true]) {
      const at = body.spot(near ? e.near : -e.far, side * e.track), spot = this.at(x, inTruck(this.truck, at.x, at.z).z);
      let ratchet = false;
      yield* w.walk([spot]);
      yield* w.play('figur-gurt-hoch', at, { pace, each: (t) => { lash.strap(near, side, band.at('band', t * pace)); if (!ratchet && t > 0.9) { ratchet = true; this.sound('ratchet', at); } } });
    }
  }
  /** Fläche hinaus, auf den Haken warten (`rest`), Winde, Fläche zurück; `run` spielt einen Ablauf der Maschine. */
  protected *hoist(run: Machine, rest?: () => Task): Task {
    const l = this.load, pull = towClip('winde-aufziehen').dur;
    yield* run('flaeche-ausfahren', (t) => l.out(t));
    this.down = true; this.sound('drop', this.at(0, l.edge.z));
    if (rest) yield* rest(); else while (!this.hooked) yield;
    let winch = 0;
    yield* run('winde-aufziehen', (t, dt) => { l.pull(t, dt); if (t > winch && t < pull - 1.5) { winch += 2.4; this.sound('winch'); } });
    this.down = false;
    yield* run('flaeche-einfahren', (t) => l.back(t));
    this.up = true;
  }
  private *drive(): Task {
    const w = this.boss, l = this.load, d = mountOf(this.truck).desk;
    yield* this.out(w);
    yield* w.walk([this.at(d.x + 0.52, d.z)]);
    yield* this.hoist((clip, each) => this.lever(w, clip, l.gear.levers, each), () => w.play(undefined, () => this.wreck, { until: () => this.hooked }));
    yield* this.lash(w, 1);
    yield* this.in(w);
  }
  /** `lash`: am Ende noch die Räder der eigenen Seite festzurren. */
  protected *assist(lash = true): Task {
    const w = this.mate, l = this.load, e = l.body.end, lane = -(this.truck.spec.width / 2 + 0.6), edge = l.edge.z;
    yield* this.out(w);
    yield* w.walk([this.at(lane, -2), this.at(lane - 0.3, edge + 0.6)]);
    yield* w.play('figur-einweisen', this.at(0, edge), { until: () => this.down });
    // Rampe hinauf zum abgelegten Haken, Seil aufnehmen und zum Wrack ziehen
    const p = l.parkedAt();
    yield* w.walk([this.at(lane, edge - 0.35), this.at(-0.5, edge - 0.25), this.at(-0.3, inTruck(this.truck, p.x, p.z).z - 0.45)]);
    yield* w.play('figur-leuchte', p, { dur: 0.9, each: (t) => { if (t > 0.6) this.grab(w); } });
    const near = l.body.spot(e.near + e.over + 0.62, -0.32), wreck = l.body.spot(e.near);
    this.jobs.start(this.carry(w));
    yield* w.walk([this.at(-0.4, edge), near], 'figur-seil');
    yield* w.play('figur-haken', wreck, { each: (t) => { if (t > 1.5 && !l.fixed) { l.fixed = true; l.held = null; l.draw(0.1); this.sound('hook'); } } });
    yield* w.walk([l.body.spot(e.near + e.over + 0.5, -(e.width / 2 + 0.6)), l.body.spot(e.near, -(e.width / 2 + 1.1))]);
    this.hooked = true;
    yield* w.play('figur-einweisen', () => this.wreck, { until: () => l.share > 0.9 });
    if (lash) { yield* w.play(undefined, () => this.wreck, { until: () => this.up }); yield* this.lash(w, -1); }
    yield* this.in(w, [this.at(lane, -2)]);
  }
  /** Haken in der rechten Hand. */
  private grab(w: Worker) { const hand = w.h.group.getObjectByName('hand')!; hand.updateWorldMatrix(true, false); this.load.held = hand.getWorldPosition(this.load.held ?? new THREE.Vector3()); }
  private *carry(w: Worker): Task { while (!this.load.fixed) { yield; if (!this.load.fixed) { this.grab(w); this.load.draw(); } } }

  /** Während das zweite Wrack eingehängt wird und auf der Fahrt: Das Wrack steht fest auf der Fläche. */
  haulUpdate() { this.load.carry(); }

  protected unloading() { return [this.setDown()]; }
  private *setDown(): Task {
    const w = this.boss, l = this.load, d = mountOf(this.truck).desk;
    yield* this.out(w);
    yield* w.walk([this.at(d.x + 0.52, d.z)]);
    yield* this.release((clip, each) => this.lever(w, clip, l.gear.levers, each));
    yield* this.in(w);
  }
  /** Fläche hinaus, Winde lässt das Wrack ab, Fläche zurück. */
  protected *release(run: Machine): Task {
    const l = this.load;
    yield* run('flaeche-ausfahren', (t) => { l.out(t); l.carry(); l.lash.loosen(t); });
    this.sound('winch');
    yield* run('winde-ablassen', (t, dt) => l.letDown(t, dt));
    this.sound('drop'); l.fixed = false; l.draw();
    yield* run('flaeche-einfahren', (t) => l.back(t));
  }
  /** Anteil der Kippung (Tests). */
  get tilted() { return this.load.tilt / BED_TILT; }
  dispose() { super.dispose(); this.load.dispose(); }
}
