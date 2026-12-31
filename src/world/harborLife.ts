import * as THREE from 'three';
import { extrudeY, merge, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import { RoadGates } from '../trains/roadGate';
import type { Vehicle } from '../vehicles/vehicle';
import type { Collider } from './city';
import { freightState } from './freight';
import { GANTRY, KEEPER } from './harborLayout';
import { BOX_COLORS, type HarborScene } from './harborScene';
import { BRIDGE, HARBOR_CENTER, QUAY_Y, leafAt } from './harborSpot';
import { CRANE_CYCLE, Drawbridge, FORK_LOOPS, FORK_SPEED, TUG_LEN, TUG_LOOP, Tug, craneCycle, loopAt, loopLength } from './harborOps';
import { SEA_LEVEL } from './terrain';

/** Sichtbarer Betrieb des Hafens (nachgeladen mit `harborScene.ts`): Schlepper, Klappbrücke mit Schranken, Kräne und Gabelstapler. */
const WHITE = 0xece9e0;
function tugGeo(): Geo {
  const hull = (w: number, y0: number, y1: number, c: number) => extrudeY([[-w, -7], [w, -7], [w, 3], [w * 0.62, 6], [0, 7.4], [-w * 0.62, 6], [-w, 3]], y0, y1, c);
  const p: Geo[] = [hull(2.6, -1, 1.3, 0x1f2c36), hull(2.75, 1.0, 1.35, 0xc2482c), hull(2.4, 1.3, 1.42, 0x7a5b3a)];
  p.push(vbox(3.4, 2.1, 4.4, 0, 2.4, 1.2, WHITE), vbox(2.8, 1.9, 2.8, 0, 4.4, 1.6, WHITE), vbox(2.86, 0.8, 2.86, 0, 4.7, 1.6, 0x1f2c36), vbox(3.2, 0.18, 3.2, 0, 5.4, 1.6, 0xc2482c));
  p.push(vcyl(0.45, 0.5, 2.6, 0, 3.4, -1.6, 0xc2482c, 10), vcyl(0.47, 0.47, 0.5, 0, 5.4, -1.6, 0x1f2c36, 10), rod(0, 5.4, 1.6, 0, 8.6, 1.6, 0.07, 0xd8d4c8, 5), rod(-0.9, 7.4, 1.6, 0.9, 7.4, 1.6, 0.04, 0xd8d4c8, 4));
  p.push(vbox(0.9, 0.7, 0.9, 0, 1.75, -4, 0x2e3338)); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) p.push(vcyl(0.42, 0.42, 0.3, s * 2.72, 0.5, -5.4 + k * 1.5, 0x141516, 8));
  return merge(p);
}
function forkGeo(): Geo {
  const Y = 0xe0a21a, D = 0x24282c, p: Geo[] = [vbox(1.15, 0.7, 1.9, 0, 0.65, -0.25, Y), vbox(1.15, 0.5, 0.6, 0, 1.15, -0.95, D), vbox(0.6, 0.12, 0.6, 0, 1.05, -0.2, D), vbox(0.6, 0.6, 0.1, 0, 1.35, -0.5, D)];
  for (const s of [-1, 1]) { p.push(rod(s * 0.52, 1, -1, s * 0.52, 2.15, -0.8, 0.04, D, 5), rod(s * 0.52, 1, 0.5, s * 0.52, 2.15, 0.35, 0.04, D, 5), rod(s * 0.35, 0.1, 0.85, s * 0.35, 2.5, 0.85, 0.06, 0x55595e, 5), vbox(0.13, 0.05, 1.1, s * 0.28, 0.16, 1.45, 0x55595e)); for (const z of [-0.85, 0.5]) p.push(rod(s * 0.45, 0.28, z, s * 0.66, 0.28, z, 0.28, 0x141516, 10)); }
  p.push(vbox(1.1, 0.06, 1.25, 0, 2.17, -0.22, D), vbox(0.9, 0.4, 0.06, 0, 0.4, 0.92, 0x55595e));
  p.push(vbox(1.1, 0.14, 1.1, 0, 0.26, 1.5, 0x8f6b45), vbox(1, 0.8, 1, 0, 0.73, 1.5, 0xb98a55), vbox(1.02, 0.06, 1.02, 0, 0.75, 1.5, 0x2f6f9a));
  p.push(vbox(0.42, 0.6, 0.26, 0, 1.4, -0.3, 0xff7a1a), vbox(0.24, 0.26, 0.24, 0, 1.84, -0.28, 0xe0b090), vcyl(0.16, 0.17, 0.14, 0, 1.92, -0.28, 0xf2c230, 8), vbox(0.4, 0.16, 0.5, 0, 1.14, -0.05, 0x2b3440)); // Fahrer
  return merge(p);
}

