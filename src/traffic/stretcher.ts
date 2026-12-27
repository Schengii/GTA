import * as THREE from 'three';
import { createHuman, type Human, type HumanOpts } from '../npc/human';
import { gear } from './emsGear';

/**
 * Sanitäter mit Trage: aussteigen, Hecktüren öffnen, Trage herausziehen, gemeinsam zum Opfer fahren (vorn zieht einer, hinten schiebt
 * einer), daneben abstellen, kniend versorgen (Herzdruckmassage) oder zudecken, Trage absenken, Opfer hinüberheben, Trage hochfahren,
 * zurück und einladen. Hat der Wagen noch Platz und liegt noch jemand da (`CrewOpts.more`), kommt das Opfer auf einen Liegeplatz
 * (`stow`) und die Trage rollt wieder hinaus. Zum Schluss steigen beide ein, die Türen schließen. Ohne DOM testbar.
 */
export type CrewPhase = 'doors' | 'out' | 'approach' | 'turn' | 'treat' | 'lower' | 'lift' | 'raise' | 'back' | 'align' | 'load' | 'stow' | 'board' | 'done';

/** Fahrzeug aus Sicht der Besatzung: Rettungswagen oder Rettungshubschrauber; weitere Liegeplätze hat nur der Rettungswagen. */
export interface CrewVehicle {
  x: number; z: number; heading: number; group: THREE.Object3D; spec: { length: number; width: number; tracht?: Partial<HumanOpts> };
  setGate?(k: number): void; readonly gateSpec?: { x: number; y0: number; y1: number }; readonly racks?: readonly [number, number, number][];
}
/** Opfer: liegt (fall(1)), Füße bei (x, z), Kopf in Richtung -z der Gruppe. Tote (`dead`) werden zugedeckt statt versorgt. */
export interface CrewPatient { h: Human; x: number; z: number; dead?: boolean }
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
/** Höhe der Liegefläche abgesenkt bzw. hochgefahren (hoch: Auflage im Wagen, die Beine klappen beim Einladen ein). */
export const LOW_Y = 0.36, HIGH_Y = 0.96;
/** Tempo mit leerer und beladener Trage (m/s), Drehen der Trage (rad/s). */
export const PUSH_SPEED = 2.8, LOADED_SPEED = 2.1, STRETCHER_TURN = 1.6;
export const TREAT_TIME = 6;
/** Sekunden, in denen die Sanitäter einen Toten zudecken (statt `TREAT_TIME`). */
export const COVER_TIME = 1.9;
/** Höchste Drehgeschwindigkeit der Sanitäter (rad/s), damit sie sich nicht ruckartig umdrehen. */
export const CREW_TURN = 5;
/** Anlauf und Bremsen der Sanitäter beim Gehen (m/s²) und Tempo ohne Trage (m/s). */
export const WALK_ACCEL = 5, WALK_DECEL = 4, EMBARK_SPEED = 3;
export const BODY_LEN = 1.85;
/** Griffe der Trage ab Mitte, Abstand der Trage neben dem Liegenden, Abstand der knienden Sanitäter. */
export const HANDLE = 1.18;
const BESIDE = 0.85, KNEEL = 0.46;
/** Mitte der eingeladenen Trage ab Heckende: vorderer und hinterer Stellplatz im Wagen. */
export const SLOTS = [1.42, 3.95] as const;

/** Trage aus Blender: Liegefläche (`top`), Kopfende +z, Beine (`setLift` streckt sie) und Rollen. */
export function buildStretcher(): THREE.Group & { userData: { setLift(k: number): void; top: THREE.Group } } {
  const g = new THREE.Group() as THREE.Group & { userData: { setLift(k: number): void; top: THREE.Group } };
  g.name = 'stretcher';
  const top = new THREE.Group(), legs = gear('Rolltrage-Beine');
  top.add(gear('Rolltrage'));
  g.add(top, legs, gear('Rolltrage-Rollen'));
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

/** Kleidung der Rettungskräfte: Sanitäter k. */
export const medicLook = (k: number, tracht?: Partial<HumanOpts>): HumanOpts => ({ shirt: 0xe0401c, pants: 0x222833, skin: k ? 0xc49068 : 0xe0b48c, scale: 1.08, top: 6 as const, accent: 0xd8e2e2, ...(k ? { hairStyle: 2 as const, hair: 0x2a1c12 } : {}), ...tracht });

const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const toward = (a: number, b: number, step: number) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), step);

