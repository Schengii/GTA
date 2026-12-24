import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import { modelKit } from '../world/modelKit';
import { BED_TILT } from './flatbedDims';
import { attachFlatbed, bedOf, setBed } from './flatbedModel';
import { gearGeometry, gearMat } from './gearModels';
import { BAR_HIGH, BAR_LOW, FLAT_LIFT, FOLD_ANGLE, LIFT_BAR, SMALL_LIFT, type LiftMount, type LiftPose } from './towDims';
import { loadTow, towClip, towReady } from './towModels';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const mesh = (name: string, shadow = false) => { const m = new THREE.Mesh(gearGeometry(name)!, gearMat); m.castShadow = shadow; return m; };

/** Hydraulikzylinder zwischen zwei Punkten der Längsebene: Rohr am Fuß, Kolbenstange am anderen Ende. */
class Ram {
  constructor(parent: THREE.Object3D, name: string, private tube = mesh(name), private rod = mesh(name === 'Kippzylinder' ? 'Kippzylinder-Stange' : 'Hubbrille-Stange')) { parent.add(tube, rod); }
  set(ay: number, az: number, by: number, bz: number) {
    const a = Math.atan2(ay - by, bz - az);
    this.tube.position.set(0, ay, az); this.tube.rotation.x = a;
    this.rod.position.set(0, by, bz); this.rod.rotation.x = a + Math.PI;
  }
}

/** Hubbrille am Fahrzeugheck; Stellung in den Feldern setzen, dann `apply`. */
export class WheelLift implements LiftPose {
  fold = 1; reach = 0; fork = 0; lift = 0; side = 0.72;
  /** Halber Abstand der Gabelstangen und Drehung des Querträgers gegen den Abschlepper (Kurvenfahrt). */
  half = 0.33; kink = 0;
  private arm = new THREE.Group(); private tube = mesh('Hubbrille-Arm', true); private boom = mesh('Hubbrille-Ausleger', true);
  private bar = mesh('Hubbrille-Querträger', true); private forks: THREE.Group[] = []; private ram: Ram;
  constructor(readonly m: LiftMount, root: THREE.Object3D) {
    this.arm.position.set(0, m.y, m.z);
    this.arm.add(this.tube, this.boom);
    this.boom.add(this.bar);
    this.bar.position.z = -LIFT_BAR;
    for (const s of [1, -1]) { const g = new THREE.Group(), f = mesh('Hubbrille-Gabel', true); f.scale.x = s; g.add(f); this.forks.push(g); this.bar.add(g); }
    root.add(this.arm);
    this.ram = new Ram(root, 'Hubbrille-Zylinder');
    this.set(m.rest);
  }
  set(p: LiftPose) { this.fold = p.fold; this.reach = p.reach; this.fork = p.fork; this.lift = p.lift; this.side = p.side; this.apply(); }
  /** Höhe der Gabelstangen und Drehzapfen des Querträgers (ausgeklappt) im Fahrzeug. */
  get barY() { return lerp(BAR_LOW, BAR_HIGH, this.lift); }
  private get level() { return Math.asin((this.barY - this.m.y) / (LIFT_BAR + this.reach)); }
  get pinZ() { return this.m.z - Math.cos(this.level) * (LIFT_BAR + this.reach); }
  apply() {
    const flat = this.level, a = lerp(flat, FOLD_ANGLE, this.fold), s = Math.sin(a), c = Math.cos(a);
    this.arm.rotation.x = a;
    this.boom.position.z = -this.reach;
    this.tube.scale.z = Math.max(1, (this.reach - 0.15) / 1.15); // weiter Auszug: der Arm hat eine zweite Stufe
    this.bar.rotation.set(-flat * (1 - this.fold), this.kink, 0); // Gabeln bleiben waagerecht
    this.forks.forEach((g, i) => { const k = i ? -1 : 1; g.position.x = k * this.side; g.rotation.y = -k * this.fork * 1.571; g.scale.z = this.half / 0.33; });
    this.ram.set(this.m.y + 0.28, this.m.z + 0.48, this.m.y + 0.13 * c + 0.52 * s, this.m.z + 0.13 * s - 0.52 * c);
  }
}

