import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import { Jobs, Worker, type Pt, type Task } from './towCrew';
import { smooth, towPart } from './towGear';
import { LiftTow, liftDistance, mountOf, roadUnder } from './towLoad';
import { towClip } from './towModels';

/** Üblicher Mittenabstand Abschlepper–Wrack beim Einhängen eines Pkw; genau rechnet `towHitch` aus den Achsen. */
export const TOW_HITCH = 5.5;
/** Mittenabstand abzüglich `WINCH_PULL`: fest oder je nach eingehängtem Ende des Wracks (`flip`). */
export type Hitch = number | ((flip: number) => number);
const hitchAt = (h: Hitch, flip: number) => (typeof h === 'number' ? h : h(flip));

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Rangieren vor dem Einhängen: Tempo (m/s), seitlicher Abstand beim Vorbeifahren, Vorfahrt über den Zielpunkt hinaus, Weg der Winde. */
/** Freiraum (Radius in m) beim Prüfen des Rangierwegs: zuerst großzügig, dann knapp. */
export const TOW_CLEARANCE = [1.25, 0.75] as const;
export const MANEUVER_SPEED = 3.2, PASS_OFFSET = 3.4, PULL_AHEAD = 6, WINCH_PULL = 1.0;

/** Blick voraus beim Rangieren (s) und längste Wartezeit (s, je Einhängen), wenn dort ein Fahrzeug steht. */
export const YIELD_AHEAD = 0.6, YIELD_MAX = 8;
export interface Pose { x: number; z: number; h: number }
/** Abschnitt des Rangierwegs; `pivot`: Wenden auf engem Raum (Lage und Richtung gleichmäßig überblendet). */
export interface Leg { a: Pose; b: Pose; rev: boolean; len: number; pivot?: boolean }

/**
 * Rangierweg des Abschleppwagens: an `wreck` (Lage, Ausrichtung `hT` des Abschleppens) seitlich vorbeifahren, bis vor den
 * Zielpunkt, dann rückwärts ansetzen. `side` (±1) ist die Seite, auf der vorbeigefahren wird. Rein, für Tests exportiert.
 */
export function maneuverLegs(start: Pose, wreck: { x: number; z: number }, hT: number, side: number, pass = PASS_OFFSET, viaSide = true, hitch = TOW_HITCH): Leg[] {
  const fx = Math.sin(hT), fz = Math.cos(hT), lx = fz * side, lz = -fx * side;
  const end: Pose = { x: wreck.x + fx * (hitch + WINCH_PULL), z: wreck.z + fz * (hitch + WINCH_PULL), h: hT };
  const ahead: Pose = { x: end.x + fx * PULL_AHEAD, z: end.z + fz * PULL_AHEAD, h: hT };
  const along = (start.x - wreck.x) * fx + (start.z - wreck.z) * fz;
  const pts: { p: Pose; rev: boolean }[] = [];
  if (along < 2 && viaSide) pts.push({ p: { x: wreck.x + lx * pass, z: wreck.z + lz * pass, h: hT }, rev: false }); // noch hinter dem Wrack: seitlich vorbei
  if (along < hitch + WINCH_PULL + PULL_AHEAD - 1) pts.push({ p: ahead, rev: false });
  pts.push({ p: end, rev: true });
  const legs: Leg[] = [];
  let a = start;
  pts.forEach(({ p, rev }, i) => {
    // erster Abschnitt: liegt das Ziel hinter dem Wagen, zuerst rückwärts dorthin (sonst Schleife mit Spitze)
    const back = i === 0 && (p.x - a.x) * Math.sin(a.h) + (p.z - a.z) * Math.cos(a.h) < 0;
    legs.push({ a, b: p, rev: rev || back, len: Math.max(0.5, Math.hypot(p.x - a.x, p.z - a.z)) }); a = p;
  });
  return legs;
}

/** Engster fahrbarer Kurvenradius beim Rangieren (m). */
export const MIN_TURN_RADIUS = 2.6;

