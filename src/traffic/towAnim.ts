import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';

/** Abstand des Wracks hinter dem Abschleppwagen (Mitte zu Mitte), Aufbockwinkel vorn und Dauer der Anhänge-Szene. */
export const TOW_HITCH = 7.2, TOW_TILT = 0.28, HOOK_TIME = 6.2, DROP_TIME = 1.8;
/** Zeitpunkte der Anhänge-Szene (Mindestwerte; bei längerem Weg läuft der Fahrer entsprechend länger): hin, einhängen, zurück, Winde. */
export const T_WALK = 1.4, T_ATTACH = 2.6, T_BACK = 3.8;
/** Gehtempo des Fahrers (m/s) bei der Anhänge-Szene. */
export const DRIVER_WALK = 1.7;
/** Geschlepptes Wrack: Abstand der Bodenachse vom Haken (Anteil der Wagenlänge) und größter Knickwinkel (rad). */
export const TOW_AXLE = 0.82, TOW_MAX_KINK = 0.75;
/** So schnell dreht sich das Wrack am Haken höchstens (rad/s), auch wenn der Abschleppwagen zur Seite geschoben wird. */
export const TRAIL_TURN = 2.4;
/** Drehgeschwindigkeit des Fahrers beim Umkehren (rad/s). */
export const DRIVER_TURN = 6;

const smooth = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const box = new THREE.BoxGeometry(1, 1, 1);
const cableMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
const hookMat = new THREE.MeshLambertMaterial({ color: 0xc8c8c8 });

