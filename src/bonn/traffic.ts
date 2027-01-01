/**
 * Verkehr in Bonn (nachgeladen): Autos fahren auf dem echten Straßennetz rechts auf ihrem Streifen, halten an Ampeln und Haltelinien, beachten
 * Vorfahrt, Kreisel und Einbahnstraßen und machen Einsatzwagen Platz. Die Wagen stehen in der gemeinsamen Fahrzeugliste des Spiels: einsteigen,
 * rammen und zerstören geht wie überall.
 */
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { VEHICLE_SPECS, Vehicle, roadConditions, type VehicleSpec } from '../vehicles/vehicle';
import { LONG, STEP, type Dir, type Pt } from '../traffic/lanePath';
import { shiftLimits } from '../traffic/obstacleAvoid';
import { PathDriver, brakeTo, clamp, drivers, level, type Limit, type Why } from '../traffic/pathDriver';
import { CAUTION_SPEED, grid, signalState } from '../traffic/signals';
import { mustClear, patrolPlan } from '../traffic/trafficManager';
import type { Lane } from './crossings';
import { HaltKind, type MapWay, Way, WayFlag } from './mapFormat';
import { ParkedFar } from './parkedFar';
import { BONN_BOX, bonnBelag, bonnGround, inBonn } from './region';
import type { BonnTown } from './town';
import { type Gate, Route, type RoutePt, TrafficNet, dienstBreit, laneOffsets, zweiSpur } from './trafficNet';
import type { BonnBusse } from './busse';
import { makeRng } from '../world/rng';
import { berufsverkehr, verkehrsmenge, werktags } from '../world/wochentag';
import { STAU_DICHTE, type Stau, Staus, gasseImmer, gassenSeite } from './stau';
import { Gleisfeld, WalkNet } from './walkNet';
import { BonnWalk } from './walkers';
import { istStreife } from '../vehicles/ortsSpec';
import { ALLTAG, EINSATZ, streife } from './einsatz';
import { townColor } from '../vehicles/parkedCars';

const S = VEHICLE_SPECS;
/** Verkehrsmix (gewichtet durch Wiederholung). */
const PRIVAT: VehicleSpec[] = [S.sedan, S.sedan, S.hatch, S.hatch, S.hatch, S.wagon, S.wagon, S.wagon, S.suv, S.suv, S.van, S.van, S.cabrio, S.sport, S.truck, S.camper], SPECS: VehicleSpec[] = [...PRIVAT, S.bike, ...ALLTAG];
/** Vorausschau der Fahrlinie (Abtastpunkte) und des Wegs (m). */
const SAMPLES = 64, AHEAD = 170;
/** Anteil der Fahrer, die deutlich zu schnell unterwegs sind (sie werden geblitzt); alle anderen bleiben unter der Messtoleranz. */
const RASER = 0.04, eigenesTempo = (z: number) => (z < RASER ? 1.22 + (z / RASER) * 0.2 : 0.87 + ((z - RASER) / (1 - RASER)) * 0.16);
/** Einsetzen und Wegräumen: Abstände vom Spieler (m). */
const NEAR = 95, FAR = 270, GONE = 320;
/** Wagen je Kilometer Fahrstreifen am Tag nach Straßenklasse (`Way`): auf den großen Straßen dicht, in Wohnstraßen einzelne. */
const DICHTE = [11, 11, 10, 8, 5, 1.6, 0.5];
/** Höchstens so viele Wagen je Stau und in allen zusammen das Anderthalbfache (bei niedriger Grafikstufe weniger, siehe `voll`). */
const STAU_MAX = 16;
const right = (d: Pt): Pt => ({ x: -d.z, z: d.x });

export class BonnDriver extends PathDriver {
  readonly route: Route;
  private prev: RoutePt;
  /** Wegmeter der Wagenmitte. */
  s = 0;
  /** Noch nicht gerechnete Zeit (s) eines fernen Wagens. */
  rest = 0;
  /** Der Wagen verschwindet: eigene Texturen freigeben. */
  ende() {}
  /** Persönliches Tempo im Verhältnis zum erlaubten. */
  private readonly pace = eigenesTempo(Math.random());
  /** Wegmeter der roten Ampel, vor der er hält. */
  redAt = Infinity;
  /** Zuletzt bei Grün überfahrene Ampelkreuzung und wo. */
  private hub = -1;
  private hubAt = -999;
  private rowT = 0;
  private flow: Dir = { dx: 0, dz: 1 };

  constructor(vehicle: Vehicle, readonly net: TrafficNet, lane: Lane, from: number, rnd: () => number = Math.random, pick?: (l: Lane) => Lane | undefined) {
    super(vehicle, SAMPLES);
    this.route = new Route(net, lane, from, vehicle.spec.length > LONG, rnd, pick); this.route.extend(AHEAD); this.prev = this.route.pts.shift()!;
  }
  get dir(): Dir { return this.flow; }
  private get leg() { return this.route.legs[0]; }
  /** Erste Kreuzung, durch die er noch nicht fährt. */
  get gate(): Gate | undefined { return this.route.gates.find((g) => !g.go); }