/** Rangierweg frei und fahrbar? Mitte und beide Enden des Wagens entlang aller Abschnitte, keine zu engen Kurven. */
function legsFree(legs: Leg[], halfLen: number, free: (x: number, z: number) => boolean, wreck?: WreckBox) {
  const inWreck = (x: number, z: number) => {
    if (!wreck) return false;
    const dx = x - wreck.x, dz = z - wreck.z, s = Math.sin(wreck.heading), c = Math.cos(wreck.heading);
    return Math.abs(dx * c - dz * s) < wreck.spec.width / 2 + 1.1 && Math.abs(dx * s + dz * c) < wreck.spec.length / 2 + 0.6;
  };
  for (const l of legs) {
    const n = Math.max(8, Math.ceil(l.len / 0.5));
    let prev: Pose | null = null;
    for (let i = 0; i <= n; i++) {
      const p = legPose(l, i / n), s = Math.sin(p.h), c = Math.cos(p.h);
      if (prev) {
        const ds = Math.hypot(p.x - prev.x, p.z - prev.z), dh = Math.abs(angleDelta(prev.h, p.h));
        if (dh > 0.02 && dh * MIN_TURN_RADIUS > ds + 0.05) return false; // Spitze oder Drehen auf der Stelle
      }
      prev = p;
      for (const o of [0, halfLen, -halfLen]) if (!free(p.x + s * o, p.z + c * o) || inWreck(p.x + s * o, p.z + c * o)) return false;
    }
  }
  return true;
}

/** Wrack als Rechteck (der Rangierweg darf nicht hindurchführen). */
export interface WreckBox { x: number; z: number; heading: number; spec: { length: number; width: number } }

/**
 * Enge Straße: langsam wenden, bis das Heck zum Wrack zeigt, dann gerade rückwärts ansetzen. Eingehängt wird an dem Ende des
 * Wracks, das zum Abschleppwagen zeigt.
 */
export function turnaroundLegs(start: Pose, wreck: { x: number; z: number; heading: number }, extra = 0, hitch: Hitch = TOW_HITCH): { flip: number; legs: Leg[] } {
  const wx = Math.sin(wreck.heading), wz = Math.cos(wreck.heading);
  const flip = (start.x - wreck.x) * wx + (start.z - wreck.z) * wz >= 0 ? 0 : Math.PI;
  const hT = wreck.heading + flip, fx = Math.sin(hT), fz = Math.cos(hT), reach = hitchAt(hitch, flip) + WINCH_PULL;
  const along = Math.max(reach + 2.5, (start.x - wreck.x) * fx + (start.z - wreck.z) * fz) + extra;
  const q: Pose = { x: wreck.x + fx * along, z: wreck.z + fz * along, h: hT };
  const e: Pose = { x: wreck.x + fx * reach, z: wreck.z + fz * reach, h: hT };
  const turn: Leg = { a: start, b: q, rev: false, pivot: true, len: Math.max(2.5, Math.hypot(q.x - start.x, q.z - start.z) + Math.abs(angleDelta(start.h, hT)) * 2.2) };
  return { flip, legs: [turn, { a: q, b: e, rev: true, len: Math.max(0.5, along - reach) }] };
}

/** Zusätzliche Strecken (m) vor dem Wrack, an denen der Notweg zu wenden versucht. */
const TURN_EXTRA = [0, 3, 6] as const;
/** Bis hierher (m ab dem Start) zählen Nachbarn nicht: Wer schon dicht daneben steht, soll das Wegfahren nicht verhindern. */
const START_SLACK = 1;

/** Führt der Weg an keinem Fahrzeug vorbei hindurch? Mitte und beide Enden des Wagens; Hauswände zählen beim Notweg nicht. */
function legsClear(legs: Leg[], halfLen: number, clear: (x: number, z: number) => boolean) {
  const from = legs[0].a;
  for (const l of legs) {
    const n = Math.max(8, Math.ceil(l.len / 0.5));
    for (let i = 0; i <= n; i++) {
      const p = legPose(l, i / n), s = Math.sin(p.h), c = Math.cos(p.h);
      if (Math.hypot(p.x - from.x, p.z - from.z) < START_SLACK) continue;
      for (const o of [0, halfLen, -halfLen]) if (!clear(p.x + s * o, p.z + c * o)) return false;
    }
  }
  return true;
}

/**
 * Ganzer Plan fürs Einhängen: Rangierweg mit großzügigem, dann knappem Freiraum, sonst der Notweg (wenden) ohne Fahrzeug im Weg.
 * `free` meidet Wände, Möbel und Fahrzeuge, `clear` nur Fahrzeuge. null: gerade ist alles zugestellt.
 */
