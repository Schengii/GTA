import { hashCoords, makeRng } from './rng';
import { CHUNK_SIZE } from './dims';
import { SEA_LEVEL, WILD_ROAD_SPACING, ROAD_OFFSET, biomeWeights, fbm, roadDistance, terrainHeight } from './terrain';
import type { ChunkData } from './city';

/**
 * Inhalte der Wildnis-Chunks: Bäume, Felsen, Kakteen, Strandzubehör, Gehöfte, Tankstellen, Strommasten.
 * Alles absolut in Weltkoordinaten (y = Geländehöhe), eigener Zufallsstrom je Chunk.
 */
export function fillWild(data: ChunkData, cx: number, cz: number) {
  const rng = makeRng(hashCoords(cx, cz, 999));
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color });
  const tree = (x: number, y: number, z: number, s: number, kind: 0 | 1) => {
    data.trees.push({ x, z, s, kind, y });
    data.colliders.push({ x, z, r: 0.3 * s, h: 2.2 * s, y });
  };
  /** Flache Stelle für Bauwerke: Höhenunterschied über die Grundfläche klein, nicht im Wasser, nicht auf der Straße. */
  const flat = (x: number, z: number, r: number) => {
    const h0 = terrainHeight(x, z);
    if (h0 < SEA_LEVEL + 1.2 || roadDistance(x, z) < r + 12) return null;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (Math.abs(terrainHeight(x + dx, z + dz) - h0) > 1.0) return null;
    return h0;
  };

  // Streuobjekte
  for (let i = 0; i < 110; i++) {
    const x = x0 + rng() * CHUNK_SIZE, z = z0 + rng() * CHUNK_SIZE;
    const r1 = rng(), r2 = rng(), r3 = rng();
    if (roadDistance(x, z) < 9) continue;
    const h = terrainHeight(x, z);
    if (h < SEA_LEVEL + 0.4) continue;
    const w = biomeWeights(x, z);
    if (w.hills > 0.5) {
      const forest = fbm(x * 0.004, z * 0.004, 61, 2);
      if (forest > 0.48 && r1 < 0.85) tree(x, h, z, 1.3 + r2 * 1.0, r3 < 0.55 ? 0 : 1);
      else if (r1 < 0.93) { const s = 0.8 + r2 * 2.2; P(x, h - 0.3, z, s * 1.4, s, s * 1.1, r3 < 0.5 ? 0x7d7a74 : 0x6a6862); data.colliders.push({ x, z, r: s * 0.6, h: s * 0.7, y: h }); }
    } else if (w.desert > 0.5) {
      if (r1 < 0.35) { // Kaktus: Stamm und Arme
        const s = 0.9 + r2 * 0.9;
        P(x, h, z, 0.35 * s, 2.6 * s, 0.35 * s, 0x3f7d3a);
        P(x + 0.35 * s, h + 1.1 * s, z, 0.5 * s, 0.25 * s, 0.25 * s, 0x3f7d3a); P(x + 0.6 * s, h + 1.1 * s, z, 0.25 * s, 1.0 * s, 0.25 * s, 0x3f7d3a);
        if (r3 < 0.6) { P(x - 0.3 * s, h + 1.6 * s, z, 0.45 * s, 0.22 * s, 0.22 * s, 0x3f7d3a); P(x - 0.52 * s, h + 1.6 * s, z, 0.22 * s, 0.8 * s, 0.22 * s, 0x3f7d3a); }
        data.colliders.push({ x, z, r: 0.35 * s, h: 2.6 * s, y: h });
      } else if (r1 < 0.5) { const s = 0.7 + r2 * 2.0; P(x, h - 0.2, z, s * 1.5, s, s * 1.2, r3 < 0.5 ? 0xb89a6a : 0xa98757); data.colliders.push({ x, z, r: s * 0.65, h: s * 0.8, y: h }); }
      else if (r1 < 0.62) P(x, h, z, 0.9, 0.35, 0.9, 0x8a7a4a); // Trockenbusch
    } else if (w.sea > 0.5 && h < 3.2) {
      if (r1 < 0.12) { // Palme
        const s = 1 + r2 * 0.5, lean = (r3 - 0.5) * 0.6;
        P(x, h, z, 0.3 * s, 5 * s, 0.3 * s, 0x7a5b3a);
        P(x + lean, h + 5 * s, z, 4 * s, 0.25, 0.7, 0x3d8f3a); P(x + lean, h + 5 * s, z, 0.7, 0.25, 4 * s, 0x3d8f3a);
        P(x + lean, h + 4.7 * s, z, 2.4 * s, 0.2, 2.4 * s, 0x2f7a30);
        data.colliders.push({ x, z, r: 0.3, h: 5 * s, y: h });
      } else if (r1 < 0.2) { // Sonnenschirm mit Liegen
        const col = [0xd9453a, 0x2f80c8, 0xf2c200, 0xffffff, 0x2fa56a][Math.floor(r2 * 5)];
        P(x, h, z, 0.1, 2.4, 0.1, 0xdddddd); P(x, h + 2.35, z, 2.6, 0.15, 2.6, col);
        P(x + 1.5, h, z + 0.4, 0.7, 0.3, 1.8, 0xf2f2ee); P(x - 1.5, h, z - 0.2, 0.7, 0.3, 1.8, 0xf2f2ee);
      } else if (r1 < 0.25) P(x, h, z, 0.5, 0.2, 0.9, 0xffffff - Math.floor(r2 * 0x00ffff)); // Handtuch
    }
  }

  // Bauwerke (je höchstens eines pro Chunk)
  const sx = x0 + 40 + rng() * (CHUNK_SIZE - 80), sz = z0 + 40 + rng() * (CHUNK_SIZE - 80);
  const kind = rng();
  const w0 = biomeWeights(sx, sz);
  const base = flat(sx, sz, 12);
  if (base !== null) {
    if (w0.hills > 0.5 && kind < 0.35) { // Gehöft: Wohnhaus, Scheune, Zaun, Windrad
      data.buildings.push({ x: sx, z: sz, w: 9, d: 7, h: 4.2, color: 0xe6dcc8, y: base });
      data.gables.push({ x: sx, z: sz, w: 9.6, d: 7.6, y: base + 4.2, h: 2.4, rot: 0, color: 0x8a3b2b });
      data.buildings.push({ x: sx + 14, z: sz + 2, w: 10, d: 12, h: 6, color: 0x8f3b30, y: base });
      data.gables.push({ x: sx + 14, z: sz + 2, w: 10.6, d: 12.6, y: base + 6, h: 3.4, rot: 1, color: 0x4a4f55 });
      for (let t = -14; t <= 24; t += 2) { P(sx + t, base, sz + 14, 0.12, 1.1, 0.12, 0x7a5b3a); }
      P(sx + 5, base + 0.9, sz + 14, 40, 0.1, 0.1, 0x7a5b3a);
      tree(sx - 9, base, sz + 3, 1.8, 1); tree(sx - 11, base, sz - 5, 1.6, 0);
    } else if (w0.hills > 0.5 && kind < 0.55) { // Windrad
      P(sx, base, sz, 0.8, 30, 0.8, 0xe8e8e4); data.colliders.push({ x: sx, z: sz, r: 0.6, h: 30, y: base });
      P(sx, base + 30, sz - 0.9, 0.7, 1.0, 1.6, 0xd8d8d4);
      P(sx, base + 30, sz - 1.8, 0.25, 12, 0.12, 0xf2f2ee); P(sx, base + 30, sz - 1.8, 12, 0.25, 0.12, 0xf2f2ee);
    } else if (w0.desert > 0.5 && kind < 0.3) { // Tankstelle
      data.buildings.push({ x: sx, z: sz - 8, w: 10, d: 6, h: 3.6, color: 0xe0d8c0, y: base });
      P(sx, base + 4.3, sz + 4, 14, 0.3, 9, 0xd9453a);
      for (const dx of [-5, 5]) { P(sx + dx, base, sz + 4 - 3.5, 0.4, 4.3, 0.4, 0xcfcfcf); P(sx + dx, base, sz + 4 + 3.5, 0.4, 4.3, 0.4, 0xcfcfcf); data.colliders.push({ x: sx + dx, z: sz + 0.5, r: 0.3, h: 4.3, y: base }, { x: sx + dx, z: sz + 7.5, r: 0.3, h: 4.3, y: base }); }
      for (const dx of [-2.5, 2.5]) { P(sx + dx, base, sz + 4, 0.7, 1.4, 0.5, 0x3a4a5a); data.colliders.push({ x: sx + dx, z: sz + 4, r: 0.5, h: 1.4, y: base }); }
      P(sx, base, sz + 4, 15, 0.02, 10, 0x55585c);
    } else if (w0.desert > 0.5 && kind < 0.55) { // Ruine
      for (let k = 0; k < 6; k++) {
        const wx = sx + (rng() - 0.5) * 14, wz = sz + (rng() - 0.5) * 14, hh = 1.2 + rng() * 2.8;
        const alongX = rng() < 0.5;
        P(wx, base, wz, alongX ? 5 : 0.6, hh, alongX ? 0.6 : 5, 0xb59c72);
        for (const o of [-1.6, 0, 1.6]) data.colliders.push({ x: wx + (alongX ? o : 0), z: wz + (alongX ? 0 : o), r: 0.9, h: hh, y: base });
      }
    } else if (w0.sea > 0.5 && terrainHeight(sx, sz) < 2.5 && kind < 0.5) { // Rettungsturm
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P(sx + dx * 1.3, base, sz + dz * 1.3, 0.2, 2.6, 0.2, 0xe6e6e0);
      P(sx, base + 2.6, sz, 3.6, 0.2, 3.6, 0xe6e6e0); P(sx, base + 2.8, sz, 2.8, 1.5, 2.8, 0xd9453a); P(sx, base + 4.3, sz, 3.4, 0.2, 3.4, 0xe6e6e0);
      data.colliders.push({ x: sx, z: sz, r: 1.8, h: 4.5, y: base });
    }
  }

  // Strommasten entlang der Landstraßen (Wüste und Hügel), alle 62 m
  const firstK = Math.ceil((x0 - ROAD_OFFSET) / WILD_ROAD_SPACING), lastK = Math.floor((x0 + CHUNK_SIZE - ROAD_OFFSET) / WILD_ROAD_SPACING);
  for (let k = firstK; k <= lastK; k++) {
    const rx = ROAD_OFFSET + k * WILD_ROAD_SPACING;
    for (let z = z0 + 31; z < z0 + CHUNK_SIZE; z += 62) {
      const px = rx + 8.5, w = biomeWeights(px, z), h = terrainHeight(px, z);
      if (w.sea > 0.5 || h < SEA_LEVEL + 1) continue;
      P(px, h, z, 0.28, 9, 0.28, 0x6a4f35); P(px, h + 8.2, z, 2.6, 0.18, 0.18, 0x5a4330);
      data.colliders.push({ x: px, z, r: 0.25, h: 9, y: h });
    }
  }
}