  private advance() {
    const v = this.vehicle, R = this.route;
    while (R.pts.length) {
      const t = R.pts[0], ux = t.x - this.prev.x, uz = t.z - this.prev.z, len = Math.hypot(ux, uz) || 1e-6, at = ((v.x - this.prev.x) * ux + (v.z - this.prev.z) * uz) / len;
      if (at < len || R.pts.length < 2) { this.s = this.prev.s + Math.max(0, at); this.flow = { dx: ux / len, dz: uz / len }; break; }
      this.prev = R.pts.shift()!;
    }
    R.trim(this.s); R.extend(this.s + AHEAD);
  }

  step(dt: number, world: ChunkManager | null, others: Vehicle[], peds: Pt[], time?: number) {
    const v = this.vehicle, fs = v.forwardSpeed, front = v.spec.length / 2, p = this.path;
    if (v.ghostT > 0) v.ghostT -= dt; if (this.flucht > 0) this.flucht -= dt;
    this.advance(); p.build(v.x, v.z, this.prev, this.route.pts, this.flow, Math.ceil((front + 9 + Math.max(0, fs) * 1.9) / STEP) + 1);
    if (this.backT > 0) { this.reverse(dt, world, others, peds, fs); return; }
    let hold = false, desired = Infinity; this.why = '';
    const limit: Limit = (speed, why = '', halt = false) => { if (speed < desired) { desired = speed; if (why) this.why = why; } if (halt) hold = true; };
    const wet = 0.72 + 0.28 * roadConditions.grip, legs = this.route.legs; limit(this.leg.v * this.pace * wet); if (this.arbeit) limit(this.arbeit.tempo); const bucht = this.bucht(limit);
    for (let i = 1; i < legs.length && legs[i].s0 < this.s + 120; i++) limit(brakeTo(legs[i].s0 - this.s - front, legs[i].v * this.pace * wet));
    this.curves(limit); this.curves(limit, 12, 0.05); // enge und weite Bögen

    // Stau: in Wellen vorwärts; auf ein Stauende weiter vorn wird rechtzeitig gebremst
    let stau = false; const S = this.net.staus; if (S?.liste.length) for (const l of legs) { if (l.s0 > this.s + 110) break; const t = S.tempo(l.lane, Math.max(0, this.s - l.s0)); if (t === null) continue; if (l === this.leg) { stau = true; limit(t, 'queue', t < 0.4); } else limit(brakeTo(l.s0 - this.s - front, t + 1.5)); }
    this.stockt = stau || (fs < 3 && !!this.leader && this.leader.speed < 2) ? Math.min(6, this.stockt + dt) : Math.max(0, this.stockt - dt * 0.5); if (this.gasseT > 0) this.gasseT -= dt;

    // Seitenversatz: Rettungsgasse oder rechts ran für Blaulicht, sonst Spurmitte; auf Straßen mit Gegenverkehr zählt die linke Hälfte als Gegenspur
    const { way, off, lane } = this.leg, half = way.w / 20, gate = this.gate, toGate = gate ? gate.stop - this.s : Infinity, inside = toGate < front + 1 || this.route.gates.some((g) => g.go && g.end > this.s - 4 && g.stop < this.s + 2);
    const lim = shiftLimits(half, off, v.spec.width, false), back = lane & 1; lim.max -= (back ? way.pl : way.pr) / 10; lim.min += (back ? way.pr : way.pl) / 10; if (way.flags & WayFlag.einbahn && !zweiSpur(way)) lim.soft = -Infinity;
    if (inside) { lim.max = Math.min(lim.max, 0.9); lim.min = Math.max(lim.min, -1.2); }
    lim.max = Math.max(0, lim.max); lim.min = Math.min(0, lim.min);
    this.avoid(dt, world, others, peds, lim, !inside && (this.yieldT > 0 || this.gasseT > 0 || (this.stockt > 1.5 && gasseImmer(way, back === 1))) ? gassenSeite(way, back === 1, off, v.spec.width, lim.max) : bucht !== null ? clamp(bucht - off, 0, lim.max) : (this.ran || this.arbeit) && !inside ? clamp(lim.max, 0, this.ran || this.arbeit!.rechts) : 0, off, half, fs);
    this.passing(dt, fs, limit);

    { // Blinker: vor dem Abbiegen und im Bogen, beim Aus- und Einscheren
      this.blinkT += dt; let blink: -1 | 0 | 1 = 0;
      for (const l of legs) if (l.turn && l.s0 > this.s - 12 && l.s0 < this.s + 45) { blink = l.turn > 0 ? 1 : -1; break; }
      if (Math.abs(this.goal - this.shift) > 0.6) blink = this.goal < this.shift ? -1 : 1; v.setIndicator(blink, this.blinkT);
    }
    this.lights(fs, front, time, limit); this.gleise(fs, front, limit); this.halte(dt, fs, limit);
    if (gate && toGate - front < 34) this.junction(dt, others, gate, toGate - front, fs, limit);
    if (this.yieldT > 0) { this.yieldT -= dt; if (!inside) limit(Math.abs(this.goal - this.shift) > 0.2 && (fs > 0.5 || this.goal < 0) ? 3 : 0, 'yield', true); } // Blaulicht: rechts ran und stehen bleiben, nie mitten auf der Kreuzung
    if (this.ignoreT > 0) this.ignoreT -= dt;
    this.follow(dt, others, peds, front, fs, limit);
    if (hold && this.leader && this.inCircle()) hold = false; // warten sie aufeinander, hilft keine Vorfahrt
    if (this.nose(fs)) { if ((this.faceT += dt) > 3 && this.goal < -0.3) { this.backT = 2.6; this.around = null; this.goal = 0; } if (this.faceT > 10) this.stuck = true; if (this.faceT > 45) this.stuckCount = 10; } else this.faceT = 0;
    if (Math.abs(fs) < 0.3 && !hold) this.stuckT += dt; else this.stuckT = 0;
    this.unstick(desired); this.drive(dt, world, fs, desired, hold);
  }

