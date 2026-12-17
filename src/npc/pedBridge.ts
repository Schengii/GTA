import { BLOCK, ROAD } from '../world/dims';
import { OP, OP_REACH, overpassAxis, overpassCenter, profileAt } from '../world/overpass';
import { FB, FB_REACH, fbProfile, footbridgeAt, gapZ } from '../world/footbridge';
import { CELL } from '../world/dims';

/**
 * Passanten auf Überführungen: Ein Fußgänger, der auf dem Gehwegraster (pedGraph) am Ende einer Rampe losgeht,
 * kann auf die Brücke steigen, sie überqueren und am anderen Ende wieder ins Raster zurückkehren.
 * Rein geometrisch, ohne Zufall; die Entscheidung trifft PedestrianManager.
 */
const INSET = 0.75;
/** Abstand der Knoten am Rampenende bzw. an der Kreuzung von der Straßenmitte (m). */
const S_FAR = ROAD / 2 + BLOCK - INSET;
const S_NEAR = ROAD / 2 + INSET;
export const EDGE_LEN = S_FAR - S_NEAR;
/** Kantenfortschritt, bei dem man vom Raster auf die Rampe wechselt (Brückenanfang), und der Rückweg-Wert am anderen Ende (Überführung). */
export const BOARD_T = (S_FAR - OP_REACH) / EDGE_LEN;
export const EXIT_T = 1 - BOARD_T;
/** Dasselbe für die Fußgängerbrücke: Treppenanfang liegt FB_REACH von der Straßenmitte entfernt. */
const FOOT_BOARD_T = (S_FAR - FB_REACH) / EDGE_LEN;
/** Seitenabstand auf dem Brückengehweg. */
const DECK_LAT = OP.half - 1.65;

export interface BridgePlan {
  /** 'road' = Überführung einer Hauptstraße, 'foot' = Fußgängerbrücke mit Treppen. */
  kind: 'road' | 'foot';
  /** Halbe Länge bis zum Ende der Rampe bzw. Treppe, und Kantenfortschritt beim Betreten und beim Rückweg. */
  reach: number; boardT: number; exitT: number;
  axis: 'x' | 'z';
  i: number; j: number;
  /** Laufrichtung längs der Achse (+1 = steigende Koordinate). */
  dir: 1 | -1;
  /** Seite des Gehwegs (-1 = kleinere Koordinate quer zur Achse). */
  side: -1 | 1;
  /** Kante, auf der man hinter der Brücke weitergeht (Knoten bei der Kreuzung → Knoten am Rampenende). */
  exit: { ni: number; nj: number; ti: number; tj: number };
}

/** Beginnt die Kante (ni,nj) → (ti,tj) am Rampenende einer Überführung und führt zur Kreuzung hin? */
export function bridgePlanFor(ni: number, nj: number, ti: number, tj: number): BridgePlan | null {
  // Nord-Süd-Hauptstraße (Achse z): Spalte 2i+1 / 2i+2, Kante läuft in z
  if (ni === ti && Math.abs(tj - nj) === 1) {
    const i = ni % 2 === 0 ? (ni - 2) / 2 : (ni - 1) / 2; // Block links der Straße
    const side: -1 | 1 = ni === 2 * i + 1 ? -1 : 1;
    if (ni !== 2 * i + 1 && ni !== 2 * i + 2) return null;
    // Start am südlichen Ende (nj = 2j, Ziel 2j+1) oder am nördlichen (nj = 2j+3, Ziel 2j+2)
    for (const [j, dir] of [[Math.floor(nj / 2), 1], [Math.floor((nj - 3) / 2), -1]] as const) {
      if (dir === 1 && !(nj === 2 * j && tj === 2 * j + 1)) continue;
      if (dir === -1 && !(nj === 2 * j + 3 && tj === 2 * j + 2)) continue;
      if (overpassAxis(i, j) !== 'z') continue;
      return { kind: 'road', reach: OP_REACH, boardT: BOARD_T, exitT: EXIT_T, axis: 'z', i, j, dir, side, exit: dir === 1 ? { ni, nj: 2 * j + 2, ti: ni, tj: 2 * j + 3 } : { ni, nj: 2 * j + 1, ti: ni, tj: 2 * j } };
    }
  }
  // Ost-West-Hauptstraße (Achse x): Zeile 2j+1 / 2j+2, Kante läuft in x
  if (nj === tj && Math.abs(ti - ni) === 1) {
    const j = nj % 2 === 0 ? (nj - 2) / 2 : (nj - 1) / 2;
    if (nj !== 2 * j + 1 && nj !== 2 * j + 2) return null;
    const side: -1 | 1 = nj === 2 * j + 1 ? -1 : 1;
    for (const [i, dir] of [[Math.floor(ni / 2), 1], [Math.floor((ni - 3) / 2), -1]] as const) {
      if (dir === 1 && !(ni === 2 * i && ti === 2 * i + 1)) continue;
      if (dir === -1 && !(ni === 2 * i + 3 && ti === 2 * i + 2)) continue;
      if (overpassAxis(i, j) !== 'x') continue;
      return { kind: 'road', reach: OP_REACH, boardT: BOARD_T, exitT: EXIT_T, axis: 'x', i, j, dir, side, exit: dir === 1 ? { ni: 2 * i + 2, nj, ti: 2 * i + 3, tj: nj } : { ni: 2 * i + 1, nj, ti: 2 * i, tj: nj } };
    }
  }
  return footPlanFor(ni, nj, ti, tj);
}

