/**
 * Maße des Bergungsfahrzeugs mit Kippladefläche (rein). Die Fläche sitzt auf einem Drehpunkt über der Hinterachse (Kippen) und
 * kann auf dem Rahmen nach hinten gleiten (Schieben): Die Hinterkante setzt so auf dem Boden auf, ein Wrack wird per Seilwinde
 * hinaufgezogen. Koordinaten des Fahrzeugs: z nach vorn, y nach oben.
 */
export const FLAT_LENGTH = 9.2, FLAT_WIDTH = 2.5;
/** Drehpunkt der Ladefläche (Höhe und Längsposition im Fahrzeug). */
export const BED_PIVOT = { y: 1.05, z: -3.9 };
/** Ladefläche im Drehpunktsystem: Hinterkante, Vorderkante (Kopfwand), Oberseite über dem Drehpunkt. */
export const BED_REAR = -0.9, BED_FRONT = 6.0, BED_TOP = 0.1;
/** Kippwinkel (rad) und Schiebeweg (m) beim Aufladen: Die Hinterkante liegt dann auf dem Boden. */
export const BED_TILT = 0.4, BED_SLIDE = 1.7;
/** Wo die Seilwinde sitzt (Längsposition im Drehpunktsystem, Höhe über der Fläche) und wo der Fahrer sie bedient. */
export const WINCH = { z: 5.45, y: 0.45 };
/** Bedienpult seitlich am Fahrzeug (Längsposition im Fahrzeug). */
export const CONTROL_Z = -3.2;
/** Abstand der Wrackmitte von der Fahrzeugmitte, bei dem das Wrack mit der Front an der Rampe steht (Wrack der Länge `len`). */
export const flatReach = (len: number) => -bedPoint(BED_REAR, BED_TOP, BED_TILT, BED_SLIDE).z + len / 2 + 0.3;
/** Aufladeweg des Wrackmittelpunkts entlang der Fläche: von der Hinterkante bis zur Endlage (Drehpunktsystem). */
export const LOAD_Z = 3.4;
export const LOAD_PATH = LOAD_Z - BED_REAR;
/** Abstand der Wrackmitte hinter der Fahrzeugmitte, wenn das zweite Wrack am Haken hängt (Wrack der Länge `len`). */
export const flatHitch = (len: number) => FLAT_LENGTH / 2 + 2.2 + len / 2;
/** Lage (im Fahrzeugsystem) eines Punkts der Ladefläche: `zb` entlang der Fläche (Drehpunktsystem), `h` darüber. */
export function bedPoint(zb: number, h: number, tilt: number, slide: number): { z: number; y: number } {
  const zl = zb - slide, c = Math.cos(tilt), s = Math.sin(tilt);
  return { z: BED_PIVOT.z + (-h * s + zl * c), y: BED_PIVOT.y + (h * c + zl * s) };
}