/** Gemeinsames Heck mehrerer Trupps an einem Wagen: Türstellung, wer gerade ein- oder auslädt, belegte Liege- und Stellplätze. */
export class Bay {
  private open = [0, 0];
  private holder: number | null = null;
  racks = 0; parked = 0;
  constructor(private v: CrewVehicle, readonly teams = 1) {}
  door(team: number, k: number) { this.open[team] = k; this.v.setGate?.(ease(Math.max(...this.open))); }
  take(team: number) { if (this.holder !== null && this.holder !== team) return false; this.holder = team; return true; }
  free(team: number) { if (this.holder === team) this.holder = null; }
}

export interface CrewOpts {
  /** Nächstes Opfer, das dieser Trupp noch mitnimmt (gefragt, sobald er mit dem vorigen am Heck steht). */
  more?: () => CrewPatient | null;
  /** Zwei Trupps an einem Wagen (Großraum-Rettungswagen): gemeinsames Heck, eigene Nummer. */
  bay?: Bay; team?: 0 | 1;
}
interface Stance { grip: number; mode: number; aid: number; crouch: number }

export class StretcherCrew {
  phase: CrewPhase = 'doors';
  readonly medics: [Human, Human];
  readonly stretcher: ReturnType<typeof buildStretcher>;
  /** Schon eingeladene Opfer. */
  readonly loaded: CrewPatient[] = [];
  private t = 0;
  private lift = 1;
  /** 0 = Rollen auf der Straße, 1 = Trage steht mit eingeklappten Beinen auf dem Wagenboden. */
  private inside = 1;
  /** Mitte und Richtung (Kopfende) der Trage, Fahrtrichtung (1 = Kopfende voran) und Tempo. */
  private sx = 0; private sz = 0; private sh = 0; private dir = -1; private speed = 0;
  private carried = false;
  private wob = 0;
  /** Haltung, Gehtempo (m/s) und Zwischenziel je Sanitäter. */
  private stance: [Stance, Stance] = [{ grip: 0, mode: 1, aid: 0, crouch: 0 }, { grip: 0, mode: 1, aid: 0, crouch: 0 }];
  private pace: [number, number] = [0, 0];
  private stage: [number, number] = [0, 0];
  private emerged = false;
  private route: { x: number; z: number }[] = [];
  private routeFor = '';
  private next: CrewPatient | null = null;
  private readonly bay: Bay;
  private readonly team: number;
  private bag: THREE.Mesh;
  /** Decke mit Gurten bzw. Tuch je Opfer: hängt an der Figur. */
  private covers = new Map<CrewPatient, THREE.Mesh>();
  private axis: ReturnType<StretcherCrew['computeAxis']> | null = null;
  private slot: number;

  constructor(private scene: THREE.Scene, private v: CrewVehicle, private patient: CrewPatient | null, private ground: (x: number, z: number) => number, private obstacles: () => readonly CrewBox[] = () => [], private away?: { x: number; z: number }, private opts: CrewOpts = {}) {
    this.bay = opts.bay ?? new Bay(v); this.team = opts.team ?? 0; this.slot = this.team;
    this.medics = [createHuman(medicLook(0, v.spec.tracht)), createHuman(medicLook(1, v.spec.tracht))];
    this.stretcher = buildStretcher();
    this.stretcher.visible = false;
    scene.add(this.stretcher);
    for (const m of this.medics) { m.group.visible = false; scene.add(m.group); }
    this.bag = gear('Sanitaetsrucksack');
    this.wearBag();
    this.sh = v.heading; this.slide(SLOTS[this.slot]);
  }