  /** Ein Einsatzwagen kommt nicht vorbei: weiterfahren ('vor') oder zurücksetzen. */
  platz(wohin: 'vor' | 'zurueck') { if (wohin === 'vor') { this.yieldT = 0; this.flucht = 3; } else if (this.backT <= 0) { this.backT = 1.6; this.around = null; this.goal = 0; } }
  /** So lange (s) stockt es schon; so lange hält er noch die Gasse für ein Blaulicht frei, das weiter hinten kommt. */
  private stockt = 0; private gasseT = 0;
  /** Blaulicht von hinten in derselben Richtung, noch weiter weg: Gasse bilden, ohne anzuhalten. */
  gasse(e: Vehicle) { const v = this.vehicle, dx = v.x - e.x, dz = v.z - e.z, d = this.flow; if (Math.sin(e.heading) * d.dx + Math.cos(e.heading) * d.dz > 0.7 && dx * d.dx + dz * d.dz > 0 && Math.abs(dx * d.dz - dz * d.dx) < 14) this.gasseT = 3; }
  /** So lange (s) fährt er vor einem Einsatzwagen her, statt anzuhalten. */
  flucht = 0;
  /** Blaulicht naht: rechts ran, aber nicht dort, wo der Einsatzwagen dann nicht vorbeikäme. */
  blaulicht(e: Vehicle) {
    const v = this.vehicle, { way } = this.leg, frei = (way.w - way.pl - way.pr) / 10, hinten = Math.cos(e.heading - v.heading) > 0.3 && (e.x - v.x) * Math.sin(v.heading) + (e.z - v.z) * Math.cos(v.heading) < 0;
    if (this.flucht > 0 || (hinten && frei < v.spec.width + e.spec.width + 1)) return; this.yieldT = Math.max(this.yieldT, 1.4);
  }
  /** Arbeitsfahrt (Kehrmaschine) oder Fahrrad: Tempo (m/s) und wie weit (m) er dabei rechts fährt; andere überholen ihn. */
  arbeit: { readonly tempo: number; readonly rechts: number; /** Überholt wird er bis zu diesem Tempo (m/s), sonst bis 4. */ readonly bis?: number } | null = null;
  /** Verkehrskontrolle: Halteplatz auf dieser Spur (`s` Meter ab Kantenanfang, `r` rechts der Straßenmitte), bis die Beamten ihn weiterwinken. */
  winkHalt: { readonly lane: Lane; readonly s: number; readonly r: number } | null = null; /** Steht er dort? */ gehalten = false;
  private bucht(limit: Limit): number | null {
    const stand = this.gehalten; this.gehalten = false; const h = this.winkHalt, l = h && this.route.legs.find((q) => q.lane === h.lane); if (!h || !l) return null; const weg = l.s0 + h.s - this.s; if (weg < -4) { this.winkHalt = null; return null; }
    limit(stand || weg < 0.5 ? 0 : Math.min(7, brakeTo(weg)), 'queue', weg < 1.5); this.gehalten = stand || (weg < 1.5 && this.vehicle.speed < 0.3); return h.r;
  }
  protected override passable(o: Vehicle) { const d = drivers.get(o); return (d instanceof BonnDriver && !!d.arbeit && o.speed < (d.arbeit.bis ?? 4)) || super.passable(o); }
  /** Wie weit (m) er vor einer Haltestelle nach rechts rückt. */
  protected ran = 0;
  /** Haltestellen (nur Linienbusse, `busse.ts`). */
  protected halte(_dt: number, _fs: number, _limit: Limit) {}
  private faceT = 0;
  /** Steht er Nase an Nase mit dem Gegenverkehr? Wer dabei auf der Gegenspur steht, setzt zurück; hilft das nicht, verschwindet er außer Sicht. */
  private nose(fs: number): boolean { const o = this.leader, v = this.vehicle; return !!o && Math.abs(fs) < 0.3 && o.speed < 0.3 && drivers.get(o)?.['leader'] === v && Math.cos(o.heading - v.heading) < -0.3; }

