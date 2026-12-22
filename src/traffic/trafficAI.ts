import { railStopDistance } from '../world/rail';
import { BLOCK, CELL, ROAD, hasRoundabout, mainStyle } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import { roadConditions, type Vehicle } from '../vehicles/vehicle';
import type { Collider } from '../world/city';
import { overpassAxis, overpassHeight } from '../world/overpass';
import { TRAM_HALF_W, tramArc, tramComing, tramState } from '../world/tramRoute';
import { CAUTION_SPEED, grid, signalState } from './signals';
import { hazardAt, oncomingFree, pickShift, shiftAt, shiftLimits } from './obstacleAvoid';
import { LONG, PathSamples, STEP, junctionPath, lookahead, steerLock, steerTo, type Dir, type Pt } from './lanePath';
import { pathsCross, yieldTo } from './rightOfWay';
import { LANE_MAIN, canEnter, canLeave, exitsFor, laneInto, laneOutOf, segmentFrom, nodeKind, yieldsTo } from '../world/network';

export type { Dir, Pt } from './lanePath';

/** Spurabstand auf Hauptstraßen (m); Nebenstraßen sind schmaler (`laneInto`). */
export const LANE = LANE_MAIN;
/** Feste Hindernisse: Suchtakt (s) und Tempo beim Vorbeifahren (m/s). */
const SCAN_EVERY = 0.25, PASS_SPEED = 6;
/** Länge (m), ab der Fahrzeuge weiche Hindernisse ignorieren (wie `SOFT_ALWAYS_LENGTH` in vehicle.ts); Sammelbecken für die Vorausschau. */
const SOFT_ALWAYS_LENGTH = 6.5, SOFT_SCRATCH = new Set<Collider>();
/** Abstand der Wagenfront zur Kreuzungsmitte an der Haltelinie (m). */
const STOP_FRONT = 8.8;
/** Verzögerung (m/s²), mit der vorausschauend gebremst wird. */
const DECEL = 3.2;
/** Geduld (s) vor einer Sperre ohne Durchkommen, bevor ein Wagen wendet; kürzester und längster Rangierzug (s). */
const TURN_AFTER = 4, LEG_MIN = 0.6, LEG_MAX = 4;
export const ROAD_CENTER = BLOCK + ROAD / 2;

export const DIRS: Dir[] = [{ dx: 1, dz: 0 }, { dx: -1, dz: 0 }, { dx: 0, dz: 1 }, { dx: 0, dz: -1 }];

export const intersectionCenter = (i: number, j: number): Pt => ({ x: i * CELL + ROAD_CENTER, z: j * CELL + ROAD_CENTER });

/** Rechtsverkehr: Spurversatz nach rechts von der Fahrtrichtung. */
export const laneOffset = (d: Dir, lane = LANE): Pt => ({ x: -d.dz * lane + 0, z: d.dx * lane + 0 });
/** Spurversatz auf dem Abschnitt, der in Richtung d auf die Kreuzung c zuführt (schmale Nebenstraßen: näher an der Mitte). */
export const laneTo = (c: Pt, d: Dir): Pt => { const [i, j] = cellIndex(c); return laneOffset(d, laneInto(i, j, d.dx, d.dz)); };

export const left = (d: Dir): Dir => ({ dx: d.dz, dz: -d.dx });
export const right = (d: Dir): Dir => ({ dx: -d.dz, dz: d.dx });

/** Kreuzungsindex der Kreuzungsmitte c. */
export const cellIndex = (c: Pt): [number, number] => [Math.round((c.x - ROAD_CENTER) / CELL), Math.round((c.z - ROAD_CENTER) / CELL)];

/** Erlaubte Ausfahrten: wie `exitsFor`, aber auf und unter einer Überführung geht es nur geradeaus (oben begrenzt die Brüstung, unten die Rampe). */
export function exitsAt(i: number, j: number, d: Dir): Dir[] {
  if (overpassAxis(i, j)) return [d];
  return exitsFor(i, j, d.dx, d.dz).map(([dx, dz]) => ({ dx, dz }));
}

/** Führt die Ausfahrt e in die Sperre? Auf einer Überführung kann man nicht abbiegen, also zählt auch eine Sperre gleich dahinter. */
const leadsShut = (i: number, j: number, e: Dir, at: (x: number, z: number) => boolean) =>
  exitClosed(i, j, e, at) || (!!overpassAxis(i + e.dx, j + e.dz) && exitClosed(i + e.dx, j + e.dz, e, at));

/**
 * Vollsperrung bei einer Großschadenslage (`traffic/majorIncident.ts`): Der Zivilverkehr biegt nicht in gesperrte Abschnitte ab
 * und wird dort nicht eingesetzt; Einsatzwagen planen über `netRoute` und fahren durch. main.ts setzt `at`, solange der
 * nachgeladene Wrack-Einsatz eine Lage meldet.
 */
export const roadClosure: { at: ((x: number, z: number) => boolean) | null; /** Gesperrte Strecken für Minikarte und große Karte. */ lines: readonly { x0: number; z0: number; x1: number; z1: number }[] } = { at: null, lines: [] };

/** Führt die Ausfahrt e an der Kreuzung (i, j) in den gesperrten Bereich (Mitte des Abschnitts oder die Kreuzung dahinter)? */
export function exitClosed(i: number, j: number, e: Dir, at: (x: number, z: number) => boolean): boolean {
  const c = intersectionCenter(i, j);
  return at(c.x + e.dx * CELL / 2, c.z + e.dz * CELL / 2) || at(c.x + e.dx * CELL, c.z + e.dz * CELL);
}

/** Höchstzahl der Kreuzungen auf einer Umleitung. */
export const DETOUR_MAX = 10;

