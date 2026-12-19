import type { ChunkData } from './city';
import { filterProps } from './propFilter';

/**
 * Wahrzeichen zur Orientierung (rein, im Start-Bundle): Fernsehturm im Park der Innenstadt (Platz baut `parkDesign.ts`),
 * Riesenrad und Leuchtturm an der Südküste neben dem Pier. Darstellung `landmarks.ts` (nachgeladen).
 */
export const TV_TOWER = { x: 86, z: 24, height: 214 };
export const FERRIS = { x: 1014, z: 1040, ground: 0.7, radius: 19, hub: 22.5 };
export const LIGHTHOUSE = { x: 1076, z: 1140, rock: 7.5, deck: 1.0, light: 25.5 };
/** Radius des Turmfußes (Kollision aus einem Ring kleiner Kreise). */
export const TOWER_FOOT = 4.4;

/** Standfläche von Riesenrad und Leuchtturm von Palmen, Badegästen und Sonnenschirmen freiräumen. */
export function clearLandmarks(data: ChunkData) {
  const free = (o: { x: number; z: number }) =>
    (Math.abs(o.x - FERRIS.x) > FERRIS.radius + 3 || Math.abs(o.z - FERRIS.z) > 7) && Math.hypot(o.x - LIGHTHOUSE.x, o.z - LIGHTHOUSE.z) > LIGHTHOUSE.rock + 3;
  data.trees = data.trees.filter(free);
  data.colliders = data.colliders.filter(free);
  filterProps(data, free);
}
