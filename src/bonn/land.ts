/** Bewuchs rings um die Hauptstadt (nachgeladen mit `world/wild.ts`): Wald, Hecken und Bäume nach der echten Bodenbedeckung statt der Äcker und Landstraßen der Spielwelt. */
import { CHUNK_SIZE } from '../world/dims';
import { hashCoords, makeRng } from '../world/rng';
import { SEA_LEVEL, highwayDist, terrainHeight } from '../world/terrain';
import type { ChunkData } from '../world/city';
import { Land, bonnLand } from './region';

/** Proben je Chunk: im Wald steht an jeder ein Baum (ein Baum auf rund 120 m²). */
const PROBEN = 520;
export function fillBonnLand(data: ChunkData, cx: number, cz: number, tree: (x: number, y: number, z: number, s: number, kind: 0 | 1) => void) {
  const rng = makeRng(hashCoords(cx, cz, 993)), x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  for (let i = 0; i < PROBEN; i++) {
    const x = x0 + rng() * CHUNK_SIZE, z = z0 + rng() * CHUNK_SIZE, a = rng(), b = rng(), c = rng(), k = bonnLand(x + (b - 0.5) * 24, z + (c - 0.5) * 24), h = terrainHeight(x, z); // leicht verwackelt, damit der Waldrand nicht im Raster läuft
    if (h < SEA_LEVEL + 0.8 || highwayDist(x, z) < 18) continue;
    if (k === Land.wald) tree(x, h, z, 2 + b * 1.7, c < 0.16 ? 0 : 1);
    else if (a < (k === Land.ort ? 0.13 : k === Land.wiese ? 0.045 : 0.006)) tree(x, h, z, 1.1 + b * 1.4, c < 0.12 ? 0 : 1);
    else if (k === Land.wiese && a > 0.97) { const s = 1 + b * 1.4; data.props.push({ x, y: h - 0.1, z, w: s * 1.3, h: s * 0.9, d: s * 1.2, color: c < 0.5 ? 0x3f6b2c : 0x55762f, shape: 'bush' }); }
  }
}
