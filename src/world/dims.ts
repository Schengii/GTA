/** Rastermaße der Stadt (eigene Datei, damit Gelände und Stadt sich nicht gegenseitig importieren). */
export const BLOCK = 48;
export const ROAD = 14;
export const CELL = BLOCK + ROAD;
export const CHUNK_CELLS = 4;
export const CHUNK_SIZE = CELL * CHUNK_CELLS;