  /** Ampeln: vor der ersten roten halten; hinter der Haltelinie gelten die übrigen Ampeln derselben Kreuzung nicht mehr. */
  private lights(fs: number, front: number, time: number | undefined, limit: Limit) {
    this.redAt = Infinity; if (time === undefined) return; const { rules } = this.net;
    for (const l of this.route.legs) {
      if (l.s0 > this.s + 70) return;
      for (const q of rules.on(l.lane)) {
        const at = l.s0 + q.s - 0.8, gap = at - this.s - front; if (q.kind > HaltKind.ohneMast || gap < -2 || (q.hub === this.hub && at - this.hubAt < 90)) continue; if (gap > 60) return;
        if (grid.out) { limit(Math.max(CAUTION_SPEED, brakeTo(gap, CAUTION_SPEED))); if (gap < 0) { this.hub = -1; } continue; }
        const green = signalState(time, q.axis) === 'green'; if (green || (Math.abs(fs) > 1.5 && gap < (fs * fs) / 16 - 0.5)) { if (gap < 0.5 || !green) { this.hub = q.hub; this.hubAt = at; } if (green && gap > 0.5) return; continue; }
        this.redAt = at; limit(brakeTo(gap), 'signal', true); return;
      }
    }
  }
  /** Bahnübergang: bei Gelb und Rot vor der Haltelinie stehen; nur hinüber, wenn dahinter Platz ist. */
  private gleise(fs: number, front: number, limit: Limit) {
    for (const l of this.route.legs) {
      if (l.s0 > this.s + 70) return;
      for (const q of this.net.rules.bahn(l.lane)) {
        const gap = l.s0 + q.s - this.s - front; if (gap < -1.2 || gap > 60) continue; if (q.zu) { if (Math.abs(fs) > 1.5 && gap < (fs * fs) / 16 - 0.5) continue; limit(brakeTo(gap), 'rail', true); return; }
        const o = this.leader; if (o && gap < 14 && o.speed < 1.2) { const d = Math.hypot(o.x - this.vehicle.x, o.z - this.vehicle.z) - front - o.spec.length / 2; if (d > gap && d < gap + q.weit + front * 2 + 1) { limit(brakeTo(gap), 'box', true); return; } } // sonst bliebe er auf den Gleisen stehen
      }
    }
  }
  /** An geparkten Autos geht es in engen Straßen knapp vorbei. */
  protected override berth(o: Vehicle) { return o.spec.muskel ? 0.9 : o.aiControlled || o.wrecked || o.anchored ? 0.35 : 0.12; }
  /** Fährt er gerade bei Grün über diese Kreuzung? */
  private lit(g: Gate) { return this.hub >= 0 && g.s > this.hubAt - 2 && g.s - this.hubAt < 80; }

  /** Vorfahrt an der nächsten Kreuzung; `gap` = Meter vom Bug bis zur Haltelinie. */
  private junction(dt: number, others: readonly Vehicle[], g: Gate, gap: number, fs: number, limit: Limit) {
    if (gap < -1.5) { g.go = true; this.rowT = 0; return; }
    if (this.redAt < g.s) return; const lit = this.lit(g), slow = g.leg.way.cls <= Way.schnell;
    if (!lit && g.rule > 1 && gap < 16 && !slow) limit(brakeTo(gap + 1, g.rule === 3 ? 4.5 : 7));
    if (!lit && !g.halted && g.rule === 3 && this.net.rules.on(g.leg.lane).some((h) => h.kind === HaltKind.halt)) { if (fs < 0.4 && gap < 2) g.halted = true; else { limit(brakeTo(gap), 'row', true); return; } } // Haltschild
    if (gap > 18 || (Math.abs(fs) > 1.5 && gap < (fs * fs) / 16 - 0.5)) return;
    const why = this.cross(others, g, fs, lit);
    if (why && (this.rowT += dt) < 25) limit(brakeTo(gap), why, true); else if (gap < 0.5) { g.go = true; this.rowT = 0; }
  }

