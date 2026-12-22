import { CELL, BLOCK, ROAD, CHUNK_CELLS, CHUNK_SIZE } from './dims';
import { filterProps } from './propFilter';
import { hashCoords } from './rng';
import { overpassAxis } from './overpass';
import { isCityChunk } from './terrain';
import { RAIL_J } from './rail';
import { RIVER_I, RIVER_J0, RIVER_J1 } from './river';
import type { ChunkData } from './city';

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
export const SPECIAL_BLOCKS: readonly (readonly [number, number])[] = [[-3, -2], [4, -5], [2, -2], [2, 1], [0, 0], [-5, 1], [-11, 6], [-10, 10], [3, 2], [-7, -3], [-8, -7], [-4, 8], [-2, -3]];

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

interface Rect { x: number; z: number; w: number; d: number }
const within = (r: Rect, m: number) => (o: { x: number; z: number }) => Math.abs(o.x - r.x) < r.w / 2 + m && Math.abs(o.z - r.z) < r.d / 2 + m;

/** Gesimse, Sockel, Dächer, Türen und Schilder eines entfernten Hauses mit entfernen (sonst schweben sie über dem leeren Grundstück). */
function clearOrphans(data: ChunkData, b: Rect) {
  const on = within(b, 0.6), face = within(b, 0.2), door = within(b, 1.5), entry = within(b, 2.2); // Türpunkte liegen bis 1,9 m vor der Wand
  data.towers = data.towers.filter((o) => !on(o));
  data.roofs = data.roofs.filter((o) => !on(o));
  data.trims = data.trims.filter((o) => !on(o));
  data.gables = data.gables.filter((o) => !on(o));
  data.antennas = data.antennas.filter((o) => !on(o));
  data.awnings = data.awnings.filter((o) => !door(o));
  data.labels = data.labels.filter((o) => !face(o));
  data.shops = data.shops.filter((o) => !entry(o));
}

/** Räumt ein Sondergrundstück vollständig. */
function clearSite(data: ChunkData, s: Rect) {
  const on = within(s, 0.4), near = within(s, 2.4);
  data.buildings = data.buildings.filter((o) => !on(o));
  clearOrphans(data, s);
  data.colliders = data.colliders.filter((o) => !on(o));
  data.glows = data.glows.filter((o) => !near(o));
  data.labels = data.labels.filter((o) => !near(o));
  data.parking = data.parking.filter((o) => !on(o));
  filterProps(data, (o) => !on(o));
}

/** Kleiner Platz auf dem frei gewordenen Grundstück: Bäume und Hindernisse hier, Beete und Bänke zeichnet `world/lotScene.ts`. */
function addPlaza(data: ChunkData, b: Rect, stair: number) {
  const side = stair < b.x ? 1 : -1; // Treppe links: Beet rechts
  data.sites.push({ kind: 'plaza', x: b.x, z: b.z, w: b.w, d: b.d, seed: hashCoords(Math.round(b.x), Math.round(b.z), 577), stair: side });
  const bed = b.x + side * (b.w / 2 - PLAZA_BED / 2);
  for (const k of [-1, 1]) {
    const z = b.z + k * b.d * 0.27;
    data.trees.push({ x: bed, z, s: 0.95, kind: 1 });
    data.colliders.push({ x: bed, z, r: 0.3, h: 3 }, { x: bed - side * (PLAZA_BED / 2 + 0.5), z: b.z + k * b.d * 0.27, r: 0.45, h: 0.9 });
  }
}

/** Breite des Beets am Rand eines Platzes. */
export const PLAZA_BED = 3.2;

/** Baut Stufen, Steg, Geländer und Pfeiler (nur die Teile, die in den Chunk (cx, cz) fallen) und räumt Gebäude auf den Treppenflächen ab. */
export function addFootbridges(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const inChunk = (x: number, z: number) => x >= x0 && x < x0 + CHUNK_SIZE && z >= z0 && z < z0 + CHUNK_SIZE;
  const col = (x: number, z: number, r: number, h: number, y: number) => { if (inChunk(x, z)) data.colliders.push({ x, z, r, h, y }); };
  for (let a = 0; a < CHUNK_CELLS; a++) for (let b = -1; b <= CHUNK_CELLS; b++) {
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
    if (!footbridgeAt(i, j)) continue;
    const sx = stegX(i), zc = gapZ(j), hw = FB.width / 2;
    // Gebäude und Zubehör auf den Treppenflächen entfernen (in beiden Blöcken, soweit im Chunk)
    // nur die Blockflächen neben der Straße (die Fahrbahn selbst bleibt unberührt)
    const inRect = (px: number, pz: number) => Math.abs(px - sx) < hw + 2.2 && Math.abs(pz - zc) < FB_REACH + 1.5 && Math.abs(pz - zc) > ROAD / 2;
    const overlaps = (o: { x: number; z: number; w: number; d: number }) => Math.abs(o.x - sx) < o.w / 2 + hw + 1.2 && Math.abs(o.z - zc) < o.d / 2 + FB_REACH + 1;
    const gone = data.buildings.filter((o) => inChunk(o.x, o.z) && overlaps(o));
    data.buildings = data.buildings.filter((o) => !gone.includes(o));
    for (const s of data.sites) if (s.kind !== 'plaza' && s.kind !== 'steg' && overlaps(s)) clearSite(data, s); // Baustelle, Schrottplatz oder Parkplatz unter der Treppe
    data.sites = data.sites.filter((s) => s.kind === 'plaza' || s.kind === 'steg' || !overlaps(s));
    for (const o of gone) { clearOrphans(data, o); if (o.row && o.w > 7 && o.d > 7) addPlaza(data, o, sx); }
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

    // Sichtbares Bauwerk: `world/deckDetail.ts` (ein Netz im Chunk der Stegmitte); hier Hindernisse und Licht
    if (inChunk(sx, zc)) {
      data.sites.push({ kind: 'steg', x: sx, z: zc, w: FB.width, d: 2 * FB_REACH, seed: 0 });
      data.glows.push({ x: sx, y: FB_DECK + 3.0, z: zc, w: 0.25, h: 0.06, d: FB.flat * 2 - 1, color: 0xeef3f6 });
    }
    for (const sl of [-1, 1]) {
      for (const sd of [-1, 1]) for (let n = 0; n < FB.steps; n += 2) col(sx + sl * (hw + 0.25), zc + sd * (FB_REACH - FB.run * (n + 0.5)), 0.5, 1.0, SIDEWALK_H + (n + 1) * FB.rise);
      for (let s = -FB.flat; s <= FB.flat + 0.01; s += 2) col(sx + sl * (hw + 0.25), zc + s, 0.5, 1.1, FB_DECK);
    }
    for (const sd of [-1, 1]) col(sx, zc + sd * (ROAD / 2 + 0.35), 0.55, FB_DECK - 0.5, 0); // Pfeiler
    // Schild am Aufgang
    for (const sd of [-1, 1]) if (data.labels && inChunk(sx, zc + sd * (FB_REACH + 0.3))) data.labels.push({ x: sx, y: SIDEWALK_H + 2.1, z: zc + sd * (FB_REACH + 0.3), ry: sd > 0 ? 0 : Math.PI, w: 2.2, h: 0.4, text: 'FUSSGÄNGERBRÜCKE', style: 'poster' });
  }
}
