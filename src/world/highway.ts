import { CHUNK_SIZE } from './dims';
import { HW_HALF, HW_LEN, HW_Z, ROAD_OFFSET, WILD_ROAD_SPACING, highwayHeight } from './terrain';
import type { ChunkData } from './city';

/** x-Positionen der Anschlussstellen: dort kreuzen die Nord-Süd-Landstraßen (Leitplanke und Mittelstreifen unterbrochen). */
const interchangeX = (x: number) => ROAD_OFFSET + Math.round((x - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;
const GAP = 15;

/**
 * Ausstattung der Autobahn A1 in einem Wildnis-Chunk: Betonmittelstreifen, Leitplanken (mit Kollision), Schilderbrücken an den Anschlussstellen.
 * Die Fahrbahn selbst malt der Gelände-Shader, die Höhe kommt aus terrain.ts (highwayHeight).
 */
export function addHighway(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  if (HW_Z + HW_HALF + 2 < z0 || HW_Z - HW_HALF - 2 > z0 + CHUNK_SIZE) return;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color });
  const STEP = 6;
  for (let xs = Math.ceil(x0 / STEP) * STEP; xs < x0 + CHUNK_SIZE; xs += STEP) {
    const x = xs + STEP / 2;
    if (Math.abs(x) > HW_LEN - 10) continue;
    if (Math.abs(x - interchangeX(x)) < GAP) continue;
    const y = highwayHeight(x);
    P(x, y, HW_Z, STEP + 0.05, 0.85, 0.55, 0xb9b9b4); // Betonmittelstreifen
    P(x, y + 0.45, HW_Z - HW_HALF + 0.2, STEP + 0.05, 0.35, 0.12, 0xaeb3b8); // Leitplanken
    P(x, y + 0.45, HW_Z + HW_HALF - 0.2, STEP + 0.05, 0.35, 0.12, 0xaeb3b8);
    for (const dx of [-2.5, 2.5]) {
      const px = x + dx;
      P(px, y, HW_Z - HW_HALF + 0.2, 0.12, 0.8, 0.12, 0x70757a);
      P(px, y, HW_Z + HW_HALF - 0.2, 0.12, 0.8, 0.12, 0x70757a);
    }
    for (const t of [-1.5, 1.5]) {
      data.colliders.push({ x: x + t, z: HW_Z, r: 0.5, h: 0.85, y });
      data.colliders.push({ x: x + t, z: HW_Z - HW_HALF + 0.2, r: 0.4, h: 0.8, y });
      data.colliders.push({ x: x + t, z: HW_Z + HW_HALF - 0.2, r: 0.4, h: 0.8, y });
    }
  }
  // Schilderbrücken kurz vor jeder Anschlussstelle (für beide Richtungen)
  for (let k = Math.floor((x0 - ROAD_OFFSET) / WILD_ROAD_SPACING) - 1; k <= Math.ceil((x0 + CHUNK_SIZE - ROAD_OFFSET) / WILD_ROAD_SPACING) + 1; k++) {
    const xr = ROAD_OFFSET + k * WILD_ROAD_SPACING;
    if (Math.abs(xr) > HW_LEN - 100) continue;
    for (const side of [-1, 1]) { // -1: vor der Ausfahrt für Ostverkehr, 1: für Westverkehr
      const xg = xr + side * 60;
      if (xg < x0 || xg >= x0 + CHUNK_SIZE) continue;
      const y = highwayHeight(xg), name = side < 0 ? 'OST · WÜSTE' : 'WEST · HÜGELLAND';
      for (const sd of [-1, 1]) {
        P(xg, y, HW_Z + sd * (HW_HALF + 1.2), 0.5, 7, 0.5, 0x5c6066);
        data.colliders.push({ x: xg, z: HW_Z + sd * (HW_HALF + 1.2), r: 0.4, h: 7, y });
      }
      P(xg, y + 6.2, HW_Z, 0.9, 1.5, 2 * (HW_HALF + 1.2) + 0.5, 0x1f6b3a); // Querträger (grün)
      const arrow = side < 0 ? '→' : '←';
      data.labels.push({ x: xg + side * 0.5, y: y + 6.95, z: HW_Z, ry: side < 0 ? -Math.PI / 2 : Math.PI / 2, w: 18, h: 1.25, text: `A1 ${arrow} ${name} · Ausfahrt ${Math.abs(k) + 1}`, style: 'poster' });
    }
  }
}