  /** Kommt mir jemand in die Quere, dem ich Vorfahrt geben muss (oder der schon auf der Kreuzung ist)? Verglichen werden die Fahrlinien selbst. */
  private cross(others: readonly Vehicle[], g: Gate, fs: number, lit: boolean): Why {
    const v = this.vehicle, p = this.path, L = v.spec.length, k0 = Math.max(0, Math.floor((g.stop - this.s) / STEP)), k1 = Math.min(p.n - 1, Math.ceil((g.end + 13 - this.s) / STEP)), kx = Math.min(p.n - 1, Math.ceil((g.end - this.s) / STEP));
    let wait: Why = '';
    for (const o of others) {
      if (o === v || o.downed || o.wrecked || Math.abs(level(o) - level(v)) > 2.5 || Math.abs(o.x - v.x) > 75 || Math.abs(o.z - v.z) > 75) continue;
      if (o.speed < 0.8 && !this.passable(o)) { for (let k = kx + 3; k < Math.min(p.n, kx + 4 + (L + 3) / STEP); k += 2) if (this.touches(o, p.x[k], p.z[k], v.spec.width / 2)) { wait = 'box'; break; } if (wait === 'box') continue; } // Ausfahrt belegt: Kreuzung frei halten
      const ai = drivers.get(o), him = ai instanceof BonnDriver && o.aiControlled ? ai : null; if (!him && o.speed < 1.5) continue; if (him && (him.gate?.leg.lane === g.leg.lane || him.leg.lane === g.leg.lane)) continue; // vor oder hinter mir auf derselben Zufahrt
      const r = (v.spec.width + o.spec.width) / 2 + 0.35, r2 = r * r, q = him?.path, m = q ? q.n : Math.ceil((o.speed * 3 + 2) / STEP), ux = o.vx / (o.speed || 1), uz = o.vz / (o.speed || 1); let mine = -1, his = 0, along = 0;
      for (let i = k0; i <= k1 && mine < 0; i += 2) for (let j = 0; j < m; j += 2) {
        const x = q ? q.x[j] : o.x + ux * j * STEP, z = q ? q.z[j] : o.z + uz * j * STEP, dx = x - p.x[i], dz = z - p.z[i]; if (dx * dx + dz * dz > r2) continue;
        mine = i * STEP; his = j * STEP; along = q ? q.tx[j] * p.tx[i] + q.tz[j] * p.tz[i] : ux * p.tx[i] + uz * p.tz[i]; break;
      }
      if (mine < 0) continue; const nose = o.spec.length / 2;
      if (his < nose + 1) { if (along < 0.7) wait ||= 'row'; continue; } // steht oder fährt schon dort; in meiner Richtung ist er der Vordermann
      if (him) { if (him.s + his > him.redAt) continue; if (him.holdNow && him.why !== 'row' && o.speed < 1) continue; }
      const hisT = (his - nose) / Math.max(o.speed, 3.5), myT = (mine + L) / Math.max(fs, 4) + (fs < 2 ? 1 : 0); if (hisT > myT + 0.8) continue;
      const hg = him?.gate; if (!him || !hg || hg.stop > him.s + his) { wait ||= 'row'; continue; } // schon auf der Kreuzung (oder kein KI-Wagen): erst durchlassen
      if (!this.yields(g, hg, lit)) continue; if (this.rowT > 3.5 + (this.id % 4) * 1.2 && o.speed < 1) continue; // alle warten aufeinander: einer fährt
      wait ||= 'row';
    }
    return wait;
  }
  /** Muss ich an der Kreuzung dem Wagen Vorfahrt geben, der über `o` kommt? */
  private yields(g: Gate, o: Gate, lit: boolean): boolean {
    const { rules } = this.net, a = rules.rank(g.leg.lane), b = rules.rank(o.leg.lane), face = g.d.x * o.d.x + g.d.z * o.d.z;
    if (!lit && a !== b) return a > b;
    if (face < -0.6) return g.turn < -0.35 && o.turn > g.turn; // Gegenverkehr: der Linksabbieger wartet
    const r = right(g.d); return o.d.x * r.x + o.d.z * r.z < -0.2; // von rechts
  }
}

export { einsatzfahrt } from './einsatzfahrt';
export { rennen } from './rennen';
export class BonnTraffic {
  private list: BonnDriver[] = [];
  private timer = 0;
  private net: TrafficNet | null = null;
  /** Abgestellte Autos in der Ferne. */
  readonly parked: ParkedFar;
  /** Gehwege für die Passanten. */
  walk(city: ChunkManager) { return new BonnWalk(new WalkNet(this.town.foot, bonnBelag, new Gleisfeld(this.town.data.rails, BONN_BOX.x0, BONN_BOX.z0)), this.town.crossings, city); }
  constructor(readonly scene: THREE.Scene, readonly vehicles: Vehicle[], private town: BonnTown) { this.parked = new ParkedFar(scene); }
  get count() { return this.list.length; }
  get drivers(): readonly BonnDriver[] { return this.list; }
  get aiVehicles() { return this.list.map((d) => d.vehicle); }
  /** Alle Passanten (von `main.ts` gesetzt) und der Spieler des letzten Bilds: Daran liest `einsatzfahrt.ts` ab, wie hoch ein Einsatzort liegt. */
  leute: readonly (Pt & { state: string; human: { group: THREE.Object3D } })[] | null = null; spieler: { x: number; y: number; z: number } | null = null;
  /** Befahrbare Garagen, sobald geladen. */
  garagen: import('./garage').Garagen | null = null; muenster: import('./muenster').Muenster | null = null; halle: import('./bahnhofshalle').Bahnhofshalle | null = null; museum: import('./hdg').HausDerGeschichte | null = null;
  /** Linienbusse, sobald geladen. */
  busse: BonnBusse | null = null;
  /** Radfahrer, sobald geladen. */
  raeder: import('./radfahrer').Raeder | null = null;
  /** Mitte des rechten Fahrstreifens (m rechts der Straßenmitte). */
  mitte(lane: Lane) { const o = laneOffsets(this.roads.way(lane), (lane & 1) === 1); return o[o.length - 1]; }
  /** Netz des Verkehrs, einmal gebaut (rund 50 ms). */
  get roads() { return (this.net ??= new TrafficNet(this.town.drive, this.town.crossings)); }

