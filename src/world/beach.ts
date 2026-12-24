/**
 * Strandleben an der Südküste: Liegeplätze mit Badegästen, Volleyballfelder, Schwimmer und eine Holzpromenade am Pier.
 * Eigener Zufallsstrom, damit die übrige Wildnis unverändert bleibt. In der Ferne Kästen (je 12 Dreiecke), in der Nähe Modelle aus
 * Blender (`scripts/blender/strand.py`, `withModel`) und Spielfiguren (`withPerson`, `beachLife.ts`).
 */
import { palmProps } from './wild';
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { hashCoords, makeRng } from './rng';
import { withModel, withPerson } from './withModel';
import { PIER_HALF, PIER_LAND, PIER_X, PIER_Z, SEA_LEVEL, isShore, roadDistance, terrainHeight } from './terrain';

/** Promenade: Mitte, halbe Länge, Breite. */
export const PROMENADE = { x: PIER_X, z: PIER_Z - PIER_LAND - 3, half: 60, width: 4 };

const SKIN = [0xe0b48c, 0xc68d62, 0x8d5a3b, 0xf1c9a5];
const CLOTH = [0xd9453a, 0x2f80c8, 0xf2c200, 0x2fa56a, 0xe26aa0, 0x7a5ad9, 0xffffff];

type Put = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void;

const pick = <T>(list: readonly T[], r: number) => list[Math.floor(r * list.length) % list.length];

/** Stehende Blockfigur in Badesachen; `team` = Volleyballfeld, `extra` gehört noch zur Figur (Ball). */
function standing(data: ChunkData, P: Put, x: number, y: number, z: number, r1: number, r2: number, ry = 0, team?: string, extra?: () => void) {
  const skin = pick(SKIN, r1), cloth = pick(CLOTH, r2);
  withPerson(data, { pose: team ? 'play' : 'stand', x, y, z, ry, skin, cloth, team }, () => {
  for (const s of [-1, 1]) { P(x + s * 0.13, y, z, 0.18, 0.8, 0.2, skin); P(x + s * 0.34, y + 0.9, z, 0.13, 0.6, 0.13, skin); }
  P(x, y + 0.72, z, 0.46, 0.25, 0.26, cloth);
  P(x, y + 0.95, z, 0.5, 0.6, 0.26, skin);
  P(x, y + 1.58, z, 0.3, 0.3, 0.3, skin);
  P(x, y + 1.84, z, 0.34, 0.1, 0.34, 0x3a2a18);
  extra?.();
  });
}

/** Auf dem Handtuch liegende Figur, Kopf nach -z. */
function lying(data: ChunkData, P: Put, x: number, y: number, z: number, r1: number, r2: number) {
  const skin = pick(SKIN, r1), cloth = pick(CLOTH, r2);
  towel(data, P, x, y, z, pick(CLOTH, r1 + 0.37));
  withPerson(data, { pose: 'lie', x, y: y + 0.05, z, ry: 0, skin, cloth }, () => {
  for (const s of [-1, 1]) P(x + s * 0.12, y + 0.04, z + 0.5, 0.17, 0.16, 0.8, skin);
  P(x, y + 0.04, z + 0.03, 0.46, 0.2, 0.25, cloth);
  P(x, y + 0.04, z - 0.35, 0.48, 0.2, 0.55, skin);
  P(x, y + 0.04, z - 0.77, 0.28, 0.24, 0.28, skin);
  });
}

export function towel(data: ChunkData, P: Put, x: number, y: number, z: number, color: number) {
  withModel(data, () => P(x, y, z, 0.9, 0.04, 2.0, color), { model: 'Handtuch-Farbe', x, y, z, ry: 0, tint: color, reach: 1.5 });
}

/** Sonnenschirm: weiße und farbige Bahnen, daneben Tasche und Kühlbox. */
export function umbrella(data: ChunkData, P: Put, x: number, y: number, z: number, color: number) {
  const at = { x, y, z, ry: hashCoords(Math.round(x), Math.round(z), 994) % 7, reach: 2 };
  withModel(data, () => {
  P(x, y, z, 0.1, 2.3, 0.1, 0xdddddd);
  P(x, y + 2.25, z, 2.4, 0.12, 2.4, color);
  P(x, y + 2.37, z, 1.3, 0.1, 1.3, 0xffffff);
  }, { model: 'Strandschirm', ...at }, { model: 'Strandschirm-Farbe', ...at, tint: color });
}

