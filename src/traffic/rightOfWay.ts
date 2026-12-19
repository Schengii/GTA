import { isMainLine, nodeKind } from '../world/network';
import type { Dir } from './lanePath';

/** Vorfahrt an Kreuzungen (rein): Ampel, Hauptstraße, rechts vor links, Linksabbieger wartet, Vorfahrt im Kreisverkehr. */

/** Fährt jemand in Richtung `o` (Ausfahrt `o2`) meinem Weg (d → d2) in die Quere? */
export function pathsCross(d: Dir, d2: Dir, o: Dir, o2: Dir): boolean {
  if (o.dx === d.dx && o.dz === d.dz) return false; // gleiche Zufahrt: hintereinander
  if (o2.dx === d2.dx && o2.dz === d2.dz) return true; // gleiche Ausfahrt
  const turn = (a: Dir, b: Dir) => -a.dz * b.dx + a.dx * b.dz; // 1 rechts, -1 links, 0 geradeaus
  const mine = turn(d, d2), his = turn(o, o2);
  if (mine === 1 || his === 1) return false; // Rechtsabbieger kreuzen niemanden, nur die gemeinsame Ausfahrt zählt
  if (o.dx === -d.dx && o.dz === -d.dz) return (mine === -1) !== (his === -1); // Gegenverkehr: genau einer biegt links ab
  return true;
}

/** Muss ich ihm Vorfahrt geben? 'road' = er ist auf der Hauptstraße (oder im Kreisverkehr), 'equal' = rechts vor links / Linksabbieger. */
export function yieldTo(i: number, j: number, d: Dir, d2: Dir, o: Dir, o2: Dir): 'road' | 'equal' | null {
  if (!pathsCross(d, d2, o, o2)) return null;
  const opposite = o.dx === -d.dx && o.dz === -d.dz;
  if (opposite) return -d.dz * d2.dx + d.dx * d2.dz === -1 ? 'equal' : null; // nur der Linksabbieger wartet
  if (nodeKind(i, j) === 'signal') return null; // die Querrichtung hat Rot
  const mine = isMainLine(d.dx !== 0 ? j : i), his = isMainLine(o.dx !== 0 ? j : i);
  if (mine !== his) return his ? 'road' : null;
  return o.dx === d.dz && o.dz === -d.dx ? 'equal' : null; // er fährt nach links, kommt also von rechts
}
