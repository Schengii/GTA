import type { ChunkData } from './city';
import { CELL } from './dims';
import { filterProps } from './propFilter';
import { isMainLine } from './network';
import { OP, OP_REACH, overpassAxis, overpassCenter, overpassHeight, profileAt } from './overpass';
import { BRIDGE_HALF, BRIDGE_WIDTH, bridgeNear, terrainHeight } from './terrain';
import { FB, FB_REACH, fbProfile, footbridgeAt, gapZ, stegX } from './footbridge';
import { harborPush, leafPush } from './harborSpot';

/**
 * Massive Rampen und Treppen von Überführungen und Fußgängerbrücken als Hindernis (Parkhausrampe: `deckRampPush` in city.ts).
 * `groundHeight` hebt jeden auf eine Fläche bis STEP über ihm; ohne diese Sperre lief man vom Boden aus in den Hohlraum
 * unter der Rampe und sprang dort, wo sie niedrig wird, oben heraus. Rein.
 */
export interface Push { x: number; z: number }
/** Bis zu dieser Höhe steigt man auf eine Fläche (wie in `groundHeight`); darüber ist die Rampe eine Wand. */
export const STEP = 1.5;

/**
 * Keil längs der Achse s: massiv von `from` bis `to` (Abstand zur Mitte, die Höhe fällt nach außen), halbe Breite `half`.
 * Liefert die kürzeste Verschiebung (quer, längs) aus dem Keil, in der Höhe y mit Radius r, sonst null.
 */
export function wedgePush(lat: number, s: number, y: number, r: number, half: number, from: number, to: number, height: (a: number) => number): [number, number] | null {
  const a = Math.abs(s), side = half + r - Math.abs(lat), inner = a - (from - r);
  if (side <= 0 || inner <= 0 || a >= to || height(Math.max(a, from + 1e-3)) <= y + STEP) return null;
  return side < inner ? [(lat < 0 ? -1 : 1) * side, 0] : [0, (s < 0 ? 1 : -1) * inner];
}

/** Freie Höhe unter einer Umlandbrücke, unter der die Böschung zur Wand wird (sonst hebt `groundHeight` von unten aufs Deck). */
export const MIN_HEADROOM = 2;
function bankPush(x: number, z: number, y: number, r: number): Push | null {
  const b = bridgeNear(z, BRIDGE_WIDTH / 2 + r);
  if (!b) return null;
  const dx = x - b.xc, a = Math.abs(dx);
  if (a > BRIDGE_HALF || y > b.deck - 0.6) return null; // oben auf dem Deck oder daneben
  const low = (d: number) => b.deck - terrainHeight(b.xc + Math.sign(dx) * d, z);
  if (low(a) >= MIN_HEADROOM || low(a) <= STEP) return null; // genug Platz, oder man steht schon an der Deckkante
  let d = a;
  while (d > 0 && a - d < 3 && low(d) < MIN_HEADROOM) d -= 0.1;
  const side = BRIDGE_WIDTH / 2 + r - Math.abs(z - b.zr);
  return side < a - d ? { x: 0, z: (z < b.zr ? -1 : 1) * side } : { x: -Math.sign(dx) * (a - d), z: 0 };
}

/** Steckt die Mitte eines Fahrzeugs tief in einer Überführungsrampe (dort erzeugt oder hingesetzt)? Dann gehört es oben auf die Fahrbahn. */
export const buriedInRamp = (x: number, z: number, y: number) => overpassHeight(x, z) > y + STEP && !!rampPush(x, z, y, -2);

/** Verschiebung aus der Rampe einer Überführung oder der Treppe einer Fußgängerbrücke (Höhe y, Radius r), sonst null. */
export function rampPush(x: number, z: number, y: number, r: number): Push | null {
  const wild = harborPush(x, z, y, r) ?? leafPush(x, z, y, r) ?? bankPush(x, z, y, r);
  if (wild) return wild;
  const o = overpassCenter(0, 0), ci = Math.round((x - o.x) / CELL), cj = Math.round((z - o.z) / CELL), c = overpassCenter(ci, cj);
  const near = OP.half + r, lx = x - c.x, lz = z - c.z;
  if (Math.abs(lx) < near && isMainLine(ci)) for (const dj of [0, lz > 0 ? 1 : -1]) {
    if (Math.abs(lz - dj * CELL) >= OP_REACH || overpassAxis(ci, cj + dj) !== 'z') continue;
    const p = wedgePush(lx, lz - dj * CELL, y, r, OP.half, OP.flat, OP_REACH, profileAt);
    if (p) return { x: p[0], z: p[1] };
  }
  if (Math.abs(lz) < near && isMainLine(cj)) for (const di of [0, lx > 0 ? 1 : -1]) {
    if (Math.abs(lx - di * CELL) >= OP_REACH || overpassAxis(ci + di, cj) !== 'x') continue;
    const p = wedgePush(lz, lx - di * CELL, y, r, OP.half, OP.flat, OP_REACH, profileAt);
    if (p) return { x: p[1], z: p[0] };
  }
  const i = Math.floor(x / CELL), w = x - stegX(i);
  if (Math.abs(w) < FB.width / 2 + r) {
    const j = Math.round((z - gapZ(0)) / CELL), s = z - gapZ(j);
    if (Math.abs(s) < FB_REACH && footbridgeAt(i, j)) {
      const p = wedgePush(w, s, y, r, FB.width / 2, FB.flat, FB_REACH, fbProfile);
      if (p) return { x: p[0], z: p[1] };
    }
  }
  return null;
}

/** Entfernt Straßenmöbel, das im massiven Teil einer Überführungsrampe steckt: man stieße auf der Fahrbahn gegen Unsichtbares. Läuft zuletzt. */
export function clearRamps(data: ChunkData) {
  const buried = (o: { x: number; z: number; y?: number }) => { const h = overpassHeight(o.x, o.z); return h > 0 && h < OP.h && (o.y ?? 0.25) < h - 0.01; };
  if (!data.colliders.some(buried) && !data.props.some(buried)) return;
  filterProps(data, (o) => o.w > 3 || o.d > 3 || o.h >= 2 || !buried(o)); // lange Streifen und Wartehallen ragen über den Rand hinaus
  data.colliders = data.colliders.filter((o) => !buried(o));
}
