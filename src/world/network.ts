import { hashCoords } from './rng';

/**
 * Straßennetz als Raster mit Varianten (rein, deterministisch).
 * Kreuzungen (i, j) bleiben alle bestehen; jeder Abschnitt zwischen zwei Nachbarkreuzungen hat einen Typ.
 * Jede dritte Linie ist eine Hauptstraße. Auf den übrigen Linien sind die beiden Abschnitte, die
 * an eine Hauptstraße grenzen, immer zweispurige Nebenstraßen; nur der mittlere Abschnitt kann
 * Einbahnstraße, Sackgasse oder gesperrt sein. Dadurch ist das Netz überall zusammenhängend.
 */
export type SegType = 'main' | 'side' | 'oneway' | 'deadend' | 'closed';
export type Axis = 'x' | 'z';

export interface Segment {
  type: SegType;
  /** oneway: Fahrtrichtung entlang der Achse (+1/-1). deadend: +1 = von der niedrigeren Kreuzung befahrbar, -1 = von der höheren. */
  dir: 1 | -1;
}

export const MAIN_EVERY = 3;
export const ROAD_WIDTH: Record<SegType, number> = { main: 14, side: 9, oneway: 9, deadend: 9, closed: 0 };

/** Abstand der Spurmitte zur Straßenmitte (m): Hauptstraßen 7 m je Richtung (mit Platz für Parker), schmale Straßen 4,5 m je Richtung. */
export const LANE_MAIN = 3.5, LANE_SIDE = 2.25;
export const laneOfType = (t: SegType) => (t === 'main' ? LANE_MAIN : LANE_SIDE);

const mod = (a: number, n: number) => ((a % n) + n) % n;
export const isMainLine = (line: number) => mod(line, MAIN_EVERY) === 0;

/**
 * Abschnitt entlang einer Achse. axis 'x': zwischen Kreuzung (p, line) und (p+1, line);
 * axis 'z': zwischen (line, p) und (line, p+1).
 */
export function segment(axis: Axis, line: number, p: number): Segment {
  if (isMainLine(line)) return { type: 'main', dir: 1 };
  // Hauptbahnhof: Straße nördlich des Bahnhofsplatzes und südlich des Busbahnhofs sind immer in beide Richtungen offen (Buslinien, world/hub.ts)
  if (axis === 'x' && p === -2 && (line === 2 || line === 5)) return { type: 'side', dir: 1 };
  if (mod(p, MAIN_EVERY) !== 1) return { type: 'side', dir: 1 };
  const h = hashCoords(axis === 'x' ? p : line, axis === 'x' ? line : p, axis === 'x' ? 4242 : 2424);
  const r = (h % 1000) / 1000;
  const dir: 1 | -1 = (h >>> 10) & 1 ? 1 : -1;
  if (r < 0.45) return { type: 'side', dir: 1 };
  if (r < 0.75) return { type: 'oneway', dir };
  if (r < 0.9) return { type: 'deadend', dir };
  return { type: 'closed', dir: 1 };
}

/** Abschnitt, der von Kreuzung (i, j) in Richtung (dx, dz) abgeht. */
export function segmentFrom(i: number, j: number, dx: number, dz: number): Segment {
  if (dx !== 0) return segment('x', j, dx > 0 ? i : i - 1);
  return segment('z', i, dz > 0 ? j : j - 1);
}

/** Spurabstand auf dem Abschnitt, der in Richtung (dx, dz) auf die Kreuzung (i, j) zuführt bzw. von ihr abgeht. */
export const laneInto = (i: number, j: number, dx: number, dz: number) => laneOfType(segmentFrom(i - dx, j - dz, dx, dz).type);
export const laneOutOf = (i: number, j: number, dx: number, dz: number) => laneOfType(segmentFrom(i, j, dx, dz).type);

/** Darf man von Kreuzung (i, j) in Richtung (dx, dz) losfahren? */
export function canLeave(i: number, j: number, dx: number, dz: number): boolean {
  const s = segmentFrom(i, j, dx, dz);
  const along = dx !== 0 ? dx : dz;
  switch (s.type) {
    case 'main': case 'side': return true;
    case 'closed': return false;
    case 'oneway': return s.dir === along;
    // Sackgasse: nur vom offenen Ende hinein (am toten Ende gibt es keine Ausfahrt)
    case 'deadend': return s.dir === along;
  }
}

/** Darf man in Richtung (dx, dz) in Kreuzung (i, j) einfahren? Sackgassen führen nicht bis zur Kreuzung. */
export function canEnter(i: number, j: number, dx: number, dz: number): boolean {
  return canLeave(i - dx, j - dz, dx, dz) && segmentFrom(i - dx, j - dz, dx, dz).type !== 'deadend';
}

/**
 * Kann ein Einsatzwagen auf dem Abschnitt vor Kreuzung (i, j) in Richtung (dx, dz) bis zur Kreuzung durchfahren? Einbahnstraßen gelten für
 * Einsatzwagen in beide Richtungen; gesperrte Abschnitte und Sackgassen nicht (Absperrschranke quer über die Fahrbahn, `decorateRoads`).
 */
export function approachOpen(i: number, j: number, dx: number, dz: number): boolean {
  const t = segmentFrom(i - dx, j - dz, dx, dz).type;
  return t !== 'closed' && t !== 'deadend';
}

/** Ampelkreuzung nur dort, wo sich zwei Hauptstraßen kreuzen. */
export type NodeKind = 'signal' | 'priority';
export const nodeKind = (i: number, j: number): NodeKind => (isMainLine(i) && isMainLine(j) ? 'signal' : 'priority');

/** Muss ein Fahrzeug an Kreuzung (i, j) mit Fahrtrichtung (dx, dz) der querenden Hauptstraße Vorfahrt gewähren? */
export function yieldsTo(i: number, j: number, dx: number, _dz: number): boolean {
  if (nodeKind(i, j) === 'signal') return false;
  const mineMain = dx !== 0 ? isMainLine(j) : isMainLine(i);
  const crossMain = dx !== 0 ? isMainLine(i) : isMainLine(j);
  return crossMain && !mineMain;
}

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Erlaubte Richtungen nach der Einfahrt in Kreuzung (i, j) mit Fahrtrichtung (dx, dz): geradeaus, links, rechts,
 * jeweils nur, wenn man dort losfahren darf. Bleibt nichts übrig, wird gewendet.
 */
export function exitsFor(i: number, j: number, dx: number, dz: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [ex, ez] of DIRS) {
    if (ex === -dx && ez === -dz) continue;
    if (canLeave(i, j, ex, ez)) out.push([ex, ez]);
  }
  if (out.length === 0) out.push([-dx, -dz]);
  return out;
}