/** Wo das Wrack hängt: hinter dem Abschleppwagen, in dessen Fahrtrichtung (`flip` = π: Wrack hängt mit dem Heck am Haken). */
export function hitchPose(truck: { x: number; z: number; heading: number }, flip = 0, hitch = TOW_HITCH) {
  return { x: truck.x - Math.sin(truck.heading) * hitch, z: truck.z - Math.cos(truck.heading) * hitch, h: truck.heading + flip };
}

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
export function turnaroundLegs(start: Pose, wreck: { x: number; z: number; heading: number }, extra = 0, hitch = TOW_HITCH): { flip: number; legs: Leg[] } {
  const wx = Math.sin(wreck.heading), wz = Math.cos(wreck.heading);
  const flip = (start.x - wreck.x) * wx + (start.z - wreck.z) * wz >= 0 ? 0 : Math.PI;
  const hT = wreck.heading + flip, fx = Math.sin(hT), fz = Math.cos(hT), reach = hitch + WINCH_PULL;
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
export function planHook(truck: Parameters<typeof planTow>[0], wreck: Parameters<typeof planTow>[1], free: (x: number, z: number, r: number) => boolean, clear: (x: number, z: number, r: number) => boolean = free, hitch = TOW_HITCH): { flip: number; legs: Leg[] } | null {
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
export function planTow(truck: { x: number; z: number; heading: number; spec: { length: number } }, wreck: { x: number; z: number; heading: number; spec?: { length: number; width: number } }, free: (x: number, z: number) => boolean, hitch = TOW_HITCH): { flip: number; legs: Leg[] } {
  const box = wreck.spec ? (wreck as WreckBox) : undefined;
  const near = Math.abs(angleDelta(wreck.heading, truck.heading)) <= Math.PI / 2 ? 0 : Math.PI;
  const start = { x: truck.x, z: truck.z, h: truck.heading }, half = truck.spec.length * 0.42;
  for (const flip of [near, Math.PI - near]) {
    const hT = wreck.heading + flip, fx = Math.sin(hT), fz = Math.cos(hT);
    const mySide = Math.sign((truck.x - wreck.x) * fz - (truck.z - wreck.z) * fx) || 1;
    for (const [pass, via] of [[PASS_OFFSET, true], [PASS_OFFSET + 1.8, true], [0, false]] as const) for (const side of [mySide, -mySide]) {
      const legs = maneuverLegs(start, wreck, hT, side, pass, via, hitch);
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

/**
 * Animation des Abschleppens: Der Fahrer steigt aus, läuft zum Wrack, kniet und hängt das Seil ein, läuft zurück; die Seilwinde
 * zieht das Wrack heran und hebt dessen Front an. Beim Schrottplatz senkt sich das Wrack wieder. Das Seil läuft vom Heck des
 * Abschleppwagens zur Front des Wracks.
 */
export class TowRig {
  t = 0;
  private cable: THREE.Mesh;
  private hook: THREE.Mesh;
  private driver: Human;
  private door: { x: number; z: number };
  private start: { x: number; z: number; h: number };
  private tilt = 0;
  private dropT = 0;
  /** 0: Wrack hängt mit der Front am Haken, π: mit dem Heck (je nachdem, wie der Abschleppwagen ankommt; das Wrack dreht sich nie). */
  private flip: number;
  private legs: Leg[];
  private leg = 0;
  private legT = 0;
  /** Beim Rangieren gewartet (s). */
  private waited = 0;
  /** Zeitpunkte dieser Anhänge-Szene (aus der Weglänge des Fahrers). */
  tWalk = T_WALK; tAttach = T_ATTACH; tBack = T_BACK; hookTime = HOOK_TIME;
  get flipped() { return this.flip; }
  /** Lage des Wracks (für Geräusche). */
  get wreckX() { return this.wreck.x; }
  get wreckZ() { return this.wreck.z; }

  /**
   * `free(x, z, r)`: Platz (Radius r) für den Abschleppwagen an dieser Stelle (keine Hauswand, kein Straßenmöbel). Der Rangierweg wird damit
   * geprüft; passt keiner, hängt der Wagen von dort ein, wo er steht.
   */
  constructor(private scene: THREE.Scene, private truck: Vehicle, private wreck: Vehicle, free: (x: number, z: number, r: number) => boolean = () => true, plan: ReturnType<typeof planHook> | undefined = undefined, private clear: (x: number, z: number, r: number) => boolean = () => true, private hitch = TOW_HITCH) {
    const pick = (plan === undefined ? planHook(truck, wreck, free, clear, hitch) : plan) ?? turnaroundLegs({ x: truck.x, z: truck.z, h: truck.heading }, wreck, 0, hitch); // zu lange zugestellt: trotzdem wenden
    this.flip = pick.flip;
    this.legs = pick.legs;
    wreck.towedBy = truck;
    this.start = { x: wreck.x, z: wreck.z, h: wreck.heading };
    const s = Math.sin(truck.heading), c = Math.cos(truck.heading);
    this.door = { x: truck.x + c * 1.7, z: truck.z - s * 1.7 };
    this.driver = createHuman({ shirt: 0xe0b400, pants: 0x2a3140, skin: 0xe0b48c, scale: 1.1, top: 6, accent: 0xd8e2e2 });
    this.driver.group.position.set(this.door.x, truck.group.position.y, this.door.z);
    this.driver.group.visible = false; // sitzt beim Rangieren im Wagen
    this.cable = new THREE.Mesh(box, cableMat);
    this.hook = new THREE.Mesh(box, hookMat);
    this.hook.scale.set(0.16, 0.16, 0.16);
    scene.add(this.driver.group, this.cable, this.hook);
    wreck.group.rotation.order = 'YXZ';
  }

  /** Fahrbahnhöhe auf der Ebene des Abschleppwagens: unter einer Brücke zählt die Straße, nicht das Deck. */
  private road(x: number, z: number) { return groundHeight(x, z, this.truck.group.position.y + 0.5); }
  private slope = 0;
  /** Anker am Heck des Abschleppwagens. */
  private anchor() {
    const t = this.truck, L = t.spec.length / 2 + 0.25;
    const x = t.x - Math.sin(t.heading) * L, z = t.z - Math.cos(t.heading) * L;
    return new THREE.Vector3(x, t.group.position.y + 1.35 + this.road(x, z) - this.road(t.x, t.z), z);
  }
  /** Einhängepunkt an der Front des Wracks (die dem Abschleppwagen zugewandte Seite folgt aus dessen Ausrichtung). */
  private front() {
    const w = this.wreck, L = w.spec.length / 2 - 0.1, h = w.heading + this.flip;
    const x = w.x + Math.sin(h) * L, z = w.z + Math.cos(h) * L; // auf einer Rampe liegt der Haken höher oder tiefer als die Wagenmitte
    return new THREE.Vector3(x, w.group.position.y + 0.55 + this.road(x, z) - this.road(w.x, w.z), z);
  }

  /** Seil zwischen zwei Punkten zeichnen (dünner Quader) und den Haken ans Ende setzen. */
  private drawCable(a: THREE.Vector3, b: THREE.Vector3) {
    const len = Math.max(0.05, a.distanceTo(b));
    this.cable.position.copy(a).add(b).multiplyScalar(0.5);
    this.cable.scale.set(0.05, 0.05, len);
    this.cable.lookAt(b);
    this.hook.position.copy(b);
  }

  private setWreckPose(x: number, z: number, h: number, tilt: number) {
    const w = this.wreck, t = this.truck;
    w.vx = 0; w.vz = 0;
    w.x = x; w.z = z; w.heading = h;
    w.group.position.x = x; w.group.position.z = z;
    w.group.position.y = this.road(x, z) + 0.12 + tilt * 1.4 + (t.group.position.y - this.road(t.x, t.z));
    w.group.rotation.y = h;
    const a = w.spec.length * 0.35, ax = Math.sin(h) * a, az = Math.cos(h) * a;
    this.slope += (Math.atan2(this.road(x + ax, z + az) - this.road(x - ax, z - az), 2 * a) - this.slope) * 0.25; // Steigung der Rampe, geglättet gegen Bordsteinkanten
    w.group.rotation.x = (this.flip ? tilt : -tilt) - this.slope; // die eingehängte Seite hoch
    w.group.rotation.z = 0;
    this.tilt = tilt;
  }

  /** Abschleppwagen rangiert noch (wird von hier geführt, nicht von der Fahrphysik). */
  get maneuvering() { return this.leg < this.legs.length; }

  /** Rangieren: am Wrack vorbei und rückwärts davor setzen. true, wenn fertig. */
  private maneuver(dt: number): boolean {
    const l = this.legs[this.leg];
    if (!l) return true;
    const dur = l.len / MANEUVER_SPEED + 0.6;
    if (this.waited < YIELD_MAX && this.wouldHit(l, dur)) { this.waited += dt; return false; } // jemand fährt dazwischen: stehen bleiben
    this.legT += dt;
    const p = legPose(l, smooth(this.legT / dur)), tr = this.truck;
    tr.x = p.x; tr.z = p.z; tr.heading = p.h; tr.vx = 0; tr.vz = 0;
    tr.sync();
    if (this.legT >= dur) { this.leg++; this.legT = 0; }
    return this.leg >= this.legs.length;
  }

  /** Käme gleich ein Fahrzeug ins Gehege? Punkte, die jetzt schon anliegen, zählen nicht (sonst käme er nie weg). */
  private wouldHit(l: Leg, dur: number) {
    const half = this.truck.spec.length * 0.42;
    const points = (t: number) => { const p = legPose(l, smooth(t / dur)); return [0, half, -half].map((o) => ({ x: p.x + Math.sin(p.h) * o, z: p.z + Math.cos(p.h) * o })); };
    const now = points(this.legT), next = points(this.legT + YIELD_AHEAD);
    return next.some((q, i) => !this.clear(q.x, q.z, TOW_CLEARANCE[1]) && this.clear(now[i].x, now[i].z, TOW_CLEARANCE[1]));
  }

  /** Schrittanimation passend zum echten Tempo der weichen Bewegung (Anlauf und Bremsen sind langsamer, keine Gleitschritte). */
  private gait(a: { x: number; z: number }, b: { x: number; z: number }, dur: number, u: number) {
    const uu = Math.max(0, Math.min(1, u));
    return Math.max(0, Math.hypot(b.x - a.x, b.z - a.z) / dur * 6 * uu * (1 - uu));
  }

  /** Anhänge-Szene; liefert true, wenn das Wrack hängt und die Fahrt beginnen kann. */
  hookUpdate(dt: number): boolean {
    if (!this.maneuver(dt)) { this.cable.visible = this.hook.visible = false; this.driver.group.visible = false; return false; }
    if (this.t === 0) { // Fahrer steigt an der jetzigen Tür aus
      const sn = Math.sin(this.truck.heading), cs = Math.cos(this.truck.heading);
      this.door = { x: this.truck.x + cs * 1.7, z: this.truck.z - sn * 1.7 };
      this.cable.visible = this.hook.visible = true;
      const f0 = this.front(), wp0 = { x: f0.x + (this.truck.x - f0.x) * 0.12, z: f0.z + (this.truck.z - f0.z) * 0.12 };
      this.tWalk = Math.max(T_WALK, Math.hypot(wp0.x - this.door.x, wp0.z - this.door.z) / DRIVER_WALK * 1.4); // Glättung: Spitze ×1,5
      this.tAttach = this.tWalk + (T_ATTACH - T_WALK); this.tBack = this.tAttach + this.tWalk; this.hookTime = this.tBack + (HOOK_TIME - T_BACK);
    }
    this.t += dt;
    const t = this.t, d = this.driver, g = d.group;
    const f = this.front(), A = this.anchor();
    // Punkt neben der Front des Wracks, an dem der Fahrer das Seil einhängt
    const wp = { x: f.x + (this.truck.x - f.x) * 0.12, z: f.z + (this.truck.z - f.z) * 0.12 };
    const lerp = (a: { x: number; z: number }, b: { x: number; z: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
    let pos = this.door, crouch = 0, speed = 0, end = A.clone();
    if (t < this.tWalk) { const u = t / this.tWalk; pos = lerp(this.door, wp, smooth(u)); speed = this.gait(this.door, wp, this.tWalk, u); end = new THREE.Vector3(pos.x, 1.0, pos.z); }
    else if (t < this.tAttach) { pos = wp; crouch = 0.85; const k = smooth((t - this.tWalk) / (this.tAttach - this.tWalk)); end = new THREE.Vector3(wp.x + (f.x - wp.x) * k, 0.9 - 0.3 * k, wp.z + (f.z - wp.z) * k); }
    else if (t < this.tBack) { const u = (t - this.tAttach) / (this.tBack - this.tAttach); pos = lerp(wp, this.door, smooth(u)); speed = this.gait(wp, this.door, this.tBack - this.tAttach, u); end = f.clone(); }
    else { pos = this.door; end = f.clone(); }
    g.visible = t < this.tBack;
    g.position.set(pos.x, groundHeight(pos.x, pos.z, this.truck.group.position.y + 0.5), pos.z);
    const want = Math.atan2((t < this.tAttach ? wp.x : this.door.x) - pos.x || Math.sin(this.truck.heading), (t < this.tAttach ? wp.z : this.door.z) - pos.z || Math.cos(this.truck.heading));
    if (this.t <= dt) g.rotation.y = want; // beim Aussteigen gleich richtig, danach weich umdrehen (nicht auf der Stelle springen)
    else g.rotation.y += Math.max(-DRIVER_TURN * dt, Math.min(DRIVER_TURN * dt, angleDelta(g.rotation.y, want)));
    d.crouch(crouch); d.animate(speed, dt);
    // Winde: Wrack gleitet an den Haken und hebt die Front an
    if (t >= this.tBack) {
      const u = smooth((t - this.tBack) / (this.hookTime - this.tBack)), h = hitchPose(this.truck, this.flip, this.hitch);
      this.setWreckPose(this.start.x + (h.x - this.start.x) * u, this.start.z + (h.z - this.start.z) * u, this.start.h + angleDelta(this.start.h, h.h) * u, TOW_TILT * u);
      end = this.front();
    }
    this.drawCable(A, end);
    return t >= this.hookTime;
  }

  /**
   * Während der Fahrt: Das eingehängte Ende hängt fest hinter dem Abschleppwagen, das Wrack läuft wie ein Anhänger nach
   * (keine starre Stange, die in Kurven seitlich ausschwenkt).
   */
  private trail(tilt: number, dt: number) {
    const t = this.truck, w = this.wreck, L = w.spec.length / 2, ax = w.spec.length * TOW_AXLE, sn = Math.sin(t.heading), cs = Math.cos(t.heading);
    const hx = t.x - sn * (this.hitch - L), hz = t.z - cs * (this.hitch - L); // Haken am Wrack
    // Drehpunkt ist die Achse am Boden (die angehobene Seite hängt am Haken): Richtung vom alten Achspunkt zum Haken
    const h = w.heading + this.flip, ox = w.x - Math.sin(h) * (ax - L), oz = w.z - Math.cos(h) * (ax - L);
    let dx = hx - ox, dz = hz - oz;
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) { dx = sn; dz = cs; } else { dx /= d; dz /= d; }
    // Knickwinkel begrenzen (kein Einknicken quer zum Abschleppwagen)
    const rel = angleDelta(t.heading, Math.atan2(dx, dz));
    if (Math.abs(rel) > TOW_MAX_KINK) { const a = t.heading + Math.sign(rel) * TOW_MAX_KINK; dx = Math.sin(a); dz = Math.cos(a); }
    const turn = angleDelta(h, Math.atan2(dx, dz)), most = TRAIL_TURN * dt, a = h + Math.max(-most, Math.min(most, turn));
    this.setWreckPose(hx - Math.sin(a) * L, hz - Math.cos(a) * L, a + this.flip, tilt);
  }

  /** Während der Fahrt: Wrack folgt dem Abschleppwagen, Seil gespannt. */
  haulUpdate(dt: number) {
    this.trail(TOW_TILT, dt);
    this.drawCable(this.anchor(), this.front());
    this.driver.group.visible = false;
  }

  /** Beim Schrottplatz: Front senkt sich wieder; liefert true, wenn das Wrack abgesetzt ist. */
  dropUpdate(dt: number): boolean {
    this.dropT += dt;
    const k = Math.min(1, this.dropT / DROP_TIME);
    // Front senkt sich, setzt auf und federt kurz nach
    const settle = k >= 1 ? 0 : 0.012 * Math.sin(k * Math.PI * 3) * (1 - k);
    this.trail(TOW_TILT * (1 - smooth(k)) + settle, dt);
    this.drawCable(this.anchor(), this.front());
    return this.dropT >= DROP_TIME;
  }

  get tiltNow() { return this.tilt; }
  get driverVisible() { return this.driver.group.visible; }

  dispose() {
    this.scene.remove(this.driver.group, this.cable, this.hook);
    this.wreck.group.rotation.x = 0;
    if (this.wreck.towedBy === this.truck) this.wreck.towedBy = null;
  }
}
