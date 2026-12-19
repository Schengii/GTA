import { ZOB_BAYS, ZOB_X0, ZOB_Z0 } from '../world/busStation';

/**
 * Wege der Linienbusse am Busbahnhof (rein): Einfahrt von der Nordstraße (Spur Richtung Osten) durch das Tor zwischen den
 * Schildpfosten, vorwärts an der Buchtreihe entlang, rückwärts in die Bucht (Nase nach Norden), Ausfahrt vorwärts durch das
 * Tor und zurück auf die Nordspur. Die Busse werden entlang dieser Punkte geführt (`traffic/zobTerminal.ts`).
 */

export interface Pt { x: number; z: number }
export interface ZobPath {
  /** Punkte ab dem Beginn des Wegs (vorwärts, dann `rev` Punkte rückwärts am Ende). */
  pts: Pt[]; rev: number;
}

/** Nordspur (Richtung Osten) und Torspuren: Einfahrt Richtung Süden links vom Tormittel, Ausfahrt rechts davon. */
export const ZOB_LANE_Z = ZOB_Z0 - 3.5;
const GATE_X = (ZOB_BAYS[1].x + ZOB_BAYS[2].x) / 2 + 3.8;
export const ZOB_IN_X = GATE_X - 2.6, ZOB_OUT_X = GATE_X + 2.6;
/** Fahrgasse vor den Buchten (z, nördlich der Inseln) und Kurve von der Nordspur ins Tor. */
const ROW_Z = ZOB_Z0 + 8.5;
const ARC_R = 8;
export const ZOB_ARC_X = ZOB_IN_X - ARC_R;
/** Ab hier (m vor dem Kreisbogen) übernimmt der Busbahnhof den Bus. */
export const ZOB_TAKE_X = ZOB_ARC_X - 8;

const bez = (a: Pt, b: Pt, c: Pt, n = 5): Pt[] => Array.from({ length: n }, (_, i) => {
  const t = (i + 1) / n, u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, z: u * u * a.z + 2 * u * t * b.z + t * t * c.z };
});

/**
 * Weg von der Nordspur (Bus bei x) in die Bucht k und die Zahl der Rückwärtspunkte am Ende. Der Bus fährt immer nach Westen an
 * der Bucht vorbei und setzt von Westen zurück hinein: Die Inseln der Steige liegen östlich der Buchten.
 */
export function pathIn(k: number, fromX: number): ZobPath {
  const bay = ZOB_BAYS[k];
  const pts: Pt[] = [{ x: Math.min(fromX, ZOB_ARC_X) + 0.5, z: ZOB_LANE_Z }, { x: ZOB_ARC_X, z: ZOB_LANE_Z }];
  for (let a = 15; a <= 90; a += 15) { const r = (a * Math.PI) / 180; pts.push({ x: ZOB_ARC_X + ARC_R * Math.sin(r), z: ZOB_LANE_Z + ARC_R - ARC_R * Math.cos(r) }); }
  pts.push({ x: ZOB_IN_X, z: ZOB_LANE_Z + ARC_R + 1 });
  const stopX = Math.max(ZOB_X0 + 2, Math.min(bay.x - 5, ZOB_IN_X - 5));
  pts.push(...bez({ x: ZOB_IN_X, z: ZOB_LANE_Z + ARC_R + 1 }, { x: ZOB_IN_X, z: ROW_Z }, { x: ZOB_IN_X - 3.5, z: ROW_Z }, 4));
  for (let x = ZOB_IN_X - 6.5; x > stopX + 0.5; x -= 3) pts.push({ x, z: ROW_Z });
  pts.push({ x: stopX, z: ROW_Z });
  const back = [...bez({ x: stopX, z: ROW_Z }, { x: bay.x, z: ROW_Z }, { x: bay.x, z: bay.z - 5 }, 6), { x: bay.x, z: bay.z - 2.5 }, { x: bay.x, z: bay.z }];
  return { pts: [...pts, ...back], rev: back.length };
}

/** Weg aus der Bucht k vorwärts durch das Tor auf die Nordspur (Richtung Osten). */
export function pathOut(k: number): ZobPath {
  const bay = ZOB_BAYS[k], xo = ZOB_OUT_X;
  const pts: Pt[] = [{ x: bay.x, z: bay.z - 6 }];
  pts.push(...bez({ x: bay.x, z: ROW_Z + 1.5 }, { x: bay.x, z: ROW_Z - 1 }, { x: bay.x + (xo - bay.x) * 0.5, z: ROW_Z - 2.5 }, 4));
  pts.push(...bez({ x: bay.x + (xo - bay.x) * 0.5, z: ROW_Z - 2.5 }, { x: xo, z: ROW_Z - 4 }, { x: xo, z: ZOB_Z0 + 3 }, 4));
  pts.push({ x: xo, z: ZOB_Z0 + 0.5 });
  pts.push(...bez({ x: xo, z: ZOB_Z0 + 0.5 }, { x: xo, z: ZOB_LANE_Z }, { x: xo + 6, z: ZOB_LANE_Z }, 5));
  pts.push({ x: xo + 10, z: ZOB_LANE_Z }, { x: xo + 14, z: ZOB_LANE_Z });
  return { pts, rev: 0 };
}