export interface LifeEnv { colliders: Collider[]; vehicles: readonly Vehicle[]; /** Spieler zu Fuß oder am Steuer */ player: () => { x: number; y: number; z: number }; horn: (gain: number) => void }

export class HarborLife {
  readonly bridge = new Drawbridge();
  readonly tug = new Tug();
  readonly gates: RoadGates;
  readonly forks: { o: THREE.Mesh; s: number; v: number; col: Collider; loop: number }[] = [];
  readonly boat: THREE.Mesh;
  private boatCols: Collider[];
  private lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private lights: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private clock = 0;
  /** Portalkran: Zeit im Ladespiel (0 = ruht mit der Last am Kai) und ob dieser Zug schon bedient ist. */
  private railT = 0;
  private served = false;
  private hornCd = 0;

  constructor(private scene: HarborScene, root: THREE.Scene, private env: LifeEnv) {
    const g = scene.group;
    this.gates = new RoadGates(root, [{ x: BRIDGE.x - BRIDGE.half - 0.9, y: QUAY_Y, z: 892, ry: Math.PI, len: 5.4 }, { x: BRIDGE.x + BRIDGE.half + 0.9, y: QUAY_Y, z: 1000, ry: 0, len: 5.4 }], env.colliders);
    this.boat = new THREE.Mesh(tugGeo(), scene.paint); this.boat.rotation.order = 'YXZ'; this.boat.castShadow = true; g.add(this.boat);
    this.boatCols = [-4.5, 0, 4].map(() => ({ x: 0, z: 0, r: 2.6, h: 5, y: SEA_LEVEL - 1 })); env.colliders.push(...this.boatCols);
    const fork = forkGeo();
    FORK_LOOPS.forEach((l, k) => { const o = new THREE.Mesh(fork, scene.paint), col: Collider = { x: 0, z: 0, r: 1.15, h: 2.2, y: QUAY_Y }; o.castShadow = true; g.add(o); env.colliders.push(col); this.forks.push({ o, s: loopLength(l) * 0.2 * k, v: 0, col, loop: k }); });
    // Rote Leuchten an den Klappenspitzen und auf dem Wärterhaus; Lichter des Schleppers
    this.lamp = new THREE.Mesh(vbox(0.4, 0.4, 0.4, KEEPER.x, 12.3, KEEPER.z, 0xffffff), new THREE.MeshBasicMaterial({ color: 0xff3020 })); g.add(this.lamp);
    this.lights = new THREE.Mesh(merge([vbox(0.24, 0.24, 0.24, 0, 8.7, 1.6, 0xfff2d0), vbox(0.2, 0.2, 0.2, 1.75, 4.9, 1.6, 0xff3020), vbox(0.2, 0.2, 0.2, -1.75, 4.9, 1.6, 0x30ff60), vbox(2.2, 0.5, 0.04, 0, 4.7, 3.05, 0xffdf9a)]), new THREE.MeshBasicMaterial({ vertexColors: true })); this.boat.add(this.lights);
    this.pose();
  }

  /** Steht jemand auf den Klappen? */
  private onLeaves() {
    const p = this.env.player();
    return !!leafAt(p.x, p.z) && p.y > 0.5 || this.env.vehicles.some((v) => v.spec.kind !== 'boat' && Math.abs(v.x - BRIDGE.x) < 8 && !!leafAt(v.x, v.z) && v.group.position.y > 0.5);
  }
  private pose() {
    this.scene.leaves.forEach((l) => { l.rotation.x = -this.bridge.angle; });
    const p = loopAt(TUG_LOOP, this.tug.s), t = this.clock;
    this.boat.position.set(p.x, SEA_LEVEL + Math.sin(t * 1.1) * 0.05, p.z); this.boat.rotation.set(Math.sin(t * 0.8) * 0.015, p.heading, Math.sin(t * 0.9) * 0.025);
    this.boatCols.forEach((c, k) => { const d = [-4.5, 0, 4][k]; c.x = p.x + Math.sin(p.heading) * d; c.z = p.z + Math.cos(p.heading) * d; });
  }

