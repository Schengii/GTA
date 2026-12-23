import * as THREE from 'three';
import { gearGeometry, gearMat, gearMesh } from './gearModels';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createHuman, type Human } from '../npc/human';

/**
 * Sanitäter mit Trage: Hecktüren öffnen, Trage herausziehen, gemeinsam zum Verletzten schieben, daneben abstellen,
 * kniend versorgen (einer drückt im Takt), Trage absenken, Verletzten hinüberheben, Trage hochfahren, zurück zum Heck
 * schieben und einladen; die Sanitäter steigen ein, die Türen schließen. Rein bis auf Three.js-Objekte (testbar ohne DOM).
 */
export type CrewPhase = 'doors' | 'out' | 'approach' | 'turn' | 'treat' | 'lower' | 'lift' | 'raise' | 'back' | 'align' | 'load' | 'board' | 'done';

/** Fahrzeug aus Sicht der Besatzung. */
export interface CrewVehicle { x: number; z: number; heading: number; group: THREE.Object3D; spec: { length: number; width: number } }
/** Verletzter: liegt (fall(1)), Füße bei (x, z), Kopf in Richtung -z der Gruppe. */
export interface CrewPatient { h: Human; x: number; z: number }
/** Hindernis (Wrack, Rettungswagen) als gedrehtes Rechteck: Mitte, Richtung, halbe Länge und Breite. */
export interface CrewBox { x: number; z: number; heading: number; hl: number; hw: number }

/** Schneidet die Strecke a→b das Rechteck (um `pad` vergrößert)? */
export function segmentHitsBox(ax: number, az: number, bx: number, bz: number, o: CrewBox, pad = 0): boolean {
  const s = Math.sin(o.heading), c = Math.cos(o.heading);
  const loc = (x: number, z: number) => { const dx = x - o.x, dz = z - o.z; return { u: dx * c - dz * s, w: dx * s + dz * c }; }; // u quer, w längs
  const A = loc(ax, az), B = loc(bx, bz), hu = o.hw + pad, hw = o.hl + pad;
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[A.u, B.u - A.u, hu], [A.w, B.w - A.w, hw]] as const) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return false; continue; }
    let ta = (-h - p) / d, tb = (h - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

/** Weg von a nach b um die Rechtecke herum: Zwischenpunkte an den (vergrößerten) Ecken, kürzester freier Umweg. */
export function detour(a: { x: number; z: number }, b: { x: number; z: number }, boxes: readonly CrewBox[], pad = 1.3): { x: number; z: number }[] {
  const corners = (o: CrewBox, e: number) => {
    const s = Math.sin(o.heading), c = Math.cos(o.heading), hu = o.hw + e, hw = o.hl + e;
    return [[-hu, -hw], [hu, -hw], [hu, hw], [-hu, hw]].map(([u, w]) => ({ x: o.x + u * c + w * s, z: o.z - u * s + w * c }));
  };
  const free = (p: { x: number; z: number }, q: { x: number; z: number }) => boxes.every((o) => !segmentHitsBox(p.x, p.z, q.x, q.z, o, pad - 0.05));
  if (free(a, b)) return [b];
  const d = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
  let best: { x: number; z: number }[] | null = null, bestLen = Infinity;
  const pts = boxes.flatMap((o) => corners(o, pad));
  for (const c1 of pts) {
    if (free(a, c1) && free(c1, b)) { const l = d(a, c1) + d(c1, b); if (l < bestLen) { bestLen = l; best = [c1, b]; } }
    for (const c2 of pts) {
      if (c1 === c2 || !free(a, c1) || !free(c1, c2) || !free(c2, b)) continue;
      const l = d(a, c1) + d(c1, c2) + d(c2, b);
      if (l < bestLen) { bestLen = l; best = [c1, c2, b]; }
    }
  }
  return best ?? [b];
}

export const STRETCHER_LEN = 2.0, STRETCHER_W = 0.62;
/** Höhe der Liegefläche abgesenkt bzw. hochgefahren. */
export const LOW_Y = 0.36, HIGH_Y = 0.86;
export const PUSH_SPEED = 1.5, TREAT_TIME = 6;
/** Höchste Drehgeschwindigkeit der Sanitäter (rad/s), damit sie sich nicht ruckartig umdrehen. */
export const CREW_TURN = 5;
/** Anlauf und Bremsen der Sanitäter beim Gehen (m/s²) und Tempo beim Aus- und Einsteigen (m/s). */
export const WALK_ACCEL = 3.5, WALK_DECEL = 3, EMBARK_SPEED = 2.4;
const BODY_LEN = 1.85;

const mats = {
  frame: new THREE.MeshLambertMaterial({ color: 0xb8bec6 }),
  pad: new THREE.MeshLambertMaterial({ color: 0xd8401c }),
  pillow: new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }),
  wheel: new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
  door: new THREE.MeshLambertMaterial({ color: 0xf0f0ee }),
  glass: new THREE.MeshLambertMaterial({ color: 0x223040 }),
  stripe: new THREE.MeshLambertMaterial({ color: 0xd8261c }),
  hearseDoor: new THREE.MeshLambertMaterial({ color: 0x141518 }),
  hearseGlass: new THREE.MeshLambertMaterial({ color: 0x3a3f46 }),
  sheet: new THREE.MeshLambertMaterial({ color: 0xd6d4cc }),
  pall: new THREE.MeshLambertMaterial({ color: 0x2a2c33 }),
};
const geo = {
  pad: new THREE.BoxGeometry(STRETCHER_W - 0.04, 0.1, STRETCHER_LEN - 0.1),
  pillow: new THREE.BoxGeometry(STRETCHER_W - 0.12, 0.08, 0.32),
  rail: new THREE.BoxGeometry(0.04, 0.04, STRETCHER_LEN),
  bar: new THREE.BoxGeometry(STRETCHER_W + 0.1, 0.035, 0.035),
  leg: new THREE.BoxGeometry(0.035, 1, 0.035),
  wheel: new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10).rotateZ(Math.PI / 2),
  door: new THREE.BoxGeometry(1, 1, 1),
  sheet: new THREE.BoxGeometry(0.82, 0.34, BODY_LEN + 0.16),
};

