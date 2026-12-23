/**
 * Strandweg: gepflasterter Fußweg vom südlichen Stadtrand durch die Wüste zur Strandpromenade am Pier, mit Laternen,
 * Palmen, Bänken und Wegweisern. Rein und ohne Zufallsstrom; die Trasse wird von Bewuchs und Kleinkram freigeräumt.
 */
import { palmProps } from './wild';
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { PROMENADE } from './beach';
import { filterProps } from './propFilter';
import { withModel } from './withModel';
import { PIER_X, isCityChunk, roadDistance, terrainHeight } from './terrain';

export const PATH_HALF = 2, CLEAR_HALF = 7;
/** Länge eines Pflasterstücks. */
const STEP = 4;
type Put = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void;

let start: number | null = null;
/** Nördliches Ende: Südkante des letzten Stadt-Chunks auf der Höhe des Piers. */
export function pathStart() {
  if (start === null) {
    const cx = Math.floor(PIER_X / CHUNK_SIZE);
    let cz = 0;
    while (isCityChunk(cx, cz + 1)) cz++;
    start = (cz + 1) * CHUNK_SIZE;
  }
  return start;
}
export const pathEnd = () => PROMENADE.z - PROMENADE.width / 2;

/** Freizuhaltende Trasse (kurz vor der Promenade endet das Räumen, deren Palmen und Laternen bleiben). */
export function inBeachPath(x: number, z: number) {
  return Math.abs(x - PIER_X) < CLEAR_HALF && z >= pathStart() && z < PROMENADE.z - 8;
}

export function addBeachPath(data: ChunkData, cx: number, cz: number, P: Put) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, from = pathStart(), to = pathEnd();
  if (PIER_X < x0 || PIER_X >= x0 + CHUNK_SIZE || z0 + CHUNK_SIZE <= from || z0 > to) return;
  data.trees = data.trees.filter((t) => !inBeachPath(t.x, t.z));
  data.colliders = data.colliders.filter((c) => !inBeachPath(c.x, c.z));
  filterProps(data, (p) => !inBeachPath(p.x, p.z));

  const sign = (z: number, ry: number, text: string) => {
    const x = PIER_X + PATH_HALF + 1.4, y = terrainHeight(x, z);
    for (const s of [-1, 1]) P(x + s * 1.5, y, z, 0.14, 2.6, 0.14, 0x5a4326);
    data.labels.push({ x, y: y + 2.4, z: z + Math.cos(ry) * 0.1, ry, w: 3.2, h: 0.9, text, style: 'poster' });
    data.colliders.push({ x: x - 1.5, z, r: 0.12, h: 2.6, y }, { x: x + 1.5, z, r: 0.12, h: 2.6, y });
  };
  for (let k = 0, z = from; z < to; k++, z += STEP) {
    if (z < z0 || z >= z0 + CHUNK_SIZE) continue;
    const len = Math.min(STEP, to - z), mid = z + len / 2;
    if (roadDistance(PIER_X, mid) >= 8) { // auf der Landstraße kein Pflaster
      // Oberseite auf dem höchsten Eckpunkt, Unterseite unter dem tiefsten: sonst schaut am Hang der Boden durch
      const hs = [z, mid, z + len].flatMap((ez) => [-PATH_HALF, 0, PATH_HALF].map((dx) => terrainHeight(PIER_X + dx, ez)));
      const low = Math.min(...hs) - 0.2;
      P(PIER_X, low, mid, PATH_HALF * 2, Math.max(...hs) + 0.05 - low, len, k % 2 ? 0xcabf9f : 0xbcb08f);
    }
    if (z > to - 16 || roadDistance(PIER_X, mid) < 12) continue;
    if (k % 8 === 2) { // Laterne westlich
      const x = PIER_X - PATH_HALF - 0.8, y = terrainHeight(x, mid);
      withModel(data, () => P(x, y, mid, 0.14, 3.2, 0.14, 0x3a3a3e), { model: 'Pierlaterne', x, y, z: mid, ry: 0 });
      data.glows.push({ x: x + 0.25, y: y + 3.1, z: mid, w: 0.4, h: 0.3, d: 0.4, color: 0xfff0b8 });
      data.colliders.push({ x, z: mid, r: 0.12, h: 3.2, y });
    } else if (k % 12 === 6) { // Palme östlich
      const x = PIER_X + PATH_HALF + 2, y = terrainHeight(x, mid);
      palmProps(data, x, y, mid, 1.1, 0.3, k);
      data.colliders.push({ x, z: mid, r: 0.3, h: 5.5, y });
    } else if (k % 16 === 12) { // Bank westlich, Blick zum Weg
      const x = PIER_X - PATH_HALF - 0.9, y = terrainHeight(x, mid);
      withModel(data, () => { P(x, y, mid, 0.5, 0.45, 1.8, 0x8a6a3c); P(x - 0.22, y + 0.45, mid, 0.1, 0.55, 1.8, 0x8a6a3c); }, { model: 'Bank', x, y, z: mid, ry: Math.PI / 2 });
      data.colliders.push({ x, z: mid, r: 0.5, h: 0.9, y });
    }
  }
  if (from >= z0 && from < z0 + CHUNK_SIZE) sign(from + 3, Math.PI, 'ZUM STRAND');
  if (to - 20 >= z0 && to - 20 < z0 + CHUNK_SIZE) sign(to - 20, 0, 'INNENSTADT');
}
