import type { RingLike } from './ringTrain';

/** Stationsname ohne Linienzusatz: „Ring Ost (R1)“ und „Ring Ost“ sind derselbe Bahnhof. */
export const baseName = (name: string) => name.replace(/\s*\(R\d\)$/, '').toLowerCase();

/** Längste Wartezeit (s), bis zu der ein Anschluss genannt wird. */
export const CONNECT_MAX = 900;

/**
 * Anschlüsse für die Durchsage bei Ankunft: andere Linien, die am selben Bahnhof halten, mit Wartezeit.
 * Leer, wenn es keinen gibt. Je Linie zählt der früheste Zug.
 */
export function connectionText(arrival: RingLike, station: string, riders: readonly RingLike[]): string {
  const base = baseName(station), best = new Map<string, number>();
  for (const r of riders) {
    if (r.label === arrival.label) continue;
    const i = r.stations.findIndex((s) => baseName(s.name) === base);
    if (i < 0) continue;
    const sec = r.waitingAt(i) === r || r.atStation && baseName(r.atStation.name) === base ? 0 : r.eta(i);
    if (sec > CONNECT_MAX) continue;
    best.set(r.label, Math.min(best.get(r.label) ?? Infinity, sec));
  }
  if (!best.size) return '';
  const parts = [...best].sort((a, b) => a[1] - b[1]).map(([l, s]) => `${l} ${s < 30 ? 'steht bereit' : `in ${Math.round(s / 60)} min`}`);
  return ` · ANSCHLUSS: ${parts.join(', ')}`;
}
