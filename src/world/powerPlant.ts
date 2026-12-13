/**
 * Elektrizitätswerk östlich der Stadt (rein): Lage, Bauteile und Hindernisse. Gebäude, Rauch, Sabotage und Handwerker
 * stehen in `gameplay/powerWiring.ts` (nachgeladen).
 */
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { filterProps } from './propFilter';
import { PLANT, plantDist, plantY } from './terrain';

/** Schaltanlage (hier wird manipuliert und repariert), gleich hinter dem Tor an der Landstraße. */
export const CABINET = { x: PLANT.x0 + 50, z: PLANT.z1 - 9 };
/** Tor im Südzaun. */
export const GATE = { x0: PLANT.x0 + 44, x1: PLANT.x0 + 57 };

export interface Block { x: number; z: number; w: number; d: number; h: number }
/** Turbinenhalle und Umspanner. */
export const HALL: Block = { x: PLANT.x0 + 34, z: PLANT.z0 + 38, w: 40, d: 24, h: 13 };
export const TRANSFORMERS: Block[] = [0, 1, 2].map((i) => ({ x: PLANT.x0 + 68 + i * 10, z: PLANT.z1 - 15, w: 5, d: 6, h: 3.4 }));
/** Kühltürme und Schornstein: Mitte, Radius am Boden, Höhe. */
export const TOWERS = [{ x: PLANT.x0 + 76, z: PLANT.z0 + 24, r: 12, h: 32 }, { x: PLANT.x0 + 78, z: PLANT.z0 + 57, r: 10, h: 27 }];
export const CHIMNEY = { x: PLANT.x0 + 8, z: PLANT.z0 + 16, r: 2.2, h: 46 };
/** Strommasten bis zum östlichen Stadtrand. */
export const PYLONS = [{ x: PLANT.x0 - 14, z: -12 }, { x: PLANT.x0 - 82, z: -12 }];

/** Zaunstrecken (Anfang, Ende); das Tor bleibt offen. */
export const FENCE: [number, number, number, number][] = [
  [PLANT.x0, PLANT.z0, PLANT.x1, PLANT.z0], [PLANT.x1, PLANT.z0, PLANT.x1, PLANT.z1], [PLANT.x0, PLANT.z0, PLANT.x0, PLANT.z1],
  [PLANT.x0, PLANT.z1, GATE.x0, PLANT.z1], [GATE.x1, PLANT.z1, PLANT.x1, PLANT.z1],
];

/** Alle Hinderniskreise des Werks. */
export function plantColliders() {
  const out: { x: number; z: number; r: number; h: number }[] = [];
  const line = (x0: number, z0: number, x1: number, z1: number, r: number, h: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 1.7)));
    for (let i = 0; i <= n; i++) out.push({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, r, h });
  };
  for (const f of FENCE) line(...f, 0.7, 2);
  for (const b of [HALL, ...TRANSFORMERS]) {
    const r = Math.min(b.w, b.d) / 4;
    for (const z of [b.z - b.d / 2 + r, b.z, b.z + b.d / 2 - r]) line(b.x - b.w / 2 + r, z, b.x + b.w / 2 - r, z, r, b.h);
  }
  for (const t of [...TOWERS, CHIMNEY]) out.push({ x: t.x, z: t.z, r: t.r, h: t.h });
  for (const p of PYLONS) out.push({ x: p.x, z: p.z, r: 1.6, h: 22 });
  out.push({ x: CABINET.x, z: CABINET.z, r: 0.9, h: 2.4 });
  return out;
}

let colliders: ReturnType<typeof plantColliders> | null = null;
/** Umland-Chunk: Gelände des Werks und der Masten räumen und die Hindernisse eintragen. */
export function addPowerPlant(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  if (x1 < PLANT.x0 - 100 || x0 > PLANT.x1 + 10 || z1 < PLANT.z0 - 10 || z0 > PLANT.z1 + 10) return;
  const free = (x: number, z: number) => plantDist(x, z) > 6 && !PYLONS.some((p) => Math.hypot(p.x - x, p.z - z) < 6);
  data.trees = data.trees.filter((t) => free(t.x, t.z));
  data.colliders = data.colliders.filter((c) => free(c.x, c.z));
  data.buildings = data.buildings.filter((b) => free(b.x, b.z));
  data.labels = data.labels.filter((l) => free(l.x, l.z));
  filterProps(data, (p) => free(p.x, p.z));
  for (const c of (colliders ??= plantColliders())) if (c.x >= x0 && c.x < x1 && c.z >= z0 && c.z < z1) data.colliders.push({ ...c, y: plantY() });
}