  /** Der Trupp ist beim Opfer (oder auf den letzten Metern): Ersthelfer machen Platz. */
  get reached() { return this.phase === 'approach' ? !!this.patient && Math.hypot(this.sx - this.patient.x, this.sz - this.patient.z) < 4 : this.phase !== 'doors' && this.phase !== 'out'; }
  /** Opfer, um das sich der Trupp gerade kümmert. */
  get current() { return this.patient; }
  private fwd() { return { x: Math.sin(this.v.heading), z: Math.cos(this.v.heading) }; }
  /** Punkt am Heck: `d` Meter hinter dem Heckende, `lat` Meter nach links. */
  private rear(d: number, lat = 0) { const f = this.fwd(), l = this.v.spec.length / 2 + d; return { x: this.v.x - f.x * l + f.z * lat, z: this.v.z - f.z * l - f.x * lat }; }
  /** Kabinentür des Sanitäters k (0 links, 1 rechts), knapp hinter der Front. */
  private cabDoor(k: number) {
    const side = k === 0 ? 1 : -1, p = this.rear(1.7 - this.v.spec.length, side * (this.v.spec.width / 2 + 0.55));
    return { ...p, face: this.v.heading + side * Math.PI / 2 }; // Blick nach außen
  }
  /** Ecke am Heck, um die man außen am Wagen entlang zum Heck geht. */
  private rearCorner(k: number) { return this.rear(1.0, (k === 0 ? 1 : -1) * (this.v.spec.width / 2 + 0.65 + this.team * 0.5)); }
  /** Standplatz am Heck, außerhalb der aufschwingenden Türen. */
  private rearSpot(k: number) { return this.rear(1.35 + this.team * 1.2, (k === 0 ? 1 : -1) * (0.75 + this.team * 0.9)); }

  // ---------------------------------------------------------------- Türen und Ausrüstung
  private setDoors(k: number) {
    const u = Math.max(0, Math.min(1, k));
    this.bay.door(this.team, u);
    if (this.inside === 1) this.stretcher.visible = u > 0; // steht im Wagen, durch die offenen Türen zu sehen
  }
  private wearBag() { const s = this.medics[1].group.getObjectByName('spine')!; this.bag.position.set(0, 0.02, -0.2); this.bag.rotation.set(0, Math.PI, 0); this.bag.scale.setScalar(0.85); s.add(this.bag); }
  private dropBag(x: number, z: number, h: number) { this.bag.position.set(x, this.ground(x, z), z); this.bag.rotation.set(0, h, 0); this.bag.scale.setScalar(1); this.scene.add(this.bag); }
  /** Decke oder Tuch von den Füßen her über das Opfer ziehen (0..1). */
  private cover(p: CrewPatient, k: number) {
    let m = this.covers.get(p);
    if (k <= 0) return;
    if (!m) { m = gear(p.dead ? 'Leichentuch' : 'Rolltrage-Gurte'); if (!p.dead) { m.rotation.y = Math.PI; m.position.y = -0.1; } p.h.group.add(m); this.covers.set(p, m); }
    const s = Math.max(0.02, Math.min(1, k));
    m.scale.z = s; m.position.z = p.dead ? 0.175 - 1.1 * s : 0.075 - s;
  }

  // ---------------------------------------------------------------- Trage
  /** Trage auf der Längsachse des Wagens: Mitte `s` Meter vor dem Heckende (negativ: dahinter). Über der Heckkante klappen die Beine ein. */
  private slide(s: number) {
    const p = this.rear(-s);
    this.sx = p.x; this.sz = p.z;
    this.inside = ease((s + 1.0) / 1.5);
    this.place();
  }
  private place() {
    const y0 = this.ground(this.sx, this.sz), y1 = this.v.group.position.y + (this.v.gateSpec ? this.v.gateSpec.y0 + 0.045 : 0.6), y = y0 + (y1 - y0) * this.inside;
    this.stretcher.position.set(this.sx, y, this.sz);
    this.stretcher.rotation.y = this.sh;
    this.stretcher.userData.setLift(this.lift * (1 - this.inside));
    if (this.carried && this.patient) { const b = this.bed(); this.patient.h.group.position.set(b.x, b.y, b.z); this.patient.h.group.rotation.y = this.sh + Math.PI; }
  }
  /** Füße des Liegenden auf der Trage (Kopf zum Kissen). */
  private bed() { return { x: this.sx - Math.sin(this.sh) * (BODY_LEN / 2 - 0.02), y: this.stretcher.position.y + this.stretcher.userData.top.position.y + 0.1, z: this.sz - Math.cos(this.sh) * (BODY_LEN / 2 - 0.02) }; }

