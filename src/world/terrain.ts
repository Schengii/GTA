import { hashCoords } from './rng';
import { BLOCK, CELL, CHUNK_SIZE, ROAD } from './dims';
import { BONN_EAST, Land, bonnLandTeil, bonnNah, bonnCoarse, bonnFade, bonnHeight, bonnSurface, inBonn } from '../bonn/region';

/**
 * Gelände und Gebiete (rein, deterministisch).
 * Die Stadt liegt in der Mitte (flach). Außerhalb ihres unregelmäßigen Randes liegen Gebiete in festen Richtungen:
 * Osten Wüste, Süden Strand und Meer, Westen und Norden Hügelland. Die Hauptlinien des Rasters setzen sich
 * als Landstraßen fort (alle WILD_ROAD_EVERY Zellen).
 */
export const SEA_LEVEL = -1.5;
export const WILD_ROAD_EVERY = 6;
export const WILD_ROAD_SPACING = WILD_ROAD_EVERY * CELL;
/** Mitte der Straße innerhalb einer Zelle (siehe city.ts). */
export const ROAD_OFFSET = BLOCK + ROAD / 2;
export const WILD_ROAD_HALF = 4.5;

export type Biome = 'city' | 'beach' | 'sea' | 'desert' | 'hills';

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- Rauschen ----
const rnd = (ix: number, iz: number, seed: number) => (hashCoords(ix, iz, seed) >>> 8) / 16777216;
function vnoise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(rnd(ix, iz, seed), rnd(ix + 1, iz, seed), ux), lerp(rnd(ix, iz + 1, seed), rnd(ix + 1, iz + 1, seed), ux), uz);
}
/** Fraktales Rauschen, Wert etwa in [0, 1]. */
export function fbm(x: number, z: number, seed: number, octaves = 3) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) { sum += vnoise(x * f, z * f, seed + o * 17) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
  return sum / norm;
}

// ---- Stadtrand ----
/** Stadtradius in Chunks je Richtung (unregelmäßig). */
/** Verkleinerung der Stadt (2026-12-09, Wunsch: ein Drittel kleiner); der Kern (d < 3,2 Chunks) bleibt in jedem Fall Stadt. */
export const CITY_SCALE = 0.7;
const cityRadius = (a: number) => CITY_SCALE * (5.2 + 1.1 * Math.sin(3 * a + 0.7) + 0.7 * Math.sin(5 * a + 2.1));

/** Gehört der Chunk zur Stadt (Raster mit Häusern) statt zur Wildnis? */
const cityChunkMemo = new Map<number, boolean>();
export function isCityChunk(cx: number, cz: number): boolean {
  const key = (cx + 8192) * 16384 + (cz + 8192);
  let v = cityChunkMemo.get(key);
  if (v === undefined) {
    const x = cx + 0.5, z = cz + 0.5;
    const d = Math.hypot(x, z);
    v = d < 3.2 || d < cityRadius(Math.atan2(z, x));
    cityChunkMemo.set(key, v);
  }
  return v;
}

/** Stadt-Chunks im Umkreis von drei Chunks je Chunkzelle (flach: cx, cz, ...), einmal berechnet: distToCity ist der Kern jeder Geländehöhe. */
const nearCityCache = new Map<number, number[]>();
function nearCityChunks(cx0: number, cz0: number): number[] {
  const key = (cx0 + 8192) * 16384 + (cz0 + 8192);
  let l = nearCityCache.get(key);
  if (!l) {
    l = [];
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (isCityChunk(cx0 + dx, cz0 + dz)) l.push(cx0 + dx, cz0 + dz);
    nearCityCache.set(key, l);
  }
  return l;
}

/** Abstand in Metern zur nächsten Stadt-Chunkfläche (0 innerhalb der Stadt). */
export function distToCity(x: number, z: number): number {
  const cx0 = Math.floor(x / CHUNK_SIZE), cz0 = Math.floor(z / CHUNK_SIZE);
  if (isCityChunk(cx0, cz0)) return 0;
  let best = Infinity;
  const near = nearCityChunks(cx0, cz0);
  for (let n = 0; n < near.length; n += 2) {
    const cx = near[n], cz = near[n + 1];
    const rx = Math.max(cx * CHUNK_SIZE - x, 0, x - (cx + 1) * CHUNK_SIZE);
    const rz = Math.max(cz * CHUNK_SIZE - z, 0, z - (cz + 1) * CHUNK_SIZE);
    best = Math.min(best, Math.hypot(rx, rz));
  }
  return best === Infinity ? 1e6 : best;
}

