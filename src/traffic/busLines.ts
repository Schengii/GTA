import { CELL } from '../world/dims';
import { stopName } from '../world/names';
import { laneOutOf, segmentFrom } from '../world/network';
import { ZOB_BUS_STOPS } from '../world/busStation';
import { busLoopDir, exitsAt, intersectionCenter, laneOffset, type BusLoop } from './trafficAI';

/**
 * Buslinien (rein): Jede Linie ist ein Rundkurs über Straßenabschnitte (`BusLoop`) mit festen Haltestellen in Fahrtrichtung.
 * Die Linie hat einen Soll-Fahrplan (`nominalState`, `T`): Busse sind gleichmäßig über die Runde verteilt, der Takt folgt aus
 * Rundenlänge, Haltestellenzahl und Haltezeit. Die Anzeigetafeln rechnen daraus die Abfahrten; fährt ein Bus wirklich,
 * zählt seine tatsächliche Lage (`liveEta`).
 */

/** Soll-Tempo im Fahrplan (m/s, geradeaus), Haltezeit je Haltestelle (s) und Zuschlag je Abbiegen (s, Langsamfahrt und Ampeln; gemessen rund 10 s) */
export const V_NOM = 8, DWELL_NOM = 9, TURN_DELAY = 10;
/** Aufenthalt am Busbahnhof (s): Einfahrt, Steig, Ausfahrt (Fahrplan; `traffic/zobTerminal.ts` fährt den Bus wirklich hinein). */
export const TERMINAL_DWELL = 60;
/** Abstand der Busse auf einer Linie, den der Fahrplan anstrebt (s). */
export const HEADWAY = 100;

export interface RawStop { x: number; z: number; dx: number; dz: number }
export interface LineStop extends RawStop { s: number; name: string }
export interface BusLine {
  key: string;
  no: string;
  loop: BusLoop;
  color: number;
  model: 'bus' | 'shuttle' | 'coach';
  /** Rundenlänge (m). */
  length: number;
  stops: LineStop[];
  /** Aufenthalte im Fahrplan nach Bogenlänge: Haltestellen (`DWELL_NOM`) und die vier Ecken des Kurses (`TURN_DELAY`). */
  events: { s: number; delay: number; stop: boolean }[];
  /** Index der Endstelle am Busbahnhof (Nordseite, Richtung Osten), wenn die Linie dort beginnt und endet. */
  terminal?: number;
  /** Umlaufzeit im Fahrplan (s) und Zahl der Busse. */
  T: number;
  buses: number;
}

export const loopKey = (L: BusLoop) => `${L.i0},${L.j0},${L.n}` + (L.h && L.h !== L.n ? `x${L.h}` : '');
/** Zahl der Abschnitte im Kurs. */
export const loopEdgeCount = (L: BusLoop) => 2 * (L.n + (L.h ?? L.n));

/** Kanten des Kurses in Fahrtrichtung (Uhrzeigersinn ab der Ecke links oben). */
export function loopEdges(L: BusLoop): { i: number; j: number; dx: number; dz: number }[] {
  const out: { i: number; j: number; dx: number; dz: number }[] = [];
  let i = L.i0, j = L.j0;
  for (let e = 0; e < loopEdgeCount(L); e++) {
    const d = busLoopDir(i, j, L)!;
    out.push({ i, j, dx: d.dx, dz: d.dz });
    i += d.dx; j += d.dz;
  }
  return out;
}

/** Kann ein Bus den ganzen Kurs fahren? Jede Kante muss offen sein (keine Sackgasse, keine Sperre) und von der Vorgängerkante aus erlaubt (Einbahnstraßen). */
export function loopDrivable(L: BusLoop): boolean {
  const E = loopEdges(L);
  return E.every((e, k) => {
    const t = segmentFrom(e.i, e.j, e.dx, e.dz).type, p = E[(k + E.length - 1) % E.length];
    return t !== 'deadend' && t !== 'closed' && exitsAt(e.i, e.j, { dx: p.dx, dz: p.dz }).some((q) => q.dx === e.dx && q.dz === e.dz);
  });
}

export const loopLength = (L: BusLoop) => loopEdgeCount(L) * CELL;

