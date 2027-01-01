/**
 * Gemeinsamer Teil der Fahr-KI: ein Wagen folgt einer Fahrlinie (`PathSamples`), hält Abstand, weicht Hindernissen aus, befreit sich nach dem
 * Festfahren und regelt Gas und Lenkung. Woher die Linie kommt und wer Vorfahrt hat, bestimmen die Unterklassen: `TrafficAI` (Straßenraster der
 * Stadt) und `BonnDriver` (Straßennetz der Hauptstadt).
 */
import type { Collider } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import { roadConditions, type Vehicle } from '../vehicles/vehicle';
import { hazardAt, oncomingFree, pickShift, shiftAt } from './obstacleAvoid';
import { LONG, PathSamples, STEP, lookahead, steerTo, type Dir, type Pt } from './lanePath';

/** Feste Hindernisse: Suchtakt (s) und Tempo beim Vorbeifahren (m/s). */
const SCAN_EVERY = 0.25, PASS_SPEED = 6;
/** Länge (m), ab der Fahrzeuge weiche Hindernisse ignorieren (wie `SOFT_ALWAYS_LENGTH` in vehicle.ts); Sammelbecken für die Vorausschau. */
const SOFT_ALWAYS_LENGTH = 6.5, SOFT_SCRATCH = new Set<Collider>();
/** Verzögerung (m/s²), mit der vorausschauend gebremst wird. */
const DECEL = 3.2;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Tempo, aus dem man mit `DECEL` auf `gap` m zum Stehen (bzw. auf `v1` m/s) kommt. */
export const brakeTo = (gap: number, v1 = 0) => Math.sqrt(v1 * v1 + 2 * DECEL * Math.max(0, gap));
export const level = (v: Vehicle) => v.group.position.y;

/** Fahr-KI je Fahrzeug: so erkennen Wagen, ob der Vordermann nur wartet (Ampel, Stau) oder die Spur versperrt, und wohin er abbiegt. */
export const drivers = new WeakMap<Vehicle, PathDriver>();
let serial = 0;

/** Grund, aus dem ein Wagen steht oder langsam fährt. Bei `LEGIT` reiht man sich dahinter ein, statt zu überholen. */
export type Why = '' | 'signal' | 'rail' | 'yield' | 'dwell' | 'row' | 'box' | 'queue' | 'ped' | 'pass' | 'turn' | 'static';
const LEGIT: ReadonlySet<Why> = new Set<Why>(['signal', 'rail', 'yield', 'row', 'box', 'queue', 'ped', 'pass', 'turn']);
export type Limit = (speed: number, why?: Why, halt?: boolean) => void;

export abstract class PathDriver {
  protected path: PathSamples;
  readonly id = serial++;
  protected stuckT = 0;
  protected stuckCount = 0;
  protected ignoreT = 0;
  /** Hindernis ohne Ausweg und Wartezeit davor (s). */
  protected obst: Pt | null = null;
  protected blockT = 0;
  protected scanT = Math.random() * 0.25;
  /** Seitenversatz (rechts positiv): jetzt, Ziel; Vorbeifahren endet, wenn `around` hinter dem Heck liegt. */
  protected shift = 0;
  protected goal = 0;
  protected around: Pt | null = null;
  /** Wagen voraus, der die Spur versperrt (Wrack, Panne, Bus an der Haltestelle); Vordermann und seit wann er steht. */
  protected blocker: Vehicle | null = null;
  protected leader: Vehicle | null = null;
  protected leadStill = 0;
  /** Zurücksetzen nach Festfahren an einem festen Hindernis (Sekunden). */
  protected backT = 0;
  protected pedT = 0;
  /** Sekunden ohne Probleme in Fahrt: setzt den Festfahr-Zähler zurück. */
  protected okT = 0;
  /** Zu lange festgesteckt: Manager darf das Auto entfernen. */
  stuck = false;
  /** Letztes Wunschtempo und ob mit gutem Grund gehalten wird (für Tests und Festfahr-Erkennung). */
  desiredNow = 0; holdNow = false; why: Why = '';
  /** Einsatzfahrzeug mit Blaulicht in der Nähe: Auto fährt rechts ran und lässt es vorbei (Sekunden). */
  yieldT = 0;
  /** Laufzeit für den Blinkertakt. */
  protected blinkT = Math.random() * 10;

