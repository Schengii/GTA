import type { ChunkData } from './city';

/**
 * Sondergebäude (Kirche, Schule, Bank, Wachen, Wohnhäuser …): im Nahbereich steht statt der einfachen Quader ein Modell aus Blender
 * (`scripts/blender/sonderbau.py`, gezeichnet in `world/specialScene.ts`). Ursprung in der Mitte des Hauptbaus auf dem Gehweg,
 * Vorderseite bei `ry` = 0 nach +z; `mirror` spiegelt links und rechts (Läden mit `side`, deren Tür nicht in der Mitte liegt).
 */
export interface Special { model: string; x: number; y: number; z: number; ry: number; mirror?: boolean; sx?: number; sy?: number; sz?: number; /** Wandfarbe */ color: number }
/** Teile mit Verweis auf ihr Sondergebäude verschwinden, solange dessen Modell steht. */
export interface Owned { sp?: Special }

const LISTS = ['buildings', 'trims', 'props', 'gables', 'roofs', 'glows', 'shops', 'antennas'] as const;
/** Stellt das Modell auf; alles, was `build` in die Listen legt, ist seine einfache Fassung für die Ferne. */
export function special(data: ChunkData, s: Special, build: () => void): Special {
  const at = LISTS.map((k) => data[k].length);
  data.specials.push(s);
  build();
  LISTS.forEach((k, i) => { for (const o of (data[k] as Owned[]).slice(at[i])) o.sp ??= s; });
  return s;
}

/** Drehung und Spiegelung für Häuser, deren Straßenseite in x liegt (`side` +1 Osten, -1 Westen). */
export const facing = (side: number) => ({ ry: side * Math.PI / 2, mirror: side < 0 });
