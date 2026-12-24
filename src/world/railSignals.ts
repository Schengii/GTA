import { CELL } from './dims';
import { HUB, RAIL2_DZ, RAIL_I0, RAIL_I1, RAIL_Z, RING_TRACK, STATIONS, stationX } from './rail';

/**
 * Signale der Bahn (rein): Hauptsignale vor jedem Bahnhof (Einfahrt) und am Bahnsteigende (Ausfahrt), immer rechts vom Gleis in
 * Fahrtrichtung. Jedes Signal deckt den Abschnitt bis zum nächsten Signal gleicher Richtung: Grün, wenn dort nichts ist, Rot bei
 * einem Zug, einem liegengebliebenen Fahrzeug oder einem Unfall auf dem Gleis. Die Züge halten sich daran (`SignalBox`).
 */
export type Aspect = 'halt' | 'fahrt';
export interface RailSignal { track: number; /** Fahrtrichtung, für die es gilt */ dir: 1 | -1; kind: 'entry' | 'exit'; station: number; x: number; z: number; /** Ende des gedeckten Abschnitts (x) */ end: number }

/** Abstand rechts der Gleismitte, Ausfahrsignal ab Bahnhofsmitte (hinter dem Bahnsteig, vor dem Übergang), Einfahrsignal davor. */
export const SIGNAL_DZ = 2.75, EXIT_DX = 23.2, ENTRY_DX = CELL * 2 + 20;

export function railSignals(): RailSignal[] {
  const out: RailSignal[] = [], x0 = RAIL_I0 * CELL, x1 = (RAIL_I1 + 1) * CELL;
  const add = (track: number, dir: 1 | -1, kind: RailSignal['kind'], station: number) => {
    const x = stationX(STATIONS[station]) + (kind === 'exit' ? dir * EXIT_DX : -dir * ENTRY_DX);
    if (x > x0 + 4 && x < x1 - 8) out.push({ track, dir, kind, station, x, z: RAIL_Z + track * RAIL2_DZ + dir * SIGNAL_DZ, end: 0 });
  };
  STATIONS.forEach((_, i) => {
    for (const dir of [1, -1] as const) {
      add(0, dir, 'entry', i);
      if (!(i === 0 && dir < 0)) add(0, dir, 'exit', i); // am Westend endet das Gleis hinter dem Bahnsteig
    }
  });
  add(RING_TRACK, 1, 'exit', HUB); add(RING_TRACK, -1, 'entry', HUB);
  for (const s of out) {
    const next = out.filter((o) => o.track === s.track && o.dir === s.dir && (o.x - s.x) * s.dir > 1).map((o) => o.x);
    s.end = s.dir > 0 ? Math.min(x1, ...next) : Math.max(s.track === RING_TRACK ? stationX(STATIONS[HUB]) - 24 : x0, ...next);
  }
  return out;
}

/** Was ein Signal vom Zug seines Gleises wissen muss. */
export interface SignalTrain {
  track: number;
  /** Spitze und Schluss in Fahrtrichtung (x), Richtung der laufenden bzw. nächsten Fahrt. */
  front: number; rear: number; dir: 1 | -1;
  /** Bahnhof, an dem der Zug steht (-1 = unterwegs), Restzeit bis zur Abfahrt. */
  stopAt: number; dwell: number;
}
/** Hindernis auf dem Gleis: Ort und das Fahrzeug dahinter (zum Räumen). */
export interface TrackBlock { track: number; x: number; ref?: unknown }
/** So kurz vor der Abfahrt (s) geht das Ausfahrsignal eines haltenden Zuges auf Fahrt. */
export const EXIT_LEAD = 5;

const inSection = (s: RailSignal, x: number) => (x - s.x) * s.dir > -1 && (s.end - x) * s.dir > 0;
/** Erstes Hindernis im gedeckten Abschnitt, sonst null. */
export function sectionBlock(s: RailSignal, blocks: readonly TrackBlock[]): TrackBlock | null {
  return blocks.find((b) => b.track === s.track && inSection(s, b.x)) ?? null;
}
/** Steht oder fährt ein Zug im gedeckten Abschnitt? */
export function sectionTrain(s: RailSignal, trains: readonly SignalTrain[]): boolean {
  const a = Math.min(s.x, s.end), b = Math.max(s.x, s.end);
  return trains.some((t) => t.track === s.track && Math.max(t.front, t.rear) > a + 0.05 && Math.min(t.front, t.rear) < b - 0.05);
}
export function signalAspect(s: RailSignal, trains: readonly SignalTrain[], blocks: readonly TrackBlock[] = []): Aspect {
  if (sectionBlock(s, blocks) || sectionTrain(s, trains)) return 'halt';
  // am Bahnsteig steht ein Zug, der hier abfährt: Rot bis kurz vor der Abfahrt
  if (s.kind === 'exit' && trains.some((t) => t.track === s.track && t.stopAt === s.station && t.dir === s.dir && t.dwell >= EXIT_LEAD)) return 'halt';
  return 'fahrt';
}