  constructor(readonly vehicle: Vehicle, reach?: number) {
    vehicle.aiControlled = true;
    this.path = new PathSamples(reach);
    drivers.set(vehicle, this);
  }

  /** Aktuelle Fahrtrichtung. */
  abstract get dir(): Dir;
  /** Mehrfach festgefahren: auch in Sichtweite aufgeben. */
  get hopeless() { return this.stuckCount >= 10; }

  /** Zurücksetzen nach Festfahren: gerade zur Spur drehen, aber nie in einen Hintermann. */
  protected reverse(dt: number, world: ChunkManager | null, others: readonly Vehicle[], peds: readonly Pt[], fs: number) {
    const v = this.vehicle, p = this.path, free = this.roomAt(-v.spec.length / 2 - 1.2, world, others, peds);
    this.backT = free ? this.backT - dt : 0;
    v.update(dt, { throttle: free ? -0.45 : 0, steer: free ? -clamp(steerTo(v, fs, p.x[5], p.z[5]), -1, 1) : 0, handbrake: !free }, world);
  }

  /** Kurven: Tempo nach Krümmung der Fahrlinie voraus (Querbeschleunigung, lange Wagen vorsichtiger); `span` = Abtastpunkte, über die gemessen wird, `min` = kleinster Knick (rad), der zählt. */
  protected curves(limit: Limit, span = 4, min = 0.12) {
    const p = this.path, aLat = (this.vehicle.spec.length > LONG ? 1.7 : 3) * roadConditions.grip;
    for (let k = 0; k + span < p.n; k++) {
      const bend = Math.abs(p.tx[k] * p.tz[k + span] - p.tz[k] * p.tx[k + span]);
      if (bend > min) limit(brakeTo(k * STEP, Math.sqrt((aLat * STEP * span) / bend)));
    }
  }

  /** Vorbeifahren und Halten vor einem Hindernis, das `avoid` gefunden hat. */
  protected passing(dt: number, fs: number, limit: Limit) {
    const v = this.vehicle, front = v.spec.length / 2;
    this.shift = shiftAt(this.shift, this.goal, Math.max(0, fs) * dt);
    if (this.around) limit(Math.abs(this.goal) < 1 ? 8 : PASS_SPEED);
    if (this.obst) { // kein Vorbeikommen: mit Abstand zum Rangieren davor anhalten
      const gap = (this.obst.x - v.x) * Math.sin(v.heading) + (this.obst.z - v.z) * Math.cos(v.heading) - front;
      limit(brakeTo(gap - (this.blocker ? 5 : 3.2)), this.blocker ? 'pass' : 'static', !!this.blocker?.anchored); // Einsatzstelle ohne Durchkommen: warten, nicht drängeln
      if (fs < 0.5 && gap < 9) this.blockT += dt;
    } else this.blockT = Math.max(0, this.blockT - dt * 2);
  }

  /** Größte Beschleunigung (m/s²); im Rennen mehr. */
  protected zug = 3;
  /** Festgefahren? Steht ohne Grund: vor einem Auto nach 5 s kurz drängeln; drückt gegen etwas Festes: nach 2,5 s zurücksetzen, sonst warten. Nach langer Zeit aufgeben. */
  protected unstick(desired: number) {
    const v = this.vehicle, wall = desired > 1;
    if (this.stuckT <= (wall ? 2.5 : this.blocker ? 12 : 5) || this.ignoreT > 0) return;
    this.stuckT = 0; this.stuckCount++;
    if (wall || this.obst) { this.backT = 1.2; this.around = null; this.obst = null; this.goal = 0; this.scanT = 0; if (this.stuckCount >= 2) v.ghostT = 4; } else this.ignoreT = 2.5; // wiederholt festgefahren: danach kurz durch kleine Hindernisse
  }