  /** Weg zum Ziel `T`, das die Trage längs der Achse `h` (Kopfende) erreicht: letzter Abschnitt gerade, `dirs` erlaubte Fahrtrichtungen. */
  private plan(T: { x: number; z: number }, h: number, run: number, dirs: readonly number[]) {
    const own = this.v, cur = { x: this.sx, z: this.sz };
    const boxes = [...this.obstacles(), { x: own.x, z: own.z, heading: own.heading, hl: own.spec.length / 2, hw: own.spec.width / 2 }];
    let best = Infinity;
    for (const dir of dirs) {
      const W = { x: T.x - Math.sin(h) * dir * run, z: T.z - Math.cos(h) * dir * run }, path = [...detour(cur, W, boxes), T];
      let cost = Math.abs(angDiff(Math.atan2(path[0].x - cur.x, path[0].z - cur.z) + (dir < 0 ? Math.PI : 0), this.sh)) * 1.8, a = cur;
      for (const p of path) { cost += Math.hypot(p.x - a.x, p.z - a.z); a = p; }
      if (boxes.some((o) => segmentHitsBox(W.x, W.z, T.x, T.z, o, 0.45))) cost += 40;
      if (cost < best) { best = cost; this.dir = dir; this.route = path; }
    }
  }

  /** Dem geplanten Weg folgen: Die Trage dreht sich in Fahrtrichtung und rollt nur längs, nie seitlich. true am Ziel. */
  private roll(dt: number): boolean {
    const p = this.route[0], last = this.route.length === 1;
    if (!p) return true;
    const dx = p.x - this.sx, dz = p.z - this.sz, d = Math.hypot(dx, dz);
    if (d < (last ? 0.05 : 0.3)) { this.route.shift(); return !this.route.length; }
    const max = this.carried ? LOADED_SPEED : PUSH_SPEED, want = Math.atan2(dx, dz) + (this.dir < 0 ? Math.PI : 0), diff = last && d < 0.5 ? 0 : angDiff(want, this.sh);
    this.sh += Math.sign(diff) * Math.min(Math.abs(diff), STRETCHER_TURN * dt);
    const ready = this.medics.every((m, k) => Math.abs(angDiff(this.gripFace(k), m.group.rotation.y)) < 0.5) && this.stance.every((s) => s.grip > 0.6);
    const go = !ready || Math.abs(diff) > (d < 1.4 ? 0.3 : 0.8) ? 0 : Math.min(max, last ? 0.2 + Math.sqrt(2 * 1.4 * d) : max) * Math.cos(diff);
    this.speed = toward(this.speed, go, (go > this.speed ? 2.4 : 4) * dt);
    const s = Math.min(d, this.speed * dt);
    if (last && d < 0.5) { this.sx += (dx / d) * s; this.sz += (dz / d) * s; } else { this.sx += Math.sin(this.sh) * this.dir * s; this.sz += Math.cos(this.sh) * this.dir * s; }
    this.place();
    this.holdBoth(dt);
    return false;
  }

