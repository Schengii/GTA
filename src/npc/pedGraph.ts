import { BLOCK, CELL, mod } from '../world/city';

/**
 * Fußgängergraph: Knoten sitzen an den Ecken jedes Blocks (knapp innerhalb des Gehwegs).
 * Knoten n liegt im Block floor(n / 2); gerade n = untere/linke Kante, ungerade n = obere/rechte Kante.
 * Kanten verbinden Nachbarknoten: innerhalb eines Blocks (Gehweg) oder über die Straße (Überweg).
 */
const INSET = 0.75;

export function nodeCoord(n: number): number {
  return Math.floor(n / 2) * CELL + (mod(n, 2) === 1 ? BLOCK - INSET : INSET);
}

/** Ist die Kante von n nach n+step ein Straßenüberweg? */
export function isCrossing(n: number, step: 1 | -1): boolean {
  const lo = step === 1 ? n : n - 1;
  return mod(lo, 2) === 1;
}

export const NEIGHBORS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Nächster Gehweg-Knoten (i, j) zu einem Weltpunkt. */
export function nearestNode(x: number, z: number): [number, number] {
  const pick = (v: number) => {
    const b = Math.floor(v / CELL);
    let best = 2 * b, bd = Infinity;
    for (let n = 2 * b - 1; n <= 2 * b + 2; n++) {
      const d = Math.abs(nodeCoord(n) - v);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  };
  return [pick(x), pick(z)];
}

/**
 * Nächster Knoten auf dem Weg zum Zielknoten. Das Gehwegraster ist vollständig verbunden,
 * jeder monotone Treppenweg ist deshalb ein kürzester Weg.
 */
export function stepToward(i: number, j: number, ti: number, tj: number): [number, number] {
  const di = ti - i, dj = tj - j;
  if (di === 0 && dj === 0) return [i, j];
  if (dj === 0 || (di !== 0 && Math.abs(di) >= Math.abs(dj))) return [i + Math.sign(di), j];
  return [i, j + Math.sign(dj)];
}
