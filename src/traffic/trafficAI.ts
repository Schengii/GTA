import { railStopDistance } from '../world/rail';
import { BLOCK, CELL, ROAD } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import type { Vehicle } from '../vehicles/vehicle';
import type { Collider } from '../world/city';
import { CAUTION_SPEED, grid, signalState } from './signals';
import { passOffset, passTarget, passedPoint, scanAhead } from './obstacleAvoid';
import { canEnter, canLeave, exitsFor, segmentFrom, nodeKind, yieldsTo } from '../world/network';

export interface Pt { x: number; z: number }
export interface Dir { dx: number; dz: number }

export const LANE = 3.5;
/** Feste Hindernisse: Suchtakt (s) und Tempo beim Vorbeifahren (m/s). */
const SCAN_EVERY = 0.25, PASS_SPEED = 6;
/** Länge (m), ab der Fahrzeuge weiche Hindernisse ignorieren (wie `SOFT_ALWAYS_LENGTH` in vehicle.ts); Sammelbecken für die Vorausschau. */
const SOFT_ALWAYS_LENGTH = 6.5, SOFT_SCRATCH = new Set<Collider>();
const STOP_AT = 11; // Abstand der Fahrzeugmitte zur Kreuzungsmitte an der Haltelinie
const TURN_RADIUS = 24; // Bogen langer Wagen (m)
const APPROACH = 8; // Abstand der Wegpunkte zur Kreuzungsmitte (Straße ist 14 breit)
export const ROAD_CENTER = BLOCK + ROAD / 2;

export const DIRS: Dir[] = [{ dx: 1, dz: 0 }, { dx: -1, dz: 0 }, { dx: 0, dz: 1 }, { dx: 0, dz: -1 }];

export const intersectionCenter = (i: number, j: number): Pt => ({ x: i * CELL + ROAD_CENTER, z: j * CELL + ROAD_CENTER });

/** Rechtsverkehr: Spurversatz nach rechts von der Fahrtrichtung. */
export const laneOffset = (d: Dir): Pt => ({ x: -d.dz * LANE + 0, z: d.dx * LANE + 0 });

export const left = (d: Dir): Dir => ({ dx: d.dz, dz: -d.dx });
export const right = (d: Dir): Dir => ({ dx: -d.dz, dz: d.dx });

/** Einfahrt- und Ausfahrtpunkt für eine Kreuzung bei Fahrtrichtung d → d2. */
export function planWaypoints(c: Pt, d: Dir, d2: Dir): [Pt, Pt] {
  const o1 = laneOffset(d), o2 = laneOffset(d2);
  return [
    { x: c.x - d.dx * APPROACH + o1.x, z: c.z - d.dz * APPROACH + o1.z },
    { x: c.x + d2.dx * APPROACH + o2.x, z: c.z + d2.dz * APPROACH + o2.z },
  ];
}

export function chooseTurn(d: Dir, r = Math.random()): Dir {
  if (r < 0.6) return d;
  return r < 0.8 ? left(d) : right(d);
}