// ---- Gebiete ----
export interface Weights { desert: number; sea: number; hills: number }
const BONN_WEIGHTS: Weights = { desert: 0, sea: 0, hills: 1 };
export function biomeWeights(x: number, z: number): Weights {
  const near = x < BONN_EAST ? bonnFade(x, z) : 1; if (near <= 0) return BONN_WEIGHTS; // rings um Bonn liegt echtes Hügelland, kein Meer
  const a = Math.atan2(z, x) + (fbm(x * 0.0008, z * 0.0008, 11, 2) - 0.5) * 1.1;
  const c = (t: number) => Math.max(0, Math.cos(a - t)) ** 3;
  const east = c(0), south = c(Math.PI / 2), hills = c(Math.PI) + c(-Math.PI / 2);
  const sum = east + south + hills || 1;
  return { desert: (east / sum) * near, sea: (south / sum) * near, hills: 1 - (1 - hills / sum) * near };
}

/** Abstand zur nächsten Landstraße-Mittellinie (entlang der Achsen). */
export function roadDistance(x: number, z: number): number {
  if (bonnNah(x, z)) return 1e9; // Bonn hat eigene Straßen, sein Umland keine
  const m = (v: number) => { const r = (((v - ROAD_OFFSET) % WILD_ROAD_SPACING) + WILD_ROAD_SPACING) % WILD_ROAD_SPACING; return Math.min(r, WILD_ROAD_SPACING - r); };
  return Math.min(m(x), m(z));
}

const hillLow = (x: number, z: number) => 4 + 55 * Math.pow(fbm(x * 0.0014, z * 0.0014, 21, 2), 2.2);
const hillDetail = (x: number, z: number) => (fbm(x * 0.012, z * 0.012, 22, 3) - 0.5) * 16;
const desertLow = (x: number, z: number) => 1 + 7 * fbm(x * 0.0012, z * 0.0012, 32, 2);
/** Dünen: weiche Kämme (Wellenlänge um 90 m), durch langwelliges Rauschen verbogen und nach Windrichtung gestreckt. */
const duneRidge = (x: number, z: number) => {
  const warp = fbm(x * 0.004, z * 0.004, 34, 2) * 6;
  const ph = (x * 0.8 + z * 0.6) / 28 + warp;
  const s = 1 - Math.abs(Math.sin(ph));
  return s * s * (0.4 + 0.9 * fbm(x * 0.003, z * 0.003, 35, 2));
};
const desertDetail = (x: number, z: number) => (fbm(x * 0.012, z * 0.006, 33, 2) - 0.5) * 5 + duneRidge(x, z) * 3.8;
const seaDepth = (dist: number, x: number, z: number) => Math.max(-14, -0.0105 * dist - 0.00002 * dist * dist + (dist < 160 ? (fbm(x * 0.02, z * 0.02, 41, 2) - 0.5) * 0.9 * smooth(0, 40, dist) : 0));

/** Grundhöhe der Wildnis ohne Landstraßen-Einebnung und ohne Sonderbauten (low = nur langwellig). */
function baseHeights(x: number, z: number, dist: number, w: Weights) {
  const edge = smooth(0, 260, dist);
  const land = (w.hills * hillLow(x, z) + w.desert * desertLow(x, z)) * edge;
  const detail = (w.hills * hillDetail(x, z) + w.desert * desertDetail(x, z)) * edge;
  const sea = w.sea * seaDepth(dist, x, z);
  return { low: land + sea, full: land + detail + sea, edge };
}

// ---- Fluss und Brücken ----
/** Ein Fluss fließt im Norden (Hügelland) mittig zwischen zwei Nord-Süd-Landstraßen; die Ost-West-Landstraßen queren ihn auf Brücken. */
export const RIVER_X0 = ROAD_OFFSET + 2 * WILD_ROAD_SPACING + WILD_ROAD_SPACING / 2;
export const RIVER_WATER_HALF = 14;
export const BRIDGE_DECK = 4.2;
export const BRIDGE_HALF = 40; // halbe Länge des freitragenden Decks
export const BRIDGE_RAMP = 75; // Ende der Auffahrt
export const BRIDGE_WIDTH = 11;
export const riverCenter = (z: number) => RIVER_X0 + 35 * Math.sin(z / 600);
/** 0 = kein Fluss (Quelle bei etwa z = -2000), 1 = voller Fluss. */
export const riverStrength = (z: number) => 1 - smooth(-2350, -1950, z);
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Talform des Flusses: Flussbett, flache Böschung (12 %), schneidet die Hügel ein. */
const valleyHeight = (dxr: number) => -3.2 + 0.12 * Math.max(0, dxr - RIVER_WATER_HALF);