  /** Spieler oder Polizei übernimmt den Wagen: Die KI endet, das Auto bleibt stehen. */
  release(v: Vehicle) { const i = this.list.findIndex((d) => d.vehicle === v); if (i < 0) return false; this.list.splice(i, 1); v.aiControlled = false; v.disposable = true; return true; }
  /** Ein Wagen verlässt Bonn über die Autobahn: `true`, wenn ihn der Verkehr im Umland weiterfährt. */
  nachLand: ((v: Vehicle) => boolean) | null = null;
  /** Fährt einen Wagen weiter, der aus dem Umland kommt. */
  uebernehmen(v: Vehicle): boolean {
    if (!bonnGround(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE))) return false; const net = this.roads, g = net.graph;
    for (const e of g.near(v.x, v.z, 12)) { const q = g.project(e, v.x, v.z); for (const l of [e * 2, e * 2 + 1]) { const s = l & 1 ? g.edges[e].len - q.s : q.s, u = net.at(l, s); if (!net.good[l] || q.d > 8 || g.edges[e].len - s < 3 || u.tx * Math.sin(v.heading) + u.tz * Math.cos(v.heading) < 0.9) continue; this.list.push(new BonnDriver(v, net, l, s)); return true; } }
    return false;
  }
  private sicht: ((x: number, z: number, far: number) => boolean) | null = null;
  /** Ein Zivilauto versperrt einem Einsatzwagen den Weg: Sieht es gerade niemand, verschwindet es. */
  raeume(v: Vehicle): boolean { const d = this.list.find((q) => q.vehicle === v); if (!d || this.sicht?.(v.x, v.z, 160) !== false) return false; this.remove(d); return true; }
  /** Hochwasser: Straßen sperren oder freigeben; Wagen, deren Weg durchs Wasser führte, verschwinden. */
  flut(zu: Uint8Array | null) { this.roads.sperre(zu); this.planT = 0; if (zu) for (const d of [...this.list]) if ((d as { linie?: { lanes: Lane[] } }).linie?.lanes.some((l) => zu[l >> 1]) || d.route.legs.some((l) => zu[l.lane >> 1])) this.remove(d); }
  private remove(d: BonnDriver) { d.ende(); this.scene.remove(d.vehicle.group); const i = this.vehicles.indexOf(d.vehicle); if (i >= 0) this.vehicles.splice(i, 1); this.list.splice(this.list.indexOf(d), 1); }

  /**
   * @param target Grundwert für die Zahl der Wagen (`ziel` rechnet die Straßen der Umgebung ein), @param night Dunkelheit 0..1 (mehr Streifen)
   * @param look Kamera und Blickrichtung: Autos tauchen nie im Bild auf
   */
  update(dt: number, px: number, pz: number, world: ChunkManager | null, peds: Pt[], emergency: readonly Vehicle[], time: number, target: number, night: number, look: { x: number; z: number; dx: number; dz: number; /** Höhe des Spielers */ y?: number }) {
    this.spieler = { x: px, y: look.y ?? 0, z: pz }; this.garagen?.update(dt, px, look.y ?? 0, pz); this.muenster?.update(dt, px, look.y ?? 0, pz); this.halle?.update(dt, px, look.y ?? 0, pz); this.museum?.update(dt, px, look.y ?? 0, pz);
    const seen = (x: number, z: number, far: number) => { const dx = x - look.x, dz = z - look.z, d = Math.hypot(dx, dz); return d < far && (dx * look.dx + dz * look.dz) / (d || 1) > 0.55; }; this.sicht = seen;
    for (const d of [...this.list]) {
      const v = d.vehicle; if (v.wrecked) { this.release(v); continue; } const away = Math.hypot(v.x - px, v.z - pz);
      if (!bonnGround(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE)) && this.nachLand?.(v)) { d.ende(); this.list.splice(this.list.indexOf(d), 1); continue; }
      if (away > GONE || !bonnGround(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE)) || (d.stuck && (d.hopeless || !seen(v.x, v.z, 130)) && away > 25)) { this.remove(d); continue; }
      for (const e of emergency) if (e !== v && Math.abs(e.x - v.x) < 130 && Math.abs(e.z - v.z) < 130) { if (mustClear(v, d.dir, e)) { d.blaulicht(e); break; } d.gasse(e); }
      if (away > 110 && dt < 0.03 && v.spec.length <= LONG && !seen(v.x, v.z, GONE) && !(d.rest += dt, d.rest > dt * 1.5)) continue; // fern und nicht im Bild: nur jedes zweite Mal rechnen
      d.step(Math.max(dt, d.rest), world, this.vehicles, peds, time); d.rest = 0;
    }
    if (!inBonn(px, pz)) return; this.busse?.update(dt, px, pz, night, seen); if (target) this.raeder?.update(dt, px, pz, seen);
    const S = (this.roads.staus ??= new Staus(this.roads, makeRng(Date.now() % 1e6 | 0))); if (target) S.update(dt, px, pz, berufsverkehr(this.stunde));
    if ((this.timer -= dt) > 0 || !target) return; this.timer = 0.3; if (S.liste.length) this.fuellen(px, pz, seen, S.liste);
    if ((this.planT -= 0.3) <= 0) { this.planT = 2; this.planen(px, pz); } const ziel = this.ziel(target), imStau = S.liste.length ? this.list.filter((d) => S.tempo(d.route.legs[0].lane, 0) !== null).length : 0; if (this.list.length - imStau - (this.raeder?.liste.length ?? 0) < ziel) this.spawn(px, pz, night, seen, ziel); else if (this.winter && !this.list.some((d) => d.vehicle.spec === EINSATZ.Streufahrzeug)) this.spawn(px, pz, night, seen, ziel, true);
  }

  /** Füllt die Staus, den nächsten zuerst, außer Sicht mit Wagen auf, Stoßstange an Stoßstange auf allen Streifen. */
  private fuellen(px: number, pz: number, seen: (x: number, z: number, far: number) => boolean, liste: readonly Stau[]) {
    const net = this.roads, drin = liste.map((q) => this.list.filter((d) => q.stuecke.has(d.route.legs[0].lane)).length), voll = STAU_MAX * this.voll; if (drin.reduce((a, b) => a + b, 0) >= voll * 1.5) return;
    const offen = liste.filter((q, i) => q.dauer - q.t >= 40 && drin[i] < Math.min(voll, (q.laenge / 1000) * STAU_DICHTE * 2)).sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)); if (!offen.length) return; const lanes = [...offen[0].stuecke.keys()];
    for (let k = 0, neu = 0; k < 14 && neu < 3; k++) {
      const lane = lanes[Math.floor(Math.random() * lanes.length)], len = net.graph.edges[lane >> 1].len, from = 2 + Math.random() * Math.max(0, len - 6), at = net.at(lane, from), d = Math.hypot(at.x - px, at.z - pz); if (len < 8 || d < 70 || d > GONE - 15 || seen(at.x, at.z, 215)) continue;
      const base = PRIVAT[Math.floor(Math.random() * PRIVAT.length)];
      if (this.einsetzen(base.fixedColor ? base : { ...base, color: townColor(Math.random()) }, lane, from, (v) => new BonnDriver(v, net, lane, from), true)) neu++;
    }
  }

  /** Setzt einen Wagen auf den Streifen, falls dort Boden geladen und Platz ist. */
  einsetzen<D extends BonnDriver>(spec: VehicleSpec, lane: Lane, from: number, fahrer: (v: Vehicle) => D, /** im Stau: dicht auf, Tempo null */ dicht = false): D | null {
    const net = this.roads, at = net.at(lane, from), w = net.way(lane); if (!bonnGround(Math.floor(at.x / CHUNK_SIZE), Math.floor(at.z / CHUNK_SIZE)) || w.flags & (WayFlag.tunnel | WayFlag.kreisel) || (!dicht && this.vehicles.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 9 + spec.length))) return null;
    const low = groundHeight(at.x, at.z, -50), top = groundHeight(at.x, at.z); if (!(w.flags & WayFlag.bruecke) && top - low > 0.6) return null; // unter oder auf einer Brücke: dort nicht einsetzen, die Höhe wäre geraten
    const v = new Vehicle(spec, at.x, at.z, Math.atan2(at.tx, at.tz)), d = fahrer(v), l = d.route.legs[0].off; v.x = at.x - at.tz * l; v.z = at.z + at.tx * l; v.group.position.set(v.x, top, v.z); v.sync();
    if (dicht && this.vehicles.some((o) => { const dx = o.x - v.x, dz = o.z - v.z; return Math.abs(dx * at.tz - dz * at.tx) < 2.4 && Math.abs(dx * at.tx + dz * at.tz) < (o.spec.length + spec.length) / 2 + 2.6; })) { d.ende(); return null; }
    const go = dicht ? 1 : d.route.legs[0].v * 0.7; v.vx = at.tx * go; v.vz = at.tz * go;
    this.scene.add(v.group); this.vehicles.push(v); this.list.push(d); return d;
  }

  /** Straßen in der Umgebung: wie viele Wagen je Klasse dorthin gehören und wo sie einfahren können. */
  private soll: number[] = [];
  private stellen: { lane: Lane; s: number }[][] = [];
  private planT = 0;
  private planen(px: number, pz: number) {
    const net = this.roads, g = net.graph; this.soll = DICHTE.map(() => 0); this.stellen = DICHTE.map(() => []);
    for (const e of g.near(px, pz, FAR)) {
      const { len, way } = g.edges[e], w = g.ways[way]; if (w.cls >= DICHTE.length || w.flags & (WayFlag.tunnel | WayFlag.kreisel)) continue; const k = Math.max(1, Math.round(len / 20));
      for (const lane of [e * 2, e * 2 + 1]) if (net.good[lane]) for (let i = 0, n = laneOffsets(w, (lane & 1) === 1).length; i < k; i++) {
        const s = (len * (i + 0.5)) / k, p = net.at(lane, s); if (Math.hypot(p.x - px, p.z - pz) > FAR) continue;
        this.soll[w.cls] += (len / k / 1000) * n * DICHTE[w.cls]; if (len >= 12) this.stellen[w.cls].push({ lane, s: clamp(s, 1, len - 8) });
      }
    }
  }
  /** So viel mehr Wagen als der Grundwert dürfen es an großen Straßen sein (niedrige Grafikstufe: weniger). */
  voll = 1.8;
  /** Zahl der Wagen, die in der Umgebung fahren sollen; `grund` = Grundwert nach Tageszeit (20 am Tag). */
  ziel(grund: number) { grund *= verkehrsmenge(this.stunde); const n = this.soll.reduce((a, b) => a + b, 0); return Math.round(grund * clamp(n / 20, 1, this.voll)); }

  /** Uhrzeit 0–24: Werktags sind tagsüber immer ein Müllwagen und eine Kehrmaschine in der Gegend unterwegs. */
  stunde = 12;
  /** Schnee: Räumfahrzeuge fahren rund um die Uhr (gesetzt von `winterdienst.ts`). */
  winter = false;
  private dienst(w: MapWay): VehicleSpec | null {
    if (this.winter && w.cls >= Way.bundes && w.cls <= Way.sammel && dienstBreit(w) && this.list.filter((d) => d.vehicle.spec === EINSATZ.Streufahrzeug).length < 2) return EINSATZ.Streufahrzeug;
    if (this.stunde < 6 || this.stunde >= 16 || !werktags()) return null; for (const s of [EINSATZ.Müllsammelfahrzeug, EINSATZ.Kehrmaschine]) if (w.cls >= Way.haupt && dienstBreit(w) && !this.list.some((d) => d.vehicle.spec.name === s.name)) return s; return null;
  }

  private spawn(px: number, pz: number, night: number, seen: (x: number, z: number, far: number) => boolean, ziel: number, /** Räumfahrzeug auch bei vollen Straßen */ nurStreu = false) {
    const net = this.roads, f = ziel / (this.soll.reduce((a, b) => a + b, 0) || 1), fehlt = this.soll.map((n) => n * f); for (const d of this.list) { const c = net.way(d.route.legs[0].lane).cls; if (c < fehlt.length) fehlt[c]--; }
    for (let tries = 0; tries < 12; tries++) { // Straßenklasse nach Bedarf, dort eine beliebige Stelle außer Sicht
      let r = Math.random() * fehlt.reduce((a, b) => a + Math.max(0, b), 0), cls = 0; while (cls < fehlt.length - 1 && (r -= Math.max(0, fehlt[cls])) > 0) cls++; if (nurStreu) cls = Way.bundes + (tries % 3);
      const orte = this.stellen[cls], ort = orte[Math.floor(Math.random() * orte.length)]; if (!ort) continue; const { lane, s: from } = ort, w = net.way(lane), at = net.at(lane, from);
      const weit = Math.hypot(at.x - px, at.z - pz); if (weit < NEAR || weit > FAR + 40 || seen(at.x, at.z, 215)) continue;
      const police = Math.random() < patrolPlan(night, false).chance * 0.6 && this.list.filter((d) => istStreife(d.vehicle.spec)).length < 2, arbeit = police && !nurStreu ? null : this.dienst(w), base = police && !nurStreu ? streife(Math.random()) : arbeit ?? SPECS[Math.floor(Math.random() * SPECS.length)]; if (nurStreu && arbeit !== EINSATZ.Streufahrzeug) continue; if (base === EINSATZ.Kehrmaschine ? w.cls < Way.haupt : !arbeit && base.length > LONG && w.cls > Way.sammel) continue;
      if (this.einsetzen(base.fixedColor ? base : { ...base, color: townColor(Math.random()) }, lane, from, (v) => new BonnDriver(v, net, lane, from, undefined, base === EINSATZ.Müllsammelfahrzeug || base === EINSATZ.Kehrmaschine ? (l) => net.chooseDienst(l, Math.random) : undefined))) return;
    }
  }
}
