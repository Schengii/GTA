/**
 * Raumplan des Gefängnisses (klein, gehört zum Hauptbundle): Aufnahme im gewöhnlichen Raum (x -8..8), dahinter der Zellentrakt
 * (x -30..-8, `Zellentrakt` aus `scripts/blender/gefaengnis.py`). Alle Angaben lokal zur Raummitte, Norden = -z.
 */
import type { InteriorBox, RoomView } from './interiorLayout';

/** Mitte des Traktmodells, Grenze zur Aufnahme (Schleuse bei z = 0). */
export const WING_X = -19, WING_EDGE = -8;
/** Halbe Breite der Schleusenöffnung, Lage der Gitterfronten (|z|), Zellenmaß, Mitten der fünf Zellen je Seite, Türmitte neben der Zellenmitte. */
export const SLUICE_HW = 1.2, BARS_Z = 2.5, CELL_W = 3.6, CELL_DOOR = 0.95;
export const CELL_X = [0, 1, 2, 3, 4].map((k) => WING_X - 7 + (k + 0.5) * CELL_W);
/** Zelle des Spielers: Nordseite unten, Nummer 104. */
export const MY_CELL = { k: 3, no: 104, x: CELL_X[3], z: -4.0, doorX: CELL_X[3] + CELL_DOOR };
/** Platz am Gitter zum Sägen. */
export const SAW_SPOT = { x: MY_CELL.x - 0.45, z: -BARS_Z - 0.42 };
/** Kameragrenzen in der Haft: Zelle und Gang davor, unter der Galerie. */
export const CELL_VIEW: RoomView = { x0: MY_CELL.x - CELL_W / 2 + 0.1, x1: MY_CELL.x + CELL_W / 2 - 0.1, z0: -5.6, z1: 2.4, h: 3.05 };
/** Festes in der Aufnahme: Fotowand (Westwand), Fingerabdruck, Kleiderausgabe. */
export const PHOTO_SPOT = { x: -7.4, z: 3.5 }, PRINT_SPOT = { x: -6.25, z: -2.2 };

/** Kollision: Aufnahme, Zellen, Gang mit Treppe und Tischen. */
export function prisonBoxes(): InteriorBox[] {
  const b = (x: number, z: number, hx: number, hz: number): InteriorBox => ({ x, z, hx, hz });
  const out = [
    b(WING_EDGE + 0.05, 0, 0.12, 5.6), // Wand zum Trakt samt Schleusentor (nur Szenen führen hindurch)
    b(-5.4, -3.0, 0.95, 0.45), b(PHOTO_SPOT.x - 0.45, PHOTO_SPOT.z, 0.1, 1.13), b(-4.7, 3.5, 0.32, 0.32), // Erfassung, Fotowand, Kamera
    b(4.6, 0.6, 0.95, 0.45), b(7.6, 0.2, 0.4, 0.75), b(7.45, 3.5, 0.3, 1.05), b(4.9, 5.3, 1.3, 0.3), b(5.9, 0.6, 0.18, 0.18), // Schreibtisch, Akten, Bank, Telefone, Eimer
  ];
  for (const s of [-1, 1]) {
    out.push(b(WING_X, s * BARS_Z, 11, 0.09)); // Gitterfronten über die ganze Länge
    for (let k = 0; k <= 5; k++) out.push(b(WING_X - 7 + k * CELL_W, s * 4.05, 0.1, 1.55)); // Trennwände
  }
  out.push(b(MY_CELL.x - 1.24, -4.5, 0.46, 1.02), b(MY_CELL.x + 1.5, -3.9, 0.26, 0.66), b(MY_CELL.x + 0.35, -5.25, 0.45, 0.4)); // Bett, Waschbecken mit Toilette, Wandtisch
  return out;
}