export function planHook(truck: Parameters<typeof planTow>[0], wreck: Parameters<typeof planTow>[1], free: (x: number, z: number, r: number) => boolean, clear: (x: number, z: number, r: number) => boolean = free, hitch: Hitch = TOW_HITCH): { flip: number; legs: Leg[] } | null {
  for (const r of TOW_CLEARANCE) {
    const pick = planTow(truck, wreck, (x, z) => free(x, z, r), hitch);
    if (pick.legs.length) return pick;
  }
  for (const extra of TURN_EXTRA) {
    const pick = turnaroundLegs({ x: truck.x, z: truck.z, h: truck.heading }, wreck, extra, hitch);
    if (legsClear(pick.legs, truck.spec.length * 0.42, (x, z) => clear(x, z, TOW_CLEARANCE[1]))) return pick;
  }
  return null;
}

/**
 * Wie wird eingehängt? Bevorzugt an dem Ende des Wracks, auf das der Abschleppwagen zufährt (kein Wenden), und auf der Seite,
 * auf der er schon steht; sonst die anderen Varianten. Liefert `flip` und den Rangierweg (leer: einhängen, wo er steht).
 */
export function planTow(truck: { x: number; z: number; heading: number; spec: { length: number } }, wreck: { x: number; z: number; heading: number; spec?: { length: number; width: number } }, free: (x: number, z: number) => boolean, hitch: Hitch = TOW_HITCH): { flip: number; legs: Leg[] } {
  const box = wreck.spec ? (wreck as WreckBox) : undefined;
  const near = Math.abs(angleDelta(wreck.heading, truck.heading)) <= Math.PI / 2 ? 0 : Math.PI;
  const start = { x: truck.x, z: truck.z, h: truck.heading }, half = truck.spec.length * 0.42;
  for (const flip of [near, Math.PI - near]) {
    const hT = wreck.heading + flip, fx = Math.sin(hT), fz = Math.cos(hT);
    const mySide = Math.sign((truck.x - wreck.x) * fz - (truck.z - wreck.z) * fx) || 1;
    for (const [pass, via] of [[PASS_OFFSET, true], [PASS_OFFSET + 1.8, true], [0, false]] as const) for (const side of [mySide, -mySide]) {
      const legs = maneuverLegs(start, wreck, hT, side, pass, via, hitchAt(hitch, flip));
      if (legsFree(legs, half, free, box)) return { flip, legs };
      if (!via) break;
    }
  }
  return { flip: near, legs: [] };
}

/** Punkt auf einem Abschnitt (Hermite-Kurve, Tangenten in Fahrtrichtung), Ausrichtung folgt der Kurve. */
export function legPose(l: Leg, u: number): Pose {
  const t = Math.max(0, Math.min(1, u)), d = l.rev ? -1 : 1, k = l.len;
  if (l.pivot) return { x: l.a.x + (l.b.x - l.a.x) * t, z: l.a.z + (l.b.z - l.a.z) * t, h: l.a.h + angleDelta(l.a.h, l.b.h) * t };
  const t0x = Math.sin(l.a.h) * d * k, t0z = Math.cos(l.a.h) * d * k, t1x = Math.sin(l.b.h) * d * k, t1z = Math.cos(l.b.h) * d * k;
  const h00 = 2 * t ** 3 - 3 * t * t + 1, h10 = t ** 3 - 2 * t * t + t, h01 = -2 * t ** 3 + 3 * t * t, h11 = t ** 3 - t * t;
  const x = h00 * l.a.x + h10 * t0x + h01 * l.b.x + h11 * t1x, z = h00 * l.a.z + h10 * t0z + h01 * l.b.z + h11 * t1z;
  const dh00 = 6 * t * t - 6 * t, dh10 = 3 * t * t - 4 * t + 1, dh01 = -6 * t * t + 6 * t, dh11 = 3 * t * t - 2 * t;
  const vx = dh00 * l.a.x + dh10 * t0x + dh01 * l.b.x + dh11 * t1x, vz = dh00 * l.a.z + dh10 * t0z + dh01 * l.b.z + dh11 * t1z;
  const h = Math.hypot(vx, vz) > 1e-6 ? Math.atan2(vx * d, vz * d) : (t < 0.5 ? l.a.h : l.b.h);
  return { x, z, h };
}