  // ---------------------------------------------------------------- Sanitäter
  /** Haltung weich ändern und Gliedmaßen setzen. */
  private pose(k: number, speed: number, dt: number, to: Partial<Stance> = {}, press = -1) {
    const s = this.stance[k], m = this.medics[k];
    s.grip = toward(s.grip, to.grip ?? 0, dt * 4.5); s.mode = toward(s.mode, to.mode ?? s.mode, dt * 5);
    s.aid = toward(s.aid, to.aid ?? 0, dt * 1.9); s.crouch = toward(s.crouch, to.crouch ?? 0, dt * 2.2);
    m.grip(ease(s.grip), s.mode); m.crouch(ease(s.crouch)); m.aid(ease(s.aid), press);
    m.animate(speed, dt);
  }
  /** Sanitäter 0 steht am Kopfende, 1 am Fußende; wer in Fahrtrichtung vorn ist, zieht mit den Händen hinter sich. */
  private leads(k: number) { return (k === 0 ? 1 : -1) === this.dir; }
  private gripFace(k: number, leads = this.leads(k)) { return this.sh + ((k === 0) === leads ? 0 : Math.PI); }
  private gripPoint(k: number, leads = this.leads(k)) {
    const d = (HANDLE + (leads ? 0.27 : 0.4)) * (k === 0 ? 1 : -1);
    return { x: this.sx + Math.sin(this.sh) * d, z: this.sz + Math.cos(this.sh) * d };
  }
  /** Am Griff mitgehen: folgt dem Griffpunkt, dreht sich weich in Blickrichtung; die Schritte folgen dem echten Weg. */
  private hold(k: number, dt: number, leads = this.leads(k)) {
    const p = this.gripPoint(k, leads), g = this.medics[k].group, dx = p.x - g.position.x, dz = p.z - g.position.z, d = Math.hypot(dx, dz), step = Math.min(d, 3.2 * dt);
    if (d > 1e-6) { g.position.x += (dx / d) * step; g.position.z += (dz / d) * step; }
    g.position.y = this.ground(g.position.x, g.position.z);
    const diff = angDiff(this.gripFace(k, leads), g.rotation.y);
    g.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), CREW_TURN * dt);
    this.pace[k] += (step / dt - this.pace[k]) * Math.min(1, dt * 10);
    this.pose(k, this.pace[k], dt, { grip: Math.abs(diff) < 0.7 ? 1 : 0, mode: leads ? -1 : 1 });
  }
  private holdBoth(dt: number) { this.hold(0, dt); this.hold(1, dt); }

  /** Sanitäter weich zu einem Punkt gehen lassen und am Ende in Richtung `face` drehen; true, wenn er dort steht und ausgerichtet ist. */
  private walkMedic(k: number, x: number, z: number, face: number, dt: number, speed = EMBARK_SPEED, near = 0.05): boolean {
    const g = this.medics[k].group, dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz);
    const turn = (h: number) => { const diff = angDiff(h, g.rotation.y); g.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), CREW_TURN * dt); return Math.abs(diff) < 0.05; };
    if (this.stance[k].aid > 0.25) { this.pace[k] = 0; this.pose(k, 0, dt); return false; } // erst aufstehen
    if (d > near) {
      // weich anlaufen und vor dem Ziel abbremsen (kein Ruck, die Schrittanimation folgt dem echten Tempo)
      const goal = Math.min(speed, 0.35 + Math.sqrt(2 * WALK_DECEL * d));
      this.pace[k] += Math.max(-WALK_DECEL * 2 * dt, Math.min(WALK_ACCEL * dt, goal - this.pace[k]));
      const st = Math.min(d, this.pace[k] * dt);
      g.position.set(g.position.x + (dx / d) * st, this.ground(x, z), g.position.z + (dz / d) * st);
      turn(d > 0.35 ? Math.atan2(dx, dz) : face);
      this.pose(k, this.pace[k], dt);
      return false;
    }
    this.pace[k] = 0;
    const ok = turn(face);
    this.pose(k, ok ? 0 : 0.6, dt);
    return ok;
  }
  /** Wie `walkMedic`, aber über Zwischenpunkte (ohne dort anzuhalten); `stage` zählt mit. */
  private walkVia(k: number, via: readonly { x: number; z: number }[], x: number, z: number, face: number, dt: number) {
    const p = via[this.stage[k]];
    if (!p) return this.walkMedic(k, x, z, face, dt);
    const g = this.medics[k].group;
    this.walkMedic(k, p.x, p.z, g.rotation.y, dt);
    if (Math.hypot(p.x - g.position.x, p.z - g.position.z) < 0.35) this.stage[k]++;
    return false;
  }

  // ---------------------------------------------------------------- Opfer
  /** Lage des Opfers, einmal festgehalten: Mitte, Kopfrichtung und Seite, auf der die Trage steht. */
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
  /** Punkt am Opfer: `along` zum Kopf, `lat` zur Trage hin. */
  private beside(along: number, lat: number) { const a = this.patientAxis(); return { x: a.cx + a.hx * along + a.lx * lat, z: a.cz + a.hz * along + a.lz * lat }; }
  private static readonly SPOT = [0.36, -0.42] as const;
  /** Auf der freien Seite neben dem Opfer knien: Weg um Kopf bzw. Füße herum, dann auf die Knie. */
  private kneelBeside(k: number, dt: number, press = -1) {
    const a = this.patientAxis(), p = this.beside(StretcherCrew.SPOT[k], -KNEEL), face = Math.atan2(a.lx, a.lz), s = k === 0 ? 1 : -1, g = this.medics[k].group;
    if (this.stage[k] < 9) {
      if (!this.walkVia(k, [this.beside(s * 1.5, 0.2), this.beside(s * 1.15, -KNEEL - 0.15)], p.x, p.z, face, dt)) return false;
      this.stage[k] = 9;
    }
    g.rotation.y += Math.sign(angDiff(face, g.rotation.y)) * Math.min(Math.abs(angDiff(face, g.rotation.y)), CREW_TURN * dt);
    this.pose(k, 0, dt, { aid: 1 }, press);
    return this.stance[k].aid > 0.9;
  }

  /** Ein Schritt; true, sobald alles eingeladen ist und die Türen zu sind. */
  update(dt: number): boolean {
    this.t += dt;
    const go = (p: CrewPhase) => { this.phase = p; this.t = 0; this.stage = [0, 0]; this.speed = 0; };
    const p = this.patient;
    if (p && this.phase !== 'doors' && this.phase !== 'out' && this.phase !== 'approach' && this.phase !== 'turn') {
      p.h.rest(this.phase === 'treat' ? Math.min(1, this.t / 2) : 1);
      p.h.animate(0, dt);
    }
    switch (this.phase) {
      case 'doors': { // aussteigen, außen am Wagen zum Heck, dann schwingen die Türen auf
        if (!this.emerged) {
          if (this.t < this.team * 1.6) break; // der zweite Trupp steigt nach dem ersten aus
          this.emerged = true;
          this.medics.forEach((m, k) => { const c = this.cabDoor(k); m.group.visible = true; m.group.position.set(c.x, this.ground(c.x, c.z), c.z); m.group.rotation.y = c.face; });
        }
        const there = [0, 1].map((k) => { const q = this.rearSpot(k); return this.walkVia(k, [this.rearCorner(k)], q.x, q.z, this.v.heading, dt); });
        const close = this.medics.every((m, k) => { const q = this.rearSpot(k); return this.stage[k] > 0 && Math.hypot(m.group.position.x - q.x, m.group.position.z - q.z) < 1; });
        if (this.wob === 0 && ((there[0] && there[1]) || close || this.t > 8)) this.wob = this.t;
        if (this.wob > 0) { this.setDoors((this.t - this.wob) / 1.1); if (this.t - this.wob > 1.15) { this.wob = 0; go('out'); } }
        break;
      }
      case 'out': { // Sanitäter 1 zieht die Trage am Fußende heraus, der andere geht ans Kopfende
        const end = -2.15, from = SLOTS[this.slot], q = this.gripPoint(1, false), m1 = this.medics[1].group.position;
        if (!this.bay.take(this.team) && this.t < 60) { this.wob = this.t = 0; this.pose(0, 0, dt); this.pose(1, 0, dt); break; }
        if (this.wob === 0) {
          if (this.t < 0.02) this.slide(from);
          this.walkMedic(1, q.x, q.z, this.v.heading, dt, EMBARK_SPEED);
          if (Math.hypot(q.x - m1.x, q.z - m1.z) < 0.08 || this.t > 4 || (this.slot === 1 && Math.hypot(q.x - m1.x, q.z - m1.z) < 2.9)) this.wob = this.t;
          this.pose(0, 0, dt);
          break;
        }
        const time = (from - end) / 1.9, k = (this.t - this.wob) / time;
        this.slide(from + (end - from) * ease(k));
        this.stretcher.visible = true;
        this.sh = this.v.heading;
        this.hold(1, dt, false);
        if (k < 0.8) { this.pose(0, 0, dt); break; }
        const h = this.gripPoint(0, false), ok = this.walkMedic(0, h.x, h.z, this.v.heading + Math.PI, dt);
        if (k >= 1 && (ok || k > 3)) { this.wob = 0; this.inside = 0; this.place(); go(p ? 'approach' : 'board'); }
        break;
      }
      case 'approach': { // gemeinsam neben das Opfer fahren
        if (this.routeFor !== 'approach') { this.routeFor = 'approach'; this.plan(this.beside(0, BESIDE), this.patientAxis().head, 2.4, [1, -1]); }
        const r = this.rear(0);
        if (Math.hypot(this.sx - r.x, this.sz - r.z) > 3.1) this.bay.free(this.team);
        if (this.roll(dt) || this.t > 45) go('turn');
        break;
      }
      case 'turn': {
        const diff = angDiff(this.patientAxis().head, this.sh), q = this.beside(0, BESIDE);
        this.bay.free(this.team);
        this.sh += Math.sign(diff) * Math.min(Math.abs(diff), STRETCHER_TURN * dt);
        this.sx = toward(this.sx, q.x, dt); this.sz = toward(this.sz, q.z, dt);
        this.place(); this.holdBoth(dt);
        if (Math.abs(diff) < 0.02 || this.t > 4) { this.sh = this.patientAxis().head; go('treat'); }
        break;
      }
      case 'treat': { // Verletzte: Herzdruckmassage und Verbände; Tote: Tuch darüberziehen
        const dead = !!p?.dead, time = dead ? COVER_TIME : TREAT_TIME;
        const here = [0, 1].map((k) => this.kneelBeside(k, dt, !dead && k === 0 ? 0.5 + 0.5 * Math.sin(this.wob * 11.5) : -1));
        if (this.stage[1] === 9 && this.bag.parent !== this.scene) { const q = this.beside(-1.05, -KNEEL - 0.1), a = this.patientAxis(); this.dropBag(q.x, q.z, Math.atan2(a.lx, a.lz)); }
        if (here[0] && here[1]) this.wob += dt; else if (this.t > time + 9) this.wob = time;
        if (dead) this.cover(p!, ease((this.wob - 0.3) / 1.6));
        if (this.wob >= time) { this.wob = 0; go('lower'); this.stage = [9, 9]; }
        break;
      }
      case 'lower': { // Trage absenken, die beiden bleiben beim Opfer
        this.lift = 1 - ease(this.t / 0.7);
        this.kneelBeside(0, dt); this.kneelBeside(1, dt);
        this.place();
        if (this.t > 0.72) go('lift');
        break;
      }
      case 'lift': { // gemeinsam anheben, seitlich mitgehen, auf der Trage ablegen
        const up = ease(this.t / 0.6), k = ease((this.t - 0.5) / 1.0), dn = ease((this.t - 1.5) / 0.5), g = p!.h.group, b = this.bed(), y0 = this.ground(p!.x, p!.z);
        g.position.set(p!.x + (b.x - p!.x) * k, y0 + 0.5 * up + (b.y - y0 - 0.5) * dn, p!.z + (b.z - p!.z) * k);
        g.rotation.y += angDiff(this.sh + Math.PI, g.rotation.y) * k;
        [0, 1].forEach((i) => {
          const q = this.beside(StretcherCrew.SPOT[i], -KNEEL + (BESIDE - 0.32) * k), m = this.medics[i].group.position, v = Math.hypot(q.x - m.x, q.z - m.z) / dt;
          m.set(q.x, this.ground(q.x, q.z), q.z);
          this.pose(i, Math.min(1.2, v), dt, { grip: 1, mode: 1, crouch: 0.75 - 0.35 * k + 0.35 * dn });
        });
        if (this.t > 2.05) { this.carried = true; this.place(); go('raise'); }
        break;
      }
      case 'raise': { // zudecken und angurten, Trage hochfahren, an die Griffe
        if (!p!.dead) this.cover(p!, ease(this.t / 0.9));
        this.lift = ease((this.t - 0.4) / 0.9);
        this.place();
        if (this.t < 0.5) { this.pose(0, 0, dt, { grip: 1, mode: 1, crouch: 0.5 }); this.pose(1, 0, dt, { grip: 1, mode: 1, crouch: 0.5 }); break; }
        if (this.bag.parent === this.scene) this.wearBag();
        this.dir = 1;
        const ok = [0, 1].map((k) => { const q = this.gripPoint(k), s = k === 0 ? 1 : -1; return this.walkVia(k, [this.beside(s * 1.4, 0.15)], q.x, q.z, this.gripFace(k), dt); });
        if ((this.lift >= 1 && ok[0] && ok[1]) || this.t > 7) { this.lift = 1; this.place(); go('back'); }
        break;
      }
      case 'back': { // zurück, die letzten Meter gerade auf das Heck zu
        if (this.routeFor !== 'back') { this.routeFor = 'back'; this.plan(this.rear(2.15), this.v.heading, this.bay.teams > 1 ? 3.6 : 2.4, [1]); }
        if (this.route.length === 1 && !this.bay.take(this.team) && this.t < 90) { this.speed = 0; this.holdBoth(dt); break; } // ein anderer Trupp steht am Heck
        if (this.roll(dt) || this.t > 100) go('align');
        break;
      }
      case 'align': {
        const diff = angDiff(this.v.heading, this.sh), q = this.rear(2.15);
        this.sh += Math.sign(diff) * Math.min(Math.abs(diff), STRETCHER_TURN * dt);
        this.sx = toward(this.sx, q.x, dt * 1.5); this.sz = toward(this.sz, q.z, dt * 1.5);
        this.place(); this.hold(1, dt);
        const s = this.rear(1.35, 0.8), ok = this.walkMedic(0, s.x, s.z, this.v.heading - Math.PI / 2, dt); // der vordere tritt zur Seite
        if ((ok && Math.abs(diff) < 0.02) || this.t > 4) {
          this.sh = this.v.heading;
          this.next = (this.v.racks?.length ?? 0) > this.bay.racks ? this.opts.more?.() ?? null : null;
          this.slot = !this.next && this.bay.teams > 1 && this.bay.parked === 0 ? 1 : 0;
          if (!this.next) this.bay.parked++;
          go('load');
        }
        break;
      }
      case 'load': { // Kopfende voran hinein, der hintere schiebt nach
        const to = SLOTS[this.slot], k = this.t / ((to + 2.15) / 1.8);
        this.slide(-2.15 + (to + 2.15) * ease(k));
        const lim = this.rear(0.3), g = this.medics[1].group.position, q = this.gripPoint(1, false), f = this.fwd();
        if ((q.x - lim.x) * f.x + (q.z - lim.z) * f.z < 0) this.hold(1, dt, false); // bis zur Stoßstange, den Rest rollt sie in den Schienen
        else { g.x = lim.x; g.z = lim.z; this.pose(1, 0, dt, { grip: k < 1 ? 1 : 0, mode: 1 }); }
        this.pose(0, 0, dt);
        if (k >= 1.05) {
          if (p && !this.loaded.includes(p)) this.loaded.push(p);
          if (this.next) go('stow'); else { this.bay.free(this.team); go('board'); }
        }
        break;
      }
      case 'stow': { // von der Trage auf einen Liegeplatz im Wagen heben, dann das nächste Opfer holen
        const r = this.v.racks![this.bay.racks], k = ease(this.t / 1.5), b = this.bed(), f = this.fwd(), g = p!.h.group, z = r[2] - (BODY_LEN / 2);
        this.carried = false;
        const ex = this.v.x + f.z * r[0] + f.x * z, ez = this.v.z - f.x * r[0] + f.z * z, ey = this.v.group.position.y + r[1];
        g.position.set(b.x + (ex - b.x) * k, b.y + (ey - b.y) * k + 0.18 * Math.sin(k * Math.PI), b.z + (ez - b.z) * k);
        this.pose(0, 0, dt); this.pose(1, 0, dt, { grip: 1, mode: 1 });
        if (this.t > 1.6) { this.bay.racks++; this.patient = this.next; this.next = null; this.axis = null; this.routeFor = ''; this.dir = -1; this.slot = 0; go('out'); }
        break;
      }
      case 'board': { // außen zurück zur Kabine und einsteigen, Türen schließen
        const inn = [0, 1].map((k) => {
          const g = this.medics[k].group;
          if (!g.visible) return true;
          const c = this.cabDoor(k), n = this.stage[k];
          this.walkVia(k, [this.rearCorner(k)], c.x, c.z, c.face + Math.PI, dt);
          if (n > 0 && Math.hypot(g.position.x - c.x, g.position.z - c.z) < 0.3) { g.visible = false; return true; }
          return false;
        });
        this.setDoors(1 - (this.t - 0.9) / 1.0);
        if ((inn[0] && inn[1] && this.t > 2) || this.t > 12) {
          for (const m of this.medics) m.group.visible = false;
          this.setDoors(0);
          this.stretcher.visible = false; for (const l of this.loaded) l.h.group.visible = false;
          go('done');
        }
        break;
      }
      case 'done': return true;
    }
    return false;
  }

  /** Alles aus der Szene nehmen und die Türen schließen; die Opfer gehören dem Aufrufer (eingeladene sind unsichtbar). */
  dispose() {
    this.bay.free(this.team);
    this.bay.door(this.team, 0);
    for (const [p, m] of this.covers) { if (this.loaded.includes(p)) p.h.group.visible = false; else if (!p.dead) p.h.group.remove(m); }
    this.scene.remove(this.stretcher, this.bag);
    for (const m of this.medics) this.scene.remove(m.group);
  }
}