export interface Bridge { xc: number; zr: number; deck: number }
/** Brücke an der Ost-West-Landstraße bei z (nur wenn z nahe einer Landstraße liegt und der Fluss voll ausgeprägt ist). */
export function bridgeNear(z: number, margin = 14): Bridge | null {
  const m = Math.round((z - ROAD_OFFSET) / WILD_ROAD_SPACING);
  const zr = ROAD_OFFSET + m * WILD_ROAD_SPACING;
  if (Math.abs(z - zr) > margin || riverStrength(zr) < 0.95) return null;
  return { xc: riverCenter(zr), zr, deck: BRIDGE_DECK };
}
/** Brücke, deren Deck (Fahrfläche) an der Position liegt. */
export function bridgeDeckAt(x: number, z: number): Bridge | null {
  const b = bridgeNear(z, BRIDGE_WIDTH / 2);
  return b && Math.abs(x - b.xc) <= BRIDGE_HALF ? b : null;
}

// ---- Pier ----
/** Holzsteg am Südstrand: beginnt an Land bei PIER_Z und führt nach Süden (+z) ins Meer hinaus. */
export const PIER_X = 980;
export const PIER_Z = 1070; // Küste liegt mit der kleineren Stadt näher (früher 1310)
export const PIER_LEN = 78;
export const PIER_LAND = 8; // so weit liegt der Steg an Land
export const PIER_HALF = 2.4; // halbe Breite
export const PIER_DECK = 0.4;
/** Höhe des Stegdecks, wenn der Punkt auf dem Steg liegt, sonst null. */
export function pierDeckAt(x: number, z: number): number | null {
  const dx = Math.abs(x - PIER_X), end = PIER_Z + PIER_LEN;
  if (dx <= PIER_HALF && z >= PIER_Z - PIER_LAND && z <= end) return PIER_DECK;
  return dx <= 5 && z > end && z <= end + 6 ? PIER_DECK : null; // Endplattform
}

// ---- Tunnel ----
export const TUNNEL_X = ROAD_OFFSET; // Nord-Süd-Landstraße
export const TUNNEL_Z = -3851;
export const TUNNEL_HALF = 85; // halbe Länge der Röhre
export const TUNNEL_INNER = 5.5; // halbe Breite innen
export const TUNNEL_HEIGHT = 6.4;
const ridge = (x: number, z: number) => 55 * Math.exp(-(((z - TUNNEL_Z) / 55) ** 2)) * Math.exp(-(((x - TUNNEL_X) / 180) ** 2));

/** Liegt der Punkt innerhalb der Tunnelröhre (Fahrfläche)? Gibt die Höhe der Fahrbahn zurück. */
/** Halbe Breite (ab TUNNEL_X), in der das Gelände über der Röhre angehoben wird; reicht über die Wände hinaus. */
export const TUNNEL_COVER_HALF = TUNNEL_INNER + 5;
/** Höhe des Geländes über der Tunneldecke. */
export const TUNNEL_COVER = 1.2;
/** Liegt der Rasterpunkt über der Röhre (nicht in der letzten Reihe vor dem Portal, die Straßenhöhe hat)? */
function tunnelCovered(x: number, z: number) {
  return Math.abs(x - TUNNEL_X) < TUNNEL_COVER_HALF && Math.abs(z - TUNNEL_Z) < TUNNEL_HALF - TERRAIN_STEP;
}
/**
 * Netzzellen am Portal, die zwischen angehobenem Berg und Straßenhöhe liegen: sie spannten eine schräge Fläche quer
 * durch die Röhre und werden im Netz ausgespart; der Portalkopf (wild.ts) deckt die Lücke ab.
 * Liefert für eine Zelle (Ecke x, z, Kante TERRAIN_STEP), ob sie ausgespart wird.
 */