/** Fußgängerbrücke: Kante in z-Richtung am linken Blockrand (Spalte 2i), die zur Straße j hin läuft. */
function footPlanFor(ni: number, nj: number, ti: number, tj: number): BridgePlan | null {
  if (ni !== ti || ni % 2 !== 0 || Math.abs(tj - nj) !== 1) return null;
  const i = ni / 2;
  for (const [j, dir] of [[Math.floor(nj / 2), 1], [Math.floor((nj - 3) / 2), -1]] as const) {
    if (dir === 1 && !(nj === 2 * j && tj === 2 * j + 1)) continue;
    if (dir === -1 && !(nj === 2 * j + 3 && tj === 2 * j + 2)) continue;
    if (!footbridgeAt(i, j)) continue;
    return { kind: 'foot', reach: FB_REACH, boardT: FOOT_BOARD_T, exitT: 1 - FOOT_BOARD_T, axis: 'z', i, j, dir, side: -1, exit: dir === 1 ? { ni, nj: 2 * j + 2, ti: ni, tj: 2 * j + 3 } : { ni, nj: 2 * j + 1, ti: ni, tj: 2 * j } };
  }
  return null;
}

/** Überführung, auf deren Deck (x, z) in Höhe y liegt, mit Laufrichtung (Standard: zum näheren Ende); sonst null. */
export function bridgeAt(x: number, z: number, y: number, dir?: 1 | -1): { plan: BridgePlan; s: number } | null {
  const o = overpassCenter(0, 0), ci = Math.round((x - o.x) / CELL), cj = Math.round((z - o.z) / CELL);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    if (i !== ci && j !== cj) continue;
    const axis = overpassAxis(i, j), c = overpassCenter(i, j);
    if (!axis) continue;
    const s = axis === 'z' ? z - c.z : x - c.x, lat = axis === 'z' ? x - c.x : z - c.z, h = profileAt(s);
    if (Math.abs(lat) > OP.half + 0.3 || h < 0.6 || Math.abs(h - y) > 1.3) continue;
    return { plan: bridgePlanOn(i, j, axis, lat < 0 ? -1 : 1, dir ?? (s < 0 ? -1 : 1)), s };
  }
  return null;
}

/** Plan für einen Gang über die Überführung (i, j) auf der Seite `side` in Richtung `dir`. */
export function bridgePlanOn(i: number, j: number, axis: 'x' | 'z', side: -1 | 1, dir: 1 | -1): BridgePlan {
  const across = 2 * (axis === 'z' ? i : j) + (side < 0 ? 1 : 2), from = 2 * (axis === 'z' ? j : i) + (dir === 1 ? 0 : 3);
  return (axis === 'z' ? bridgePlanFor(across, from, across, from + dir) : bridgePlanFor(from, across, from + dir, across))!;
}

/** Überführungen mit Mitte höchstens `r` m von (x, z). */
export function bridgesNear(x: number, z: number, r: number): { i: number; j: number; axis: 'x' | 'z'; x: number; z: number }[] {
  const o = overpassCenter(0, 0), ci = Math.round((x - o.x) / CELL), cj = Math.round((z - o.z) / CELL), n = Math.ceil(r / CELL), out = [];
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
    const c = overpassCenter(i, j), axis = Math.hypot(c.x - x, c.z - z) <= r ? overpassAxis(i, j) : null;
    if (axis) out.push({ i, j, axis, x: c.x, z: c.z });
  }
  return out;
}

/** Startwert von s (Abstand zur Brückenmitte längs der Achse) beim Betreten. */
export const boardS = (plan: BridgePlan) => -plan.dir * plan.reach;

/** Weltposition und Höhe bei Abstand s zur Brückenmitte; am Rampenende liegt der Gehweg wie im Raster außen am Block. */
export function bridgePos(plan: BridgePlan, s: number) {
  if (plan.kind === 'foot') { // vom Knoten (0,75 m) zur Stegmitte hinüberschwenken, auf den Stufen laufen
    const u = Math.max(0, Math.min(1, (plan.reach - Math.abs(s)) / 3));
    return { x: plan.i * CELL + 0.75 + (FB.x - 0.75) * u, z: gapZ(plan.j) + s, y: Math.max(0.25, fbProfile(s)) };
  }
  const c = overpassCenter(plan.i, plan.j);
  const u = Math.max(0, Math.min(1, (OP_REACH - Math.abs(s)) / 6));
  const lat = plan.side * (S_NEAR + (DECK_LAT - S_NEAR) * u);
  const y = Math.max(0.25, profileAt(s));
  return plan.axis === 'z' ? { x: c.x + lat, z: c.z + s, y } : { x: c.x + s, z: c.z + lat, y };
}