/** Gestell, Beine und Rollen als je ein Mesh (ein Draw-Call statt vier). Die Beine sind um y = 0 gebaut, `scale.y` streckt alle gemeinsam. */
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.clone().translate(x, y, z);
const CORNERS = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;
const merged = {
  frame: mergeGeometries([
    ...[-1, 1].map((sx) => at(geo.rail, sx * (STRETCHER_W / 2), 0.02, 0)),
    ...[-1, 1].map((sz) => at(geo.bar, 0, 0.02, sz * (STRETCHER_LEN / 2 + 0.06))),
  ]),
  legs: mergeGeometries(CORNERS.map(([sx, sz]) => at(geo.leg, sx * 0.24, 0, sz * 0.7))),
  wheels: mergeGeometries(CORNERS.map(([sx, sz]) => at(geo.wheel, sx * 0.24, 0.06, sz * 0.7))),
};

/**
 * Besatzung: Sanitäter (Standard) oder Bestatter (`hearse`: dunkle Anzüge, schwarze Hecktüren ohne Streifen,
 * Matratze dunkel, keine Behandlung; der Tote wird vor dem Umheben mit einem Tuch bedeckt).
 */
export interface CrewOpts { hearse?: boolean }
const UNDERTAKER = { shirt: 0x22242a, pants: 0x1c1d22, skin: 0xe0b48c, scale: 1.04, top: 3 as const, accent: 0xe8e8e8, hair: 0x3a3a3a, hairStyle: 1 as const, shoes: 0x111111 };
/** Sekunden, in denen die Bestatter den Toten zudecken (statt `TREAT_TIME`). */
export const COVER_TIME = 2.5;

