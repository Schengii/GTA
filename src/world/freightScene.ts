import * as THREE from 'three';
import { KIND, Mesher, type Frame } from '../render/mesher';
import { RoadGates, type GateSpot } from '../trains/roadGate';
import type { Collider } from './city';
import { FREIGHT, FREIGHT_BED, FREIGHT_RAIL, FREIGHT_ROADS, freightLift, freightState } from './freight';
import { railMaterial } from './railScene';
import { freightY, terrainHeight } from './terrain';

/** Gleis der Güterbahn (nachgeladen): Schotterbett, Schwellen, Schienen, Prellbock und die Bahnübergänge mit Halbschranken. */
const SECTION = 217, REACH = 620, SLEEPER_REACH = 130, SLEEPER = 62 / 82, RAIL = 0xb9bdc2, WOOD = 0x5b5248, ASPHALT = 0x4d5054, LINE = 0xe6e6e0;

const frames = (a: number, b: number): Frame[] => { const n = Math.max(1, Math.ceil((b - a) / 12)); return Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return { x, y: freightY(x), z: FREIGHT.z, h: Math.PI / 2 }; }); };

function track(m: Mesher, a: number, b: number) {
  const f = frames(a, b), t = FREIGHT_RAIL, w = 0.75;
  m.sweep(f, [{ s: -3.1, u: -0.6 }, { s: -1.75, u: FREIGHT_BED }, { s: 1.75, u: FREIGHT_BED }, { s: 3.1, u: -0.6 }], 0x7d7a74, KIND.striped);
  for (const s of [-w, w]) m.sweep(f, [{ s: s - 0.07, u: FREIGHT_BED }, { s: s - 0.036, u: t }, { s: s + 0.036, u: t }, { s: s + 0.07, u: FREIGHT_BED }], RAIL);
}
function sleepers(m: Mesher, a: number, b: number) {
  for (let k = Math.ceil(a / SLEEPER - 0.5); (k + 0.5) * SLEEPER < b; k++) { const x = (k + 0.5) * SLEEPER; if (FREIGHT_ROADS.every((r) => Math.abs(x - r) > 5)) m.box(x, freightY(x) + FREIGHT_BED - 0.08, FREIGHT.z, 0.24, 0.13, 2.5, WOOD); }
}
/** Asphalt des Übergangs, bündig mit den Schienen, zu beiden Seiten angerampt. */
function crossing(m: Mesher, r: number) {
  const y = (x: number, z: number) => terrainHeight(x, z) + freightLift(x, z) + 0.025, z0 = FREIGHT.z;
  for (let i = 0; i < 4; i++) for (let k = -6; k < 6; k++) { const xa = r - 4.6 + i * 2.3, xb = xa + 2.3, za = z0 + k, zb = za + 1; m.quad([xa, y(xa, zb), zb], [xb, y(xb, zb), zb], [xb, y(xb, za), za], [xa, y(xa, za), za], ASPHALT, KIND.asphalt); }
  for (const s of [-0.75, 0.75]) { m.box(r, freightY(r) + FREIGHT_RAIL + 0.01, z0 + s, 9.4, 0.035, 0.08, RAIL); m.box(r, freightY(r) + FREIGHT_RAIL + 0.004, z0 + s * 0.88, 9.4, 0.03, 0.09, 0x1c1c1e); }
  for (const s of [-1, 1]) { const z = z0 + s * 7.2, a = r + (s < 0 ? -4.2 : 0.25), b = a + 3.95, h = (x: number, q: number) => terrainHeight(x, q) + 0.03; m.quad([a, h(a, z + 0.22), z + 0.22], [b, h(b, z + 0.22), z + 0.22], [b, h(b, z - 0.22), z - 0.22], [a, h(a, z - 0.22), z - 0.22], LINE, KIND.asphalt); } // Haltelinien
}

export class FreightScene {
  private parts: { o: THREE.Mesh; x: number; reach: number }[] = [];
  readonly gates: { r: number; g: RoadGates }[];
  private clock = 0;
  constructor(scene: THREE.Scene, colliders: Collider[]) {
    const put = (m: Mesher, x: number, reach: number, name: string) => { const o = new THREE.Mesh(m.build(), railMaterial()); o.name = name; o.receiveShadow = true; o.matrixAutoUpdate = false; o.visible = false; scene.add(o); this.parts.push({ o, x, reach }); };
    for (let a: number = FREIGHT.quay; a < FREIGHT.x1; a += SECTION) {
      const b = Math.min(FREIGHT.x1, a + SECTION), m = new Mesher(); track(m, a, b);
      for (const r of FREIGHT_ROADS) if (r >= a && r < b) crossing(m, r);
      if (b === FREIGHT.x1) { const x = FREIGHT.x1, y = freightY(x); m.box(x + 0.8, y, FREIGHT.z, 0.9, 1.45, 2.8, 0xb5432f).box(x + 0.28, y + 0.85, FREIGHT.z, 0.2, 0.35, 2.4, LINE).box(x + 2.4, y - 0.2, FREIGHT.z, 3, 1.4, 4, 0x8f8a80, KIND.ballast); }
      put(m, (a + b) / 2, REACH, 'gueterbahn');
    }
    for (let a: number = FREIGHT.quay; a < FREIGHT.x1; a += 72) { const m = new Mesher(), b = Math.min(FREIGHT.x1, a + 72); sleepers(m, a, b); put(m, (a + b) / 2, SLEEPER_REACH, 'schwellen'); }
    colliders.push({ x: FREIGHT.x1 + 1, z: FREIGHT.z, r: 1.5, h: 1.6, y: freightY(FREIGHT.x1) }, { x: FREIGHT.x0 - 0.6, z: FREIGHT.z, r: 1.5, h: 1.6, y: 0 });
    // Rechtsverkehr: nach Süden (+z) fährt man westlich, nach Norden östlich der Mitte
    this.gates = FREIGHT_ROADS.map((r) => ({ r, g: new RoadGates(scene, ([[-5.3, -5.4, Math.PI], [5.3, 5.4, 0]] as const).map(([dx, dz, ry]): GateSpot => ({ x: r + dx, y: terrainHeight(r + dx, FREIGHT.z + dz) - 0.03, z: FREIGHT.z + dz, ry, len: 5 })), colliders) }));
  }
  update(dt: number, px: number, pz: number, visible: boolean) {
    this.clock += dt;
    const dz = pz - FREIGHT.z;
    for (const p of this.parts) p.o.visible = visible && Math.hypot(Math.max(0, Math.abs(px - p.x) - (p.reach === REACH ? SECTION / 2 : 36)), dz) < p.reach;
    for (const { r, g } of this.gates) { g.update(dt, freightState.closed.has(r), this.clock); g.group.visible = visible && Math.hypot(px - r, dz) < 320; }
  }
}
