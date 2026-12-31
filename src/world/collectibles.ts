import { CELL, CHUNK_SIZE } from './dims';
import { generateChunk, groundHeight, isOnBlock, type ChunkData } from './city';
import { makeRng } from './rng';
import { harborDist } from './harborSpot';
import { distToCity, isCityChunk, PIER_LEN, PIER_X, PIER_Z, SEA_LEVEL, terrainHeight, terrainSlope, TUNNEL_X, TUNNEL_Z, tunnelFloorAt } from './terrain';

/**
 * Versteckte Päckchen (Sammelobjekte): 32 in der Stadt am Gehwegrand (dort immer erreichbar, geprüft gegen Gebäude und
 * Hindernisse der echten Chunk-Daten), 18 im Umland (Steg, Tunnel, Wüste, Hügel, Strand). Lage fest: eigener
 * Zufallsstrom, keine Wirkung auf die Stadt. Gefundene stehen als Bitmaske in `ProgressData.pkgA` (0–24) und `pkgB` (25–49).
 */
export interface Collectible { id: number; x: number; z: number; y: number }

export const COLLECTIBLE_COUNT = 50;
const CITY_COUNT = 32;
/** Aufhebe-Abstand waagerecht und senkrecht (Meter). */
export const PICK_RADIUS = 2.2, PICK_HEIGHT = 2.5;

const SEED = 0x5a3c1;

/** Gehwegstelle nahe dem Blockrand, die weder in einem Gebäude noch in einem Hindernis liegt? */
function freeSpot(data: ChunkData, x: number, z: number): boolean {
  if (!isOnBlock(x, z)) return false;
  for (const b of data.buildings) if (Math.abs(x - b.x) < b.w / 2 + 0.9 && Math.abs(z - b.z) < b.d / 2 + 0.9) return false;
  for (const c of data.colliders) if (c.r > 0 && Math.hypot(x - c.x, z - c.z) < c.r + 0.7) return false;
  return true;
}

function cityPlaces(rng: () => number): Collectible[] {
  const out: Collectible[] = [];
  const chunks = new Map<string, ChunkData>();
  const chunkAt = (x: number, z: number) => {
    const kx = Math.floor(x / CHUNK_SIZE), kz = Math.floor(z / CHUNK_SIZE), key = `${kx},${kz}`;
    let d = chunks.get(key);
    if (!d) { d = generateChunk(kx, kz); chunks.set(key, d); }
    return d;
  };
  for (let tries = 0; tries < 2000 && out.length < CITY_COUNT; tries++) {
    const i = Math.floor(rng() * 15) - 7, j = Math.floor(rng() * 15) - 7, side = Math.floor(rng() * 4), t = 5 + rng() * 38;
    const x0 = i * CELL, z0 = j * CELL, depth = 1.4;
    const [x, z] = side === 0 ? [x0 + t, z0 + depth] : side === 1 ? [x0 + t, z0 + 48 - depth] : side === 2 ? [x0 + depth, z0 + t] : [x0 + 48 - depth, z0 + t];
    if (!isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 90)) continue;
    const data = chunkAt(x, z);
    if (data.kind === 'wild' || !freeSpot(data, x, z)) continue;
    out.push({ id: out.length, x, z, y: groundHeight(x, z, 0.5) });
  }
  return out;
}

function wildPlaces(rng: () => number, first: number): Collectible[] {
  const out: Collectible[] = [];
  const add = (x: number, z: number, y: number) => out.push({ id: first + out.length, x, z, y });
  add(PIER_X, PIER_Z + PIER_LEN + 3, 0.4); // Ende des Stegs
  add(TUNNEL_X + 3.5, TUNNEL_Z, tunnelFloorAt(TUNNEL_X, TUNNEL_Z) ?? 0); // Mitte des Tunnels, am Rand der Fahrbahn
  const need = COLLECTIBLE_COUNT - first;
  for (let tries = 0; tries < 4000 && out.length < need; tries++) {
    const a = rng() * Math.PI * 2, r = 650 + rng() * 1500, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (distToCity(x, z) < 40 || harborDist(x, z) < 1) continue; // der Hafen kam später dazu: die Nummern der Päckchen stehen im Spielstand
    const h = terrainHeight(x, z);
    if (h < SEA_LEVEL + 0.6 || terrainSlope(x, z) > 0.45) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 260)) continue;
    add(x, z, groundHeight(x, z, h + 0.5));
  }
  return out;
}

let cache: Collectible[] | null = null;
/** Alle Päckchen (einmal berechnet). */
export function collectibles(): readonly Collectible[] {
  if (!cache) {
    const rng = makeRng(SEED), city = cityPlaces(rng);
    cache = [...city, ...wildPlaces(rng, city.length)];
  }
  return cache;
}

/** Gefunden-Bits aus den zwei gespeicherten Zahlen (je 25 Bits, damit sie unter der Zahlengrenze des Spielstands bleiben). */
export const isFound = (a: number, b: number, id: number) => Math.floor((id < 25 ? a : b) / 2 ** (id % 25)) % 2 === 1;
/** Bit setzen; liefert die neuen Werte [a, b]. */
export function markFound(a: number, b: number, id: number): [number, number] {
  if (isFound(a, b, id)) return [a, b];
  return id < 25 ? [a + 2 ** id, b] : [a, b + 2 ** (id - 25)];
}
export function foundCount(a: number, b: number): number {
  let n = 0;
  for (let id = 0; id < COLLECTIBLE_COUNT; id++) if (isFound(a, b, id)) n++;
  return n;
}

/** Belohnung je Fund und Bonus je Zehnerstufe (10, 20, … 50 gefunden). */
export const PKG_REWARD = 100, PKG_STAGE_BONUS = 1000, PKG_XP = 15, PKG_STAGE_XP = 100;
export function pickupReward(countAfter: number): { money: number; xp: number; stage: boolean } {
  const stage = countAfter > 0 && countAfter % 10 === 0;
  return { money: PKG_REWARD + (stage ? PKG_STAGE_BONUS * (countAfter / 10) : 0), xp: PKG_XP + (stage ? PKG_STAGE_XP : 0), stage };
}

/** Päckchen in Reichweite von (x, y, z), das noch nicht gefunden ist, sonst null. */
export function collectibleAt(x: number, y: number, z: number, a: number, b: number): Collectible | null {
  for (const c of collectibles()) {
    if (Math.abs(c.x - x) > PICK_RADIUS || Math.abs(c.z - z) > PICK_RADIUS) continue;
    if (Math.hypot(c.x - x, c.z - z) <= PICK_RADIUS && Math.abs(c.y - y) <= PICK_HEIGHT && !isFound(a, b, c.id)) return c;
  }
  return null;
}