  /** Lenken auf den Punkt der Fahrlinie (samt Versatz) in Vorausschau-Entfernung, Gas und Bremse sanft, voll nur in der Not. */
  protected drive(dt: number, world: ChunkManager | null, fs: number, desired: number, hold: boolean) {
    const v = this.vehicle, { spec } = v, p = this.path, long = spec.length > LONG;
    if (fs > 3) { this.okT += dt; if (this.okT > 20) { this.stuckCount = 0; this.okT = 0; } } else this.okT = 0;
    if (this.stuckCount >= 5) this.stuck = true;
    this.desiredNow = desired; this.holdNow = hold;
    const k = Math.min(p.n - 1, Math.round(lookahead(fs, spec.length) / STEP)), sh = shiftAt(this.shift, this.goal, k * STEP);
    const steer = steerTo(v, fs, p.x[k] - p.tz[k] * sh, p.z[k] + p.tx[k] * sh), err = desired - fs;
    let throttle = err >= 0 ? Math.min(1, Math.min(err * 1.4, long ? 1.7 : this.zug) / spec.accel) : -Math.min(1, Math.min(-err * 4, desired < 0.5 || -err > 2.5 ? 12 : 5.5) / spec.brake);
    if (throttle < 0 && fs < 0.5) throttle = 0;
    v.update(dt, { throttle, steer, handbrake: desired < 0.1 && fs < 1 }, world);
  }

  /** Ist die Stelle `s` m vor der Wagenmitte (negativ: dahinter) frei von festen Hindernissen, Wagen und Fußgängern? */
  protected roomAt(s: number, world: ChunkManager | null, others: readonly Vehicle[], peds: readonly Pt[]): boolean {
    const v = this.vehicle, x = v.x + Math.sin(v.heading) * s, z = v.z + Math.cos(v.heading) * s, r = v.spec.width / 2;
    if (hazardAt(x, z, r + 0.2) || world?.pushOutCircle(x, z, r + 0.1, level(v))) return false;
    for (const o of others) if (o !== v && Math.abs(level(o) - level(v)) < 2.5 && this.touches(o, x, z, r + 0.2)) return false;
    return !peds.some((q) => Math.hypot(q.x - x, q.z - z) < r + 0.8);
  }

