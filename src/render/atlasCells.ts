/**
 * Zellenvergabe der Schilder-Atlanten (`labels.ts`): Jedes Schild belegt eine Zelle; ist der Atlas voll, wird die älteste Zelle
 * überschrieben (Ringpuffer). Die Zuordnung Schlüssel → Zelle muss dabei zur Zelle passen: Der überschriebene Schlüssel wird
 * vergessen, sonst bekäme ein später neu gebauter Chunk die Zelle mit dem Text eines anderen Schilds.
 */
export interface CellPool {
  readonly capacity: number;
  /** Schlüssel → Zelle (nur gültige Zuordnungen). */
  readonly cells: Map<string, number>;
  /** Zelle → Schlüssel, der sie belegt. */
  readonly owner: (string | undefined)[];
  /** Nächste Zelle der Ringvergabe. */
  next: number;
}

export const newPool = (capacity: number): CellPool => ({ capacity, cells: new Map(), owner: new Array(capacity), next: 0 });

/** Zelle für `key`; `fresh` ist wahr, wenn sie neu belegt wurde und gezeichnet werden muss. */
export function cellOf(pool: CellPool, key: string): { idx: number; fresh: boolean } {
  const known = pool.cells.get(key);
  if (known !== undefined) return { idx: known, fresh: false };
  const idx = pool.next;
  pool.next = (pool.next + 1) % pool.capacity;
  const old = pool.owner[idx];
  if (old !== undefined) pool.cells.delete(old);
  pool.owner[idx] = key;
  pool.cells.set(key, idx);
  return { idx, fresh: true };
}