/** Hitch für die Hubbrille dieses Abschleppers (siehe `liftDistance`). */
export const towHitch = (truck: Vehicle, wreck: Vehicle): Hitch => { const d = liftDistance(truck, wreck); return (flip) => d(flip) - WINCH_PULL; };

/** Fährt den Rangierweg ab: weich je Abschnitt, mit drehenden Rädern und eingeschlagener Vorderachse; wartet, wenn jemand dazwischenfährt. */
export class Maneuver {
  private leg = 0; private t = 0;
  /** Beim Rangieren gewartet (s). */
  private waited = 0;
  constructor(private truck: Vehicle, private legs: readonly Leg[], private clear: (x: number, z: number, r: number) => boolean) {}
  get busy() { return this.leg < this.legs.length; }
  /** true, wenn der Wagen am Ziel steht. */
  step(dt: number): boolean {
    const l = this.legs[this.leg], tr = this.truck;
    if (!l) return true;
    const dur = l.len / MANEUVER_SPEED + 0.6;
    if (this.waited < YIELD_MAX && this.wouldHit(l, dur)) { this.waited += dt; return false; } // jemand fährt dazwischen: stehen bleiben
    this.t += dt;
    const p = legPose(l, smooth(this.t / dur)), d = (p.x - tr.x) * Math.sin(p.h) + (p.z - tr.z) * Math.cos(p.h), turn = angleDelta(tr.heading, p.h);
    tr.rollWheels(d);
    const want = Math.abs(d) < 0.01 ? 0 : Math.atan2(turn * tr.spec.length * 0.6, d * Math.sign(d)) * Math.sign(d) / tr.spec.steerMax;
    tr.steer += (Math.max(-1, Math.min(1, want)) - tr.steer) * Math.min(1, dt * 5);
    tr.x = p.x; tr.z = p.z; tr.heading = p.h; tr.vx = 0; tr.vz = 0;
    tr.sync();
    if (this.t >= dur) { this.leg++; this.t = 0; }
    return !this.busy;
  }
  /** Käme gleich ein Fahrzeug ins Gehege? Punkte, die jetzt schon anliegen, zählen nicht (sonst käme er nie weg). */
  private wouldHit(l: Leg, dur: number) {
    const half = this.truck.spec.length * 0.42;
    const points = (t: number) => { const p = legPose(l, smooth(t / dur)); return [0, half, -half].map((o) => ({ x: p.x + Math.sin(p.h) * o, z: p.z + Math.cos(p.h) * o })); };
    const now = points(this.t), next = points(this.t + YIELD_AHEAD);
    return next.some((q, i) => !this.clear(q.x, q.z, TOW_CLEARANCE[1]) && this.clear(now[i].x, now[i].z, TOW_CLEARANCE[1]));
  }
}

/** Geräusch einer Szene samt Ort: Haken oder Gabel greift, Winde, Hydraulik, Ratsche, Wrack aufgesetzt. */
export interface TowSound { kind: 'hook' | 'winch' | 'hydraulic' | 'ratchet' | 'drop'; x: number; z: number }

/** Gemeinsame Schnittstelle der Szenen (Hubbrille und Ladefläche) für den Wrack-Einsatz. */
export interface HookScene {
  hookUpdate(dt: number): boolean;
  haulUpdate(dt: number): void;
  dropUpdate(dt: number): boolean;
  readonly maneuvering: boolean;
  /** Geräusche seit dem letzten Aufruf. */
  takeSounds(): TowSound[];
  dispose(): void;
}

/** Ablauf der Maschine spielen (vom Pult aus oder aus dem Führerhaus). */
export type Machine = (clip: string, each: (t: number, dt: number) => void) => Task;

