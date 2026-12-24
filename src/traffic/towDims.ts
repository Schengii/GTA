/**
 * Maße der Hubbrille (rein), passend zu `scripts/blender/abschleppen.py`: Ein Klapparm am Rahmenende trägt den Ausleger, an dessen Ende
 * ein drehbarer Querträger mit zwei Radgabeln. Koordinaten des Fahrzeugs: z nach vorn, y nach oben, x nach links.
 */
export interface LiftPose { /** 1 hochgeklappt, 0 ausgeklappt */ fold: number; /** Auszug (m) */ reach: number; /** Gabeln: 0 zu, 1 offen, 2 nach vorn gelegt */ fork: number; /** 0 am Boden, 1 Fahrhöhe */ lift: number; /** Lage der Gabeln auf dem Querträger (m ab der Mitte) */ side: number }
export interface LiftMount {
  /** Gelenk des Klapparms. */ y: number; z: number;
  /** Hinterkante des Fahrzeugs: So weit reicht der Aufbau über das Gelenk hinaus. */ tail: number;
  /** Weg, um den der Ausleger das Wrack heranzieht (m). */ pull: number;
  /** Bedienpult: Außenseite, Höhe der Hebel und Längsposition. */ desk: { x: number; y: number; z: number };
  /** Stellung bei der Fahrt ohne Wrack. */ rest: LiftPose;
}
/** Kleiner Abschlepper (Pickup): Hubbrille klappt hinter dem Kran nach oben. */
export const SMALL_LIFT: LiftMount = { y: 0.42, z: -2.5, tail: -2.65, pull: 1.0, desk: { x: 1.07, y: 1.18, z: -2.03 }, rest: { fold: 1, reach: 0, fork: 0, lift: 0.35, side: 0.72 } };
/** Großer Abschlepper: Hubbrille für das zweite Wrack steckt eingezogen unter der Ladefläche. */
export const FLAT_LIFT: LiftMount = { y: 0.42, z: -4.4, tail: -5.1, pull: 0.6, desk: { x: 1.29, y: 0.76, z: -0.85 }, rest: { fold: 0, reach: 0, fork: 2, lift: 1, side: 0.72 } };
/** Querträger bei eingezogenem Ausleger hinter dem Gelenk, seine Höhe am Boden und in Fahrhöhe, Winkel des hochgeklappten Arms. */
export const LIFT_BAR = 1.35, BAR_LOW = 0.09, BAR_HIGH = 0.5, FOLD_ANGLE = 1.35;
/** Halbe Dicke der Radrolle und des Querträgers. */
const BAR_R = 0.05;

/** Halber Abstand zwischen Querträger und Radrolle: Das Rad (Radius `r`) liegt dazwischen in der Gabel. */
export const cradleHalf = (r: number) => 0.285 + (r - 0.252) * 0.46;
/** Unterkante des Reifens gegenüber den Stangen, wenn er in der Gabel liegt (negativ: hängt darunter). */
export const cradleDrop = (r: number) => Math.sqrt(Math.max(0, (r + BAR_R) ** 2 - cradleHalf(r) ** 2)) - r;

/** Ein Wrack an der Hubbrille: Überhang vor der gegriffenen Achse, Breite, Radradius. */
export interface Hooked { over: number; width: number; r: number }
/** Auszug (m) auf der Fahrt: gerade so weit, dass die Ecke des Wracks auch in der engsten Kurve nicht an den Abschlepper stößt. */
export const haulReach = (m: LiftMount, w: Hooked) => Math.max(0, m.z - m.tail + 0.15 + Math.hypot(w.over, w.width / 2) - cradleHalf(w.r) - LIFT_BAR);
/** Abstand der gegriffenen Achse hinter der Mitte des Abschleppers beim Unterfahren. */
export const hookDistance = (m: LiftMount, w: Hooked) => -m.z + LIFT_BAR + haulReach(m, w) + m.pull + cradleHalf(w.r);