/**
 * Umleitung um eine Vollsperrung: Ist an der Kreuzung (i, j) bei Fahrtrichtung d der Weg geradeaus gesperrt, liefert sie die
 * Richtungen an den folgenden Kreuzungen (erste = hier) bis zur ersten offenen Kreuzung hinter der Sperre und dort wieder d, so
 * dass der Wagen auf seiner alten Straße weiterfährt. Nur erlaubte Ausfahrten (Einbahn, keine Sackgassen, nicht gesperrt);
 * null, wenn geradeaus offen ist oder es keinen Weg gibt.
 */
export function planDetour(i: number, j: number, d: Dir, at: (x: number, z: number) => boolean): Dir[] | null {
  if (!leadsShut(i, j, d, at)) return null;
  const open = (a: number, b: number, e: Dir) => canLeave(a, b, e.dx, e.dz) && segmentFrom(a, b, e.dx, e.dz).type !== 'deadend' && !leadsShut(a, b, e, at);
  let target: [number, number] | null = null;
  for (let k = 1; k <= 4 && !target; k++) {
    const ti = i + d.dx * k, tj = j + d.dz * k, c = intersectionCenter(ti, tj);
    if (!at(c.x, c.z) && !overpassAxis(ti, tj) && open(ti, tj, d)) target = [ti, tj];
  }
  if (!target) return null;
  // Breitensuche über (Kreuzung, Ankunftsrichtung), ohne Wenden
  type Node = { i: number; j: number; d: Dir; path: Dir[] };
  const seen = new Set<string>(), queue: Node[] = [{ i, j, d, path: [] }];
  while (queue.length) {
    const n = queue.shift()!;
    if (n.path.length && n.i === target[0] && n.j === target[1] && !(n.d.dx === -d.dx && n.d.dz === -d.dz)) return [...n.path, d];
    if (n.path.length >= DETOUR_MAX) continue;
    for (const e of exitsAt(n.i, n.j, n.d)) {
      const { dx, dz } = e;
      if (!open(n.i, n.j, e)) continue;
      const ni = n.i + dx, nj = n.j + dz, key = `${ni},${nj},${dx},${dz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ i: ni, j: nj, d: e, path: [...n.path, e] });
    }
  }
  return null;
}

/** Abbiegeentscheidung mit Straßennetz: nur erlaubte Ausfahrten (Einbahn, Sackgasse, gesperrt), geradeaus bevorzugt. */
export function chooseTurnNet(i: number, j: number, d: Dir, r = Math.random()): Dir {
  let exits = exitsAt(i, j, d);
  // In Sackgassen fährt der Verkehr nicht hinein (am Ende steht eine Absperrung)
  const open = exits.filter((e) => segmentFrom(i, j, e.dx, e.dz).type !== 'deadend');
  if (open.length) exits = open;
  const shut = roadClosure.at; // Vollsperrung: umfahren, solange es einen anderen Weg gibt
  if (shut) { const free = exits.filter((e) => !leadsShut(i, j, e, shut)); if (free.length) exits = free; }
  const straight = exits.find((e) => e.dx === d.dx && e.dz === d.dz);
  const others = exits.filter((e) => e !== straight);
  if (straight && (others.length === 0 || r < 0.6)) return straight;
  const pool = others.length ? others : exits;
  const k = straight ? (r - 0.6) / 0.4 : r;
  return pool[Math.min(pool.length - 1, Math.floor(k * pool.length))];
}

/** Darf ein Fahrzeug an der Kreuzung c in Richtung d anfahren (Abschnitt davor ist befahrbar)? */
export const canApproach = (c: Pt, d: Dir) => { const [i, j] = cellIndex(c); return canEnter(i, j, d.dx, d.dz); };

/** Buslinie: Rundkurs im Uhrzeigersinn über ein Quadrat aus n x n Straßenabschnitten (Kreuzungsindex der Ecke links oben + Kantenlänge). */
export interface BusLoop { i0: number; j0: number; n: number; /** Höhe in Abschnitten (Rechteck n x h); ohne Angabe ein Quadrat */ h?: number; /** Linie des Hauptbahnhofs (world/hub.ts): eigene Obergrenze, fährt gezielt am Bahnhofsplatz vorbei */ hub?: boolean }

/** Sollrichtung auf dem Rundkurs an der Kreuzung (i, j), oder null, wenn sie nicht auf dem Kurs liegt. */
export function busLoopDir(i: number, j: number, L: BusLoop): Dir | null {
  const i1 = L.i0 + L.n, j1 = L.j0 + (L.h ?? L.n);
  if (i < L.i0 || i > i1 || j < L.j0 || j > j1) return null;
  if (j === L.j0 && i < i1) return { dx: 1, dz: 0 };
  if (i === i1 && j < j1) return { dx: 0, dz: 1 };
  if (j === j1 && i > L.i0) return { dx: -1, dz: 0 };
  if (i === L.i0 && j > L.j0) return { dx: 0, dz: -1 };
  return null;
}

/** Abstand (in Kreuzungen) zum Rundkurs; innerhalb des Quadrats bis zum nächsten Rand. */
export function busLoopDistance(i: number, j: number, L: BusLoop): number {
  const i1 = L.i0 + L.n, j1 = L.j0 + (L.h ?? L.n);
  const dx = Math.max(L.i0 - i, 0, i - i1), dz = Math.max(L.j0 - j, 0, j - j1);
  if (dx + dz > 0) return dx + dz;
  return Math.min(i - L.i0, i1 - i, j - L.j0, j1 - j);
}

/** Abbiegen für Linienbusse: auf dem Kurs der Linie folgen, sonst zum Kurs hin fahren (keine Sackgassen). */
export function chooseBusTurn(i: number, j: number, d: Dir, L: BusLoop, r = Math.random()): Dir {
  const exits = exitsAt(i, j, d);
  const open = exits.filter((e) => segmentFrom(i, j, e.dx, e.dz).type !== 'deadend');
  let pool = open.length ? open : exits;
  const shut = roadClosure.at; // Vollsperrung: auch Linienbusse fahren außen herum
  if (shut) { const free = pool.filter((e) => !exitClosed(i, j, e, shut)); if (free.length) pool = free; }
  const want = busLoopDir(i, j, L);
  const hit = want && pool.find((e) => e.dx === want.dx && e.dz === want.dz);
  if (hit) return hit;
  const dist = pool.map((e) => busLoopDistance(i + e.dx, j + e.dz, L));
  const best = Math.min(...dist);
  const bestExits = pool.filter((_, k) => dist[k] === best);
  return bestExits[Math.min(bestExits.length - 1, Math.floor(r * bestExits.length))];
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Tempo, aus dem man mit `DECEL` auf `gap` m zum Stehen (bzw. auf `v1` m/s) kommt. */
const brakeTo = (gap: number, v1 = 0) => Math.sqrt(v1 * v1 + 2 * DECEL * Math.max(0, gap));
const level = (v: Vehicle) => v.group.position.y;

/** Fahr-KI je Fahrzeug: so erkennen Wagen, ob der Vordermann nur wartet (Ampel, Stau) oder die Spur versperrt, und wohin er abbiegt. */
const drivers = new WeakMap<Vehicle, TrafficAI>();
let serial = 0;

/** Grund, aus dem ein Wagen steht oder langsam fährt. Bei `LEGIT` reiht man sich dahinter ein, statt zu überholen. */
export type Why = '' | 'signal' | 'rail' | 'yield' | 'dwell' | 'row' | 'box' | 'queue' | 'ped' | 'pass' | 'turn' | 'static';
const LEGIT: ReadonlySet<Why> = new Set<Why>(['signal', 'rail', 'yield', 'row', 'box', 'queue', 'ped', 'pass', 'turn']);
/** Eine wartende Bahn so dicht (m) vor dem Abbiegeweg fährt gleich mit an; so lange (s) lässt ihr ein Abbieger höchstens den Vortritt. */
const TRAM_WAITING = 20, TRAM_PATIENCE = 12;
type Limit = (speed: number, why?: Why, halt?: boolean) => void;

export class TrafficAI {
  /** Fahrlinie: zuletzt passierter Punkt und die nächsten Punkte bis hinter die Kreuzung. */
  private prev: Pt;
  private queue: Pt[] = [];
  private path = new PathSamples();
  private nextC: Pt;
  private d: Dir;
  private d2: Dir = { dx: 0, dz: 0 };
  private readonly id = serial++;
  private stuckT = 0;
  private stuckCount = 0;
  private ignoreT = 0;
  /** Hindernis ohne Ausweg und Wartezeit davor (s). */
  private obst: Pt | null = null;
  private blockT = 0;
  private scanT = Math.random() * 0.25;
  /** Seitenversatz (rechts positiv): jetzt, Ziel; Vorbeifahren endet, wenn `around` hinter dem Heck liegt. */
  private shift = 0;
  private goal = 0;
  private around: Pt | null = null;
  /** Wagen voraus, der die Spur versperrt (Wrack, Panne, Bus an der Haltestelle); Vordermann und seit wann er steht. */
  private blocker: Vehicle | null = null;
  private leader: Vehicle | null = null;
  private leadStill = 0;
  /** Zurücksetzen nach Festfahren an einem festen Hindernis (Sekunden). */
  private backT = 0;
  /** Wenden vor einer Sperre: Richtung des Rangierzugs, Dauer des Zugs und insgesamt. */
  private turn: { dir: 1 | -1; leg: number; t: number } | null = null;
  /** Wartezeit an der Haltelinie wegen Vorfahrt und vor einem Fußgänger (s). */
  private rowT = 0;
  private pedT = 0;
  /** Wartezeit eines Abbiegers auf eine stehende Straßenbahn neben ihm (s). */
  private tramT = 0;
  /** Sekunden ohne Probleme in Fahrt: setzt den Festfahr-Zähler zurück. */
  private okT = 0;
  cruise: number;
  /** Grundtempo und Haltezeit (s): der Fahrplan des Linienbusses regelt beides (`TrafficManager.regulate`). */
  readonly baseCruise: number;
  dwellTime = 6;
  /** Linienbus: Sekunden am Stück ohne Fahrt (ohne Haltestellenhalt); der Fahrplan räumt Busse ab, die zu lange festhängen. */
  idleT = 0;
  /** Zu lange festgesteckt: Manager darf das Auto entfernen. */
  stuck = false;
  /** Letztes Wunschtempo und ob mit gutem Grund gehalten wird (für Tests und Festfahr-Erkennung). */
  desiredNow = 0; holdNow = false; why: Why = '';
  /** Bus: Abstand zur nächsten Haltestelle voraus (vom Manager gesetzt), sonst null. */
  stopAhead: number | null = null;
  /** Verbleibende Haltezeit an einer Haltestelle in Sekunden. */
  dwell = 0;
  /** Linienbus: Linie (`BusLine.key`) und Nummer des Busses auf der Linie (Fahrplan, `traffic/busService.ts`). */
  run?: { key: string; b: number };
  /** Einsatzfahrzeug mit Blaulicht in der Nähe: Auto fährt rechts ran und lässt es vorbei (Sekunden). */
  yieldT = 0;
  /** Laufzeit für den Blinkertakt und Restzeit des Anfahr-Blinkers (Bus fährt vom Haltestellen-Rand los). */
  private blinkT = Math.random() * 10;
  private pullOutT = 0;
  /** Die aktuelle Haltestelle wurde bereits bedient (kein zweiter Halt). */
  served = false;
  /** Laufende Umleitung um eine Vollsperrung: Richtungen an den nächsten Kreuzungen (gilt, bis die Sperre aufgehoben ist). */
  detour: Dir[] | null = null;
  /** Hat sich für die aktuelle Kreuzung entschieden durchzufahren (Ampel und Vorfahrt werden nicht mehr beachtet). */
  private committed = false;

  constructor(readonly vehicle: Vehicle, nextIntersection: Pt, d: Dir, cruise = 11 + Math.random() * 4, readonly loop?: BusLoop) {
    this.nextC = nextIntersection;
    this.d = d;
    this.cruise = cruise;
    this.baseCruise = cruise;
    vehicle.aiControlled = true;
    drivers.set(vehicle, this);
    this.prev = { x: vehicle.x, z: vehicle.z };
    this.plan();
    this.enter();
    // Auf einer Überführung eingesetzt: auf die Fahrbahn heben, sonst steht der Wagen unter der Platte zwischen den Rampen fest
    const h = overpassHeight(vehicle.x, vehicle.z), [i, j] = cellIndex({ x: vehicle.x, z: vehicle.z });
    if (h > 0 && (overpassAxis(i, j) ?? '') === (d.dx !== 0 ? 'x' : 'z')) { vehicle.group.position.y = h; vehicle.sync(); }
  }

  /** Aktuelle Fahrtrichtung. */
  get dir(): Dir { return this.d; }
  /** Mehrfach festgefahren: auch in Sichtweite aufgeben. */
  get hopeless() { return this.stuckCount >= 10; }

  /** Fahrlinie beginnt auf der Spurmitte neben dem Wagen; seine seitliche Abweichung wird als Versatz abgebaut. */
  private enter() {
    const o = laneTo(this.nextC, this.d), v = this.vehicle, d = this.d;
    const along = (v.x - this.nextC.x) * d.dx + (v.z - this.nextC.z) * d.dz - 0.5;
    this.prev = { x: this.nextC.x + d.dx * along + o.x, z: this.nextC.z + d.dz * along + o.z };
    this.shift = (v.x - this.prev.x) * -d.dz + (v.z - this.prev.z) * d.dx;
    // Dicht vor der Kreuzung eingesetzt (Bus aus dem Busbahnhof): Punkte der Fahrlinie, die schon hinter ihm liegen, hakte er nie ab und kreiste
    while (this.queue.length > 1 && (this.queue[0].x - this.prev.x) * d.dx + (this.queue[0].z - this.prev.z) * d.dz < 0.1) this.queue.shift();
    this.goal = 0; this.around = null; this.obst = null; this.blocker = null;
  }

  private plan() {
    const [ci, cj] = cellIndex(this.nextC), { d, vehicle: { spec } } = this;
    const e = this.d2 = this.detourStep(ci, cj) ?? (this.loop ? chooseBusTurn(ci, cj, d, this.loop) : chooseTurnNet(ci, cj, d));
    this.queue = junctionPath(this.nextC, d, e, laneInto(ci, cj, d.dx, d.dz), laneOutOf(ci, cj, e.dx, e.dz), spec.width, spec.length, hasRoundabout(ci, cj));
  }

  /**
   * Nächste Richtung der Umleitung an Kreuzung (ci, cj), oder null (keine Sperre, Umleitung zu Ende oder ungültig geworden).
   * Ist geradeaus gesperrt, wird eine neue Umleitung geplant; ohne Sperre endet sie sofort.
   */
  private detourStep(ci: number, cj: number): Dir | null {
    const shut = roadClosure.at;
    if (!shut) { this.detour = null; return null; }
    if (this.detour?.length) {
      const n = this.detour.shift()!;
      if (exitsAt(ci, cj, this.d).some((e) => e.dx === n.dx && e.dz === n.dz) && !leadsShut(ci, cj, n, shut)) return n;
      this.detour = null; // Sperre hat sich geändert: neu entscheiden
    }
    const path = planDetour(ci, cj, this.d, shut);
    if (!path) { this.detour = null; return null; }
    this.detour = path.slice(1);
    return path[0];
  }

  /** Passierte Punkte der Fahrlinie abhaken; hinter der Kreuzung die nächste planen. */
  private advance() {
    const v = this.vehicle;
    for (let guard = 0; guard < 24; guard++) {
      const t = this.queue[0], ux = t.x - this.prev.x, uz = t.z - this.prev.z, len = Math.hypot(ux, uz);
      const past = len < 0.05 || ((v.x - this.prev.x) * ux + (v.z - this.prev.z) * uz) / len >= len;
      if (!past) return;
      this.prev = this.queue.shift()!;
      if (this.queue.length) continue;
      this.nextC = { x: this.nextC.x + this.d2.dx * CELL, z: this.nextC.z + this.d2.dz * CELL };
      this.d = this.d2;
      this.committed = false; this.rowT = 0; this.tramT = 0;
      this.plan();
    }
  }

  /**
   * @param time Spielzeit für die Ampeln; ohne Angabe werden Ampeln ignoriert (Tests).
   */
  step(dt: number, world: ChunkManager | null, others: Vehicle[], peds: Pt[], time?: number) {
    const v = this.vehicle, { spec } = v, fs = v.forwardSpeed;
    if (v.ghostT > 0) v.ghostT -= dt;
    if (this.turn) { this.turnAround(dt, world, others, peds); return; }
    this.advance();
    const front = spec.length / 2, long = spec.length > LONG, { d, d2 } = this;
    const [ci, cj] = cellIndex(this.nextC), lane = laneInto(ci, cj, d.dx, d.dz), main = lane === LANE_MAIN, half = main ? 7 : 4.5;
    const seg = segmentFrom(ci - d.dx, cj - d.dz, d.dx, d.dz).type;
    const dC = (this.nextC.x - v.x) * d.dx + (this.nextC.z - v.z) * d.dz; // Reststrecke bis zur Kreuzungsmitte
    const p = this.path;
    p.build(v.x, v.z, this.prev, this.queue, d2, Math.ceil((front + 9 + Math.max(0, fs) * 1.9) / STEP) + 1);

    // Zurücksetzen nach Festfahren: gerade zur Spur drehen, aber nie in einen Hintermann
    if (this.backT > 0) {
      const free = this.roomAt(-front - 1.2, world, others, peds);
      this.backT = free ? this.backT - dt : 0;
      v.update(dt, { throttle: free ? -0.45 : 0, steer: free ? -clamp(steerTo(v, fs, p.x[5], p.z[5]), -1, 1) : 0, handbrake: !free }, world);
      return;
    }

    let hold = false, desired = Infinity; // hold: Anhalten mit gutem Grund (Ampel, Bahnübergang, Einsatzfahrzeug, Haltestelle), zählt nicht als festgefahren
    this.why = '';
    const limit: Limit = (speed, why = '', halt = false) => { if (speed < desired) { desired = speed; if (why) this.why = why; } if (halt) hold = true; };
    // Wunschtempo: Reiseflug, in schmalen Nebenstraßen und bei Nässe langsamer
    limit((main ? this.cruise : Math.min(this.cruise, 8.6 + (this.baseCruise - 11) * 0.35)) * (0.72 + 0.28 * roadConditions.grip));
    // Kurven: Tempo nach Krümmung der Fahrlinie voraus (Querbeschleunigung, lange Wagen vorsichtiger)
    const aLat = (long ? 1.7 : 3) * roadConditions.grip;
    for (let k = 0; k + 4 < p.n; k++) {
      const bend = Math.abs(p.tx[k] * p.tz[k + 4] - p.tz[k] * p.tx[k + 4]);
      if (bend > 0.12) limit(brakeTo(k * STEP, Math.sqrt((aLat * STEP * 4) / bend)));
    }

    // Seitenversatz: rechts ran für Blaulicht, Haltestelle, sonst Spurmitte; Vorbeifahren an Hindernissen bestimmt `avoid`
    const turning = d2.dx !== d.dx || d2.dz !== d.dz, inBox = dC < STOP_FRONT + front - 1;
    const median = main && mainStyle(d.dx !== 0 ? 'x' : 'z', d.dx !== 0 ? cj : ci) <= 1 && dC > 14 && dC < CELL - 14;
    const lim = shiftLimits(half, lane, spec.width, median);
    if (seg === 'oneway') lim.soft = -Infinity;
    if (inBox) { lim.max = Math.min(lim.max, 0.9); lim.min = Math.max(lim.min, -1.4); }
    const side = this.yieldT > 0 && !inBox ? clamp(lim.max, 0, 1.9) : this.dwell > 0 || (this.stopAhead !== null && this.stopAhead < 24) ? clamp(lim.max, 0, 0.9) : 0;
    this.avoid(dt, world, others, peds, lim, side, lane, half, fs);
    this.shift = shiftAt(this.shift, this.goal, Math.max(0, fs) * dt);
    if (this.around) limit(Math.abs(this.goal) < 1 ? 8 : PASS_SPEED);
    if (this.obst) { // kein Vorbeikommen: mit Abstand zum Rangieren davor anhalten
      const gap = (this.obst.x - v.x) * Math.sin(v.heading) + (this.obst.z - v.z) * Math.cos(v.heading) - front;
      limit(brakeTo(gap - (this.blocker ? 5 : 3.2)), this.blocker ? 'pass' : 'static');
      if (this.waitsForBus()) hold = true; // Haltestelle: der Bus fährt gleich weiter, also weder wenden noch zurücksetzen
      else if (fs < 0.5 && gap < 9) this.blockT += dt;
    } else this.blockT = Math.max(0, this.blockT - dt * 2);

    { // Blinker: vor dem Abbiegen und im Bogen, beim Aus- und Einscheren, Bus rechts vor und an der Haltestelle, links beim Anfahren
      this.blinkT += dt;
      let blink: -1 | 0 | 1 = 0;
      if (turning && !this.detour && Math.abs(dC) < 45) {
        const l = left(d);
        blink = d2.dx === l.dx && d2.dz === l.dz ? -1 : d2.dx === -l.dx && d2.dz === -l.dz ? 1 : 0;
      }
      if (Math.abs(this.goal - this.shift) > 0.6) blink = this.goal < this.shift ? -1 : 1;
      if (this.dwell > 0 || (this.stopAhead !== null && this.stopAhead < 45)) blink = 1;
      else if (this.pullOutT > 0) { this.pullOutT -= dt; if (blink === 0) blink = -1; }
      v.setIndicator(blink, this.blinkT);
    }
    if (spec.kind === 'bus') v.setBusDoors(this.dwell > 0 && Math.abs(fs) < 0.5, dt);

    const tram = this.giveTram(dt, dC, front, fs, turning, limit), free = this.committed;
    this.junction(dt, others, ci, cj, dC, fs, time, limit);
    if (tram && !free && dC - STOP_FRONT - front > -0.5) this.committed = false; // wartet noch an der Haltelinie auf die Bahn

    // Geschlossener Bahnübergang voraus: vor der Haltelinie anhalten
    const rs = railStopDistance(v.x, v.z, d.dx, d.dz, front);
    if (rs !== null) limit(Math.sqrt(Math.max(0, 8 * (rs - 0.5))), 'rail', true);

    if (this.yieldT > 0) { // Blaulicht: rechts ran und stehen bleiben, aber nie mitten in der Kreuzung
      this.yieldT -= dt;
      const leaving = CELL - dC < STOP_FRONT + front + 2; // Heck noch in der letzten Kreuzung: erst ganz herausfahren
      if (!inBox && !leaving) limit(Math.abs(this.goal - this.shift) > 0.2 && fs > 0.5 ? 3 : 0, 'yield', true);
    }

    // Haltestelle (nur Busse): sanft vor dem Haltepunkt bremsen und kurz warten
    if (this.dwell > 0) {
      limit(0, 'dwell', true);
      if (Math.abs(fs) < 0.4) { this.dwell -= dt; if (this.dwell <= 0) this.pullOutT = 3; }
    } else if (this.stopAhead !== null) {
      limit(Math.sqrt(Math.max(0, 5 * (this.stopAhead - 0.3))));
      if (this.stopAhead < 1.2 && Math.abs(fs) < 1) { this.dwell = this.dwellTime; this.served = true; }
    }

    if (this.ignoreT > 0) this.ignoreT -= dt;
    this.follow(dt, others, peds, front, fs, limit);

    // Festgefahren? Steht ohne Grund: vor einem Auto nach 5 s kurz drängeln; drückt gegen etwas Festes: nach 2,5 s zurücksetzen;
    // vor einer Sperre ohne Durchkommen wenden, sonst warten. Nach langer Zeit aufgeben.
    if (Math.abs(fs) < 0.3 && this.dwell <= 0 && !hold) this.stuckT += dt; else this.stuckT = 0;
    const wall = desired > 1;
    if (this.blockT > TURN_AFTER && this.canTurn(world, others, seg, median, dC)) { this.turn = { dir: 1, leg: 0, t: 0 }; this.blockT = 0; this.stuckT = 0; }
    else if (this.stuckT > (wall ? 2.5 : this.blocker ? 12 : 5) && this.ignoreT <= 0) {
      this.stuckT = 0; this.stuckCount++;
      if (wall || this.obst) { this.backT = 1.2; this.around = null; this.obst = null; this.goal = 0; this.scanT = 0; if (this.stuckCount >= 2) v.ghostT = 4; } else this.ignoreT = 2.5; // wiederholt festgefahren: danach kurz durch kleine Hindernisse
    }
    if (fs > 3) { this.okT += dt; if (this.okT > 20) { this.stuckCount = 0; this.okT = 0; } } else this.okT = 0;
    if (this.stuckCount >= 5) this.stuck = true;

    this.desiredNow = desired; this.holdNow = hold;
    // Lenken: auf den Punkt der Fahrlinie (samt Versatz) in Vorausschau-Entfernung
    const k = Math.min(p.n - 1, Math.round(lookahead(fs, spec.length) / STEP)), sh = shiftAt(this.shift, this.goal, k * STEP);
    const steer = steerTo(v, fs, p.x[k] - p.tz[k] * sh, p.z[k] + p.tx[k] * sh);
    // Gas und Bremse: sanft, voll nur in der Not
    const err = desired - fs;
    let throttle = err >= 0 ? Math.min(1, Math.min(err * 1.4, long ? 1.7 : 3) / spec.accel) : -Math.min(1, Math.min(-err * 4, desired < 0.5 || -err > 2.5 ? 12 : 5.5) / spec.brake);
    if (throttle < 0 && fs < 0.5) throttle = 0;
    v.update(dt, { throttle, steer, handbrake: desired < 0.1 && fs < 1 }, world);
  }

  /** Ist die Stelle `s` m vor der Wagenmitte (negativ: dahinter) frei von festen Hindernissen, Wagen und Fußgängern? */
  private roomAt(s: number, world: ChunkManager | null, others: readonly Vehicle[], peds: readonly Pt[]): boolean {
    const v = this.vehicle, x = v.x + Math.sin(v.heading) * s, z = v.z + Math.cos(v.heading) * s, r = v.spec.width / 2;
    if (hazardAt(x, z, r + 0.2) || world?.pushOutCircle(x, z, r + 0.1, level(v))) return false;
    for (const o of others) if (o !== v && Math.abs(level(o) - level(v)) < 2.5 && this.touches(o, x, z, r + 0.2)) return false;
    return !peds.some((q) => Math.hypot(q.x - x, q.z - z) < r + 0.8);
  }

  /** Berührt der Kreis (x, z, r) den Wagen `o` (Rechteck)? */
  private touches(o: Vehicle, x: number, z: number, r: number): boolean {
    const dx = x - o.x, dz = z - o.z, reach = o.spec.length / 2 + r;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) return false;
    const s = Math.sin(o.heading), c = Math.cos(o.heading);
    const a = Math.max(0, Math.abs(dx * s + dz * c) - o.spec.length / 2), b = Math.max(0, Math.abs(dx * c - dz * s) - o.spec.width / 2);
    return a * a + b * b < r * r;
  }

  /** Wartet dieser Wagen hinter einem Bus, der gerade an der Haltestelle steht (und die Gegenspur ist belegt)? */
  private waitsForBus(): boolean {
    const ai = this.blocker && drivers.get(this.blocker);
    return !!ai && this.blocker!.aiControlled && ai.dwell > 0;
  }

  /** Steht `o` so da, dass man an ihm vorbeifährt (Wrack, Panne, geparkt, Bus an der Haltestelle), statt sich dahinter einzureihen? */
  private passable(o: Vehicle): boolean {
    if (o.speed > 0.5) return false;
    if (o.wrecked || o.anchored) return true;
    const ai = drivers.get(o);
    if (ai && o.aiControlled && ai.dwell > 0 && this.vehicle.spec.length > LONG) return false; // lange Wagen streifen beim Ausscheren das Heck: sie warten hinter dem Bus
    return !(ai && o.aiControlled && LEGIT.has(ai.why)) && (o !== this.leader || this.leadStill > 1.2);
  }

  /** Hindernisse auf der Fahrlinie suchen und den Versatz wählen, mit dem der Wagen daran vorbeikommt. */
  private avoid(dt: number, world: ChunkManager | null, others: readonly Vehicle[], peds: readonly Pt[], lim: { min: number; max: number; soft: number }, side: number, lane: number, half: number, fs: number) {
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
      for (const o of near) if (this.touches(o, x, z, r + 0.35)) { hit = o; return true; }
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
      if (sh < lim.soft && this.shift > lim.soft && !oncomingFree(v, this.d, lane, half, dist, time, coming)) return false; // Gegenspur belegt: warten
      for (let k = k0; k <= end; k++) if (blocked(k, shiftAt(this.shift, sh, k * STEP))) return false;
      return true;
    };
    const keep = this.around && this.goal >= lim.min - 0.3 && clear(this.goal);
    const sh = keep ? this.goal : side > 0 && clear(0) ? 0 : pickShift(clear, lim);
    if (sh !== null) { this.goal = sh; this.around = { x: p.x[last], z: p.z[last] }; this.obst = null; return; }
    this.around = null;
    this.obst = { x: p.x[first] + p.tx[first] * r, z: p.z[first] + p.tz[first] * r };
  }

  /** Ampel, Vorfahrt und freie Ausfahrt vor der nächsten Kreuzung. */
  private junction(dt: number, others: readonly Vehicle[], ci: number, cj: number, dC: number, fs: number, time: number | undefined, limit: Limit) {
    const v = this.vehicle, { d, d2 } = this, toLine = dC - STOP_FRONT - v.spec.length / 2;
    if (this.committed) return;
    if (toLine < -1.5) { this.committed = true; return; }
    if (toLine > 34 || overpassAxis(ci, cj)) return;
    const signal = nodeKind(ci, cj) === 'signal', round = !signal && hasRoundabout(ci, cj);
    const canStop = Math.abs(fs) < 1.5 || toLine > (Math.max(0, fs) ** 2) / (2 * 8) - 0.5;
    const halt = (why: Why) => { limit(brakeTo(toLine), why, true); };
    if (signal && time !== undefined) {
      if (grid.out) limit(CAUTION_SPEED); // Ampel ausgefallen: langsam, rechts vor links
      else if (signalState(time, d.dz !== 0 ? 'z' : 'x') !== 'green') { if (canStop) halt('signal'); else this.committed = true; return; }
    }
    const minor = yieldsTo(ci, cj, d.dx, d.dz), turning = d2.dx !== d.dx || d2.dz !== d.dz, mainRoad = laneInto(ci, cj, d.dx, d.dz) === LANE_MAIN;
    if (!signal && (minor || round || !mainRoad) && toLine < 14) limit(brakeTo(toLine + 1, minor || round ? 4.5 : 7)); // heranrollen: Hauptstraße queren oder rechts vor links
    if (toLine > 14 || !canStop) return;
    const mine = (dC + 8) / Math.max(fs, 4) + (fs < 2 ? 1 : 0); // Zeit, bis die Kreuzung hinter mir liegt
    let wait: Why = '';
    for (const o of others) {
      if (o === v || o.downed || o.wrecked || Math.abs(level(o) - level(v)) > 2.5) continue;
      const rx = this.nextC.x - o.x, rz = this.nextC.z - o.z;
      if (Math.abs(rx) > 48 || Math.abs(rz) > 48) continue;
      if (o.speed < 0.8) { // steht jemand in meiner Ausfahrt, bleibt die Kreuzung frei
        const ae = -(rx * d2.dx + rz * d2.dz), lat = rx * d2.dz - rz * d2.dx;
        if (ae > 3 && ae - o.spec.length / 2 < 8 + v.spec.length && Math.abs(lat - laneOutOf(ci, cj, d2.dx, d2.dz)) < 1.7 && !this.passable(o)) wait = 'box';
      }
      const ai = drivers.get(o), known = ai && o.aiControlled && !ai.turn;
      if (known && (ai.nextC.x !== this.nextC.x || ai.nextC.z !== this.nextC.z)) continue;
      if (!known && o.speed < 1.5) continue;
      const od = known ? ai.d : Math.abs(o.vx) > Math.abs(o.vz) ? { dx: Math.sign(o.vx), dz: 0 } : { dx: 0, dz: Math.sign(o.vz) }, od2 = known ? ai.d2 : od;
      const along = rx * od.dx + rz * od.dz;
      if (along < -6 || Math.abs(rx * od.dz - rz * od.dx) > 8 || (od.dx === d.dx && od.dz === d.dz)) continue;
      if (along < STOP_FRONT + o.spec.length / 2 - 1) { if (pathsCross(d, d2, od, od2) || round) wait ||= 'row'; continue; } // schon in der Kreuzung: erst durchlassen
      const rule = signal && grid.out ? 'equal' : yieldTo(ci, cj, d, d2, od, od2);
      if (!rule || (signal && !grid.out && !turning)) continue;
      if (known && ai.holdNow && ai.why !== 'row') continue; // er wartet selbst (Stau, Schranke, Blaulicht)
      const eta = Math.max(0, along - STOP_FRONT) / Math.max(o.speed, 3.5);
      if (eta > mine + 0.8) continue;
      if (rule === 'equal' && this.rowT > 3.5 + (this.id % 4) * 1.2 && o.speed < 1) continue; // alle warten aufeinander: einer fährt
      wait ||= 'row';
    }
    if (wait && (this.rowT += dt) < 25) halt(wait); else if (toLine < 0.5) this.committed = true;
  }

  /** Straßenbahn hat Vorfahrt: vor dem Gleis anhalten, solange eine Bahn kommt (an der Kreuzung schon an der Haltelinie). */
  private giveTram(dt: number, dC: number, front: number, fs: number, turning: boolean, limit: Limit): boolean {
    if (!tramState.list.length || level(this.vehicle) > 2) return false;
    const p = this.path, r = this.vehicle.spec.width / 2, reach = TRAM_HALF_W + r + 0.25;
    const at = (k: number) => { const sh = shiftAt(this.shift, this.goal, k * STEP); return tramArc(p.x[k] - p.tz[k] * sh, p.z[k] + p.tx[k] * sh); };
    const k0 = Math.ceil(front / STEP);
    if (k0 >= p.n || at(k0).d < reach) return false; // Bug schon auf dem Gleis: räumen
    for (let k = k0 + 1; k < p.n; k++) {
      const q = at(k);
      if (q.d >= reach) continue;
      const gap = k * STEP - front - 1.2, toLine = dC - STOP_FRONT - front;
      if (fs * fs > 2 * 8 * Math.max(0, gap + 0.9)) return false; // zu nah zum Anhalten
      const time = (k * STEP + front + 4) / Math.max(fs, 4.5) + 1.5; // bis das Heck vom Gleis ist
      // Abbieger aus der Richtung der Gleise: eine Bahn, die neben ihm an der Haltelinie steht, bekommt mit ihm Grün
      const beside = turning && !this.committed && toLine > -0.5 && this.tramT < TRAM_PATIENCE && tramComing(q.s, 0, TRAM_WAITING);
      if (!beside && !tramComing(q.s, time)) return false;
      if (beside && fs < 0.5) this.tramT += dt;
      limit(brakeTo(!this.committed && toLine > -0.5 ? Math.min(gap, toLine) : gap), 'row', true);
      return true;
    }
    return false;
  }

  /** Abstand zum Vordermann und zu Fußgängern auf der Fahrlinie; Tempo wird dem Vordermann angeglichen. */
  private follow(dt: number, others: readonly Vehicle[], peds: readonly Pt[], front: number, fs: number, limit: Limit) {
    const v = this.vehicle, p = this.path, r = v.spec.width / 2, y = level(v), reach = p.n * STEP + 8;
    const k0 = Math.max(0, Math.round((front - r * 0.5) / STEP));
    let lead: Vehicle | null = null, gapL = Infinity, vl = 0;
    if (this.ignoreT <= 0) for (const o of others) {
      if (o === v || o.downed || Math.abs(o.x - v.x) > reach || Math.abs(o.z - v.z) > reach || Math.abs(level(o) - y) > 2.5) continue; // liegende Zweiräder überfährt man
      for (let k = k0; k < p.n; k++) {
        const sh = shiftAt(this.shift, this.goal, k * STEP);
        if (!this.touches(o, p.x[k] - p.tz[k] * sh, p.z[k] + p.tx[k] * sh, r + 0.2)) continue;
        const gap = k * STEP - front + r;
        if (gap < gapL) { gapL = gap; lead = o; vl = Math.max(0, o.vx * p.tx[k] + o.vz * p.tz[k]); }
        break;
      }
    }
    if (lead !== this.leader) { this.leader = lead; this.leadStill = 0; }
    if (lead) {
      this.leadStill = lead.speed < 0.5 && gapL < 14 ? this.leadStill + dt : 0;
      const ai = drivers.get(lead), queued = !!ai && lead.aiControlled && (LEGIT.has(ai.why) || ai.dwell > 0), spare = this.passable(lead) ? 5 : 1.8;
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

  /** Warten Wagen im Kreis aufeinander, und bin ich der mit der kleinsten Nummer? Dann muss ich den Knoten lösen. */
  private inCircle(): boolean {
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

  /** Kann der Wagen hier wenden (Gegenrichtung erlaubt, kein Mittelstreifen, Platz zur Kreuzung, kein Gegenverkehr)? */
  private canTurn(world: ChunkManager | null, others: readonly Vehicle[], seg: string, median: boolean, dC: number): boolean {
    const v = this.vehicle, { d } = this, back = { x: this.nextC.x - d.dx * CELL, z: this.nextC.z - d.dz * CELL }, rev = { dx: -d.dx + 0, dz: -d.dz + 0 };
    if (v.spec.length > LONG || seg === 'oneway' || median || dC < 15 || dC > CELL - 15 || this.loop || !canApproach(back, rev)) return false;
    const o = laneTo(this.nextC, d);
    return this.roomAt(v.spec.length / 2 + 1.5, world, others, []) && oncomingFree(v, d, Math.hypot(o.x, o.z), 7, 12, 6, others);
  }

  /** Wenden in mehreren Zügen: vorwärts links einschlagen, rückwärts rechts, bis die Gegenrichtung erreicht ist. */
  private turnAround(dt: number, world: ChunkManager | null, others: readonly Vehicle[], peds: readonly Pt[]) {
    const v = this.vehicle, { d } = this, t = this.turn!, fs = v.forwardSpeed, L = v.spec.length / 2;
    t.leg += dt; t.t += dt;
    this.why = 'turn'; this.holdNow = true; this.desiredNow = 2.5;
    const want = Math.atan2(-d.dx, -d.dz), delta = Math.atan2(Math.sin(want - v.heading), Math.cos(want - v.heading));
    if (Math.abs(delta) < 0.4 || t.t > 25) {
      this.turn = null;
      if (Math.abs(delta) < 1.2) {
        this.nextC = { x: this.nextC.x - d.dx * CELL, z: this.nextC.z - d.dz * CELL };
        this.d = { dx: -d.dx + 0, dz: -d.dz + 0 };
        this.committed = false; this.detour = null; this.plan();
      } else this.stuckCount += 2;
      this.enter();
      return;
    }
    // Die Straße endet am Bordstein: Bug bzw. Heck bleibt auf der Fahrbahn
    const reach = (L + 0.8) * t.dir, across = (s: number) => Math.abs((v.x + Math.sin(v.heading) * s - this.nextC.x) * d.dz - (v.z + Math.cos(v.heading) * s - this.nextC.z) * d.dx);
    const [ci, cj] = cellIndex(this.nextC), edge = laneInto(ci, cj, d.dx, d.dz) === LANE_MAIN ? 7 : 6, out = across(reach) > edge && across(reach) > across(0);
    if ((t.leg > LEG_MIN && (out || !this.roomAt(reach, world, others, peds))) || t.leg > LEG_MAX) { t.dir = -t.dir as 1 | -1; t.leg = 0; }
    const go = t.dir > 0 ? fs < 2.4 : fs > -1.8;
    v.setIndicator(-1, this.blinkT += dt);
    v.update(dt, { throttle: go ? t.dir * 0.3 : 0, steer: steerLock(v.spec.length) * t.dir, handbrake: false }, world);
  }
}
