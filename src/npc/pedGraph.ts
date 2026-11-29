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