/** Bewegliche Technik eines Abschleppers. */
export interface TowGear { v: Vehicle; lift: WheelLift; levers: THREE.Object3D; /** Winde des großen Wagens: Trommel sowie das Seil samt Haken in Ruhe. */ drum?: THREE.Object3D; parked?: THREE.Group }
const gears = new WeakMap<Vehicle, TowGear>(), bodies = new Map<string, THREE.BufferGeometry>();
export const gearOf = (v: Vehicle) => gears.get(v) ?? null;

/** Platz von Trommel und abgelegtem Haken auf der Ladefläche (Drehpunktsystem: längs, Höhe). */
export const DRUM = { z: 5.3, y: 0.45, r: 0.147 }, PARKED = { z: 1.6, y: 0.15 };
/** Fußpunkt der Kippzylinder am Fahrgestell und Lasche am Hilfsrahmen (Drehpunktsystem). */
const TILT_FOOT = { y: 0.6, z: -0.9 }, TILT_LUG = { y: -0.34, z: 2.3 };

/** Rüstet einen Abschlepper aus: Kran, Pulte und Hubbrille, beim großen Wagen Ladefläche, Hilfsrahmen, Kippzylinder und Winde. Die Modelle müssen geladen sein. */
export function dressTow(v: Vehicle): TowGear {
  const old = gears.get(v);
  if (old) return old;
  const flat = v.spec.style === 'flatbed', m = flat ? FLAT_LIFT : SMALL_LIFT, key = flat ? 'flach' : String(v.spec.color), d = m.desk;
  let body = bodies.get(key);
  if (!body) {
    const kit = modelKit().put('Hubbrille-Träger', 0, m.y, m.z);
    if (flat) kit.put('Bedienpult', d.x, d.y, d.z); else kit.put('Abschlepp-Kranaufbau', 0, 0, 0, 0, v.spec.color);
    bodies.set(key, body = kit.all()!);
  }
  const fixed = new THREE.Mesh(body, gearMat), levers = mesh('Bedienhebel');
  fixed.castShadow = true;
  levers.position.set(d.x, d.y, d.z); levers.scale.setScalar(flat ? 1 : 0.6);
  v.group.add(fixed, levers);
  const gear: TowGear = { v, lift: new WheelLift(m, v.group), levers };
  if (flat) {
    attachFlatbed(v);
    const b = bedOf(v)!, ram = new Ram(v.group, 'Kippzylinder'), drum = gear.drum = mesh('Seiltrommel'), parked = gear.parked = new THREE.Group();
    b.pivot.add(mesh('Abschlepp-Hilfsrahmen', true));
    drum.position.set(0, DRUM.y, DRUM.z);
    const rope = new Rope(), hook = mesh('Abschlepphaken');
    rope.set(new THREE.Vector3(0, DRUM.y - DRUM.r, DRUM.z), new THREE.Vector3(0, PARKED.y, PARKED.z), 0.3, () => PARKED.y - 0.03);
    hook.position.set(0, PARKED.y, PARKED.z); hook.rotation.y = Math.PI;
    parked.add(rope.mesh, hook);
    b.slide.add(drum, parked);
    b.moved = (tilt) => { const s = Math.sin(tilt), c = Math.cos(tilt), p = b.pivot.position; ram.set(TILT_FOOT.y, TILT_FOOT.z, p.y + TILT_LUG.y * c + TILT_LUG.z * s, p.z - TILT_LUG.y * s + TILT_LUG.z * c); };
    b.moved(0);
  }
  gears.set(v, gear);
  return gear;
}
/** Wie `dressTow`, holt die Modelle bei Bedarf erst (geparkte und gekaufte Abschlepper). */
export function outfitTow(v: Vehicle) {
  if (v.spec.style === 'flatbed') attachFlatbed(v);
  if (towReady()) dressTow(v); else void loadTow().then(() => { dressTow(v); }).catch(() => {});
}