export function tunnelGapCell(x: number, z: number) {
  const s = TERRAIN_STEP;
  return tunnelCovered(x, z) !== tunnelCovered(x, z + s) || tunnelCovered(x + s, z) !== tunnelCovered(x + s, z + s);
}
/** z-Bereich der ausgesparten Zellen am Portal auf der Seite sgn (+1 Süden, -1 Norden), für den Portalkopf. */
export function tunnelGapBand(sgn: number): [number, number] {
  const s = TERRAIN_STEP, x = Math.floor(TUNNEL_X / s) * s;
  const j0 = Math.floor((TUNNEL_Z + sgn * (TUNNEL_HALF - 3 * s)) / s);
  for (let k = 0; k < 6; k++) { const z = (j0 + sgn * k) * s; if (tunnelGapCell(x, z)) return [z, z + s]; }
  return [TUNNEL_Z + sgn * TUNNEL_HALF, TUNNEL_Z + sgn * TUNNEL_HALF];
}
/** x-Bereich der ausgesparten Zellen (Rasterkanten). */
export function tunnelGapX(): [number, number] {
  const s = TERRAIN_STEP;
  return [Math.floor((TUNNEL_X - TUNNEL_COVER_HALF) / s) * s, Math.ceil((TUNNEL_X + TUNNEL_COVER_HALF) / s) * s];
}

export function tunnelFloorAt(x: number, z: number): number | null {
  if (Math.abs(x - TUNNEL_X) > TUNNEL_INNER || Math.abs(z - TUNNEL_Z) > TUNNEL_HALF) return null;
  const dist = distToCity(TUNNEL_X, z);
  return baseHeights(TUNNEL_X, z, dist, biomeWeights(TUNNEL_X, z)).low;
}

/** Grundgelände; rund um Bonn geht es in das dortige Gelände über. */
function baseTerrainHeight(x: number, z: number): number {
  const h = plainHeight(x, z); if (x > BONN_EAST) return h;
  const f = bonnFade(x, z); return f < 1 ? lerp(bonnCoarse(x, z), h, f) : h;
}
/** Geländehöhe (0 in der Stadt). Landstraßen sind eingeebnet, damit sie befahrbar bleiben; Fluss, Auffahrten und Bergrücken eingerechnet. */
function plainHeight(x: number, z: number): number {
  const dist = distToCity(x, z);
  if (dist === 0) return 0;
  const w = biomeWeights(x, z);
  const b = baseHeights(x, z, dist, w);
  let low = b.low, full = b.full;
  const rs = riverStrength(z);
  let dxr = 1e9;
  if (rs > 0) { // Flusstal
    dxr = Math.abs(x - riverCenter(z));
    const v = valleyHeight(dxr);
    low = lerp(low, smin(low, v, 6), rs); full = lerp(full, smin(full, v, 6), rs);
  }
  const rd = roadDistance(x, z);
  const flat = 1 - smooth(9, 45, rd);
  let h = lerp(full, low, flat);
  // Bergrücken mit Tunnel: über der Straße bleibt der Berg nur im Tunnelbereich erhalten, davor ist er eingeschnitten
  const r = ridge(x, z);
  if (r > 0.01) {
    // Einschnitt erst ab der letzten Rasterreihe vor dem Portal: davor bleibt der Berg ganz, sonst liegt das Gelände in der Röhre
    const open = smooth(TUNNEL_HALF - 2 * TERRAIN_STEP, TUNNEL_HALF - TERRAIN_STEP, Math.abs(z - TUNNEL_Z));
    const roadW = 1 - smooth(9, 45, Math.abs(x - TUNNEL_X));
    h += r * (1 - roadW * open);
    if (tunnelCovered(x, z)) h = Math.max(h, low + TUNNEL_HEIGHT + TUNNEL_COVER); // über der Röhre immer über der Decke
  }
  // Brücke: Auffahrten (Straßenhöhe wächst auf Deckhöhe) neben dem freitragenden Deck
  if (rs > 0.95) {
    const bz = bridgeNear(z, 24);
    if (bz) {
      const dxb = Math.abs(x - bz.xc);
      // Der Damm beginnt eine Netzzelle früher unter dem Deckende, sonst verschmiert das Dreiecksnetz die Stufe zum Flusstal in die Straße (Kerbe).
      if (dxb < BRIDGE_RAMP && dxb >= BRIDGE_HALF - TERRAIN_STEP) {
        const wz = 1 - smooth(BRIDGE_WIDTH / 2 + 4, 24, Math.abs(z - bz.zr));
        h = lerp(h, lerp(bz.deck, h, smooth(BRIDGE_HALF, BRIDGE_RAMP, dxb)), wz);
      }
    }
  }
  return h;
}