/** Trage: Liegefläche (`top`) mit Matratze, Kopfkissen am Kopfende (+z), Griffstangen an beiden Enden; Beine mit Rollen. */
export function buildStretcher(dark = false): THREE.Group & { userData: { setLift(k: number): void; top: THREE.Group } } {
  const g = new THREE.Group() as THREE.Group & { userData: { setLift(k: number): void; top: THREE.Group } };
  g.name = 'stretcher';
  const top = new THREE.Group();
  const pad = new THREE.Mesh(geo.pad, dark ? mats.pall : mats.pad); pad.position.y = 0.05;
  const pillow = new THREE.Mesh(geo.pillow, mats.pillow); pillow.position.set(0, 0.13, STRETCHER_LEN / 2 - 0.28);
  const bed = gearGeometry('Trage-Liege', (dark ? mats.pall : mats.pad).color.getHex());
  if (bed) top.add(new THREE.Mesh(bed, gearMat)); else top.add(pad, pillow, new THREE.Mesh(merged.frame, mats.frame));
  const legs = gearMesh('Trage-Beine', () => new THREE.Mesh(merged.legs, mats.frame));
  g.add(top, legs, gearMesh('Trage-Rollen', () => new THREE.Mesh(merged.wheels, mats.wheel)));
  g.userData = {
    top,
    setLift(k: number) {
      const y = LOW_Y + (HIGH_Y - LOW_Y) * Math.max(0, Math.min(1, k)) - 0.1;
      top.position.y = y;
      legs.scale.y = y - 0.1; legs.position.y = 0.1 + (y - 0.1) / 2;
    },
  };
  g.userData.setLift(1);
  return g;
}