/** Was beide Szenen teilen: Rangieren, zwei Leute, ihre Abläufe, Türen, Geräusche. */
export abstract class TowScene implements HookScene {
  /** Zeit seit dem Ende des Rangierens (s). */
  t = 0;
  protected mate: Worker; protected boss: Worker; protected jobs = new Jobs();
  private way: Maneuver; private sounds: TowSound[] = []; private dropping = false;
  constructor(scene: THREE.Scene, protected truck: Vehicle, protected wreck: Vehicle, legs: readonly Leg[], clear: (x: number, z: number, r: number) => boolean) {
    this.way = new Maneuver(truck, legs, clear);
    if (wreck.tumble) wreck.upright(); // lag auf dem Dach
    wreck.towedBy = truck;
    const road = roadUnder(truck), floor = (x: number, z: number) => this.floor(x, z) ?? road(x, z);
    this.boss = new Worker(scene, false, truck.x, floor);
    this.mate = new Worker(scene, true, truck.x + truck.z * 1.7, floor);
  }
  /** Standhöhe auf der Ladefläche, sonst null (Straße). */
  protected floor(_x: number, _z: number): number | null { return null; }
  /** Szene vorbereiten, sobald der Wagen steht, und die Abläufe zum Aufladen und Absetzen liefern. */
  protected abstract begin(): void;
  protected abstract loading(): Task[];
  protected abstract unloading(): Task[];
  protected abstract idle(dt: number): void;
  abstract haulUpdate(dt: number): void;
  get maneuvering() { return this.way.busy; }
  /** Fahrer (Tests). */
  get driver() { return this.boss.h; }
  get driverVisible() { return this.boss.shown; }
  get mateVisible() { return this.mate.shown; }

  hookUpdate(dt: number): boolean {
    if (!this.way.step(dt)) return false;
    if (this.t === 0) { this.begin(); this.jobs.start(...this.loading()); }
    this.t += dt;
    this.idle(dt);
    return this.jobs.step(dt);
  }
  dropUpdate(dt: number): boolean {
    if (!this.dropping) { this.dropping = true; this.jobs = new Jobs(); this.jobs.start(...this.unloading()); }
    return this.jobs.step(dt);
  }
  takeSounds() { return this.sounds.splice(0); }
  protected sound(kind: TowSound['kind'], p: Pt = this.wreck) { this.sounds.push({ kind, x: p.x, z: p.z }); }
  /** Punkt im Abschlepper (x nach links, z nach vorn) auf der Straße. */
  protected at(x: number, z: number): Pt { const t = this.truck, s = Math.sin(t.heading), c = Math.cos(t.heading); return { x: t.x + c * x + s * z, z: t.z - s * x + c * z }; }
  /** Fahrertür auf und wieder zu. */
  private *door(): Task { for (let t = 0; t < 1.5;) { t += yield; this.truck.setDoor(Math.min(smooth(t * 3), smooth((1.5 - t) * 2.5))); } }
  /** Fahrer steigt links aus, sein Kollege rechts. */
  protected *out(w: Worker): Task {
    const s = w === this.boss ? 1 : -1;
    if (s > 0) this.jobs.start(this.door());
    w.enter(this.truck.doorPoint(0.5, s), this.truck.heading + s * Math.PI / 2);
    yield* w.play(undefined, this.truck.doorPoint(2, s), { dur: 0.3 });
  }
  protected *in(w: Worker, via: Pt[] = []): Task {
    const s = w === this.boss ? 1 : -1;
    yield* w.walk([...via, this.truck.doorPoint(0.5, s)]);
    if (s > 0) this.jobs.start(this.door());
    yield* w.play(undefined, this.truck, { dur: 0.35 });
    w.leave();
  }
  /** Am Pult die Hebel ziehen, während die Maschine `each(t, dt)` läuft. */
  protected *lever(w: Worker, clip: string, levers: THREE.Object3D, each: (t: number, dt: number) => void): Task {
    const dur = towClip(clip).dur;
    let last = 0;
    this.sound('hydraulic', this.truck);
    yield* w.play('figur-hebel', this.at(0, mountOf(this.truck).desk.z), { dur, each: (t) => { levers.rotation.z = -0.32 * Math.min(1, t * 4, (dur - t) * 4); each(t, t - last); last = t; } });
  }
  /** Dieselbe Bewegung ohne jemanden am Pult (der Spieler sitzt am Steuer). */
  protected *auto(clip: string, each: (t: number, dt: number) => void): Task {
    const dur = towClip(clip).dur;
    this.sound('hydraulic', this.truck);
    for (let t = 0; t < dur;) { const n = Math.min(dur, t + (yield)); each(n, n - t); t = n; }
  }
  dispose() { this.boss.dispose(); this.mate.dispose(); this.truck.setDoor(0); }
}