/** Kreuzungsindex der Kreuzungsmitte c. */
export const cellIndex = (c: Pt): [number, number] => [Math.round((c.x - ROAD_CENTER) / CELL), Math.round((c.z - ROAD_CENTER) / CELL)];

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
  if (!exitClosed(i, j, d, at)) return null;
  const open = (a: number, b: number, e: Dir) => canLeave(a, b, e.dx, e.dz) && segmentFrom(a, b, e.dx, e.dz).type !== 'deadend' && !exitClosed(a, b, e, at);
  let target: [number, number] | null = null;
  for (let k = 1; k <= 4 && !target; k++) {
    const ti = i + d.dx * k, tj = j + d.dz * k, c = intersectionCenter(ti, tj);
    if (!at(c.x, c.z) && open(ti, tj, d)) target = [ti, tj];
  }
  if (!target) return null;
  // Breitensuche über (Kreuzung, Ankunftsrichtung), ohne Wenden
  type Node = { i: number; j: number; d: Dir; path: Dir[] };
  const seen = new Set<string>(), queue: Node[] = [{ i, j, d, path: [] }];
  while (queue.length) {
    const n = queue.shift()!;
    if (n.path.length && n.i === target[0] && n.j === target[1] && !(n.d.dx === -d.dx && n.d.dz === -d.dz)) return [...n.path, d];
    if (n.path.length >= DETOUR_MAX) continue;
    for (const [dx, dz] of exitsFor(n.i, n.j, n.d.dx, n.d.dz)) {
      const e = { dx, dz };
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
  let exits = exitsFor(i, j, d.dx, d.dz).map(([dx, dz]) => ({ dx, dz }));
  // In Sackgassen fährt der Verkehr nicht hinein (am Ende steht eine Absperrung)
  const open = exits.filter((e) => segmentFrom(i, j, e.dx, e.dz).type !== 'deadend');
  if (open.length) exits = open;
  const shut = roadClosure.at; // Vollsperrung: umfahren, solange es einen anderen Weg gibt
  if (shut) { const free = exits.filter((e) => !exitClosed(i, j, e, shut)); if (free.length) exits = free; }
  const straight = exits.find((e) => e.dx === d.dx && e.dz === d.dz);
  const others = exits.filter((e) => e !== straight);
  if (straight && (others.length === 0 || r < 0.6)) return straight;
  const pool = others.length ? others : exits;
  const k = straight ? (r - 0.6) / 0.4 : r;
  return pool[Math.min(pool.length - 1, Math.floor(k * pool.length))];
}

/** Darf ein Fahrzeug an der Kreuzung c in Richtung d anfahren (Abschnitt davor ist befahrbar)? */
export const canApproach = (c: Pt, d: Dir) => { const [i, j] = cellIndex(c); return canEnter(i, j, d.dx, d.dz); };

const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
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
  const exits = exitsFor(i, j, d.dx, d.dz).map(([dx, dz]) => ({ dx, dz }));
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

/** Bis zu diesem Abstand (m) gilt ein Wegpunkt hinter dem Wagen als verfehlt und wird übersprungen. */
const MISSED_REACH = 12;

export class TrafficAI {
  private queue: Pt[] = [];
  private nextC: Pt;
  private d: Dir;
  private d2: Dir = { dx: 0, dz: 0 };
  private stuckT = 0;
  private ignoreT = 0;
  /** Festes Hindernis voraus (alle `SCAN_EVERY` s neu gesucht) und laufendes Vorbeifahren daran. */
  private obst: Pt | null = null;
  private scanT = Math.random() * 0.25;
  private pass: { ox: number; oz: number; off: number; h: number } | null = null;
  /** Zurücksetzen nach Festfahren an einem festen Hindernis (Sekunden). */
  private backT = 0;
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
  desiredNow = 0; holdNow = false; why = '';
  /** Bus: Abstand zur nächsten Haltestelle voraus (vom Manager gesetzt), sonst null. */
  stopAhead: number | null = null;
  /** Verbleibende Haltezeit an einer Haltestelle in Sekunden. */
  dwell = 0;
  /** Linienbus: Linie (`BusLine.key`) und Nummer des Busses auf der Linie (Fahrplan, `traffic/busService.ts`). */
  run?: { key: string; b: number };
  /** Einsatzfahrzeug mit Blaulicht in der Nähe: Auto hält an und lässt es vorbei (Sekunden). */
  yieldT = 0;
  /** Laufzeit für den Blinkertakt und Restzeit des Anfahr-Blinkers (Bus fährt vom Haltestellen-Rand los). */
  private blinkT = Math.random() * 10;
  private pullOutT = 0;
  /** Die aktuelle Haltestelle wurde bereits bedient (kein zweiter Halt). */
  served = false;
  /** Laufende Umleitung um eine Vollsperrung: Richtungen an den nächsten Kreuzungen (gilt, bis die Sperre aufgehoben ist). */
  detour: Dir[] | null = null;

  constructor(readonly vehicle: Vehicle, nextIntersection: Pt, d: Dir, cruise = 11 + Math.random() * 4, readonly loop?: BusLoop) {
    this.nextC = nextIntersection;
    this.d = d;
    this.cruise = cruise;
    this.baseCruise = cruise;
    vehicle.aiControlled = true;
    this.plan();
  }

  /** Aktuelle Fahrtrichtung. */
  get dir(): Dir { return this.d; }

  private plan() {
    const [ci, cj] = cellIndex(this.nextC);
    this.d2 = this.detourStep(ci, cj) ?? (this.loop ? chooseBusTurn(ci, cj, this.d, this.loop) : chooseTurnNet(ci, cj, this.d));
    this.queue = planWaypoints(this.nextC, this.d, this.d2);
    // Lange Wagen (Busse, Lkw) schwingen mit den kurzen Wegpunkten weit in die Gegenspur aus: sie bekommen einen Kreisbogen
    // (Anfang, Mitte, Ende) um die Ecke K der beiden Spurlinien und einen Spurpunkt dahinter, der sie in die Spur zurückholt
    if (this.vehicle.spec.length > 6 && (this.d2.dx !== this.d.dx || this.d2.dz !== this.d.dz)) {
      const o1 = laneOffset(this.d), o2 = laneOffset(this.d2), c = this.nextC, d = this.d, e = this.d2, R = TURN_RADIUS;
      const K = d.dx !== 0 ? { x: c.x + o2.x, z: c.z + o1.z } : { x: c.x + o1.x, z: c.z + o2.z };
      const O = { x: K.x + (e.dx - d.dx) * R, z: K.z + (e.dz - d.dz) * R }; // Mittelpunkt des Kreisbogens von der Einfahrt- zur Ausfahrtspur
      this.queue = [0, Math.PI / 6, Math.PI / 3, Math.PI / 2].map((a) => ({ x: O.x - e.dx * R * Math.cos(a) + d.dx * R * Math.sin(a), z: O.z - e.dz * R * Math.cos(a) + d.dz * R * Math.sin(a) }));
      const B = this.queue[3];
      this.queue.push({ x: B.x + e.dx * 10, z: B.z + e.dz * 10 });
    }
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
      if (exitsFor(ci, cj, this.d.dx, this.d.dz).some(([dx, dz]) => dx === n.dx && dz === n.dz) && !exitClosed(ci, cj, n, shut)) return n;
      this.detour = null; // Sperre hat sich geändert: neu entscheiden
    }
    const path = planDetour(ci, cj, this.d, shut);
    if (!path) { this.detour = null; return null; }
    this.detour = path.slice(1);
    return path[0];
  }

  /**
   * @param time Spielzeit für die Ampeln; ohne Angabe werden Ampeln ignoriert (Tests).
   */
  step(dt: number, world: ChunkManager | null, others: Vehicle[], peds: Pt[], time?: number) {
    const v = this.vehicle;
    const fs = v.forwardSpeed;

    // Wegpunkte abarbeiten
    const reach = 4 + Math.abs(fs) * 0.25;
    while (this.queue.length) {
      const t = this.queue[0];
      const gap = Math.hypot(t.x - v.x, t.z - v.z);
      // Verfehlt (lange Wagen nach dem Ausweichen): liegt der Punkt nah und schon hinter dem Wagen, weiter zum nächsten statt im Kreis zu fahren
      const missed = fs > 1 && gap < MISSED_REACH && (t.x - v.x) * Math.sin(v.heading) + (t.z - v.z) * Math.cos(v.heading) < 0;
      if (gap > reach && !missed) break;
      this.queue.shift();
      if (this.queue.length === 0) {
        this.nextC = { x: this.nextC.x + this.d2.dx * CELL, z: this.nextC.z + this.d2.dz * CELL };
        this.d = this.d2;
        this.committed = false;
        this.plan();
      }
    }
    const target = this.queue[0];
    const desiredHeading = Math.atan2(target.x - v.x, target.z - v.z);
    if (this.backT > 0) { // nach Festfahren: kurz zurücksetzen, dabei zur Spur drehen
      this.backT -= dt;
      v.update(dt, { throttle: -0.7, steer: -clamp(angleDelta(v.heading, desiredHeading) * 2, -1, 1), handbrake: false }, world);
      return;
    }
    let aim = desiredHeading;

    // Wunschtempo: Reiseflug, langsamer vor Abbiegungen
    let desired = this.cruise;
    // Feste Hindernisse (Masten, Poller, Straßenmöbel auf der Fahrbahn): vorbeifahren oder davor anhalten
    let staticGap = Infinity;
    if (world) {
      const front = v.spec.length / 2 + 0.3;
      const vy = v.group.position.y; // mit der eigenen Höhe: Brüstungen auf Überführungen sind keine Hindernisse für Wagen darunter
      const ignoreSoft = v.spec.length > SOFT_ALWAYS_LENGTH ? SOFT_SCRATCH : undefined; // lange Wagen fahren durch Kegel und Schildermasten (Vehicle.collideWorld), also kein Grund zu warten oder auszuweichen
      const blocked = (x: number, z: number) => { SOFT_SCRATCH.clear(); return !!world.pushOutCircle(x, z, v.spec.width / 2 + 0.15, vy, ignoreSoft); };
      if (this.pass && passedPoint(v.x, v.z, v.heading, this.pass.ox, this.pass.oz, v.spec.length / 2 + 1.5)) this.pass = null;
      if (this.obst && passedPoint(v.x, v.z, v.heading, this.obst.x, this.obst.z, 0)) this.obst = null;
      this.scanT -= dt;
      if (this.pass && this.scanT <= 0) { // beim Vorbeifahren weiter nach vorn schauen: Mittelstreifen-Masten und Bäume stehen oft hinter dem Hindernis
        this.scanT = SCAN_EVERY;
        const od = scanAhead(blocked, v.x, v.z, v.heading, front, front + 3 + Math.max(0, fs) * 0.9);
        if (od < Infinity) { this.pass = null; this.obst = { x: v.x + Math.sin(v.heading) * od, z: v.z + Math.cos(v.heading) * od }; }
      }
      if (!this.pass && this.scanT <= 0) {
        this.scanT = SCAN_EVERY;
        const look = Math.min(front + 4 + Math.max(0, fs) * 1.1, Math.hypot(target.x - v.x, target.z - v.z) + 3);
        const od = scanAhead(blocked, v.x, v.z, desiredHeading, front, look);
        this.obst = null;
        if (od < Infinity) {
          const ox = v.x + Math.sin(desiredHeading) * od, oz = v.z + Math.cos(desiredHeading) * od;
          const off = passOffset(blocked, v.x, v.z, desiredHeading, front, od, Math.max(5, v.spec.length + 1.5)); // der ganze Wagen muss vorbei, Busse und Lkw sind lang
          if (off !== null) this.pass = { ox, oz, off, h: desiredHeading };
          else this.obst = { x: ox, z: oz };
        }
      }
      if (this.pass) {
        const t = passTarget(this.pass.ox, this.pass.oz, this.pass.h, this.pass.off);
        aim = Math.atan2(t.x - v.x, t.z - v.z);
        desired = Math.min(desired, PASS_SPEED);
      } else if (this.obst) {
        staticGap = (this.obst.x - v.x) * Math.sin(v.heading) + (this.obst.z - v.z) * Math.cos(v.heading) - front;
        desired = Math.min(desired, Math.max(0, (staticGap - 0.6) * 1.1));
      }
    }
    const steer = clamp(angleDelta(v.heading, aim) * 2.2, -1, 1);
    let hold = false; this.why = ""; // Anhalten mit gutem Grund (Ampel, Bahnübergang, Einsatzfahrzeug, Haltestelle): zählt nicht als Festgefahren
    const turning = this.d2.dx !== this.d.dx || this.d2.dz !== this.d.dz;
    { // Blinker: vor dem Abbiegen und im Bogen, Bus rechts vor und an der Haltestelle, links beim Anfahren
      this.blinkT += dt;
      let side: -1 | 0 | 1 = 0;
      if (turning && !this.detour && Math.hypot(this.nextC.x - v.x, this.nextC.z - v.z) < 45) {
        const l = left(this.d);
        side = this.d2.dx === l.dx && this.d2.dz === l.dz ? -1 : this.d2.dx === -l.dx && this.d2.dz === -l.dz ? 1 : 0;
      }
      if (this.dwell > 0 || (this.stopAhead !== null && this.stopAhead < 45)) side = 1;
      else if (this.pullOutT > 0) { this.pullOutT -= dt; if (side === 0) side = -1; }
      v.setIndicator(side, this.blinkT);
    }
    if (v.spec.kind === 'bus') v.setBusDoors(this.dwell > 0 && Math.abs(fs) < 0.5, dt);
    if (turning && Math.hypot(this.nextC.x - v.x, this.nextC.z - v.z) < 32) desired = Math.min(desired, v.spec.length > 6 ? 4.2 : 6.5); // lange Wagen untersteuern bei Tempo und schneiden sonst die Ecke

    // Vorfahrt achten: an Einmündungen ohne Ampel vor der Kreuzung langsam werden
    if (!this.committed) {
      const [ci, cj] = cellIndex(this.nextC);
      if (yieldsTo(ci, cj, this.d.dx, this.d.dz)) {
        const dC = (this.nextC.x - v.x) * this.d.dx + (this.nextC.z - v.z) * this.d.dz;
        if (dC < 24 && dC > 8) desired = Math.min(desired, 5);
      }
    }

    // Ampel: vor der Haltelinie anhalten, wenn rot/gelb und Anhalten noch möglich ist
    if (time !== undefined && !this.committed && nodeKind(...cellIndex(this.nextC)) === 'signal') {
      const dC = (this.nextC.x - v.x) * this.d.dx + (this.nextC.z - v.z) * this.d.dz;
      if (dC < 8) {
        this.committed = true; // schon in der Kreuzung
      } else if (grid.out) {
        if (dC < 30) desired = Math.min(desired, CAUTION_SPEED); // Ampel ausgefallen: langsam durchfahren
      } else if (dC < 45) {
        const light = signalState(time, this.d.dz !== 0 ? 'z' : 'x');
        if (light !== 'green') {
          const stopDist = dC - STOP_AT;
          // Sanftes Bremsprofil (7 m/s²) beim Heranfahren; durchfahren nur, wenn selbst Notbremsen (10 m/s²) nicht mehr reicht
          const canStop = Math.abs(fs) < 1.5 || stopDist > (Math.max(0, fs) ** 2) / (2 * 10) - 0.5;
          if (canStop) { desired = Math.min(desired, Math.sqrt(Math.max(0, 14 * stopDist))); hold = true; this.why = 'signal'; }
          else this.committed = true;
        }
      }
    }

    // Geschlossener Bahnübergang voraus: vor der Haltelinie anhalten
    {
      const rs = railStopDistance(v.x, v.z, this.d.dx, this.d.dz, v.spec.length / 2);
      if (rs !== null) { desired = Math.min(desired, Math.sqrt(Math.max(0, 8 * (rs - 0.5)))); hold = true; this.why = 'rail'; }
    }

    if (this.yieldT > 0) { this.yieldT -= dt; desired = 0; hold = true; this.why = 'yield'; } // Vorfahrt für Einsatzfahrzeuge

    // Haltestelle (nur Busse): sanft vor dem Haltepunkt bremsen und kurz warten
    if (this.dwell > 0) {
      desired = 0; hold = true; this.why = 'dwell';
      if (Math.abs(fs) < 0.4) { this.dwell -= dt; if (this.dwell <= 0) this.pullOutT = 3; }
    } else if (this.stopAhead !== null) {
      desired = Math.min(desired, Math.sqrt(Math.max(0, 8 * (this.stopAhead - 0.3))));
      if (this.stopAhead < 1.2 && Math.abs(fs) < 1) { this.dwell = this.dwellTime; this.served = true; }
    }

    // Hindernisse voraus (Fahrzeuge, Fußgänger)
    if (v.ghostT > 0) v.ghostT -= dt;
    if (this.ignoreT > 0) {
      this.ignoreT -= dt;
    } else {
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      let nearest = Infinity;
      for (const o of others) {
        if (o.downed) continue; // liegende Zweiräder überfährt man
        if (o === v) continue;
        const dx = o.x - v.x, dz = o.z - v.z;
        const lz = dx * s + dz * c, lx = dx * -c + dz * s;
        const look = 6 + Math.max(0, fs) * 1.0;
        if (lz > 0.5 && lz < look + o.spec.length / 2 && Math.abs(lx) < (v.spec.width + o.spec.width) / 2 + 0.7) {
          nearest = Math.min(nearest, lz - o.spec.length / 2);
        }
      }
      for (const p of peds) {
        const dx = p.x - v.x, dz = p.z - v.z;
        const lz = dx * s + dz * c, lx = dx * -c + dz * s;
        if (lz > 0.5 && lz < 7 + Math.max(0, fs) * 0.8 && Math.abs(lx) < 2.4) nearest = Math.min(nearest, lz);
      }
      if (nearest < Infinity) desired = Math.min(desired, Math.max(0, (nearest - 3.5) * 1.1));
    }

    // Festgefahren? Nach kurzer Zeit Hindernisse ignorieren, nach langer Zeit aufgeben.
    // Steht ohne Grund: vor einem Auto nach 5 s kurz drängeln; drückt gegen etwas Festes oder steht vor einem Hindernis ohne Ausweg: nach 2,5 s zurücksetzen
    if (Math.abs(fs) < 0.3 && this.dwell <= 0 && !hold) this.stuckT += dt; else this.stuckT = 0;
    const wall = desired > 1 || staticGap < 2;
    if (this.stuckT > (wall ? 2.5 : 5) && this.ignoreT <= 0) {
      this.stuckT = 0; this.stuckCount++;
      if (wall) { this.backT = 1.4; this.pass = null; this.obst = null; this.scanT = 1.6; if (this.stuckCount >= 2) v.ghostT = 4; } else this.ignoreT = 2.5; // wiederholt festgefahren: danach kurz durch kleine Hindernisse
    }
    if (fs > 3) { this.okT += dt; if (this.okT > 20) { this.stuckCount = 0; this.okT = 0; } } else this.okT = 0;
    if (this.stuckCount >= 5) this.stuck = true;

    this.desiredNow = desired; this.holdNow = hold;
    let throttle = clamp((desired - fs) * 0.5, -1, 1);
    if (throttle < 0 && fs < 0.5) throttle = 0;
    v.update(dt, { throttle, steer, handbrake: desired < 0.1 && fs < 1 }, world);
  }

  private stuckCount = 0;
  /** Hat sich für die aktuelle Kreuzung entschieden durchzufahren (Ampel wird nicht mehr beachtet). */
  private committed = false;
}
