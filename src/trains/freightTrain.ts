import * as THREE from 'three';
import { nightUniform } from '../render/daynight';
import { merge, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import type { Vehicle } from '../vehicles/vehicle';
import { FREIGHT, FREIGHT_RAIL } from '../world/freight';
import { freightY } from '../world/terrain';
import { FREIGHT_WIDTH, FreightRun, VALUE, WAGONS, type WagonKind } from './freightRun';
import { HeadBeam } from './headBeam';
import { CLEAR_AFTER, LOOK_AHEAD, blockerAhead, type Blocker } from './obstacles';
import { pushAside } from './pushAside';

/** Güterzug (nachgeladen): Diesellok an jedem Ende, zwei Containerwagen, Wertwaggon und Kieswagen. Fahrt: `freightRun.ts`. */
const DARK = 0x24282c, STEEL = 0x8d949a, WHITE = 0xece9e0, GREEN = 0x2f5f4a, YELLOW = 0xe0b400;

/** Drehgestelle und Puffer eines Wagens der Länge `l` (entlang z, Oberkante Schiene = 0). */
function running(p: Geo[], l: number) {
  for (const t of [-1, 1]) {
    const bz = t * (l / 2 - 2.6);
    p.push(vbox(2.1, 0.3, 2.9, 0, 0.62, bz, DARK));
    for (const s of [-1, 1]) for (const a of [-0.95, 0.95]) p.push(rod(s * 0.62, 0.45, bz + a, s * 0.86, 0.45, bz + a, 0.45, 0x17191b, 12), rod(s * 0.87, 0.45, bz + a, s * 0.93, 0.45, bz + a, 0.14, STEEL, 8));
    for (const s of [-1, 1]) p.push(rod(s * 0.85, 1.05, t * (l / 2 - 0.1), s * 0.85, 1.05, t * (l / 2 + 0.34), 0.09, STEEL, 8), rod(s * 0.85, 1.05, t * (l / 2 + 0.34), s * 0.85, 1.05, t * (l / 2 + 0.4), 0.21, DARK, 10));
  }
}
function box(p: Geo[], z: number, l: number, color: number) {
  p.push(vbox(2.44, 2.55, l, 0, 2.62, z, color));
  const c = new THREE.Color(color).multiplyScalar(0.78).getHex();
  for (let k = -l / 2 + 0.3; k < l / 2; k += 0.42) for (const s of [-1, 1]) p.push(vbox(0.05, 2.2, 0.16, s * 1.225, 2.62, z + k, c));
}
export function wagonGeo(kind: WagonKind, l: number, west: boolean): Geo {
  const p: Geo[] = []; running(p, l);
  if (kind === 'loco') { // Mittelführerhaus, lange Haube nach außen
    const o = west ? -1 : 1;
    p.push(vbox(2.8, 0.45, l - 0.3, 0, 1.12, 0, DARK), vbox(2.86, 0.14, l - 0.3, 0, 1.4, 0, YELLOW));
    p.push(vbox(1.9, 1.75, 7.6, 0, 2.3, o * 2.8, GREEN), vbox(1.7, 0.2, 7.4, 0, 3.24, o * 2.8, 0x24483a), vbox(1.9, 1.45, 3, 0, 2.15, -o * 5, GREEN));
    p.push(vbox(2.7, 2.5, 2.8, 0, 2.7, -o * 2.2, GREEN), vbox(2.9, 0.18, 3.1, 0, 4, -o * 2.2, 0x24483a), vbox(2.74, 0.8, 2.3, 0, 3.4, -o * 2.2, 0x1f2c36), vbox(2.3, 0.7, 2.84, 0, 3.45, -o * 2.2, 0x1f2c36));
    for (const s of [-1, 1]) { p.push(vbox(0.04, 0.22, 7.6, s * 0.96, 2.1, o * 2.8, WHITE)); for (let k = 0; k < 6; k++) p.push(vbox(0.05, 0.8, 0.7, s * 0.955, 2.5, o * (0.2 + k * 1.05), 0x1f3f32)); p.push(rod(s * 1.35, 2.3, o * 6.7, s * 1.35, 2.3, -o * 0.6, 0.03, YELLOW, 4)); for (const z of [6.7, 4.2, 1.8]) p.push(rod(s * 1.35, 1.4, o * z, s * 1.35, 2.3, o * z, 0.03, YELLOW, 4)); }
    p.push(vcyl(0.16, 0.18, 0.5, 0.3, 3.3, o * 3.2, DARK, 8), vcyl(0.16, 0.18, 0.5, 0.3, 3.3, o * 4.4, DARK, 8), rod(-0.4, 4.1, -o * 2.2, -0.4, 4.35, -o * 1.6, 0.07, YELLOW, 6));
    for (let k = 0; k < 6; k++) p.push(vbox(0.42, 0.3, 0.05, -1.05 + k * 0.42, 1.1, o * (l / 2 - 0.12), k % 2 ? YELLOW : DARK));
  } else if (kind === 'flat') {
    p.push(vbox(2.5, 0.28, l - 0.2, 0, 1.16, 0, 0x4a4f55)); for (const s of [-1, 1]) p.push(vbox(0.16, 0.45, l - 0.2, s * 1.2, 1.05, 0, 0x3a3f46));
    if (west) box(p, 0, 12.2, 0xb5432f); else { box(p, -3.15, 6, 0x2f6f9a); box(p, 3.15, 6, 0xd9a52a); }
  } else if (kind === 'value') { // gepanzerter Wertwaggon: Nieten, Gitterfenster, Schiebetüren
    p.push(vbox(2.7, 0.3, l - 0.2, 0, 1.15, 0, DARK), vbox(2.8, 2.6, l - 0.3, 0, 2.6, 0, 0x3a4450), vbox(2.6, 0.25, l - 0.4, 0, 4, 0, 0x2a323a), vbox(2.84, 0.3, l - 0.3, 0, 1.7, 0, YELLOW));
    for (const s of [-1, 1]) { p.push(vbox(0.08, 2.1, 0.12, s * 1.42, 2.5, -1.45, DARK), vbox(0.08, 2.1, 0.12, s * 1.42, 2.5, 1.45, DARK), vbox(0.07, 0.1, 6, s * 1.43, 3.62, 0, STEEL)); for (const z of [-4, 4]) { p.push(vbox(0.05, 0.5, 1, s * 1.41, 3.1, z, 0x11161a)); for (let k = -2; k <= 2; k++) p.push(vbox(0.07, 0.5, 0.05, s * 1.42, 3.1, z + k * 0.2, STEEL)); } for (let z = -5.5; z <= 5.5; z += 1.1) if (Math.abs(z) > 1.6) p.push(vbox(0.03, 2.3, 0.07, s * 1.41, 2.6, z, 0x2f3842)); }
  } else { // Selbstentladewagen mit Kies
    p.push(vbox(2.5, 0.25, l - 0.2, 0, 1.12, 0, DARK), vbox(2.75, 1.5, l - 0.6, 0, 2.6, 0, 0x7a4a34), vbox(2, 0.9, l - 3, 0, 1.55, 0, 0x6a3f2c), vbox(2.85, 0.12, l - 0.5, 0, 3.35, 0, 0x5c3626), vbox(2.5, 0.3, l - 1, 0, 3.3, 0, 0xa39c8e), vbox(1.6, 0.3, l - 3, 0, 3.5, 0, 0xb0a998));
    for (const s of [-1, 1]) for (let z = -5; z <= 5; z += 1.25) p.push(vbox(0.08, 1.5, 0.12, s * 1.39, 2.6, z, 0x5c3626));
  }
  return merge(p);
}

export interface FreightEnv { scene: THREE.Scene; vehicles: Vehicle[]; horn: (gain: number) => void }

export class FreightTrain {
  readonly run = new FreightRun();
  readonly cars: { x: number; z: number; group: THREE.Group; spec: { length: number } }[];
  /** Schiebetür des Wertwaggons (Südseite), 0 zu bis 1 offen. */
  readonly door: THREE.Mesh;
  doorK = 0;
  private beam = new HeadBeam();
  private lamps: { mat: THREE.MeshBasicMaterial; dir: 1 | -1 }[] = [];
  private hornCd = 0;
  constructor(private env: FreightEnv) {
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.cars = WAGONS.map((w, i) => {
      const group = new THREE.Group(), o = new THREE.Mesh(wagonGeo(w.kind, w.len, i < WAGONS.length / 2 - 1), paint); o.castShadow = o.receiveShadow = true; group.add(o); group.rotation.order = 'YXZ'; env.scene.add(group);
      if (w.kind === 'loco') { const d = i ? 1 : -1, mat = new THREE.MeshBasicMaterial(), l = new THREE.Mesh(merge([[-0.75, 1.75], [0.75, 1.75], [0, 3.05]].map(([x, y]) => vbox(0.24, 0.24, 0.06, x, y, d * (w.len / 2 - 0.36), 0xffffff))), mat); group.add(l); this.lamps.push({ mat, dir: d as 1 | -1 }); }
      return { x: 0, z: FREIGHT.z, group, spec: { length: w.len } };
    });
    const inside = new THREE.Mesh(merge([vbox(0.02, 2.05, 2.7, -1.405, 2.48, 0, 0x0c0e10), vbox(0.03, 0.5, 0.7, -1.41, 1.75, -0.6, 0xc9a13a), vbox(0.03, 0.4, 0.6, -1.41, 1.7, 0.4, 0x6a4a2a), vbox(0.03, 0.4, 0.6, -1.41, 2.1, 0.4, 0xc9a13a)]), paint);
    this.door = new THREE.Mesh(merge([vbox(0.08, 2.1, 2.8, -1.45, 2.5, 0, 0x4a5662), vbox(0.1, 0.5, 0.12, -1.48, 2.4, 1.1, STEEL), rod(-1.5, 2.4, -0.6, -1.56, 2.4, -0.6, 0.22, STEEL, 10)]), paint);
    this.cars[VALUE].group.add(inside, this.door);
    this.place();
  }
  /** Lage der Schiebetür des Wertwaggons (Standplatz davor). */
  get doorSpot() { const c = this.cars[VALUE]; return { x: c.x, z: FREIGHT.z + FREIGHT_WIDTH / 2 + 1, y: c.group.position.y }; }

  private place() {
    this.cars.forEach((c, i) => {
      const l = c.spec.length, x = this.run.wagonX(i), a = freightY(x - l / 3), b = freightY(x + l / 3);
      c.x = x; c.group.position.set(x, (a + b) / 2 + FREIGHT_RAIL * (x > FREIGHT.quay ? 1 : Math.max(0.1, 1 - (FREIGHT.quay - x) / 14)), FREIGHT.z);
      c.group.rotation.set(-Math.atan2(b - a, (2 * l) / 3), Math.PI / 2, 0); // lokales +z zeigt nach Osten, lokales +x nach Norden
    });
    this.door.position.z = -2.7 * this.doorK; this.door.position.x = -0.04 * Math.min(1, this.doorK * 8);
  }

  /** `foot` = Spieler zu Fuß, `mine` = sein Wagen. */
  update(dt: number, px: number, pz: number, foot: { x: number; z: number } | null, mine: Vehicle | null, visible: boolean, onPlayer: (deadly: boolean) => void) {
    const { run, env } = this, near = Math.abs(px - run.x) < LOOK_AHEAD + 320 && Math.abs(pz - FREIGHT.z) < 420;
    let room = Infinity;
    if (near && !run.atStop) {
      const items: Blocker[] = [];
      for (const v of env.vehicles) if (!v.staged && Math.abs(v.z - FREIGHT.z) < 12 && Math.abs(v.x - run.front) < LOOK_AHEAD + 20) { const along = Math.abs(Math.sin(v.heading)), across = Math.abs(Math.cos(v.heading)); items.push({ x: v.x, z: v.z, hl: (v.spec.length * along + v.spec.width * across) / 2, hw: (v.spec.length * across + v.spec.width * along) / 2, speed: Math.abs(v.speed), ref: v }); }
      if (foot) items.push({ x: foot.x, z: foot.z, hl: 0.3, hw: 0.3, speed: Infinity });
      const ahead = blockerAhead(run.front, run.dir, FREIGHT.z, items, FREIGHT_WIDTH / 2), v = ahead.item?.ref as Vehicle | undefined;
      room = ahead.room;
      if (v && v !== mine && run.waited > CLEAR_AFTER && Math.hypot(v.x - px, v.z - pz) > 45) { v.z = FREIGHT.z + (v.z >= FREIGHT.z ? 1 : -1) * (FREIGHT_WIDTH / 2 + v.spec.length / 2 + 1.5); v.vx = v.vz = 0; v.sync(0); } // herrenlos liegen geblieben
    }
    run.update(dt, room);
    this.hornCd -= dt;
    if (this.hornCd <= 0 && run.speed > 2 && near) { const d = Math.hypot(px - run.front, pz - FREIGHT.z); if (room < 130 && d < 220) { env.horn(1 - d / 240); this.hornCd = 5; } }
    this.place();
    pushAside(this.cars, FREIGHT.z, FREIGHT_WIDTH, run.speed * run.dir, env.vehicles, foot, onPlayer);
    for (const c of this.cars) c.group.visible = visible && Math.hypot(c.x - px, c.z - pz) < 620;
    const lead = this.cars[run.dir > 0 ? this.cars.length - 1 : 0]; this.beam.update(lead.group, lead.spec.length, run.dir, nightUniform.value);
    for (const l of this.lamps) l.mat.color.setHex(l.dir === run.dir ? 0xfff6cc : 0xc01818).multiplyScalar(0.8 + 0.6 * nightUniform.value);
  }
}
