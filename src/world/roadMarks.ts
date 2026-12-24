import type { ChunkData } from './city';
import { CELL, CHUNK_CELLS } from './dims';
import { canEnter, canLeave, laneInto, laneOfType, segmentFrom, ROAD_WIDTH } from './network';
import { withModel } from './playground';
import { hashCoords } from './rng';
import { overpassHeight } from './overpass';
import { footbridgeHeight } from './footbridge';
import { inCityRiver } from './river';
import { RAIL_J } from './rail';
import { isCityChunk } from './terrain';

/** Abstand der Pfeilmitte zur Kreuzungsmitte (m); quer liegen die Pfeile auf der Spurmitte (`laneInto`). */
export const ARROW_AT = 17;
const RC = 55; // ROAD_CENTER (BLOCK + ROAD / 2), hier ohne Import aus dem Verkehr
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Ob die Straße von Kreuzung (i, j) in Richtung (dx, dz) in einem Stadt-Chunk weitergeht; sonst endet sie im Gelände. */
export const leadsIntoCity = (i: number, j: number, dx: number, dz: number) => isCityChunk(Math.floor((i + dx) / CHUNK_CELLS), Math.floor((j + dz) / CHUNK_CELLS));

const blocked = (x: number, z: number) => overpassHeight(x, z) > 0 || footbridgeHeight(x, z) > 0 || inCityRiver(x, z);

/**
 * Fahrbahn-Details ohne Zufallsstrom (nur Hashes): Richtungspfeile vor jeder Kreuzung nach den erlaubten Abbiegungen
 * (Bodenschrift `ground` mit Text `arrow:` + l/s/r; ihre Oberkante zeigt nach `ry` + π, `ry` weist also dem Fahrer entgegen), Straßenabläufe am Bordstein und Kanaldeckel in der Spur.
 */
export function roadMarks(data: ChunkData, cx: number, cz: number) {
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
      const nx = i * CELL + RC, nz = j * CELL + RC;
      for (const [dx, dz] of DIRS) {
        // Pfeile: Fahrzeug fährt in Richtung (dx, dz) auf die Kreuzung (i, j) zu, Spur rechts
        if (canEnter(i, j, dx, dz) && !(dz !== 0 && Math.floor((nz - dz * ARROW_AT) / CELL) === RAIL_J)) {
          const lane = laneInto(i, j, dx, dz), x = nx - dx * ARROW_AT - dz * lane, z = nz - dz * ARROW_AT + dx * lane;
          const l = canLeave(i, j, dz, -dx) && leadsIntoCity(i, j, dz, -dx), s = canLeave(i, j, dx, dz) && leadsIntoCity(i, j, dx, dz), r = canLeave(i, j, -dz, dx) && leadsIntoCity(i, j, -dz, dx);
          const text = (l ? 'l' : '') + (s ? 's' : '') + (r ? 'r' : '');
          if (text && !blocked(x, z)) data.labels.push({ x, y: 0.025, z, ry: Math.atan2(-dx, -dz), w: 1.5, h: 5, text: 'arrow:' + text, style: 'ground' });
        }
        // Abläufe und Deckel auf dem Abschnitt, der von dieser Kreuzung in -x bzw. -z abgeht (liegt immer im eigenen Chunk)
        if (dx > 0 || dz > 0) continue;
        const seg = segmentFrom(i, j, dx, dz);
        if (seg.type === 'closed' || (dz && j === RAIL_J)) continue;
        const half = ROAD_WIDTH[seg.type] / 2;
        for (const t of [14, 31, 48]) {
          const h = hashCoords(i * 7 - dx, j * 7 - dz, t);
          const side = h & 1 ? 1 : -1, across = side * (half - 0.35);
          const x = nx + dx * t - dz * across, z = nz + dz * t + dx * across;
          if (!blocked(x, z)) withModel(data, 'Strassenablauf', x, 0.012, z, dz ? 0 : Math.PI / 2, (box) => box(0, 0, 0, dz ? 0.75 : 0.45, 0.012, dz ? 0.45 : 0.75, 0x2b2d30));
          if ((h >>> 3) % 3 === 0) { // Kanaldeckel in der Spur
            const o = -side * laneOfType(seg.type), mx = nx + dx * (t + 3) - dz * o, mz = nz + dz * (t + 3) + dx * o;
            if (!blocked(mx, mz)) withModel(data, 'Kanaldeckel', mx, 0.012, mz, h % 6, (box) => box(0, 0, 0, 0.66, 0.01, 0.66, 0x3a3b3d, 'cyl'));
          }
        }
      }
    }
  }
}
