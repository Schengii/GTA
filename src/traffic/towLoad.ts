import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import { BED_REAR, BED_SLIDE, BED_TILT, BED_TOP, bedPoint, loadZ } from './flatbedDims';
import { setBed } from './flatbedModel';
import { FLAT_LIFT, LIFT_BAR, SMALL_LIFT, cradleDrop, cradleHalf, haulReach, hookDistance, type LiftMount } from './towDims';
import { DRUM, PARKED, Rope, claimTow, dressTow, smooth, stowTow, stowingNow, towPart, type TowGear } from './towGear';
import { towClip } from './towModels';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** So schnell dreht sich das Wrack am Haken höchstens (rad/s), auch wenn der Abschleppwagen zur Seite geschoben wird; größter Knickwinkel (rad). */
export const TRAIL_TURN = 2.4, TOW_MAX_KINK = 0.75;
/** Platte Reifen eines Wracks stehen so tief (m) in der Fahrbahn. */
const SINK = -0.03;

/** Welche Achse greift die Hubbrille? `flip` = 0: Wrack steht mit der Front zum Abschlepper, π: mit dem Heck. */
export function hookedEnd(w: Vehicle, flip: number) {
  const a = w.axles, near = flip ? a[a.length - 1] : a[0], far = flip ? a[0] : a[a.length - 1];
  return { near: Math.abs(near.z), far: Math.abs(far.z), over: w.spec.length / 2 - Math.abs(near.z), width: w.spec.width, r: near.r, track: near.x, farR: far.r, farTrack: far.x };
}
export const mountOf = (truck: Vehicle): LiftMount => (truck.spec.style === 'flatbed' ? FLAT_LIFT : SMALL_LIFT);
/** Mittenabstand Abschlepper–Wrack, bei dem die Hubbrille unter die Achse fährt (je nach eingehängtem Ende). */
export const liftDistance = (truck: Vehicle, w: Vehicle) => (flip: number) => { const e = hookedEnd(w, flip); return hookDistance(mountOf(truck), e) + e.near; };

