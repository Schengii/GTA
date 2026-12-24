declare module 'three/src/extras/lib/earcut.js' {
  /** Dreieckszerlegung eines Vielecks: flache Punktliste, Anfangspunkte der Löcher; liefert Punktnummern. */
  export default function earcut(data: ArrayLike<number>, holeIndices?: readonly number[] | null, dim?: number): number[];
}