/**
 * Abschleppen an der Hubbrille: Der Wagen setzt rückwärts an, der Fahrer klappt am Pult die Hubbrille aus und fährt sie unter die Achse,
 * sein Kollege setzt derweil die Zusatzleuchte ans freie Ende und weist ein. Beide zurren je ein Rad fest, dann hebt die Hydraulik das
 * Wrack an und zieht es heran. Auch das zweite Wrack des großen Wagens hängt so.
 */
export class TowRig extends TowScene {
  private load: LiftTow;
  readonly flip: number;
  private gripped = false; private safe = false; private carried: THREE.Mesh | null = null;

  /**
   * `free(x, z, r)`: Platz (Radius r) für den Abschleppwagen an dieser Stelle (keine Hauswand, kein Straßenmöbel). Der Rangierweg wird damit
   * geprüft; passt keiner, wendet der Wagen auf engem Raum. `plan`: schon geplanter Weg (`planHook` mit `towHitch`).
   */
  constructor(scene: THREE.Scene, truck: Vehicle, wreck: Vehicle, free: (x: number, z: number, r: number) => boolean = () => true, plan: ReturnType<typeof planHook> | undefined = undefined, clear: (x: number, z: number, r: number) => boolean = () => true) {
    const hitch = towHitch(truck, wreck);
    const pick = (plan === undefined ? planHook(truck, wreck, free, clear, hitch) : plan) ?? turnaroundLegs({ x: truck.x, z: truck.z, h: truck.heading }, wreck, 0, hitch); // zu lange zugestellt: trotzdem wenden
    super(scene, truck, wreck, pick.legs, clear);
    this.flip = pick.flip;
    this.load = new LiftTow(truck, wreck, pick.flip);
  }
  /** 0: Wrack hängt mit der Front, π: mit dem Heck (je nachdem, wie der Abschleppwagen ankommt; das Wrack dreht sich nie). */
  get flipped() { return this.flip; }
  get tiltNow() { return Math.abs(this.wreck.group.rotation.x); }
  get straps() { return this.load.lash.count; }
  /** Gegriffene Achse am Wrack und ihr Platz in der Gabel (Tests: beide bleiben zusammen). */
  front() { return this.load.body.spot(this.load.body.end.near); }
  anchor() { return this.at(0, this.load.axleZ); }

