import { CELL } from './dims';
import { HUB, RAIL2_DZ, RAIL_I0, RAIL_I1, RAIL_Z, RING_TRACK, STATIONS, stationX } from './rail';

/**
 * Signale der Bahn (rein): Hauptsignale vor jedem Bahnhof (Einfahrt) und am Bahnsteigende (Ausfahrt), immer rechts vom Gleis in
 * Fahrtrichtung. Grundstellung ist Halt; ein nahender Zug bekommt Fahrt, hinter ihm fällt das Signal wieder auf Halt.
 */
export type Aspect = 'halt' | 'fahrt' | 'erwarten';
export interface RailSignal { track: number; /** Fahrtrichtung, für die es gilt */ dir: 1 | -1; kind: 'entry' | 'exit'; station: number; x: number; z: number }

/** Abstand rechts der Gleismitte, Ausfahrsignal ab Bahnhofsmitte (hinter dem Bahnsteig, vor dem Übergang), Einfahrsignal davor. */
export const SIGNAL_DZ = 2.75, EXIT_DX = 23.2, ENTRY_DX = CELL * 2 + 20;

export function railSignals(): RailSignal[] {
  const out: RailSignal[] = [], x0 = RAIL_I0 * CELL, x1 = (RAIL_I1 + 1) * CELL;
  const add = (track: number, dir: 1 | -1, kind: RailSignal['kind'], station: number) => {
    const x = stationX(STATIONS[station]) + (kind === 'exit' ? dir * EXIT_DX : -dir * ENTRY_DX);
    if (x > x0 + 4 && x < x1 - 8) out.push({ track, dir, kind, station, x, z: RAIL_Z + track * RAIL2_DZ + dir * SIGNAL_DZ });
  };
  STATIONS.forEach((_, i) => {
    for (const dir of [1, -1] as const) {
      add(0, dir, 'entry', i);
      if (!(i === 0 && dir < 0)) add(0, dir, 'exit', i); // am Westend endet das Gleis hinter dem Bahnsteig
    }
  });
  add(RING_TRACK, 1, 'exit', HUB); add(RING_TRACK, -1, 'entry', HUB);
  return out;
}

/** Was ein Signal vom Zug seines Gleises wissen muss. */
export interface SignalTrain {
  track: number;
  /** Spitze in Fahrtrichtung (x), Richtung der laufenden bzw. nächsten Fahrt, halbe Länge zählt nicht: nur die Spitze stellt um. */
  front: number; dir: 1 | -1;
  /** Bahnhof, an dem der Zug steht (-1 = unterwegs), Restzeit bis zur Abfahrt, angesteuerter Bahnhof (Index in STATIONS). */
  stopAt: number; dwell: number; target: number;
}
/** So weit voraus wird die Fahrstraße gestellt (m), so kurz vor der Abfahrt das Ausfahrsignal (s). */
export const ROUTE_AHEAD = 420, EXIT_LEAD = 5;

export function signalAspect(s: RailSignal, trains: readonly SignalTrain[]): Aspect {
  for (const t of trains) {
    if (t.track !== s.track || t.dir !== s.dir) continue;
    const ahead = (s.x - t.front) * s.dir;
    if (t.stopAt >= 0) { // steht am Bahnsteig: nur das Ausfahrsignal vor ihm, kurz vor der Abfahrt
      if (s.kind === 'exit' && s.station === t.stopAt && t.dwell < EXIT_LEAD) return 'fahrt';
      continue;
    }
    if (ahead < 0 || ahead > ROUTE_AHEAD) continue;
    if (s.kind === 'entry') return t.target === s.station ? 'erwarten' : 'fahrt'; // der Zug hält am Bahnsteig: Halt erwarten
    if (s.station !== t.target) return 'fahrt'; // Ausfahrt eines Bahnhofs, der durchfahren oder gerade verlassen wird
  }
  return 'halt';
}
