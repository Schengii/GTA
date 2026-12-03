import { CELL, BLOCK, ROAD, CHUNK_CELLS, CHUNK_SIZE } from './dims';
import { filterProps } from './propFilter';
import { hashCoords } from './rng';
import { overpassAxis } from './overpass';
import { isCityChunk } from './terrain';
import { RAIL_J } from './rail';
import { RIVER_I, RIVER_J0, RIVER_J1 } from './river';
import type { ChunkData, Prop } from './city';

/**
 * Fußgängerbrücken mit Treppen: Über manche Ost-West-Straßen (Lücke j zwischen Block j und j+1) führt am linken Rand der Blockspalte i
 * ein schmaler Steg, zu dem auf beiden Seiten eine Treppe aus zehn Stufen hinaufführt. Die Lage ist rein aus den Koordinaten bestimmt.
 * `footbridgeHeight` liefert die begehbare Fläche (Stufen und Steg) für groundHeight().
 */
export const FB = {
  /** Mitte des Stegs in x, gemessen ab der Blockkante (Fußgängerknoten liegen bei 0,75 m). */
  x: 3.4,
  width: 2.4,
  /** Halbe Länge des ebenen Stegs (über der Straße plus 0,8 m Rand). */
  flat: ROAD / 2 + 0.8,
  steps: 10,
  /** Stufenlänge und Stufenhöhe. */
  run: 1,
  rise: 0.52,
};
export const FB_REACH = FB.flat + FB.steps * FB.run;
const SIDEWALK_H = 0.25;
export const FB_DECK = SIDEWALK_H + FB.steps * FB.rise;

/** Blöcke mit eigenem Aufbau, über die keine Brücke führt (Krankenhaus, Gefängnis, Hauptwache, Makler, Immobilien). */
export const SPECIAL_BLOCKS: readonly (readonly [number, number])[] = [[-3, -2], [4, -5], [2, -2], [2, 1], [0, 0], [-5, 1], [-11, 6], [-10, 10], [3, 2], [-7, -3], [-8, -7], [-4, 8]];

const cache = new Map<string, boolean>();
/** Steht über der Straße j in Blockspalte i eine Fußgängerbrücke? */
export function footbridgeAt(i: number, j: number): boolean {
  const key = `${i},${j}`;
  let v = cache.get(key);
  if (v === undefined) { v = computeAt(i, j); cache.set(key, v); }
  return v;
}

function computeAt(i: number, j: number): boolean {
  if (hashCoords(i, j, 1401) % 100 >= 6) return false;
  if (Math.abs(i) <= 1 && Math.abs(j) <= 1) return false;
  if (Math.abs(j - RAIL_J) <= 1 || (i === RIVER_I && j >= RIVER_J0 - 1 && j <= RIVER_J1)) return false;
  for (const [si, sj] of SPECIAL_BLOCKS) if (si === i && (sj === j || sj === j + 1)) return false;
  if (overpassAxis(i - 1, j) || overpassAxis(i, j) || overpassAxis(i + 1, j) || overpassAxis(i - 1, j - 1) || overpassAxis(i, j - 1) || overpassAxis(i - 1, j + 1) || overpassAxis(i, j + 1)) return false;
  const ci = Math.floor(i / CHUNK_CELLS);
  return isCityChunk(ci, Math.floor(j / CHUNK_CELLS)) && isCityChunk(ci, Math.floor((j + 1) / CHUNK_CELLS));
}

/** Straßenmitte (z) der Lücke j. */
export const gapZ = (j: number) => j * CELL + BLOCK + ROAD / 2;
/** Stegmitte (x) in Blockspalte i. */
export const stegX = (i: number) => i * CELL + FB.x;

/** Höhe des Stegs im Abstand s zur Straßenmitte (flach, dann Stufen), -1 außerhalb. */
export function fbProfile(s: number): number {
  const a = Math.abs(s);
  if (a <= FB.flat) return FB_DECK;
  if (a >= FB_REACH) return -1;
  return SIDEWALK_H + Math.ceil((FB_REACH - a) / FB.run) * FB.rise; // n-te Stufe ab unten
}

