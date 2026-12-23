import type { ChunkData } from './city';

/** Längen aller Listen eines Chunks, bevor ein Grundstück bebaut wird. */
export type LotMark = Partial<Record<keyof ChunkData, number>>;
export function markLot(data: ChunkData): LotMark {
  const m: LotMark = {};
  for (const k of Object.keys(data) as (keyof ChunkData)[]) { const l = data[k]; if (Array.isArray(l)) m[k] = l.length; }
  return m;
}

interface Placed { x: number; z: number; ry?: number; nx?: number; nz?: number; heading?: number; bays?: Placed[]; col?: Placed; turned?: boolean }
const half = (a: number) => { const b = a + Math.PI; return b > Math.PI + 1e-9 ? b - 2 * Math.PI : b; };
function turn(e: Placed, x: number, z: number) {
  e.x = 2 * x - e.x; e.z = 2 * z - e.z;
  if (e.ry !== undefined) e.ry = half(e.ry);
  if (e.heading !== undefined) e.heading = half(e.heading);
  if (e.nx !== undefined) e.nx = e.nx ? -e.nx : 0;
  if (e.nz !== undefined) e.nz = e.nz ? -e.nz : 0;
  for (const b of e.bays ?? []) turn(b, x, z);
  if (e.col) turn(e.col, x, z);
}

/**
 * Dreht alles, was seit `mark` dazukam, um 180 Grad um (x, z). Die Sondergebäude (`civic.ts`) sind mit dem Eingang nach +z bzw. +x
 * gebaut; auf der anderen Blockhälfte läge die Tür sonst im Innenhof vor der Rückwand des Nachbarhauses. Maße bleiben gleich, nur
 * Lage und Blickrichtung ändern sich; Verweise auf Listenplätze (`br`, `sign`) gelten weiter.
 */
export function turnLot(data: ChunkData, mark: LotMark, x: number, z: number) {
  for (const k of Object.keys(data) as (keyof ChunkData)[]) {
    const l = data[k];
    if (Array.isArray(l)) for (const e of (l as Placed[]).slice(mark[k] ?? 0)) turn(e, x, z);
  }
  for (const s of (data.stations ?? []).slice(mark.stations ?? 0)) s.turned = true;
}