const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class StretcherCrew {
  phase: CrewPhase = 'doors';
  readonly medics: [Human, Human];
  readonly stretcher: ReturnType<typeof buildStretcher>;
  private t = 0;
  private lift = 1;
  /** Mitte und Richtung (Kopfende) der Trage. */
  private sx: number; private sz: number; private sh: number;
  private doors: THREE.Group[] = [];
  private sheet: THREE.Mesh | null = null;
  private carried = false;
  private wob = 0;
  /** Aktuelles Gehtempo je Sanitäter (m/s) und Zwischenziel (0 = Ecke am Wagen, 1 = Endpunkt) beim Aus- und Einsteigen. */
  private pace: [number, number] = [0, 0];
  private stage: [number, number] = [0, 0];
  private emerged = false;
  /** Zwischenpunkte des aktuellen Wegs (um Wrack und Wagen herum). */
  private route: { x: number; z: number }[] = [];
  private routeFor = '';
  /** Lage des Verletzten, einmal festgehalten (beim Hinüberheben dreht sich die Figur, die Kniepunkte sollen dabei stehen bleiben). */
  private axis: ReturnType<StretcherCrew['computeAxis']> | null = null;

  constructor(private scene: THREE.Scene, private v: CrewVehicle, private patient: CrewPatient | null, private ground: (x: number, z: number) => number, private obstacles: () => readonly CrewBox[] = () => [], private away?: { x: number; z: number }, private opts: CrewOpts = {}) {
    const look = opts.hearse ? UNDERTAKER : { shirt: 0xe0401c, pants: 0x222833, skin: 0xe0b48c, scale: 1.08, top: 6 as const, accent: 0xd8e2e2 };
    this.medics = [createHuman(look), createHuman({ ...look, skin: 0xc49068, hairStyle: 2, hair: 0x2a1c12 })];
    this.stretcher = buildStretcher(opts.hearse);
    if (opts.hearse && patient) { // Tuch über dem Toten, erscheint beim Zudecken
      this.sheet = gearMesh('Abdecktuch', () => new THREE.Mesh(geo.sheet, mats.sheet), 0xd6d4cc); this.sheet.visible = false; scene.add(this.sheet);
    }
    // Trage steht anfangs im Wagen (unsichtbar), Kopfende zur Fahrerkabine
    const f = this.fwd();
    this.sx = v.x - f.x * (v.spec.length / 2 - 1.3); this.sz = v.z - f.z * (v.spec.length / 2 - 1.3); this.sh = v.heading;
    this.stretcher.visible = false;
    scene.add(this.stretcher);
    for (const m of this.medics) { m.group.visible = false; scene.add(m.group); }
    this.addDoors();
    this.place();
  }

  private fwd() { return { x: Math.sin(this.v.heading), z: Math.cos(this.v.heading) }; }
  /** Punkt hinter dem Heck (Abstand d vom Heckende). */
  private rear(d: number) { const f = this.fwd(); return { x: this.v.x - f.x * (this.v.spec.length / 2 + d), z: this.v.z - f.z * (this.v.spec.length / 2 + d) }; }

  /** Kabinentür des Sanitäters k (Sanitäter 0 auf der Seite +, 1 auf der Seite −, wie der Standplatz am Heck), knapp hinter der Front. */
  private cabDoor(k: number) {
    const f = this.fwd(), side = k === 0 ? 1 : -1, fw = this.v.spec.length / 2 - 1.7, lat = this.v.spec.width / 2 + 0.55;
    return { x: this.v.x + f.x * fw + f.z * lat * side, z: this.v.z + f.z * fw - f.x * lat * side, face: this.v.heading + side * Math.PI / 2 }; // Blick nach außen
  }
  /** Ecke am Heck, um die man außen am Wagen entlang zum Heck geht (Sanitäter k, gleiche Seite wie seine Kabinentür). */
  private rearCorner(k: number) {
    const p = this.rear(1.0), f = this.fwd(), side = k === 0 ? 1 : -1, lat = this.v.spec.width / 2 + 0.65;
    return { x: p.x + f.z * lat * side, z: p.z - f.x * lat * side };
  }
  /** Standplatz am geöffneten Heck (Sanitäter 0 links, 1 rechts). */
  private rearSpot(k: number) {
    const p = this.rear(0.5), f = this.fwd();
    return { x: p.x + f.z * (k ? -0.9 : 0.9), z: p.z - f.x * (k ? -0.9 : 0.9) };
  }

  /** Zwei Flügeltüren am Heck, an den Außenkanten angeschlagen (öffnen nach außen). */
  private addDoors() {
    const w = this.v.spec.width;
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      const dark = !!this.opts.hearse, hgt = dark ? 1.0 : 1.75; // Leichenwagen: niedrige Heckflügel unter der Fensterlinie
      const leaf = new THREE.Mesh(geo.door, dark ? mats.hearseDoor : mats.door); leaf.scale.set(w * 0.47, hgt, 0.05); leaf.position.x = -side * w * 0.235;
      const win = new THREE.Mesh(geo.door, dark ? mats.hearseGlass : mats.glass); win.scale.set(w * 0.3, dark ? 0.3 : 0.45, 0.06); win.position.set(-side * w * 0.235, dark ? 0.25 : 0.45, 0);
      pivot.add(leaf, win);
      if (!dark) { const st = new THREE.Mesh(geo.door, mats.stripe); st.scale.set(w * 0.47, 0.12, 0.06); st.position.set(-side * w * 0.235, -0.25, 0); pivot.add(st); }
      pivot.position.set(side * w * 0.47, dark ? 0.95 : 1.3, -this.v.spec.length / 2 - 0.035);
      pivot.userData.side = side;
      this.v.group.add(pivot);
      this.doors.push(pivot);
    }
  }
  private setDoors(k: number) { for (const d of this.doors) d.rotation.y = d.userData.side * ease(k) * 1.85; }

  /** Trage, Liegenden und (wenn `push`) die Sanitäter an den Griffen ausrichten. */
  private place(push = false, speed = 0, dt = 0, only = -1) {
    const y = this.ground(this.sx, this.sz);
    this.stretcher.position.set(this.sx, y, this.sz);
    this.stretcher.rotation.y = this.sh;
    this.stretcher.userData.setLift(this.lift);
    if (this.carried && this.patient) {
      // Füße am Fußende, Kopf zum Kissen (Kopf liegt in Richtung -z der Figur)
      const hx = Math.sin(this.sh), hz = Math.cos(this.sh), top = y + this.stretcher.userData.top.position.y + 0.1;
      const fx = this.sx - hx * (BODY_LEN / 2), fz = this.sz - hz * (BODY_LEN / 2);
      this.patient.h.group.position.set(fx, top, fz);
      this.patient.h.group.rotation.y = this.sh + Math.PI;
    }
    this.placeSheet();
    if (!push) return;
    const hx = Math.sin(this.sh), hz = Math.cos(this.sh);
    this.medics.forEach((m, k) => { // vorn zieht einer (schaut in Fahrtrichtung), hinten schiebt einer
      if (only >= 0 && k !== only) return;
      const d = (STRETCHER_LEN / 2 + 0.45) * (k === 0 ? 1 : -1);
      const x = this.sx + hx * d, z = this.sz + hz * d;
      m.group.position.set(x, this.ground(x, z), z);
      m.group.rotation.y = this.sh;
      m.grip(1); m.crouch(0);
      m.animate(speed, dt);
    });
  }

  /** Griffpunkt eines Sanitäters an der Trage (0 vorn am Kopfende, 1 hinten). */
  private gripPoint(k: number) {
    const hx = Math.sin(this.sh), hz = Math.cos(this.sh), d = (STRETCHER_LEN / 2 + 0.45) * (k === 0 ? 1 : -1);
    return { x: this.sx + hx * d, z: this.sz + hz * d };
  }

  /**
   * Sanitäter weich zu einem Punkt gehen lassen und am Ende in Richtung `face` drehen (höchstens `CREW_TURN` rad/s, keine
   * Sprünge). true, wenn er dort steht und ausgerichtet ist.
   */
  private walkMedic(k: number, x: number, z: number, face: number, dt: number, speed = 1.8): boolean {
    const m = this.medics[k], g = m.group, dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz);
    const turn = (h: number) => { const diff = angDiff(h, g.rotation.y); g.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), CREW_TURN * dt); return Math.abs(diff) < 0.05; };
    if (d > 0.06) {
      // weich anlaufen und vor dem Ziel abbremsen (kein Ruck, die Schrittanimation folgt dem echten Tempo)
      const goal = Math.min(speed, 0.35 + Math.sqrt(2 * WALK_DECEL * d));
      this.pace[k] += Math.max(-WALK_DECEL * 2 * dt, Math.min(WALK_ACCEL * dt, goal - this.pace[k]));
      const st = Math.min(d, this.pace[k] * dt);
      g.position.set(g.position.x + (dx / d) * st, this.ground(x, z), g.position.z + (dz / d) * st);
      turn(d > 0.4 ? Math.atan2(dx, dz) : face);
      m.crouch(0); m.animate(this.pace[k], dt);
      return false;
    }
    this.pace[k] = 0;
    g.position.set(x, this.ground(x, z), z);
    const ok = turn(face);
    m.animate(ok ? 0 : 0.6, dt);
    return ok;
  }
  /** Beide an die Griffe gehen lassen; true, wenn beide dort stehen. */
  private walkToGrips(dt: number) {
    let ok = true;
    for (const k of [0, 1]) { const p = this.gripPoint(k); this.medics[k].grip(0); if (!this.walkMedic(k, p.x, p.z, this.sh, dt)) ok = false; }
    return ok;
  }

  /** Trage auf freiem Weg zum Ziel schieben (Umweg um Hindernisse wird beim ersten Aufruf je Ziel geplant). */
  private pushRoute(key: string, tx: number, tz: number, dt: number): boolean {
    if (this.routeFor !== key) {
      this.routeFor = key;
      const own = this.v, boxes = [...this.obstacles(), { x: own.x, z: own.z, heading: own.heading, hl: own.spec.length / 2, hw: own.spec.width / 2 }];
      this.route = detour({ x: this.sx, z: this.sz }, { x: tx, z: tz }, boxes);
    }
    const p = this.route[0] ?? { x: tx, z: tz };
    if (this.pushTo(p.x, p.z, dt)) { if (this.route.length > 1) { this.route.shift(); return false; } return true; }
    return false;
  }

  /** Trage zum Punkt schieben (dreht sich in Fahrtrichtung); true, wenn angekommen. */
  private pushTo(tx: number, tz: number, dt: number): boolean {
    const dx = tx - this.sx, dz = tz - this.sz, d = Math.hypot(dx, dz);
    if (d < 0.08) { this.place(true, 0, dt); return true; }
    const want = Math.atan2(dx, dz), diff = angDiff(want, this.sh);
    this.sh += Math.sign(diff) * Math.min(Math.abs(diff), 2.2 * dt);
    const sp = Math.abs(diff) > 0.6 ? 0.4 : PUSH_SPEED; // erst eindrehen, dann schieben
    const s = Math.min(d, sp * dt);
    this.sx += (dx / d) * s; this.sz += (dz / d) * s;
    this.place(true, sp, dt);
    return false;
  }
  /** Auf der Stelle drehen; true, wenn ausgerichtet. */
  private turnTo(h: number, dt: number): boolean {
    const diff = angDiff(h, this.sh);
    this.sh += Math.sign(diff) * Math.min(Math.abs(diff), 1.6 * dt);
    this.place(true, 0.6, dt);
    return Math.abs(diff) < 0.02;
  }

  /** Lage des Verletzten: Mitte, Ausrichtung (Kopfrichtung) und Seite, auf der die Trage steht. */
  private patientAxis() { return (this.axis ??= this.computeAxis()); }
  private computeAxis() {
    const p = this.patient!, r = p.h.group.rotation.y;
    const hx = -Math.sin(r), hz = -Math.cos(r); // Kopfrichtung
    const cx = p.x + hx * (BODY_LEN / 2), cz = p.z + hz * (BODY_LEN / 2);
    // Trage auf der Seite, die vom Wrack weg zeigt (sonst die zum Wagen hin)
    const ref = this.away, lx = hz, lz = -hx;
    const side = ref ? ((ref.x - cx) * lx + (ref.z - cz) * lz > 0 ? -1 : 1) : ((this.v.x - cx) * lx + (this.v.z - cz) * lz > 0 ? 1 : -1);
    return { cx, cz, hx, hz, lx: lx * side, lz: lz * side, head: Math.atan2(hx, hz) };
  }

  /** Sanitäter an festen Punkten neben dem Liegenden (Seite gegenüber der Trage), mit Haltung. */
  private kneelBeside(k: number, crouch: number, dt: number, gripK = 0) {
    const a = this.patientAxis();
    const along = k === 0 ? 0.55 : -0.35, x = a.cx + a.hx * along - a.lx * 0.7, z = a.cz + a.hz * along - a.lz * 0.7;
    const m = this.medics[k], g = m.group, dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz);
    if (d > 0.1) { // hingehen
      m.grip(0);
      this.walkMedic(k, x, z, Math.atan2(a.lx, a.lz), dt);
      return false;
    }
    const want = Math.atan2(a.lx, a.lz), diff = angDiff(want, g.rotation.y); // Blick zum Liegenden und zur Trage, weich eindrehen
    g.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), CREW_TURN * dt);
    m.crouch(Math.abs(diff) < 0.3 ? crouch : 0); m.grip(gripK); m.animate(0, dt);
    return Math.abs(diff) < 0.3;
  }

  /** Ein Schritt; true, sobald alles eingeladen ist und die Türen zu sind. */
  update(dt: number): boolean {
    this.t += dt;
    const next = (p: CrewPhase) => { this.phase = p; this.t = 0; };
    switch (this.phase) {
      case 'doors': { // Sanitäter steigen vorn aus, gehen außen am Wagen zum Heck, dann schwingen die Türen auf
        if (!this.emerged) {
          this.emerged = true;
          this.medics.forEach((m, k) => { const c = this.cabDoor(k); m.group.visible = true; m.group.position.set(c.x, this.ground(c.x, c.z), c.z); m.group.rotation.y = c.face; this.pace[k] = 0; this.stage[k] = 0; });
        }
        const arrived = [0, 1].map((k) => {
          if (this.stage[k] === 0) { const c = this.rearCorner(k); if (this.walkMedic(k, c.x, c.z, this.v.heading + Math.PI, dt, EMBARK_SPEED) || Math.hypot(this.medics[k].group.position.x - c.x, this.medics[k].group.position.z - c.z) < 0.5) this.stage[k] = 1; return false; }
          const p = this.rearSpot(k); return this.walkMedic(k, p.x, p.z, this.v.heading + Math.PI, dt, EMBARK_SPEED);
        });
        if (this.stage[0] + this.stage[1] > 0 || this.t > 2) this.setDoors((this.t - 1.0) / 0.9);
        if ((arrived[0] && arrived[1] && this.t > 1.9) || this.t > 7) next('out');
        break;
      }
      case 'out': { // Trage rollt rückwärts aus dem Wagen
        const f = this.fwd(), from = this.v.spec.length / 2 - 1.3, to = this.v.spec.length / 2 + 1.6, s = from + (to - from) * ease(this.t / 1.6);
        this.sx = this.v.x - f.x * s; this.sz = this.v.z - f.z * s; this.sh = this.v.heading;
        this.stretcher.visible = s > this.v.spec.length / 2 - 0.6;
        this.place();
        const atGrips = this.t > 0.8 ? this.walkToGrips(dt) : (this.medics.forEach((m) => m.animate(0, dt)), false);
        if ((this.t > 1.7 && atGrips) || this.t > 5) { this.place(true, 0, dt); next(this.patient ? 'approach' : 'board'); }
        break;
      }
      case 'approach': { // gemeinsam zum Verletzten schieben, neben ihm abstellen
        const a = this.patientAxis(), tx = a.cx + a.lx * 1.0, tz = a.cz + a.lz * 1.0;
        if (this.pushRoute('approach', tx, tz, dt) || this.t > 40) next('turn');
        break;
      }
      case 'turn': if (this.turnTo(this.patientAxis().head, dt) || this.t > 4) next('treat'); break;
      case 'treat': { // kniend versorgen, einer drückt im Takt
        this.wob += dt;
        const dead = !!this.opts.hearse, time = dead ? COVER_TIME : TREAT_TIME;
        const here = [0, 1].map((k) => this.kneelBeside(k, dead ? 0.7 : k === 0 ? 0.8 + 0.07 * Math.sin(this.wob * 10) : 0.85, dt, dead ? 1 : 0));
        if (dead && this.sheet && here[0] && here[1] && this.t > COVER_TIME * 0.4) this.sheet.visible = true; // Tuch drüber
        this.place();
        if ((here[0] && here[1] && this.t > time) || this.t > time + 8) next('lower');
        break;
      }
      case 'lower': { // Trage absenken
        this.lift = 1 - ease(this.t / 1.0);
        [0, 1].forEach((k) => this.kneelBeside(k, 0.35, dt));
        this.place();
        if (this.t > 1.1) next('lift');
        break;
      }
      case 'lift': { // Verletzten hinüberheben: Bogen über die Seite auf die Liegefläche
        const p = this.patient!, k = ease(this.t / 1.6);
        [0, 1].forEach((i) => this.kneelBeside(i, 0.65 - 0.45 * Math.sin(k * Math.PI), dt, 1));
        const hx = Math.sin(this.sh), hz = Math.cos(this.sh), y0 = this.ground(p.x, p.z);
        const top = y0 + this.stretcher.userData.top.position.y + 0.1;
        const fx = this.sx - hx * (BODY_LEN / 2), fz = this.sz - hz * (BODY_LEN / 2);
        p.h.group.position.set(p.x + (fx - p.x) * k, y0 + (top - y0) * k + Math.sin(k * Math.PI) * 0.35, p.z + (fz - p.z) * k);
        p.h.group.rotation.y += angDiff(this.sh + Math.PI, p.h.group.rotation.y) * k;
        this.place();
        if (this.t > 1.7) { this.carried = true; next('raise'); }
        break;
      }
      case 'raise': { // Trage hochfahren, Sanitäter an die Griffe
        this.lift = ease(this.t / 1.0);
        this.place();
        const ok = this.walkToGrips(dt);
        if ((this.t > 1.1 && ok) || this.t > 6) { this.place(true, 0, dt); next('back'); }
        break;
      }
      case 'back': { // zurück zum Heck
        const r = this.rear(2.3);
        if (this.pushRoute('back', r.x, r.z, dt) || this.t > 45) next('align');
        break;
      }
      case 'align': if (this.turnTo(this.v.heading, dt) || this.t > 4) next('load'); break;
      case 'load': { // Kopfende voran hinein, vorderer Sanitäter tritt zur Seite, hinterer schiebt nach
        const f = this.fwd(), from = this.v.spec.length / 2 + 2.3, to = this.v.spec.length / 2 - 1.3, s = from + (to - from) * ease(this.t / 1.8);
        this.sx = this.v.x - f.x * s; this.sz = this.v.z - f.z * s;
        this.place(true, 0.7, dt, 1); // nur der hintere schiebt
        const p = this.rear(0.6);
        this.medics[0].grip(0);
        this.walkMedic(0, p.x + f.z * 1.1, p.z - f.x * 1.1, this.v.heading + Math.PI, dt);
        if (this.t > 1.9) { this.stretcher.visible = false; if (this.patient) this.patient.h.group.visible = false; if (this.sheet) this.sheet.visible = false; this.stage = [0, 0]; next('board'); }
        break;
      }
      case 'board': { // Sanitäter gehen außen zurück zur Kabine und steigen ein, Türen schließen
        const inside = [0, 1].map((k) => {
          const m = this.medics[k]; m.grip(0);
          if (!m.group.visible) return true;
          if (this.stage[k] === 0) { const c = this.rearCorner(k); if (this.walkMedic(k, c.x, c.z, this.v.heading, dt, EMBARK_SPEED) || Math.hypot(m.group.position.x - c.x, m.group.position.z - c.z) < 0.5) this.stage[k] = 1; return false; }
          const c = this.cabDoor(k);
          if (this.walkMedic(k, c.x, c.z, c.face + Math.PI, dt, EMBARK_SPEED) || Math.hypot(m.group.position.x - c.x, m.group.position.z - c.z) < 0.35) { m.group.visible = false; return true; }
          return false;
        });
        this.setDoors(1 - (this.t - 0.5) / 0.9);
        if ((inside[0] && inside[1] && this.t > 1.5) || this.t > 9) { for (const m of this.medics) m.group.visible = false; this.stretcher.visible = false; next('done'); }
        break;
      }
      case 'done': return true;
    }
    return false;
  }

  /** Tuch über dem Liegenden (folgt der Figur: am Boden, beim Umheben, auf der Trage). */
  private placeSheet() {
    const s = this.sheet, p = this.patient;
    if (!s || !p || !s.visible) return;
    const g = p.h.group, r = g.rotation.y;
    s.position.set(g.position.x - Math.sin(r) * (BODY_LEN / 2), g.position.y + 0.2, g.position.z - Math.cos(r) * (BODY_LEN / 2));
    s.rotation.y = r;
    s.visible = g.visible;
  }

  /** Alles aus der Szene nehmen (Türen vom Wagen, Trage, Sanitäter, Tuch; der Verletzte gehört dem Aufrufer). */
  dispose() {
    if (this.sheet) this.scene.remove(this.sheet);
    for (const d of this.doors) d.removeFromParent();
    this.doors = [];
    this.scene.remove(this.stretcher);
    for (const m of this.medics) this.scene.remove(m.group);
  }
}