  protected begin() { this.load.begin(); }
  protected idle() {}
  protected loading() { return [this.drive(), this.assist()]; }
  /** Platz neben dem gegriffenen Rad, links (1) oder rechts (-1) vom Abschlepper aus. */
  private beside(side: number) { const e = this.load.body.end; return this.load.body.spot(e.near, side * (Math.max(e.width / 2, e.track + 0.16) + 0.5)); }
  private *lash(w: Worker, side: number): Task {
    const { body, lash } = this.load, wheel = body.spot(body.end.near, side * body.end.track), band = towClip('figur-gurt');
    let ratchet = false;
    yield* w.play('figur-gurt', wheel, { each: (t) => { lash.strap(true, side, band.at('band', t)); if (!ratchet && t > 1.75) { ratchet = true; this.sound('ratchet', wheel); } } });
  }
  /** Hubbrille ausklappen, unter die Achse fahren, warten bis gezurrt ist (`rest`), anheben; `run` spielt einen Ablauf der Maschine. */
  protected *couple(run: Machine, rest?: () => Task): Task {
    const l = this.load;
    yield* run('brille-ausklappen', (t) => l.unfold(t));
    yield* run('brille-unterfahren', (t) => l.under(t));
    this.gripped = true; this.sound('hook');
    if (rest) yield* rest(); else while (!this.safe) yield;
    yield* run('brille-anheben', (t, dt) => l.raise(t, dt));
  }
  private *drive(): Task {
    const w = this.boss, l = this.load, m = mountOf(this.truck), desk = this.at(m.desk.x + 0.52, m.desk.z), corner = this.at(this.truck.spec.width / 2 + 0.6, m.tail);
    yield* this.out(w);
    yield* w.walk([desk]);
    yield* this.couple((clip, each) => this.lever(w, clip, l.gear.levers, each), () => this.strapLeft(w, corner, desk));
    yield* this.in(w);
  }
  private *strapLeft(w: Worker, corner: Pt, desk: Pt): Task {
    yield* w.walk([corner, this.beside(1)]);
    yield* this.lash(w, 1);
    yield* w.walk([corner, desk]);
    yield* w.play(undefined, () => this.wreck, { until: () => this.safe });
  }
  /** Der Kollege allein (Dienst des Spielers): einweisen, beide Räder zurren, einmal ums Wrack herum. */
  protected *solo(): Task {
    const w = this.mate, { body } = this.load, e = body.end, side = Math.max(e.width / 2 + 0.7, 1.2), back = -(this.wreck.spec.length / 2 + 0.7), corner = this.at(-(this.truck.spec.width / 2 + 0.6), mountOf(this.truck).tail);
    yield* this.out(w);
    yield* w.walk([corner, body.spot(e.near, -side - 0.2), body.spot(back, -side + 0.3), body.spot(back, side - 0.3), body.spot(e.near - 0.6, side + 0.2)]);
    yield* w.play('figur-einweisen', () => body.spot(e.near), { until: () => this.gripped });
    if (this.wreck.spec.kind !== 'bike') {
      yield* w.walk([this.beside(1)]); yield* this.lash(w, 1);
      yield* w.walk([body.spot(back, side - 0.3), body.spot(back, -side + 0.3), this.beside(-1)]); yield* this.lash(w, -1);
    }
    yield* w.walk([body.spot(e.near + 1.2, -side - 0.3)]);
    this.safe = true;
    yield* this.in(w, [corner]);
  }
  private *assist(): Task {
    const w = this.mate, l = this.load, e = l.body.end, m = mountOf(this.truck), lane = -(this.truck.spec.width / 2 + 0.6), corner = this.at(lane, m.tail);
    const bike = this.wreck.spec.kind === 'bike', side = Math.max(e.width / 2 + 0.7, 1.2), back = -(this.wreck.spec.length / 2);
    yield* this.out(w);
    if (!bike) { // Leuchte aus dem Bordkasten holen und ans freie Ende des Wracks setzen, solange die Hubbrille ausklappt
      yield* w.walk([this.at(lane, m.tail + 1.1)]);
      yield* w.play('figur-leuchte', this.at(0, m.tail + 1.1), { dur: 0.9 });
      this.carried = towPart('Zusatzleuchte'); this.carried.position.set(0, 1.02, 0.5); this.carried.rotation.y = Math.PI; w.h.group.add(this.carried);
      yield* w.walk([corner, l.body.spot(back + 0.4, -side), l.body.spot(back - 0.7, -0.2)], 'figur-tragen');
      yield* w.play('figur-leuchte', () => this.wreck, { each: (t) => { if (t > 1.1 && this.carried) { this.carried.removeFromParent(); this.carried = null; l.lash.light(); this.sound('hook', w); } } });
      yield* w.walk([l.body.spot(back + 0.4, -side)]);
    }
    yield* w.walk([l.body.spot(e.near - 0.6, -side - 0.2)]);
    yield* w.play('figur-einweisen', () => l.body.spot(e.near), { until: () => this.gripped });
    if (!bike) { yield* w.walk([this.beside(-1)]); yield* this.lash(w, -1); }
    yield* w.walk([l.body.spot(e.near + 1.2, -side - 0.3)]);
    this.safe = true; // niemand mehr am Wrack: Der Fahrer darf anheben
    yield* this.in(w, [corner]);
  }

  /** Während der Fahrt: Wrack hängt fest in der Gabel und läuft wie ein Anhänger nach (keine starre Stange, die in Kurven ausschwenkt). */
  haulUpdate(dt: number) { this.load.haul(dt); }

  /** Beim Schrottplatz: Der Fahrer senkt das Wrack ab, die Gabeln schwenken auf. */
  protected unloading() { return [this.setDown()]; }
  private *setDown(): Task {
    const w = this.boss, l = this.load, d = mountOf(this.truck).desk;
    yield* this.out(w);
    yield* w.walk([this.at(d.x + 0.52, d.z)]);
    yield* this.release((clip, each) => this.lever(w, clip, l.gear.levers, each));
    yield* this.in(w);
  }
  protected *release(run: Machine): Task {
    const l = this.load;
    let down = false;
    yield* run('brille-absetzen', (t, dt) => { l.lower(t, dt); l.lash.loosen(t); if (!down && t > 1.4) { down = true; this.sound('drop'); } });
  }
  dispose() { super.dispose(); this.carried?.removeFromParent(); this.load.dispose(); }
}