/** Punkt auf der rechten Spur bei Bogenlänge s, Fahrtrichtung, nächste Kreuzung und Reststrecke bis dahin. */
export function loopPoint(L: BusLoop, s: number) {
  const len = loopLength(L), r = ((s % len) + len) % len, e = Math.min(loopEdgeCount(L) - 1, Math.floor(r / CELL)), u = r - e * CELL;
  const ed = loopEdges(L)[e], c = intersectionCenter(ed.i, ed.j), o = laneOffset(ed, laneOutOf(ed.i, ed.j, ed.dx, ed.dz));
  return {
    x: c.x + ed.dx * u + o.x, z: c.z + ed.dz * u + o.z, dx: ed.dx, dz: ed.dz, heading: Math.atan2(ed.dx, ed.dz),
    next: { x: c.x + ed.dx * CELL, z: c.z + ed.dz * CELL }, rest: CELL - u,
  };
}

/** Bogenlänge der Stelle (x, z) auf dem Kurs und Abstand zur Spur. */
export function loopArc(L: BusLoop, x: number, z: number): { s: number; lat: number } {
  let best = { s: 0, lat: Infinity };
  loopEdges(L).forEach((ed, e) => {
    const c = intersectionCenter(ed.i, ed.j), o = laneOffset(ed, laneOutOf(ed.i, ed.j, ed.dx, ed.dz)), rx = x - c.x - o.x, rz = z - c.z - o.z;
    const along = rx * ed.dx + rz * ed.dz, lat = Math.abs(rx * ed.dz - rz * ed.dx), over = Math.max(0, -along, along - CELL);
    const cost = lat + over;
    if (cost < best.lat) best = { s: e * CELL + Math.max(0, Math.min(CELL, along)), lat: cost };
  });
  return best;
}

/** Haltestellen auf dem Kurs: gleiche Richtung, auf der Spur, mitten im Abschnitt. Sortiert nach Bogenlänge. */
export function stopsOnLoop(L: BusLoop, all: readonly RawStop[]): LineStop[] {
  const out: LineStop[] = [];
  loopEdges(L).forEach((ed, e) => {
    const c = intersectionCenter(ed.i, ed.j), o = laneOffset(ed, laneOutOf(ed.i, ed.j, ed.dx, ed.dz));
    for (const st of all) {
      if (st.dx !== ed.dx || st.dz !== ed.dz) continue;
      const rx = st.x - c.x - o.x, rz = st.z - c.z - o.z, along = rx * ed.dx + rz * ed.dz, lat = Math.abs(rx * ed.dz - rz * ed.dx);
      if (lat > 2.5 || along < 10 || along > CELL - 10) continue;
      const s = e * CELL + along;
      if (out.some((q) => Math.abs(q.s - s) < 3)) continue;
      out.push({ ...st, s, name: stopName(st.x, st.z).split(' / ')[0] });
    }
  });
  return out.sort((a, b) => a.s - b.s);
}

/** Ist das die Haltestelle an der Einfahrt des Busbahnhofs (Nordseite)? */
export const isTerminalStop = (q: RawStop) => q.dx === ZOB_BUS_STOPS[0].dx && q.dz === ZOB_BUS_STOPS[0].dz && Math.hypot(q.x - ZOB_BUS_STOPS[0].x, q.z - ZOB_BUS_STOPS[0].z) < 3;

/** Haltezeit im Fahrplan an Haltestelle k (s). */
export const dwellAt = (line: BusLine, k: number) => (k === line.terminal ? TERMINAL_DWELL : DWELL_NOM);

/** Linie mit Fahrplan aus Kurs und Haltestellen. */
export function makeLine(L: BusLoop, all: readonly RawStop[], meta: { no: string; color: number; model: BusLine['model'] }): BusLine {
  const stops = stopsOnLoop(L, all), length = loopLength(L), w = L.n, h = L.h ?? L.n;
  const terminal = stops.findIndex(isTerminalStop);
  const events = [
    ...stops.map((q, k) => ({ s: q.s, delay: k === terminal ? TERMINAL_DWELL : DWELL_NOM, stop: true })),
    ...[w, w + h, 2 * w + h, 2 * (w + h)].map((k) => ({ s: k * CELL, delay: TURN_DELAY, stop: false })),
  ].sort((x, y) => x.s - y.s || (x.stop ? -1 : 1));
  const T = length / V_NOM + events.reduce((a, e) => a + e.delay, 0);
  return { key: loopKey(L), loop: L, length, stops, events, T, buses: Math.max(1, Math.round(T / HEADWAY)), ...(terminal >= 0 ? { terminal } : {}), ...meta };
}