  update(dt: number, night: number) {
    this.clock += dt;
    const { bridge, tug, env } = this, pl = env.player(), far = Math.hypot(pl.x - HARBOR_CENTER.x, pl.z - HARBOR_CENTER.z), at = loopAt(TUG_LOOP, tug.s), ahead = loopAt(TUG_LOOP, tug.s + TUG_LEN);
    const inWay = (o: { x: number; z: number }) => Math.hypot(o.x - ahead.x, o.z - ahead.z) < 6;
    bridge.update(dt, tug.wants, far < 200 && this.onLeaves());
    tug.update(dt, bridge.phase === 'offen', far < 200 && (pl.y < 0 && inWay(pl) || env.vehicles.some((v) => v.spec.kind === 'boat' && inWay(v))));
    this.gates.update(dt, bridge.shut, this.clock);
    this.hornCd -= dt;
    if (bridge.phase === 'warnen' && this.hornCd <= 0) { this.hornCd = 60; const d = Math.hypot(pl.x - at.x, pl.z - at.z); if (d < 260) env.horn(1 - d / 280); }
    this.pose();
    this.gates.group.visible = this.scene.near;
    if (!this.scene.near) return;
    this.lamp.material.color.setHex(bridge.shut && Math.floor(this.clock * 2) % 2 ? 0xff5030 : 0x4a100a);
    this.lights.material.color.setScalar(0.5 + night * 1.3);
    this.scene.cutters.forEach((c, k) => { const t = this.clock + k * 1.9; c.position.y = SEA_LEVEL + Math.sin(t * 1.0) * 0.05; c.rotation.z = Math.sin(t * 0.8) * 0.025; c.rotation.x = Math.sin(t * 0.7) * 0.012; });
    // Kräne: Containerbrücken arbeiten durchgehend, der Portalkran nur am stehenden Güterzug
    const train = freightState.cars.some((c) => Math.abs(c.x - GANTRY.x) < c.hl) && freightState.speed < 0.1;
    if (!train) this.served = false;
    if (this.railT > 0 || train && !this.served) { this.served = true; this.railT += dt * 1.6; if (this.railT >= CRANE_CYCLE) this.railT = 0; }
    this.scene.trolleys.forEach((q, k) => {
      const ship = q.kind === 'ship', c = craneCycle(ship ? this.clock * 0.8 + k * 23 : CRANE_CYCLE / 2 + this.railT), low = ship ? (c.at === 0 ? 4.6 : 25) : c.at === 0 ? 8.9 : 10.4;
      q.car.position.z = ship ? 24 - c.along * 25 : -8.2 + c.along * 15.8;
      const len = 3.2 + c.drop * (low - 3.2); q.load.position.y = -len; q.ropes.scale.y = Math.max(0.01, len - 0.4);
      const box = q.load.getObjectByName('last') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
      if (ship) box.material.color.setHex(BOX_COLORS[Math.floor((this.clock * 0.8 + k * 23) / CRANE_CYCLE + k * 3) % BOX_COLORS.length]);
    });
    for (const f of this.forks) {
      const l = FORK_LOOPS[f.loop], n = loopAt(l, f.s + 3.4), block = (o: { x: number; z: number }, r: number) => Math.hypot(o.x - n.x, o.z - n.z) < r;
      const stop = block(pl, 2.4) || env.vehicles.some((v) => Math.abs(v.x - n.x) < 12 && Math.abs(v.z - n.z) < 12 && block(v, 1.6 + v.spec.length / 2));
      f.v += Math.max(-6 * dt, Math.min(1.5 * dt, (stop ? 0 : FORK_SPEED) - f.v)); f.s += f.v * dt;
      const p = loopAt(l, f.s); f.o.position.set(p.x, QUAY_Y + 0.02, p.z); f.o.rotation.y = p.heading; f.col.x = p.x; f.col.z = p.z;
    }
  }
}