/** Punkt im Abschlepper (x nach links, y nach oben, z nach vorn) in Weltkoordinaten, mit Nick- und Wankwinkel des Wagens. */
export function truckPoint(t: Vehicle, x: number, y: number, z: number, out = new THREE.Vector3()) { t.group.updateMatrix(); return out.set(x, y, z).applyMatrix4(t.group.matrix); }
/** Gegenstück ohne Höhe: Weltpunkt längs und quer im Abschlepper. */
export function inTruck(t: Vehicle, x: number, z: number) { const s = Math.sin(t.heading), c = Math.cos(t.heading), dx = x - t.x, dz = z - t.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
/** Fahrbahnhöhe auf der Ebene des Abschleppwagens: unter einer Brücke zählt die Straße, nicht das Deck. */
export const roadUnder = (t: Vehicle) => (x: number, z: number) => groundHeight(x, z, t.group.position.y + 0.5);

/** Wrack als Stange zwischen den Aufstandspunkten zweier Achsen: Lage, Nicken und Rollen der Räder folgen daraus. */
export class WreckPose {
  readonly end: ReturnType<typeof hookedEnd>;
  private y0: number; private rx0: number; private rz0: number;
  private last: { x: number; z: number } | null = null;
  constructor(readonly w: Vehicle, readonly flip: number) {
    this.end = hookedEnd(w, flip);
    const g = w.group;
    g.rotation.order = 'YXZ';
    if (w.tumble) { w.upright(); g.rotation.z = 0; } // lag auf dem Dach
    this.y0 = g.position.y; this.rx0 = g.rotation.x; this.rz0 = g.rotation.z;
    for (const m of w.soot) if (m.parent === g) { if (g.parent && g.parent.type === 'Scene') g.parent.attach(m); else m.removeFromParent(); }
  }
  get base() { return this.end.near + this.end.far; }
  /** Richtung vom fernen zum nahen Ende. */
  get dir() { return this.w.heading + this.flip; }
  /** Achsmitte über dem Boden in der Welt (Abstand `along` von der Wagenmitte Richtung Abschlepper). */
  spot(along: number, side = 0) { const a = this.dir, s = Math.sin(a), c = Math.cos(a); return { x: this.w.x + s * along + c * side, z: this.w.z + c * along - s * side }; }
  /** Punkt des Wracks (längs Richtung Abschlepper, seitlich links von dort gesehen, Höhe) in Weltkoordinaten, mit Neigung. */
  point(along: number, side: number, y: number, out = new THREE.Vector3()) { const k = this.flip ? -1 : 1; this.w.group.updateMatrix(); return out.set(side * k, y, along * k).applyMatrix4(this.w.group.matrix); }
  /** Setzt die Achsen auf `n` (nah) und `f` (fern); `k` blendet aus der Schieflage des liegenden Wracks über; `roll`: welche Räder mitdrehen. */
  place(n: THREE.Vector3, f: THREE.Vector3, k = 1, roll: 'far' | 'all' = 'all', lean = 0) {
    const w = this.w, g = w.group, dx = n.x - f.x, dz = n.z - f.z, h = Math.atan2(dx, dz), u = this.end.far / this.base, up = Math.atan2(n.y - f.y, Math.hypot(dx, dz));
    const x = f.x + dx * u, z = f.z + dz * u, y = f.y + (n.y - f.y) * u, sign = this.flip ? -1 : 1;
    if (this.last) w.rollWheels(((x - this.last.x) * Math.sin(h) + (z - this.last.z) * Math.cos(h)) * sign, roll === 'all' ? 0 : -sign);
    this.last = { x, z };
    w.vx = 0; w.vz = 0; w.x = x; w.z = z; w.heading = h - this.flip;
    g.position.set(x, lerp(this.y0, y, k), z);
    g.rotation.y = w.heading; g.rotation.x = lerp(this.rx0, -up * sign, k); g.rotation.z = lerp(this.rz0, lean * sign, k);
  }
  /** Am Ende der Szene steht das Wrack wieder für sich. */
  release(truck: Vehicle) { for (const m of this.w.soot) m.removeFromParent(); this.w.group.rotation.x = 0; this.w.group.rotation.z = 0; this.w.group.position.y = roadUnder(truck)(this.w.x, this.w.z); if (this.w.towedBy === truck) this.w.towedBy = null; }
}

/** Radgurte und Zusatzleuchte am Wrack; alles hängt an dessen Gruppe und verschwindet mit `clear`. */
export class Lashing {
  private parts = new Map<string, THREE.Mesh>();
  constructor(private body: WreckPose) {}
  /** Gurt über das Rad am nahen oder fernen Ende, `side` +1 links vom Abschlepper aus gesehen; `k` 0..1 legt ihn auf. */
  strap(near: boolean, side: number, k: number) {
    const key = `${near}|${side}`, e = this.body.end, sign = this.body.flip ? -1 : 1, r = near ? e.r : e.farR;
    let m = this.parts.get(key);
    if (!m) { m = towPart('Radgurt'); m.position.set(side * sign * (near ? e.track : e.farTrack), r, (near ? e.near : -e.far) * sign); if (sign < 0) m.rotation.y = Math.PI; this.parts.set(key, m); this.body.w.group.add(m); }
    m.visible = k > 0.05;
    m.scale.set(1, r / 0.35 * lerp(0.6, 1, k), r / 0.35 * lerp(1.15, 1, k));
  }
  light() {
    const m = towPart('Zusatzleuchte'), sign = this.body.flip ? -1 : 1;
    m.position.set(0, 0.78, -(this.body.w.spec.length / 2 + 0.05) * sign); if (sign < 0) m.rotation.y = Math.PI;
    this.parts.set('licht', m); this.body.w.group.add(m);
  }
  /** Gurte lösen: rutschen vom Rad und sind weg. */
  loosen(k: number) { for (const [key, m] of this.parts) if (key !== 'licht') { m.scale.y *= 1 - 0.2 * k; m.visible = k < 0.9; } }
  get count() { return this.parts.size; }
  clear() { for (const m of this.parts.values()) m.removeFromParent(); this.parts.clear(); }
}

/**
 * Wrack in der Hubbrille: Arm ausklappen, unter die Achse fahren, Gabeln schließen, anheben und heranziehen; auf der Fahrt dreht sich
 * der Querträger mit, die freie Achse läuft wie bei einem Anhänger nach. Die Bewegungen stammen aus den Abläufen `brille-…`.
 */
export class LiftTow {
  readonly gear: TowGear; readonly body: WreckPose; readonly lash: Lashing;
  private reach = 0; private near = 0; private side: number; private road: (x: number, z: number) => number;
  private off = { x: 0, z: 0 }; private farY = 0; private hooked = 0;
  constructor(private truck: Vehicle, wreck: Vehicle, flip: number) {
    this.gear = dressTow(truck);
    this.body = new WreckPose(wreck, flip);
    this.lash = new Lashing(this.body);
    this.side = Math.max(0.38, this.body.end.track + 0.16);
    this.road = roadUnder(truck);
  }
  /** Der Abschlepper steht: nötigen Auszug aus der Lage des Wracks bestimmen. */
  begin() {
    claimTow(this.gear);
    const e = this.body.end, m = this.gear.lift.m, p = this.body.spot(e.near), at = inTruck(this.truck, p.x, p.z);
    this.near = haulReach(m, e);
    this.reach = Math.max(0, m.z - at.z - LIFT_BAR - cradleHalf(e.r));
    this.gear.lift.half = cradleHalf(e.r);
    this.farY = this.body.w.group.position.y;
  }
  /** Längsposition der gegriffenen Achse im Abschlepper (negativ: dahinter). */
  get axleZ() { return this.gear.lift.pinZ - this.gear.lift.half; }
  unfold(t: number) {
    const c = towClip('brille-ausklappen'), l = this.gear.lift, r = l.m.rest;
    l.set({ fold: r.fold * c.at('fold', t), reach: 0, fork: lerp(r.fork, 1, c.at('fork', t)), lift: r.lift * c.at('lift', t) / 0.35, side: lerp(r.side, this.side, smooth(t / c.dur)) });
  }
  under(t: number) {
    const c = towClip('brille-unterfahren'), l = this.gear.lift, fork = c.at('fork', t);
    l.set({ fold: 0, reach: this.reach * c.at('reach', t), fork, lift: 0, side: this.side });
    if (t < c.dur * 0.6) return;
    if (!this.hooked) { const p = this.pin(), e = this.body.end, w = this.body.spot(e.near + l.half); this.off = { x: w.x - p.x, z: w.z - p.z }; }
    this.hooked = Math.max(this.hooked, 1 - fork); this.follow(0, this.hooked);
  }
  raise(t: number, dt: number) {
    const c = towClip('brille-anheben'), k = c.at('reach', t);
    this.gear.lift.set({ fold: 0, reach: lerp(this.near, this.reach, k), fork: 0, lift: c.at('lift', t), side: this.side });
    const u = Math.max(0, Math.min(1, k));
    this.follow(dt, 1, u);
  }
  lower(t: number, dt: number) {
    const c = towClip('brille-absetzen');
    this.gear.lift.set({ fold: 0, reach: this.near, fork: c.at('fork', t), lift: c.at('lift', t), side: this.side });
    if (t < c.dur * 0.5) this.follow(dt);
  }
  private pin() { return truckPoint(this.truck, 0, this.gear.lift.barY, this.gear.lift.pinZ); }
  /** Wrack hängt in der Gabel: nahe Achse am Querträger, ferne Achse zieht nach. `k`: wie fest es schon greift, `off`: Rest des Versatzes vom Anfang. */
  follow(dt: number, k = 1, off = k < 1 ? 1 : 0) {
    const e = this.body.end, l = this.gear.lift, p = this.pin(), ht = this.truck.heading, old = this.body.dir, back = this.body.spot(-e.far);
    p.x += this.off.x * off; p.z += this.off.z * off;
    let a = Math.atan2(p.x - back.x, p.z - back.z);
    const rel = delta(ht, a);
    if (Math.abs(rel) > TOW_MAX_KINK) a = ht + Math.sign(rel) * TOW_MAX_KINK; // kein Einknicken quer zum Abschleppwagen
    const most = TRAIL_TURN * dt;
    a = k < 1 ? old : old + Math.max(-most, Math.min(most, delta(old, a)));
    const s = Math.sin(a), c = Math.cos(a), n = new THREE.Vector3(p.x - s * l.half, p.y + cradleDrop(e.r), p.z - c * l.half);
    n.y = Math.max(n.y, this.road(n.x, n.z) + SINK); // Solange die Gabel tief steht, trägt noch die Straße
    const f0 = this.road(n.x - s * this.body.base, n.z - c * this.body.base) + SINK;
    this.farY += Math.max(-1.2 * dt, Math.min(1.2 * dt, f0 - this.farY)); // Bordsteinkanten nicht als Sprung
    if (Math.abs(f0 - this.farY) > 0.6) this.farY = f0;
    const flat = Math.sqrt(Math.max(0.1, this.body.base ** 2 - (n.y - this.farY) ** 2));
    this.body.place(n, new THREE.Vector3(n.x - s * flat, this.farY, n.z - c * flat), k, 'far');
    l.kink = delta(ht, a) * (k < 1 ? 0 : 1); l.apply();
  }
  haul(dt: number) { this.follow(dt); }
  dispose() { this.lash.clear(); this.body.release(this.truck); stowTow(this.gear); }
}

/**
 * Wrack auf der Kippfläche: Die Fläche schiebt sich nach hinten und kippt, die Winde zieht das Wrack hinauf. Jede Achse steht für sich auf
 * Boden, Rampe oder Fläche, daraus ergibt sich das Nicken. Abläufe `flaeche-…` und `winde-…`.
 */
export class BedLoad {
  readonly gear: TowGear; readonly body: WreckPose; readonly lash: Lashing;
  tilt = 0; slide = 0;
  private from = { near: 0, far: 0, nx: 0, fx: 0 }; private home: number; private at = 0; private road: (x: number, z: number) => number;
  private rope = new Rope(); private hook = towPart('Abschlepphaken'); private chains = [towPart('Kettenstrang'), towPart('Kettenstrang')];
  private rx: number; private wound = 0; private y: { n: number; f: number } | null = null;
  /** Wo der Haken gerade ist: auf der Fläche abgelegt, in einer Hand (Weltpunkt) oder am Wrack. */
  held: THREE.Vector3 | null = null; fixed = false;
  constructor(private scene: THREE.Scene, private truck: Vehicle, wreck: Vehicle, flip: number) {
    this.gear = dressTow(truck);
    claimTow(this.gear);
    this.body = new WreckPose(wreck, flip);
    this.lash = new Lashing(this.body);
    this.road = roadUnder(truck);
    this.home = loadZ(wreck.spec.length) + this.body.end.near - BED_REAR;
    this.rx = truck.group.rotation.x;
    for (const m of [this.rope.mesh, this.hook, ...this.chains]) { m.visible = false; scene.add(m); }
  }
  /** Hinterkante der ausgefahrenen Fläche im Abschlepper. */
  readonly edge = bedPoint(BED_REAR, BED_TOP, BED_TILT, BED_SLIDE);
  begin() {
    const e = this.body.end, n = this.body.spot(e.near), f = this.body.spot(-e.far), a = inTruck(this.truck, n.x, n.z), b = inTruck(this.truck, f.x, f.z);
    this.rx = this.truck.group.rotation.x;
    this.from = { near: a.z - this.edge.z, far: b.z - this.edge.z, nx: a.x, fx: b.x };
    this.at = this.from.near;
  }
  /** Fläche nach dem Ablauf stellen; das Fahrgestell zittert dabei leicht. */
  private bed(clip: string, t: number) {
    const c = towClip(clip);
    this.tilt = BED_TILT * c.at('tilt', t); this.slide = BED_SLIDE * c.at('slide', t);
    setBed(this.truck, this.tilt, this.slide);
    const l = this.gear.lift; // die Hubbrille weicht unter der Fläche nach unten aus
    if (!stowingNow(this.gear)) { l.lift = l.m.rest.lift * (1 - smooth(this.tilt / BED_TILT * 2)); l.apply(); }
    this.truck.group.rotation.x = this.rx + c.at('shake', t) * 0.0025 * Math.sin(t * 31);
  }
  out(t: number) { this.bed('flaeche-ausfahren', t); this.draw(); }
  back(t: number) { this.bed('flaeche-einfahren', t); if (this.fixed) this.carry(); else this.draw(); }
  /** Aufstandspunkt auf dem Weg vom Boden über die Rampe: `s` ab der Hinterkante (negativ: davor), `x` seitlich. */
  private path(s: number, x: number) {
    const bed = bedPoint(BED_REAR + s, BED_TOP, this.tilt, this.slide), p = truckPoint(this.truck, x, bed.y, bed.z);
    if (s >= 0) return p;
    const g = truckPoint(this.truck, x, 0, bedPoint(BED_REAR, BED_TOP, this.tilt, this.slide).z + s);
    return g.setY(lerp(p.y, this.road(g.x, g.z) + SINK, Math.min(1, this.tilt / BED_TILT * 1.2))); // Überlange Wracks ragen bei flacher Fläche hinten hinaus
  }
  private set(s: number, k: number, lean = 0, dt = 0) {
    this.at = s;
    const f = this.from, u = smooth((s - f.near) / (this.home - f.near) * 1.5), n = this.path(s, lerp(f.nx, 0, u)), b = this.path(s - lerp(f.near - f.far, this.body.base, u), lerp(f.fx, 0, u));
    if (this.y && dt) { const m = 1.6 * dt; n.y = this.y.n + Math.max(-m, Math.min(m, n.y - this.y.n)); b.y = this.y.f + Math.max(-m, Math.min(m, b.y - this.y.f)); }
    this.y = { n: n.y, f: b.y };
    this.body.place(n, b, k, 'all', lean + (s > 0 ? this.truck.group.rotation.z : 0));
  }
  /** Anteil des Wegs auf der Fläche (0 am Boden, 1 oben). */
  get share() { return Math.max(0, Math.min(1, (this.at - this.from.near) / (this.home - this.from.near))); }
  /** Winde zieht hinauf. */
  pull(t: number, dt: number) {
    const c = towClip('winde-aufziehen'), u = c.at('pull', t);
    if (u > 0) this.set(lerp(this.from.near, this.home, u), smooth(u * 12), c.at('sway', t) * 0.022, dt);
    this.truck.group.rotation.x = this.rx - 0.012 * smooth(this.at / this.home);
    this.draw(c.at('slack', t) * 0.25);
  }
  /** Winde lässt das Wrack ab, bis es hinter der Rampe steht. */
  letDown(t: number, dt: number) {
    const c = towClip('winde-ablassen'), out = -(this.body.end.over + 0.5), f = this.from;
    f.nx = f.fx = 0; f.far = f.near - this.body.base;
    this.set(lerp(out, this.home, c.at('pull', t)), 1, c.at('sway', t) * 0.022, dt);
    this.draw(c.at('slack', t) * 0.25);
  }
  /** Wrack steht fest auf der Fläche (Fahrt, Rangieren, Einfahren der Fläche). */
  carry() { this.y = null; this.set(this.home, 1); this.draw(); }
  /** Punkt vor der Stoßstange, an dem der Haken die beiden Ketten hält. */
  apex() { const e = this.body.end; return this.body.point(e.near + e.over + 0.42, 0, 0.2); }
  /** Seil, Haken, Ketten und Trommel nachführen. */
  draw(sag = 0) {
    const show = this.fixed || !!this.held, parked = this.gear.parked!;
    parked.visible = !show;
    this.rope.mesh.visible = this.hook.visible = show; for (const c of this.chains) c.visible = this.fixed;
    if (!show) return;
    const d = bedPoint(DRUM.z, DRUM.y - DRUM.r, this.tilt, this.slide), a = truckPoint(this.truck, 0, d.y, d.z), b = this.fixed ? this.apex() : this.held!.clone();
    const e = this.body.end, dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    this.rope.set(a, b, this.fixed ? sag : 0.18, (x, z) => { const q = inTruck(this.truck, x, z), rear = bedPoint(BED_REAR, BED_TOP, this.tilt, this.slide).z; return q.z < rear ? this.road(x, z) : this.truck.group.position.y + bedPoint(BED_REAR, BED_TOP, this.tilt, this.slide).y + (q.z - rear) * Math.tan(this.tilt); });
    this.hook.position.copy(b); this.hook.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.fixed ? dir.normalize() : new THREE.Vector3(0, -1, 0));
    if (this.fixed) this.chains.forEach((c, i) => { const to = this.body.point(e.near + 0.02, (i ? -1 : 1) * 0.34, e.r * 0.75), from = this.hook.localToWorld(new THREE.Vector3(0, -0.015, 0.26)); c.position.copy(from); c.lookAt(to); c.scale.z = from.distanceTo(to) / 0.97; });
    this.gear.drum!.rotation.x = -(this.wound = len / DRUM.r) % (Math.PI * 2);
  }
  /** Abgelegter Haken auf der Fläche in Weltkoordinaten (dort nimmt ihn der Helfer auf). */
  parkedAt() { const p = bedPoint(PARKED.z, PARKED.y, this.tilt, this.slide); return truckPoint(this.truck, 0, p.y, p.z); }
  /** Seil in Umdrehungen der Trommel (Tests). */
  get turns() { return this.wound; }
  dispose() {
    this.scene.remove(this.rope.mesh, this.hook, ...this.chains);
    this.lash.clear(); this.body.release(this.truck); stowTow(this.gear);
  }
}