/** Sekunden bis zur Bogenlänge s innerhalb einer Runde (Fahrt plus Halte und Abbiegen davor). */
export const timeTo = (line: BusLine, s: number) => s / V_NOM + line.events.filter((e) => e.s < s - 0.5).reduce((a, e) => a + e.delay, 0);

/** Sollzustand des Busses b zur Zeit `now`: Bogenlänge und ob er gerade an einer Haltestelle steht. */
export function nominalState(line: BusLine, b: number, now: number): { s: number; atStop: boolean; t: number } {
  const t = (((now + (b * line.T) / line.buses) % line.T) + line.T) % line.T;
  let cum = 0;
  for (const e of line.events) {
    const arrive = e.s / V_NOM + cum;
    if (t < arrive) return { s: (t - cum) * V_NOM, atStop: false, t };
    if (t < arrive + e.delay) return { s: e.s, atStop: e.stop, t };
    cum += e.delay;
  }
  return { s: Math.min(line.length, (t - cum) * V_NOM), atStop: false, t };
}

/** Sekunden bis Bus b nach Fahrplan an Haltestelle k (Index) ankommt; 0, solange er dort steht. */
export function nominalEta(line: BusLine, k: number, b: number, now: number): number {
  const st = nominalState(line, b, now), arrive = timeTo(line, line.stops[k].s);
  if (st.t >= arrive && st.t < arrive + dwellAt(line, k)) return 0;
  return ((arrive - st.t) % line.T + line.T) % line.T;
}

/** Sekunden bis ein wirklich fahrender Bus (Bogenlänge `s`) Haltestelle k erreicht. */
export function liveEta(line: BusLine, k: number, s: number, dwelling: boolean): number {
  const target = line.stops[k].s, ds = ((target - s) % line.length + line.length) % line.length;
  if (dwelling && ds < 4) return 0;
  if (ds > line.length - 6) return 0; // gerade erst an der Haltestelle vorbei: gilt noch als „da“
  const between = line.events.reduce((a, e) => { const d = ((e.s - s) % line.length + line.length) % line.length; return d > 0.5 && d < ds - 0.5 ? a + e.delay : a; }, 0);
  return ds / V_NOM + between;
}

/**
 * Ziel der Fahrt ab Haltestelle k: die Haltestelle, die etwa eine halbe Runde voraus liegt (die nächste Haltestelle wäre
 * für einen Rundkurs kein Ziel). Bei zwei Haltestellen ist es die andere.
 */
export function destStop(line: BusLine, k: number): LineStop {
  const n = line.stops.length, from = line.stops[k].s;
  let best = line.stops[(k + 1) % n], bestGap = Infinity;
  for (let i = 1; i < n; i++) {
    const q = line.stops[(k + i) % n], ahead = ((q.s - from) % line.length + line.length) % line.length;
    const gap = Math.abs(ahead - line.length / 2);
    if (gap < bestGap) { bestGap = gap; best = q; }
  }
  return best;
}

/** Liniennummer einer Ortslinie: Art (1 bis 3 = 3x3-Kachelung, 4 und 5 = 2x2) und Lage der Kachel (je eine Ziffer), eindeutig im Stadtgebiet. */
export function localLineNo(n: number, o: number, a: number, b: number): string {
  const m = (v: number) => ((v % 10) + 10) % 10;
  return `${n === 3 ? 1 + o : n === 2 ? 4 + o : 6 + o}${m(a)}${m(b)}`;
}

/** Haltestelle k der Linie, die zu (x, z) in Richtung (dx, dz) gehört, sonst -1. */
export function stopIndex(line: BusLine, x: number, z: number, dx: number, dz: number): number {
  return line.stops.findIndex((q) => q.dx === dx && q.dz === dz && Math.hypot(q.x - x, q.z - z) < 3);
}

/** Kreuzungsindex der Abschnittsecke, an der eine Haltestelle beginnt (für die Suche nach den Linien, die sie bedienen). */
export function stopEdge(st: RawStop): { i: number; j: number } {
  const RC = intersectionCenter(0, 0).x;
  if (st.dx !== 0) return { i: Math.floor((st.x - RC) / CELL) + (st.dx < 0 ? 1 : 0), j: Math.round((st.z - RC) / CELL) };
  return { i: Math.round((st.x - RC) / CELL), j: Math.floor((st.z - RC) / CELL) + (st.dz < 0 ? 1 : 0) };
}