// ---- Autobahn ----
/** Ost-West-Autobahn A1: setzt die Hauptstraße j = 3 der Stadt in die Wildnis fort (mittig zwischen zwei Landstraßen). */
export const HW_Z = ROAD_OFFSET + WILD_ROAD_SPACING / 2;
/** Halbe Breite der Fahrbahn samt Standstreifen. */
export const HW_HALF = 11;
/** Ende im Westen (Stadtgrenze von Bonn) und im Osten. */
export const HW_X0 = -2976, HW_X1 = 6200;
/** Meter bis zum näheren Ende der Autobahn, negativ dahinter. */
export const hwRest = (x: number) => Math.min(x - HW_X0, HW_X1 - x);
/** Länge der Verengung vor Bonn (m): Dort laufen vier Spuren zu zweien zusammen; dieselben Zahlen im Gelände-Shader (`materials.ts`). */
export const HW_ENG = 130;
/** 1 = volle Breite, 0 = zwei Spuren (12 m) an der Stadtgrenze von Bonn. */
export const hwVoll = (x: number) => Math.max(0, Math.min(1, (x - HW_X0 - 8) / (HW_ENG - 8)));
/** Abstand zur Autobahnmitte, 1e9 jenseits ihrer Enden. */
export function highwayDist(x: number, z: number): number {
  return hwRest(x) < 0 ? 1e9 : Math.abs(z - HW_Z);
}
const hwNodes = new Map<number, number>();
/** Fahrbahnhöhe an der Stelle x: geglättetes Gelände entlang der Achse (Mittel über ±120 m), nicht unter dem Wasser. */
export function highwayHeight(x: number): number {
  const n = (k: number) => {
    let v = hwNodes.get(k);
    if (v === undefined) {
      let sum = 0;
      for (let q = -3; q <= 3; q++) sum += baseTerrainHeight(k * 8 + q * 40, HW_Z);
      v = Math.max(SEA_LEVEL + 1.6, sum / 7);
      if (hwNodes.size > 20000) hwNodes.clear();
      hwNodes.set(k, v);
    }
    return v;
  };
  const f = x / 8, k = Math.floor(f);
  return lerp(n(k), n(k + 1), f - k);
}

/** Militärbasis (Rechteck in der Wüste östlich der Stadt, nördlich der Autobahn, östlich der Landstraße x = 3031); Fläche eingeebnet. */
export const BASE = { x0: 3052, x1: 3292, z0: 60, z1: 190 };
export const baseDist = (x: number, z: number) => Math.hypot(Math.max(BASE.x0 - x, 0, x - BASE.x1), Math.max(BASE.z0 - z, 0, z - BASE.z1));
let baseYCache: number | null = null;
/** Höhe der Basisfläche: Fahrbahnhöhe der Autobahn in der Mitte der Basis. */
export function baseY() { return baseYCache ?? (baseYCache = highwayHeight((BASE.x0 + BASE.x1) / 2)); }

