/** Rastermaße der Stadt (eigene Datei, damit Gelände und Stadt sich nicht gegenseitig importieren). */
export const BLOCK = 48;
export const ROAD = 14;
export const CELL = BLOCK + ROAD;
export const CHUNK_CELLS = 4;
export const CHUNK_SIZE = CELL * CHUNK_CELLS;
/** Unterkante eines Dienstgebäudes (Gehweg + 12 mm): daran erkennt der Fassadenshader (`patchBuildingMaterial`) die Bürofassade ohne Loggien und Klimageräte. */
export const OFFICE_Y = 0.262;
/** Farbe einer Ladenscheibe in `trims`: daran erkennt `patchTrimMaterial` das Glas und zeichnet Rahmen, Raum und Spiegelung. */
export const PANE_COLOR = 0x9fd0e8;
/** Farbe eines gläsernen Türflügels in `props` (`patchPropMaterial`). */
export const DOOR_GLASS = 0x4a7aa8;