/** Abschlepper, deren Technik gerade von selbst in die Ruhestellung zurückfährt. */
const stowing = new Map<TowGear, { t: number; from: LiftPose; tilt: number; slide: number }>();
/** Technik wieder verstauen (nach dem Absetzen, nach einem Abbruch); `tickStow` bewegt sie, während der Wagen schon anfährt. */
export function stowTow(g: TowGear) {
  const { fold, reach, fork, lift, side } = g.lift, b = bedOf(g.v);
  g.lift.kink = 0;
  if (g.parked) g.parked.visible = true;
  stowing.set(g, { t: 0, from: { fold, reach, fork, lift, side }, tilt: b ? -b.pivot.rotation.x : 0, slide: b ? -b.slide.position.z : 0 });
}
export const stowingNow = (g: TowGear) => stowing.has(g);
/** Neue Szene beginnt: nicht weiter verstauen, sondern gleich in Ruhestellung. */
export function claimTow(g: TowGear) { if (stowing.delete(g)) { g.lift.kink = 0; g.lift.set(g.lift.m.rest); setBed(g.v, 0, 0); } }
export function tickStow(dt: number) {
  for (const [g, s] of stowing) {
    const c = towClip('brille-einklappen'), t = s.t += dt, r = g.lift.m.rest, f = s.from;
    const open = 1 - c.at('fork', t), up = Math.min(1, c.at('lift', t) / 0.35), over = Math.min(1, c.at('fold', t)), k = smooth(t / c.dur);
    g.lift.set({ fork: lerp(f.fork, r.fork, open), lift: lerp(f.lift, r.lift, up), reach: lerp(f.reach, 0, up), fold: lerp(f.fold, r.fold, over), side: lerp(f.side, r.side, open) });
    if (s.tilt || s.slide) setBed(g.v, s.tilt * (1 - k), s.slide * (1 - k));
    if (t >= c.dur) { g.lift.set(r); stowing.delete(g); }
  }
}
/** Neigung der Fläche in Teilen des größten Winkels (Tests, Geräusche). */
export const tiltShare = (v: Vehicle) => { const b = bedOf(v); return b ? -b.pivot.rotation.x / BED_TILT : 0; };

const SEG = 14, SIDES = 5;
/** Stahlseil zwischen zwei Punkten, das durchhängt und auf dem Untergrund aufliegt (`floor`: Mindesthöhe an einem Punkt). */
export class Rope {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array((SEG + 1) * SIDES * 3); private nor = new Float32Array((SEG + 1) * SIDES * 3);
  constructor(private r = 0.011) {
    const g = new THREE.BufferGeometry(), idx: number[] = [], n = (SEG + 1) * SIDES;
    for (let i = 0; i < SEG; i++) for (let k = 0; k < SIDES; k++) { const a = i * SIDES + k, b = i * SIDES + (k + 1) % SIDES; idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.05), 3));
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(g, gearMat);
    this.mesh.userData.ownGeo = true;
  }
  set(a: THREE.Vector3, b: THREE.Vector3, sag = 0, floor?: (x: number, z: number) => number) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length() || 1, side = new THREE.Vector3(d.z, 0, -d.x);
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0); else side.normalize();
    const up = new THREE.Vector3().crossVectors(d.divideScalar(len), side).normalize();
    for (let i = 0, o = 0; i <= SEG; i++) {
      const u = i / SEG, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
      let y = a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u);
      if (floor && i && i < SEG) y = Math.max(y, floor(x, z) + this.r);
      for (let k = 0; k < SIDES; k++, o += 3) {
        const g = k / SIDES * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
        this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz;
        this.pos[o] = x + nx * this.r; this.pos[o + 1] = y + ny * this.r; this.pos[o + 2] = z + nz * this.r;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    g.boundingSphere!.center.addVectors(a, b).multiplyScalar(0.5); g.boundingSphere!.radius = len / 2 + sag + 0.1;
  }
}
/** Teil aus der Abschlepptechnik (Haken, Kette, Gurt, Zusatzleuchte). */
export const towPart = mesh;