/** Begehbare Höhe von Steg und Treppen an (x, z) oder -1. */
export function footbridgeHeight(x: number, z: number): number {
  const i = Math.floor(x / CELL), lx = x - i * CELL;
  if (Math.abs(lx - FB.x) > FB.width / 2) return -1;
  const j = Math.round((z - gapZ(0)) / CELL);
  const s = z - gapZ(j);
  if (Math.abs(s) >= FB_REACH || !footbridgeAt(i, j)) return -1;
  return fbProfile(s);
}

/** Baut Stufen, Steg, Geländer und Pfeiler (nur die Teile, die in den Chunk (cx, cz) fallen) und räumt Gebäude auf den Treppenflächen ab. */
export function addFootbridges(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const inChunk = (x: number, z: number) => x >= x0 && x < x0 + CHUNK_SIZE && z >= z0 && z < z0 + CHUNK_SIZE;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => { if (inChunk(x, z)) data.props.push({ x, y, z, w, h, d, color } as Prop); };
  const col = (x: number, z: number, r: number, h: number, y: number) => { if (inChunk(x, z)) data.colliders.push({ x, z, r, h, y }); };
  for (let a = 0; a < CHUNK_CELLS; a++) for (let b = -1; b <= CHUNK_CELLS; b++) {
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
    if (!footbridgeAt(i, j)) continue;
    const sx = stegX(i), zc = gapZ(j), hw = FB.width / 2;
    // Gebäude und Zubehör auf den Treppenflächen entfernen (in beiden Blöcken, soweit im Chunk)
    // nur die Blockflächen neben der Straße (die Fahrbahn selbst bleibt unberührt)
    const inRect = (px: number, pz: number) => Math.abs(px - sx) < hw + 2.2 && Math.abs(pz - zc) < FB_REACH + 1.5 && Math.abs(pz - zc) > ROAD / 2;
    const overlaps = (o: { x: number; z: number; w: number; d: number }) => Math.abs(o.x - sx) < o.w / 2 + hw + 1.2 && Math.abs(o.z - zc) < o.d / 2 + FB_REACH + 1;
    data.buildings = data.buildings.filter((o) => !(inChunk(o.x, o.z) && overlaps(o)));
    data.towers = data.towers.filter((o) => !inRect(o.x, o.z));
    data.roofs = data.roofs.filter((o) => !inRect(o.x, o.z));
    data.trims = data.trims.filter((o) => !inRect(o.x, o.z));
    data.gables = data.gables.filter((o) => !inRect(o.x, o.z));
    data.antennas = data.antennas.filter((o) => !inRect(o.x, o.z));
    data.awnings = data.awnings.filter((o) => !inRect(o.x, o.z));
    data.shops = data.shops.filter((o) => !inRect(o.x, o.z));
    data.parking = data.parking.filter((o) => !inRect(o.x, o.z));
    data.trees = data.trees.filter((o) => !inRect(o.x, o.z));
    filterProps(data, (o) => !inRect(o.x, o.z));
    data.glows = data.glows.filter((o) => !inRect(o.x, o.z));
    data.lamps = data.lamps.filter((o) => !inRect(o.x, o.z));
    data.colliders = data.colliders.filter((o) => !inRect(o.x, o.z));
    data.labels = data.labels.filter((o) => !inRect(o.x, o.z));

    const concrete = 0x9c9a94, steel = 0x2f5d8a, rail = 0x6f737a, tread = 0xc4c1b7, glass = 0xa9cfe0;
    const C = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => { if (inChunk(x, z)) data.props.push({ x, y, z, w, h, d, color, shape: 'cyl' } as Prop); };
    const glow = (x: number, y: number, z: number, w: number, h: number, d: number) => { if (inChunk(x, z)) data.glows.push({ x, y, z, w, h, d, color: 0xeef3f6 }); };
    // Treppen (massive Blöcke, helle Trittstufen mit gelber Kante) auf beiden Seiten, Handlauf auf Pfosten
    for (const sd of [-1, 1]) for (let n = 0; n < FB.steps; n++) {
      const s = sd * (FB_REACH - FB.run * (n + 0.5)), h = SIDEWALK_H + (n + 1) * FB.rise;
      P(sx, 0, zc + s, FB.width, h, FB.run + 0.02, concrete);
      P(sx, h, zc + s, FB.width - 0.2, 0.04, FB.run - 0.08, tread);
      P(sx, h + 0.01, zc + s - sd * (FB.run / 2 - 0.08), FB.width - 0.3, 0.04, 0.08, 0xe0b62a); // Stufenkante
      for (const sl of [-1, 1]) {
        P(sx + sl * (hw - 0.06), h, zc + s, 0.12, 0.25, FB.run + 0.02, concrete); // Wange
        P(sx + sl * (hw - 0.06), h + 0.95, zc + s, 0.06, 0.06, FB.run + 0.03, rail); // Handlauf
        if (n % 2 === 0) P(sx + sl * (hw - 0.06), h + 0.25, zc + s, 0.05, 0.72, 0.05, rail);
      }
      if (n % 2 === 0) for (const sl of [-1, 1]) col(sx + sl * (hw + 0.25), zc + s, 0.5, 1.0, h);
    }
    // Steg über der Straße: Platte mit blauem Stahlrand, Glasbrüstung mit Pfosten und Handlauf, Dach auf Stützen mit Lichtband
    P(sx, FB_DECK - 0.5, zc, FB.width - 0.2, 0.5, FB.flat * 2, 0x8d8c86);
    for (const sl of [-1, 1]) P(sx + sl * (hw - 0.05), FB_DECK - 0.62, zc, 0.12, 0.66, FB.flat * 2, steel);
    P(sx, FB_DECK, zc, FB.width - 0.2, 0.04, FB.flat * 2, tread);
    for (const sl of [-1, 1]) {
      const ex = sx + sl * (hw - 0.06);
      P(ex, FB_DECK, zc, 0.03, 1.0, FB.flat * 2, glass);
      P(ex, FB_DECK + 1.0, zc, 0.08, 0.06, FB.flat * 2, rail);
      for (let s = -FB.flat; s <= FB.flat + 0.01; s += 2) {
        P(ex, FB_DECK, zc + s, 0.07, 1.0, 0.07, steel);
        col(sx + sl * (hw + 0.25), zc + s, 0.5, 1.1, FB_DECK);
      }
      for (let s = -FB.flat + 0.3; s <= FB.flat; s += 3.4) P(ex, FB_DECK + 1.0, zc + s, 0.08, 1.75, 0.08, steel); // Dachstützen
    }
    P(sx, FB_DECK + 2.75, zc, FB.width + 0.5, 0.1, FB.flat * 2 + 0.6, steel); // Dach
    P(sx, FB_DECK + 2.85, zc, FB.width + 0.3, 0.05, FB.flat * 2 + 0.4, 0xd9dcdf);
    glow(sx, FB_DECK + 2.68, zc, 0.25, 0.06, FB.flat * 2 - 1);
    for (const sd of [-1, 1]) { // Pfeiler an den Straßenrändern: runde Stahlstützen auf Fußplatten
      const pz = zc + sd * (ROAD / 2 + 0.35);
      for (const sl of [-0.55, 0.55]) {
        C(sx + sl, 0, pz, 0.36, FB_DECK - 0.62, 0.36, steel);
        P(sx + sl, 0, pz, 0.6, 0.08, 0.6, 0x7d7b75);
      }
      P(sx, FB_DECK - 0.95, pz, FB.width, 0.33, 0.4, steel); // Querriegel
      col(sx, pz, 0.55, FB_DECK - 0.5, 0);
    }
    // Schild am Aufgang
    for (const sd of [-1, 1]) if (data.labels && inChunk(sx, zc + sd * (FB_REACH + 0.3))) data.labels.push({ x: sx, y: SIDEWALK_H + 2.1, z: zc + sd * (FB_REACH + 0.3), ry: sd > 0 ? 0 : Math.PI, w: 2.2, h: 0.4, text: 'FUSSGÄNGERBRÜCKE', style: 'poster' });
  }
}
