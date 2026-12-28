/**
 * Parkhäuser und Tiefgaragen in Bonn (Modelle `scripts/blender/bonn_parken.py` → `parken.bin`), Einträge der Liste `FREIZEIT`; Lage aus `scripts/bonn/parkbauten.mjs`.
 * Eine Deckfassade ist in `orte.bin` ein einziger Eintrag je Wand: Länge und Höhe in Zehntelmetern, `raster` teilt sie in Felder. Das Innere der öffentlichen Anlagen baut `garage.ts`.
 */
import type { Freizeitding } from './freizeit.ts';

/** Zweite und dritte Fassung eines Felds, nur über `raster` aufgestellt. */
export const PARKTEILE = { 'Parkfeld-2': 'wide', 'Parkfeld-3': 'wide', 'Lamellenfeld-2': 'wide' } as const;
export type Parkteil = keyof typeof PARKTEILE;
/** Maß eines Felds (m) und seine Fassungen neben dem Modell selbst. */
export interface Raster { b: number; h: number; auch: readonly Parkteil[] }
export const PARKBAUTEN = [
  { name: 'Parkfeld-1', r: 0, ring: 'wide', raster: { b: 5, h: 2.8, auch: ['Parkfeld-2', 'Parkfeld-3'] } },
  { name: 'Lamellenfeld-1', r: 0, ring: 'wide', raster: { b: 5, h: 2.8, auch: ['Lamellenfeld-2'] } },
  { name: 'Rankfeld', r: 0, ring: 'wide', raster: { b: 5, h: 2.8, auch: [] } },
  { name: 'Parkhauseinfahrt', r: 0, ring: 'wide', hart: [[-3.7, -3.35, 0, 1, 3.2], [-0.6, 0.6, 0, 1.2, 1], [3.35, 3.7, 0, 1, 3.2]], wirft: true },
  { name: 'Tiefgarageneinfahrt', r: 0, ring: 'wide', hart: [[-3.7, -3.35, 0, 1, 3.2], [-0.6, 0.6, 0, 1.2, 1], [3.35, 3.7, 0, 1, 3.2]], wirft: true },
  { name: 'Tiefgarageneinfahrt-1', r: 0, ring: 'wide', hart: [[-2.1, -1.75, 0, 0.6, 3], [1.75, 2.1, 0, 0.6, 3]], wirft: true },
  { name: 'Tiefgaragentor', r: 0, ring: 'mid', hart: [[-1.9, 1.9, 0, 0.45, 2.7]], wirft: true },
  { name: 'Tiefgaragengitter', r: 0, ring: 'mid', hart: [[-1.9, 1.9, 0, 0.45, 2.7]], wirft: true },
  { name: 'Tiefgaragenrampe', r: 0, ring: 'wide', hart: [[-2.2, 2.2, -7, 0.3, 2.8]], wirft: true },
  { name: 'Tiefgaragenrampe-P', r: 0, ring: 'wide', hart: [[-2.2, 2.2, -7, 0.3, 2.8]], wirft: true },
  { name: 'Parkmast-Parkhaus', r: 0.7, ring: 'mid', hart: [[-0.62, 0.62, -0.05, 0.12, 3.4]], wirft: true },
  { name: 'Parkmast-Tiefgarage', r: 0.7, ring: 'mid', hart: [[-0.62, 0.62, -0.05, 0.12, 3.4]], wirft: true },
] as const satisfies readonly Freizeitding[];
/** Kennung in `OrteKachel.laeden`: Das Haus mit einer Fassade ab dieser Stelle ist ein Parkhaus (Betonwand ohne Fenster, Türen und Läden). */
export const PARKHAUS = 255;
