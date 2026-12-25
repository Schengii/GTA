import { Land, bonnLandTeil, bonnNah } from '../bonn/region';
import { CHUNK_SIZE } from './dims';
import { BRIDGE_HALF, TERRAIN_N, TUNNEL_HALF, TUNNEL_X, TUNNEL_Z, bridgeNear, highwayDist, terrainColor, terrainHeightExact, tunnelGapCell } from './terrain';

/** Geländenetz eines Wildnis-Chunks als reine Zahlen (ohne Three.js, damit der Hintergrund es rechnen kann: rund 15 ms je Chunk). */
export interface TerrainNet { pos: Float32Array; nor: Float32Array; color: Float32Array; /** Je Punkt: Landstraßen (1), nur Autobahn (−1), keine (0) und Anteil der Äcker */ road: Float32Array; idx: Uint32Array }

/** Höhen und Normalen aus der Höhenfunktion (nahtlos zu Nachbarn), Farben nach Gebiet, `road` 0 = hier keine Asphaltfarbe. */
export function terrainNet(cx: number, cz: number, N = TERRAIN_N): TerrainNet {
  const step = CHUNK_SIZE / N, x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const W = N + 3; // Höhenraster mit je einem Rand für Normalen
  const hs = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) hs[j * W + i] = terrainHeightExact(x0 + (i - 1) * step, z0 + (j - 1) * step);
  const H = (i: number, j: number) => hs[(j + 1) * W + (i + 1)];
  const V = (N + 1) * (N + 1);
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), color = new Float32Array(V * 3), road = new Float32Array(V * 2).fill(1);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, x = x0 + i * step, z = z0 + j * step, h = H(i, j);
    const dx = (H(i + 1, j) - H(i - 1, j)) / (2 * step), dz = (H(i, j + 1) - H(i, j - 1)) / (2 * step);
    const inv = 1 / Math.hypot(dx, 1, dz);
    pos.set([x, h, z], k * 3); nor.set([-dx * inv, inv, -dz * inv], k * 3);
    color.set(terrainColor(x, z, h, Math.hypot(dx, dz)), k * 3);
    // Keine Asphaltfarbe auf dem Berg über dem Tunnel und unter Brücken
    const bz = bridgeNear(z, 8);
    if ((Math.abs(x - TUNNEL_X) < 40 && Math.abs(z - TUNNEL_Z) < TUNNEL_HALF - 6) || (bz && Math.abs(x - bz.xc) < BRIDGE_HALF + 4)) road[k * 2] = 0;
    if (bonnNah(x, z)) { road[k * 2] = highwayDist(x, z) < 45 ? -1 : 0; road[k * 2 + 1] = bonnLandTeil(x, z, Land.feld); }
  }
  const idx = new Uint32Array(N * N * 6);
  let t = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (tunnelGapCell(x0 + i * step, z0 + j * step)) continue; // Portal: keine schräge Fläche quer durch die Röhre
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.set([a, c, b, b, c, d], t); t += 6;
  }
  return { pos, nor, color, road, idx: t < idx.length ? idx.slice(0, t) : idx };
}