/** Flughafen in der Wüste nordöstlich der Stadt, genau zwischen zwei Nord-Süd-Landstraßen (x = 1915 und 2287) und zwei Ost-West-Landstraßen (z = -317 und -689). */
export const AIRPORT = { x0: 1925, x1: 2277, z0: -680, z1: -326 };
/** Verlängerung der Landebahn nach Osten (Streifen, flach auf Flughafenhöhe; unterbricht die Landstraße x = 2287). */
export const RUNWAY_EXT = { x0: 2267, x1: 2620, z0: -420, z1: -380 };
const boxDist = (b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
export const airportDist = (x: number, z: number) => Math.min(boxDist(AIRPORT, x, z), boxDist(RUNWAY_EXT, x, z));
/** Stadtflugplatz im Westen (Wunsch 2026-12-09: näher an der Stadt), zwischen den Landstraßen x = -1433/-1061 und z = -317/55; Fläche eingeebnet. */
export const FIELD = { x0: -1415, x1: -1080, z0: -300, z1: 40 };
export const fieldDist = (x: number, z: number) => boxDist(FIELD, x, z);
let fieldYCache: number | null = null;
/** Höhe des Flugplatzes: mittleres Gelände dort (mindestens 2,5 m). */
export function fieldY() {
  if (fieldYCache === null) {
    let sum = 0;
    for (const [fx, fz] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) sum += baseTerrainHeight(FIELD.x0 + fx * (FIELD.x1 - FIELD.x0), FIELD.z0 + fz * (FIELD.z1 - FIELD.z0));
    fieldYCache = Math.max(2.5, sum / 5);
  }
  return fieldYCache;
}
let airportYCache: number | null = null;
/** Höhe der Flughafenfläche: mittleres Wüstengelände dort. */
export function airportY() {
  if (airportYCache === null) {
    let sum = 0;
    for (const [fx, fz] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) sum += baseTerrainHeight(AIRPORT.x0 + fx * (AIRPORT.x1 - AIRPORT.x0), AIRPORT.z0 + fz * (AIRPORT.z1 - AIRPORT.z0));
    airportYCache = Math.max(2.5, sum / 5);
  }
  return airportYCache;
}

/** Elektrizitätswerk östlich der Stadt, an der Landstraße z = 55; Fläche eingeebnet. */
export const PLANT = { x0: 1432, x1: 1532, z0: -70, z1: 40 };
export const plantDist = (x: number, z: number) => boxDist(PLANT, x, z);
let plantYCache: number | null = null;
export function plantY() {
  if (plantYCache === null) plantYCache = Math.max(0.3, baseTerrainHeight((PLANT.x0 + PLANT.x1) / 2, (PLANT.z0 + PLANT.z1) / 2));
  return plantYCache;
}

/** Kantenlänge der Dreiecke des Geländenetzes (32 Zellen je Chunk); Netz und Höhenabfrage müssen übereinstimmen. */
/** Raststätte südlich der Autobahn an der Landstraße x = 1915 (world/restStop.ts). */
export const REST = { x0: 1931, x1: 2003, z0: 272, z1: 332 };
export const restDist = (x: number, z: number) => boxDist(REST, x, z);
let restYCache: number | null = null;
export function restY() { return restYCache ?? (restYCache = withHighway(1919, 297)); }

export const TERRAIN_N = 32;
export const TERRAIN_STEP = CHUNK_SIZE / TERRAIN_N;
export function terrainHeightExact(x: number, z: number): number {
  if (x < BONN_EAST && inBonn(x, z)) return bonnHeight(x, z);
  let h = withHighway(x, z);
  if (x > BASE.x0 - 40 && x < BASE.x1 + 40 && z > BASE.z0 - 40 && z < BASE.z1 + 40) h = lerp(h, baseY(), 1 - smooth(2, 40, baseDist(x, z)));
  if (x > AIRPORT.x0 - 40 && x < RUNWAY_EXT.x1 + 40 && z > AIRPORT.z0 - 40 && z < AIRPORT.z1 + 40) h = lerp(h, airportY(), 1 - smooth(2, 40, airportDist(x, z)));
  if (x > FIELD.x0 - 40 && x < FIELD.x1 + 40 && z > FIELD.z0 - 40 && z < FIELD.z1 + 40) h = lerp(h, fieldY(), 1 - smooth(2, 40, fieldDist(x, z)));
  if (x > PLANT.x0 - 30 && x < PLANT.x1 + 30 && z > PLANT.z0 - 30 && z < PLANT.z1 + 30) h = lerp(h, plantY(), 1 - smooth(2, 12, plantDist(x, z)));
  if (x > REST.x0 - 30 && x < REST.x1 + 30 && z > REST.z0 - 30 && z < REST.z1 + 30) h = lerp(h, restY(), 1 - smooth(6, 16, restDist(x, z)));
  return h;
}

const nodeCache = new Map<number, number>();
const OFS = 1 << 20, STRIDE = 1 << 21;
function node(i: number, j: number): number {
  const key = (i + OFS) * STRIDE + (j + OFS);
  let h = nodeCache.get(key);
  if (h === undefined) {
    if (nodeCache.size > 600000) nodeCache.clear();
    h = terrainHeightExact(i * TERRAIN_STEP, j * TERRAIN_STEP);
    nodeCache.set(key, h);
  }
  return h;
}
/**
 * Höhe der sichtbaren Geländefläche: das Netz ist stückweise linear (Diagonale b–c je Zelle, wie im Index von buildTerrainMesh).
 * Spieler, Fahrzeuge, Felsen und Bäume stehen so genau auf dem gezeichneten Boden, statt einzusinken oder zu schweben.
 */
export function terrainHeight(x: number, z: number): number {
  if (x < BONN_EAST && inBonn(x, z)) return bonnHeight(x, z);
  const fx = x / TERRAIN_STEP, fz = z / TERRAIN_STEP;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  if (u + v <= 1) {
    const a = node(i, j);
    return a + u * (node(i + 1, j) - a) + v * (node(i, j + 1) - a);
  }
  const d = node(i + 1, j + 1);
  return d + (1 - u) * (node(i, j + 1) - d) + (1 - v) * (node(i + 1, j) - d);
}

/** Zwischengespeicherte Höhen verwerfen (nachdem `basis.bin` von Bonn geladen ist: Ringsum ändert sich das Gelände). */
export function forgetHeights() { nodeCache.clear(); hwNodes.clear(); }

function withHighway(x: number, z: number): number {
  const h = baseTerrainHeight(x, z);
  const hd = highwayDist(x, z);
  if (hd >= 60) return h;
  const f = 1 - smooth(HW_HALF + 3, 55, hd);
  const e = smooth(0, 60, hwRest(x)) * smooth(0, 220, distToCity(x, z)); // am Stadtrand und an den Enden geht die Fahrbahn ins Gelände über
  if (f * e <= 0) return h;
  return lerp(h, highwayHeight(x), f * e);
}

/**
 * Tragende Fläche an einer Position für ein Objekt in Höhe y: die höchste Fläche (Gelände, Brückendeck, Tunnelboden),
 * die höchstens y + 1,5 hoch liegt. Ohne y: das Gelände bzw. Brückendeck.
 */
export function terrainSurface(x: number, z: number, y = Infinity): number {
  if (x < BONN_EAST && inBonn(x, z)) return bonnSurface(x, z, y);
  const t = terrainHeight(x, z);
  const cands: number[] = [t];
  const br = bridgeDeckAt(x, z);
  if (br && br.deck > t) cands.push(br.deck);
  const pd = pierDeckAt(x, z);
  if (pd !== null && pd > t) cands.push(pd);
  const tf = tunnelFloorAt(x, z);
  if (tf !== null && y < tf + TUNNEL_HEIGHT + 0.5) return tf; // in der Röhre bleibt man auf der Fahrbahn, auf dem Berg darüber (y hoch) auf dem Gelände
  if (cands.length === 1) return t;
  let best = -Infinity, lowest = Infinity;
  for (const c of cands) { if (c <= y + 1.5 && c > best) best = c; if (c < lowest) lowest = c; }
  return best > -Infinity ? best : lowest;
}

/** Sandstreifen an der Küste (statt Wüste mit Kakteen): niedrig, meernah und mit Wasser höchstens 120 m weiter südlich. */
export function isShore(x: number, z: number, h = terrainHeight(x, z)) {
  return h < 1.6 && biomeWeights(x, z).sea > 0.2 && (h < SEA_LEVEL || [30, 60, 90, 120].some((d) => terrainHeight(x, z + d) < SEA_LEVEL));
}

/** Gebiet an einer Position (für Karte, Atmosphäre, Inhalte). */
export function biomeAt(x: number, z: number): Biome {
  const dist = distToCity(x, z);
  if (dist === 0) return 'city';
  const w = biomeWeights(x, z);
  const h = terrainHeight(x, z);
  // Küstenstreifen: auch dort, wo die Wüste rechnerisch knapp überwiegt (siehe world/beach.ts)
  if (w.sea >= w.hills && isShore(x, z, h)) return h < SEA_LEVEL ? 'sea' : 'beach';
  if (w.sea >= w.hills && w.sea >= w.desert) return h < SEA_LEVEL ? 'sea' : 'beach';
  return w.desert > w.hills ? 'desert' : 'hills';
}

/** Neigung (Steigung) an einer Position. */
export function terrainSlope(x: number, z: number, e = 3): number {
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z), dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

/** Bodenfarbe (RGB 0..1) für Geländenetz und Karte. */
export function terrainColor(x: number, z: number, h: number, slope: number): [number, number, number] {
  const w = biomeWeights(x, z);
  const n = (fbm(x * 0.05, z * 0.05, 51, 2) - 0.5) * 0.12;
  let r = 0, g = 0, b = 0;
  // Hügel: Gras, Fels bei Steilheit/Höhe
  const echt = x < BONN_EAST ? 1 - bonnFade(x, z) : 0, wald = echt > 0 ? bonnLandTeil(x, z, Land.wald) : 0, high = 400 * echt, rock = (smooth(0.35, 0.7, slope) + smooth(26 + high, 40 + high, h) * 0.6) * (1 - 0.9 * wald * echt); // rings um Bonn wächst auch oben Gras
  const wood = w.hills > 0 ? lerp(smooth(0.46, 0.56, fbm(x * 0.004, z * 0.004, 61, 2)), wald, echt) : 0; // Waldboden (gleiches Rauschen wie die Bäume in wild.ts)
  const grass: [number, number, number] = [lerp(0.3, 0.2, wood) + n, lerp(0.45, 0.29, wood) + n * 1.2, lerp(0.17, 0.12, wood) + n];
  const stone: [number, number, number] = [0.5 + n, 0.48 + n, 0.45 + n];
  const hills = grass.map((c, i) => lerp(c, stone[i], Math.min(1, rock)));
  // Wüste: Dünenkämme heller, Mulden wärmer und dunkler; feine Windrippen quer dazu
  const dune = w.desert > 0 ? duneRidge(x, z) - 0.35 : 0, ripple = w.desert > 0 ? (fbm(x * 0.16, z * 0.05, 52, 2) - 0.5) * 0.06 : 0;
  const desert: [number, number, number] = [0.87 + n + dune * 0.1 + ripple, 0.72 + n + dune * 0.09 + ripple * 0.9 - 0.01, 0.45 + n + dune * 0.07 + ripple * 0.7 - Math.max(0, -dune) * 0.05];
  // Strand/Meer: Sand, unter Wasser dunkler
  const wet = smooth(0.6, -1.2, h);
  const deep = smooth(SEA_LEVEL, -9, h);
  const sand: [number, number, number] = [lerp(0.86, 0.6, wet) + n, lerp(0.78, 0.55, wet) + n, lerp(0.56, 0.4, wet) + n];
  const sea: [number, number, number] = [lerp(sand[0], 0.16, deep), lerp(sand[1], 0.3, deep), lerp(sand[2], 0.42, deep)];
  r = w.hills * hills[0] + w.desert * desert[0] + w.sea * sea[0];
  g = w.hills * hills[1] + w.desert * desert[1] + w.sea * sea[1];
  b = w.hills * hills[2] + w.desert * desert[2] + w.sea * sea[2];
  return [r, g, b];
}

/** CSS-Farbe für die Karte. */
export function mapColorAt(x: number, z: number): string {
  const h = terrainHeight(x, z);
  const [r, g, b] = terrainColor(x, z, h, 0);
  const k = h < SEA_LEVEL ? [0.25, 0.5, 0.75] : [r * 0.7, g * 0.7, b * 0.7];
  return `rgb(${Math.round(k[0] * 255)},${Math.round(k[1] * 255)},${Math.round(k[2] * 255)})`;
}

/** Wüstenanteil 0..1 für den Sandsturm: in der Stadt 0, am Rand weich ansteigend, an der Küste schwächer. */
export const desertAt = (x: number, z: number) => { const f = smooth(0, 320, distToCity(x, z)); return f > 0 ? f * smooth(0.35, 0.8, biomeWeights(x, z).desert) : 0; };

export interface BiomeSky { color: [number, number, number]; amount: number; fogNear: number; fogFar: number }
/** Himmelstönung und Sichtweite nach Gebiet (Stadt: neutral). Wüste warm und weit, Meer hell und klar, Hügel kühl und etwas diesig. */
export function biomeSky(x: number, z: number): BiomeSky {
  const f = smooth(0, 320, distToCity(x, z)) * (x < BONN_EAST ? bonnFade(x, z) : 1); // Bonn hat klare Luft wie die alte Stadt
  if (f <= 0) return { color: [1, 1, 1], amount: 0, fogNear: 0, fogFar: 0 };
  const w = biomeWeights(x, z);
  const mix = (a: [number, number, number], b: [number, number, number], c: [number, number, number]): [number, number, number] =>
    [0, 1, 2].map((i) => w.desert * a[i] + w.sea * b[i] + w.hills * c[i]) as [number, number, number];
  return {
    color: mix([0.96, 0.78, 0.5], [0.55, 0.85, 1.0], [0.62, 0.75, 0.78]),
    amount: f * (w.desert * 0.4 + w.sea * 0.3 + w.hills * 0.28),
    fogNear: f * (w.desert * 50 + w.sea * 40 - w.hills * 25),
    fogFar: f * (w.desert * 160 + w.sea * 120 - w.hills * 60),
  };
}