export function addBeach(data: ChunkData, cx: number, cz: number, P: Put) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const rng = makeRng(hashCoords(cx, cz, 995));
  const used: { x: number; z: number }[] = [];
  let groups = 0, swimmers = 0;
  for (let t = 0; t < 160 && (groups < 9 || swimmers < 6); t++) {
    const x = x0 + 6 + rng() * (CHUNK_SIZE - 12), z = z0 + 6 + rng() * (CHUNK_SIZE - 12);
    const r1 = rng(), r2 = rng(), r3 = rng();
    const h = terrainHeight(x, z);
    if (!isShore(x, z, h) || h < SEA_LEVEL - 1.1 || roadDistance(x, z) < 9) continue;
    if (Math.abs(x - PIER_X) < PIER_HALF + 7 && z > PIER_Z - PIER_LAND - 10) continue; // Pier frei
    if (Math.abs(x - PROMENADE.x) < PROMENADE.half + 4 && Math.abs(z - PROMENADE.z) < 8) continue;
    if (used.some((u) => Math.hypot(u.x - x, u.z - z) < 9)) continue;
    if (h < SEA_LEVEL - 0.35) { // Schwimmer: Kopf und Schultern über Wasser
      if (swimmers >= 6) continue;
      withPerson(data, { pose: 'swim', x, y: SEA_LEVEL - 0.7, z, ry: r3 * 6.28, skin: pick(SKIN, r1), cloth: pick(CLOTH, r2) }, () => {
      P(x, SEA_LEVEL - 0.15, z, 0.55, 0.25, 0.3, pick(SKIN, r1));
      P(x, SEA_LEVEL + 0.1, z, 0.3, 0.3, 0.3, pick(SKIN, r1));
      P(x, SEA_LEVEL + 0.36, z, 0.33, 0.1, 0.33, pick(CLOTH, r2));
      });
      swimmers++;
    } else {
      if (groups >= 9 || h < SEA_LEVEL + 0.4) continue;
      const flat = [[5, 0], [-5, 0], [0, 4], [0, -4]].every(([dx, dz]) => Math.abs(terrainHeight(x + dx, z + dz) - h) < 0.6);
      if (r3 < 0.18 && flat && roadDistance(x, z) > 18) { // Volleyball
        for (const s of [-1, 1]) data.colliders.push({ x: x + s * 4.5, z, r: 0.15, h: 2.5, y: h });
        withModel(data, () => { for (const s of [-1, 1]) P(x + s * 4.5, h, z, 0.12, 2.5, 0.12, 0xe8e8e4); P(x, h + 1.7, z, 9, 0.7, 0.04, 0xf4f4f0); }, { model: 'Volleyballnetz', x, y: h, z, ry: 0 });
        for (const [i, [dx, dz]] of [[-2.5, -2.6], [2, -3], [-1.8, 2.8], [2.6, 2.4]].entries()) {
          standing(data, P, x + dx, terrainHeight(x + dx, z + dz), z + dz, r1 + i * 0.29, r2 + i * 0.41, Math.atan2(-dx, -dz), `${Math.round(x)},${Math.round(z)}`, i < 3 ? undefined : () => P(x + 0.8, h + 2.6, z - 0.6, 0.3, 0.3, 0.3, 0xffffff)); // zuletzt der Ball
        }
      } else {
        umbrella(data, P, x, h, z, pick(CLOTH, r1));
        for (const [i, s] of [-1, 1].entries()) {
          const lx = x + s * 1.4, lz = z + 0.4, lh = terrainHeight(lx, lz);
          if (i === 0 || r2 < 0.7) lying(data, P, lx, lh, lz, r2 + i * 0.33, r1 + i * 0.53);
          else towel(data, P, lx, lh, lz, pick(CLOTH, r3));
        }
        if (r3 > 0.6) { const sx = x + 2.8, sz = z - 1.5; standing(data, P, sx, terrainHeight(sx, sz), sz, r3, r1, r2 * 6.28); }
      }
      groups++;
    }
    used.push({ x, z });
  }
  addPromenade(data, x0, z0, P);
}

/** Holzsteg parallel zur Küste vor dem Pier, landseitig Laternen, Bänke und Palmen. Stücke je Chunk. */
function addPromenade(data: ChunkData, x0: number, z0: number, P: Put) {
  const { x: mid, z, half, width } = PROMENADE;
  if (z < z0 || z >= z0 + CHUNK_SIZE) return;
  for (let x = mid - half; x < mid + half; x += 2) {
    if (x < x0 || x >= x0 + CHUNK_SIZE) continue;
    const k = Math.round((x - mid + half) / 2);
    // Oberseite auf dem höchsten Eckpunkt, Unterseite unter dem tiefsten: sonst schaut am Hang der Sand durch
    const hs = [x, x + 2].flatMap((ex) => [terrainHeight(ex, z - width / 2), terrainHeight(ex, z), terrainHeight(ex, z + width / 2)]);
    const low = Math.min(...hs) - 0.2;
    const end = (o: number) => Math.max(...hs.slice(o, o + 3)), ya = end(0), yb = end(3);
    withModel(data, () => P(x + 1, low, z, 2, Math.max(...hs) + 0.04 - low, width, k % 2 ? 0x8a6a3c : 0x7e5f36),
      { model: 'Bohlenweg', x: x + 1, y: (ya + yb) / 2 + 0.05, z, ry: 0, tilt: Math.atan2(yb - ya, 2), reach: 1.4 });
    if (Math.abs(x + 1 - mid) < PIER_HALF + 3) continue; // Zugang zum Pier frei
    const bz = z - width / 2 - 0.6, bh = terrainHeight(x + 1, bz);
    if (k % 8 === 2) { // Laterne
      withModel(data, () => P(x + 1, bh, bz, 0.14, 3.2, 0.14, 0x3a3a3e), { model: 'Pierlaterne', x: x + 1, y: bh, z: bz, ry: 0 });
      data.glows.push({ x: x + 1.25, y: bh + 3.1, z: bz, w: 0.4, h: 0.3, d: 0.4, color: 0xfff0b8 });
      data.colliders.push({ x: x + 1, z: bz, r: 0.12, h: 3.2, y: bh });
    } else if (k % 8 === 6) { // Bank, Blick zum Meer
      withModel(data, () => { P(x + 1, bh, bz, 1.8, 0.45, 0.5, 0x8a6a3c); P(x + 1, bh + 0.45, bz - 0.22, 1.8, 0.55, 0.1, 0x8a6a3c); }, { model: 'Bank', x: x + 1, y: bh, z: bz, ry: 0 });
      data.colliders.push({ x: x + 1, z: bz, r: 0.6, h: 0.9, y: bh });
    } else if (k % 16 === 12) { // Palme
      const pz = z - width / 2 - 2.5, ph = terrainHeight(x + 1, pz);
      palmProps(data, x + 1, ph, pz, 1.1, 0.3, k);
      data.colliders.push({ x: x + 1, z: pz, r: 0.3, h: 5.5, y: ph });
    }
  }
}
