import { hashCoords, makeRng } from './rng';

/** Ein Block (bebaubare Fläche) ist BLOCK breit, dazwischen liegt eine Straße der Breite ROAD. */
export const BLOCK = 48;
export const ROAD = 14;
export const CELL = BLOCK + ROAD;
export const CHUNK_CELLS = 4;
export const CHUNK_SIZE = CELL * CHUNK_CELLS;
export const SIDEWALK_H = 0.25;

export interface Box { x: number; z: number; w: number; d: number; h: number; color: number }
export interface BlockInfo { x: number; z: number; park: boolean }
export interface ChunkData {
  cx: number; cz: number;
  buildings: Box[];
  blocks: BlockInfo[];
  lamps: { x: number; z: number }[];
  trees: { x: number; z: number; s: number }[];
  dashes: { x: number; z: number; alongX: boolean }[];
  /** Dachaufbauten (Klimaanlagen, Treppenhäuser); y = Oberkante des Gebäudes. */
  roofs: { x: number; z: number; w: number; d: number; h: number; y: number }[];
  /** Zebrastreifen-Balken; alongX = Balken ist 3 m lang in z-Richtung, schmal in x. */
  crosswalks: { x: number; z: number; alongX: boolean }[];
}

const PALETTE = [0xc9c3b8, 0xa9b4c2, 0xb8a99a, 0x9fa8a0, 0xd2c6a5, 0x8e99a8, 0xbfa5a0, 0xe0dcd2];

export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Liegt der Punkt auf einem Block (Gehweg) statt auf der Straße? */
export function isOnBlock(x: number, z: number): boolean {
  return mod(x, CELL) < BLOCK && mod(z, CELL) < BLOCK;
}

export function groundHeight(x: number, z: number): number {
  return isOnBlock(x, z) ? SIDEWALK_H : 0;
}

/** Langsam variierende Dichte: hohe Werte = Hochhäuser. */
function density(i: number, j: number): number {
  return 0.5 + 0.5 * Math.sin(i * 0.37 + 1.1) * Math.cos(j * 0.31 + 0.4);
}

export function generateChunk(cx: number, cz: number): ChunkData {
  const data: ChunkData = { cx, cz, buildings: [], blocks: [], lamps: [], trees: [], dashes: [], roofs: [], crosswalks: [] };
  const rng = makeRng(hashCoords(cx, cz));
  const lot = BLOCK / 2;

  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a;
      const j = cz * CHUNK_CELLS + b;
      const bx = i * CELL;
      const bz = j * CELL;
      const park = rng() < 0.14;
      data.blocks.push({ x: bx + BLOCK / 2, z: bz + BLOCK / 2, park });

      // Zebrastreifen an den Fußgängerüberwegen (Linien der Gehweg-Knoten, siehe npc/pedGraph.ts)
      for (const edge of [0.75, BLOCK - 0.75]) {
        for (let k = 0; k < 8; k++) {
          const off = BLOCK + 0.8 + k * 1.65;
          data.crosswalks.push({ x: bx + off, z: bz + edge, alongX: true });
          data.crosswalks.push({ x: bx + edge, z: bz + off, alongX: false });
        }
      }

      for (const [lx, lz] of [[bx + 1, bz + 1], [bx + BLOCK - 1, bz + 1], [bx + 1, bz + BLOCK - 1], [bx + BLOCK - 1, bz + BLOCK - 1]]) {
        data.lamps.push({ x: lx, z: lz });
      }

      if (park) {
        for (let t = 0; t < 8; t++) {
          data.trees.push({ x: bx + 5 + rng() * (BLOCK - 10), z: bz + 5 + rng() * (BLOCK - 10), s: 0.8 + rng() * 0.8 });
        }
        continue;
      }

      const dens = density(i, j);
      for (let lx = 0; lx < 2; lx++) {
        for (let lz = 0; lz < 2; lz++) {
          const inset = 1.5 + rng() * 3;
          const w = lot - inset * 2 - rng() * 3;
          const d = lot - inset * 2 - rng() * 3;
          const h = 6 + Math.pow(rng(), 1.8) * (14 + dens * 60);
          const bxc = bx + lx * lot + lot / 2, bzc = bz + lz * lot + lot / 2;
          data.buildings.push({ x: bxc, z: bzc, w, d, h, color: PALETTE[Math.floor(rng() * PALETTE.length)] });
          if (rng() < 0.55) {
            const rw = w * (0.25 + rng() * 0.3), rd = d * (0.25 + rng() * 0.3);
            data.roofs.push({
              x: bxc + (rng() - 0.5) * (w - rw) * 0.8, z: bzc + (rng() - 0.5) * (d - rd) * 0.8,
              w: rw, d: rd, h: 1.2 + rng() * 2.2, y: SIDEWALK_H + h,
            });
          }
        }
      }
    }
  }

  // Mittellinien der Straßen (gestrichelt, nicht auf Kreuzungen)
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  for (let k = 0; k < CHUNK_CELLS; k++) {
    const roadZ = z0 + k * CELL + BLOCK + ROAD / 2;
    const roadX = x0 + k * CELL + BLOCK + ROAD / 2;
    for (let s = 0; s < CHUNK_SIZE; s += 6) {
      if (mod(x0 + s + 1.5, CELL) < BLOCK - 2) data.dashes.push({ x: x0 + s + 1.5, z: roadZ, alongX: true });
      if (mod(z0 + s + 1.5, CELL) < BLOCK - 2) data.dashes.push({ x: roadX, z: z0 + s + 1.5, alongX: false });
    }
  }
  return data;
}