  /** Berührt der Kreis (x, z, r) den Wagen `o` (Rechteck)? */
  protected touches(o: Vehicle, x: number, z: number, r: number): boolean {
    const dx = x - o.x, dz = z - o.z, reach = o.spec.length / 2 + r;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) return false;
    const s = Math.sin(o.heading), c = Math.cos(o.heading);
    const a = Math.max(0, Math.abs(dx * s + dz * c) - o.spec.length / 2), b = Math.max(0, Math.abs(dx * c - dz * s) - o.spec.width / 2);
    return a * a + b * b < r * r;
  }

  /** Seitenabstand (m), mit dem man an dem stehenden Wagen `o` vorbeifährt. */
  protected berth(_o: Vehicle) { return 0.35; }

  /** Steht `o` so da, dass man an ihm vorbeifährt (Wrack, Panne, geparkt, Bus an der Haltestelle), statt sich dahinter einzureihen? */
  protected passable(o: Vehicle): boolean {
    if (o.speed > 0.5) return false;
    if (o.wrecked || o.anchored) return true;
    const z = o.towedBy ?? o, ai = drivers.get(z); // Nachläufer eines Gelenkbusses: Es zählt sein Vorderwagen
    return !(ai && z.aiControlled && LEGIT.has(ai.why)) && (o !== this.leader || this.leadStill > 1.2);
  }

  /** Hindernisse auf der Fahrlinie suchen und den Versatz wählen, mit dem der Wagen daran vorbeikommt. */
  protected avoid(dt: number, world: ChunkManager | null, others: readonly Vehicle[], peds: readonly Pt[], lim: { min: number; max: number; soft: number }, side: number, lane: number, half: number, fs: number) {
    const v = this.vehicle, p = this.path, L = v.spec.length, front = L / 2, r = v.spec.width / 2;
    if (this.around && (this.around.x - v.x) * Math.sin(v.heading) + (this.around.z - v.z) * Math.cos(v.heading) < -front - 1.2) { this.around = null; this.scanT = 0; }
    this.scanT -= dt;
    if (this.scanT > 0) return;
    this.scanT = SCAN_EVERY;
    const y = level(v), ignoreSoft = L > SOFT_ALWAYS_LENGTH ? SOFT_SCRATCH : undefined; // lange Wagen fahren durch Kegel und Schildermasten (Vehicle.collideWorld), also kein Grund zu warten oder auszuweichen
    const near = others.filter((o) => o !== v && !o.downed && Math.abs(o.x - v.x) < 45 && Math.abs(o.z - v.z) < 45 && Math.abs(level(o) - y) < 2.5 && this.passable(o));
    const slow = this.pedT > 2.5 ? peds.filter((q) => Math.abs(q.x - v.x) < 25 && Math.abs(q.z - v.z) < 25) : []; // Fußgänger, der nicht von der Fahrbahn geht: vorsichtig herum
    let hit: Vehicle | null = null;
    const blocked = (k: number, sh: number) => {
      const x = p.x[k] - p.tz[k] * sh, z = p.z[k] + p.tx[k] * sh;
      SOFT_SCRATCH.clear();
      if (v.ghostT <= 0 && (hazardAt(x, z, r) || world?.pushOutCircle(x, z, r + 0.12, y, ignoreSoft))) return true;
      for (const o of near) if (this.touches(o, x, z, r + this.berth(o))) { hit = o; return true; }
      return slow.some((q) => Math.hypot(q.x - x, q.z - z) < r + 0.9);
    };
    const k0 = Math.max(0, Math.round((front - r) / STEP)), kMax = Math.min(p.n - 1, k0 + Math.ceil((7 + Math.max(0, fs) * 1.5) / STEP));
    // Grundlinie (Spurmitte oder rechts am Rand) absuchen: erster und letzter blockierter Punkt
    let first = -1, last = -1;
    for (let k = k0; k <= kMax; k++) if (blocked(k, shiftAt(this.shift, side, k * STEP))) { if (first < 0) { first = k; this.blocker = hit; } last = k; } else if (first >= 0 && k - last > 7) break;
    if (first < 0) { // frei: zurück auf die Grundlinie, sobald das Heck vorbei ist
      this.obst = null; this.blocker = null;
      if (!this.around) this.goal = side;
      return;
    }
    const end = Math.min(p.n - 1, last + Math.ceil((L * 0.6 + 1) / STEP)), dist = end * STEP, time = dist / PASS_SPEED + (fs < 2 ? 1.5 : 0);
    const coming = others.filter((o) => Math.abs(level(o) - y) < 2.5 && Math.abs(o.x - v.x) < 140 && Math.abs(o.z - v.z) < 140);
    const clear = (sh: number) => {
      if (sh < lim.soft && this.shift > lim.soft && !oncomingFree(v, this.dir, lane, half, dist, time, coming)) return false; // Gegenspur belegt: warten
      for (let k = k0; k <= end; k++) if (blocked(k, shiftAt(this.shift, sh, k * STEP))) return false;
      return true;
    };
    const keep = this.around && this.goal >= lim.min - 0.3 && clear(this.goal);
    const sh = keep ? this.goal : side > 0 && clear(0) ? 0 : pickShift(clear, lim);
    if (sh !== null) { this.goal = sh; this.around = { x: p.x[last], z: p.z[last] }; this.obst = null; return; }
    this.around = null;
    this.obst = { x: p.x[first] + p.tx[first] * r, z: p.z[first] + p.tz[first] * r };
  }

  /** Abstand zum Vordermann und zu Fußgängern auf der Fahrlinie; Tempo wird dem Vordermann angeglichen. */
  protected follow(dt: number, others: readonly Vehicle[], peds: readonly Pt[], front: number, fs: number, limit: Limit) {
    const v = this.vehicle, p = this.path, r = v.spec.width / 2, y = level(v), reach = p.n * STEP + 8;
    const k0 = Math.max(0, Math.round((front - r * 0.5) / STEP));
    let lead: Vehicle | null = null, gapL = Infinity, vl = 0;
    if (this.ignoreT <= 0) for (const o of others) {
      if (o === v || o.downed || Math.abs(o.x - v.x) > reach || Math.abs(o.z - v.z) > reach || Math.abs(level(o) - y) > 2.5 || this.ahead(o)) continue; // liegende Zweiräder überfährt man
      for (let k = k0; k < p.n; k++) {
        const sh = shiftAt(this.shift, this.goal, k * STEP);
        if (!this.touches(o, p.x[k] - p.tz[k] * sh, p.z[k] + p.tx[k] * sh, r + Math.min(0.2, this.berth(o)))) continue;
        const gap = k * STEP - front + r;
        if (gap < gapL) { gapL = gap; lead = o; vl = Math.max(0, o.vx * p.tx[k] + o.vz * p.tz[k]); }
        break;
      }
    }
    if (lead !== this.leader) { this.leader = lead; this.leadStill = 0; }
    if (lead) {
      this.leadStill = lead.speed < 0.5 && gapL < 14 ? this.leadStill + dt : 0;
      const z = lead.towedBy ?? lead, ai = drivers.get(z), queued = !!ai && z.aiControlled && LEGIT.has(ai.why), spare = this.passable(lead) ? 5 : 1.8;
      limit(Math.min(brakeTo(gapL - spare, vl), Math.max(0, vl + (gapL - spare - vl * 0.8) * 0.8)), 'queue', queued && !this.inCircle());
    }
    let gapP = Infinity;
    for (const q of peds) {
      if (Math.abs(q.x - v.x) > reach || Math.abs(q.z - v.z) > reach) continue;
      for (let k = k0; k < p.n; k++) {
        const sh = shiftAt(this.shift, this.goal, k * STEP);
        if (Math.hypot(q.x - p.x[k] + p.tz[k] * sh, q.z - p.z[k] - p.tx[k] * sh) < r + 0.85) { gapP = Math.min(gapP, k * STEP - front); break; }
      }
    }
    if (gapP < Infinity) { limit(brakeTo(gapP - 1.6), 'ped', this.pedT < 12); if (fs < 0.5) this.pedT += dt; } else this.pedT = Math.max(0, this.pedT - dt);
  }

  /** Wartet `o` auf mich, obwohl wir nicht frontal stehen? Dann fährt zuerst, wer weiter vorn ist (Reißverschluss). */
  protected ahead(o: Vehicle): boolean {
    const v = this.vehicle, ai = drivers.get(o); if (!ai || ai.leader !== v || o.speed > 1) return false;
    const s = Math.sin(v.heading), c = Math.cos(v.heading), S = Math.sin(o.heading), C = Math.cos(o.heading), dx = o.x - v.x, dz = o.z - v.z, me = -(dx * S + dz * C), him = dx * s + dz * c;
    return s * S + c * C > -0.3 && (me > him + 0.1 || (Math.abs(me - him) <= 0.1 && this.id < ai.id));
  }

  /** Warten Wagen im Kreis aufeinander, und bin ich der mit der kleinsten Nummer? Dann muss ich den Knoten lösen. */
  protected inCircle(): boolean {
    let o: Vehicle | null = this.leader, low = true;
    for (let k = 0; o && k < 6; k++) {
      const ai = drivers.get(o);
      if (!ai || ai.why !== 'queue') return false;
      if (ai === this) return low;
      if (ai.id < this.id) low = false;
      o = ai.leader;
    }
    return false;
  }
}
