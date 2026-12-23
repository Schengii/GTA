import type { ChunkData, PropShape } from './city';
import type { RestModel } from './propShapes';
import { CHUNK_SIZE } from './dims';
import { REST, restDist, restY } from './terrain';
import { clearWhere } from './umlandSpots';

/**
 * Raststätte in der Wüste (rein): südlich der Autobahn an der Landstraße x = 1915. Tankstelle mit vier Säulen, Kiosk, Diner,
 * Motel, Stellplätze und ein weithin sichtbarer Leuchtmast. Fläche `REST` ist im Gelände eingeebnet und liegt in einem Chunk.
 */
export const REST_PYLON = { x: REST.x0 + 5, z: REST.z0 + 5 };
export function addRestStop(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  if (x1 < REST.x0 - 20 || x0 > REST.x1 + 20 || z1 < REST.z0 - 20 || z0 > REST.z1 + 20) return;
  clearWhere(data, (x, z) => restDist(x, z) > 5);
  const mx = (REST.x0 + REST.x1) / 2, mz = (REST.z0 + REST.z1) / 2, Y = restY();
  if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) return;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => data.props.push({ x, y: Y + y, z, w, h, d, color, shape });
  /** Feines Modell aus Blender für alle Quader, die `parts` setzt (Nahbereich, siehe `withModel`). */
  const M = (model: RestModel, x: number, y: number, z: number, ry: number, parts: () => void) => { const from = data.props.length; parts(); (data.furniture ??= []).push({ model, x, y: Y + y, z, ry, br: [from, data.props.length] }); };
  const C = (x: number, z: number, r: number, h: number) => data.colliders.push({ x, z, r, h, y: Y });
  const G = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.glows.push({ x, y: Y + y, z, w, h, d, color });
  const L = (x: number, y: number, z: number, ry: number, w: number, h: number, text: string) => data.labels.push({ x, y: Y + y, z, ry, w, h, text, style: 'poster' });
  P(mx, 0, mz, REST.x1 - REST.x0, 0.05, REST.z1 - REST.z0, 0x53565a); // Asphalt
  P(REST.x0 - 5.5, 0, 297, 13, 0.06, 11, 0x53565a); // Zufahrt von der Landstraße
  for (const z of [291.8, 302.2]) P(REST.x0 - 5, 0.06, z, 9, 0.02, 0.2, 0xe6e6e0);

  // Zapfsäulen unter dem Dach
  const tx = 1949, tz = 297;
  M('Tankdach', tx, 0, tz, 0, () => {
    for (const dx of [-7, 7]) for (const dz of [-3.6, 3.6]) { P(tx + dx, 0, tz + dz, 0.45, 4.7, 0.45, 0xd8d4c8); C(tx + dx, tz + dz, 0.4, 4.7); }
    P(tx, 4.7, tz, 17, 0.6, 10, 0xc2482c); P(tx, 4.64, tz, 17.2, 0.1, 10.2, 0xf0e6cc);
    for (const px of [-3.4, 3.4]) P(tx + px, 0.05, tz, 1.3, 0.16, 5.4, 0xbdb8ac);
  });
  for (const dx of [-5, 0, 5]) for (const dz of [-2.6, 2.6]) G(tx + dx, 4.56, tz + dz, 2, 0.06, 0.9, 0xfff1d6);
  for (const sz of [-1, 1]) L(tx, 5, tz + sz * 5.14, sz > 0 ? 0 : Math.PI, 7, 0.5, 'WÜSTENTANK');
  data.pumps = data.pumps ?? [];
  for (const px of [-3.4, 3.4]) {
    for (const sz of [-1, 1]) {
      const z = tz + sz * 1.6;
      M('Zapfsaeule-Rast', tx + px, 0.2, z, 0, () => { P(tx + px, 0.2, z, 0.75, 1.55, 0.5, 0xe9e4d6); P(tx + px, 1.75, z, 0.8, 0.28, 0.54, 0xc2482c); P(tx + px, 1.15, z + sz * 0.26, 0.5, 0.34, 0.03, 0x1c2226); });
      C(tx + px, z, 0.6, 1.8);
      data.pumps.push({ x: tx + px, z: z + sz * 2.4, col: { x: tx + px, z } });
    }
  }

  // Kiosk und Diner in einem Bau, Eingänge nach Süden
  const kz = 280, front = kz + 4.5;
  data.buildings.push({ x: 1982, z: kz, w: 30, d: 9, h: 4.2, color: 0xe9dcc0, y: Y });
  M('Rasthaus', 1982, 0, kz, 0, () => {
    P(1982, 0, kz, 30.16, 4.2, 9.16, 0xe9dcc0); P(1982, 0, kz, 30.24, 0.55, 9.24, 0xb0472f); // Verkleidung: verdeckt die Mietshausfassade des Gebäude-Shaders
    for (const x of [1970.6, 1979, 1983.2, 1986.4, 1993.6]) { P(x, 0.75, front + 0.1, 3, 1.9, 0.1, 0xf2ece0); P(x, 0.87, front + 0.12, 2.76, 1.66, 0.1, 0x22323a); } // Schaufenster
    for (const x of [1974, 1990]) { P(x, 0, front + 0.1, 1.9, 2.5, 0.1, 0xf2ece0); P(x, 0.1, front + 0.12, 1.6, 2.28, 0.1, 0x1c2a31); }
    P(1982, 4.2, kz, 30.8, 0.35, 9.8, 0xb9a988); P(1982, 2.95, front + 1.1, 30, 0.14, 2.3, 0xc2482c); // Dachrand, Vordach
    for (let x = 1970.5; x <= 1994; x += 7.6) { P(x, 0, front + 2, 0.14, 2.95, 0.14, 0xe9e4d6); C(x, front + 2, 0.15, 2.95); }
    L(1974, 3.65, front + 0.17, 0, 7, 0.9, 'KIOSK'); L(1990, 3.65, front + 0.17, 0, 10, 0.9, 'DINER ZUM KAKTUS');
    G(1982, 3.14, front + 2.2, 29.6, 0.06, 0.06, 0xff5a7a);
    for (const [x, kind] of [[1974, 'kiosk'], [1990, 'food']] as const) data.shops.push({ x, z: front + 1.2, nx: 0, nz: 1, kind });
    P(1982, 0.05, front + 1.3, 30, 0.1, 2.6, 0xbdb8ac);
    P(1990, 4.55, kz + 3.4, 0.7, 2.6, 0.7, 0x3f8f4e); P(1990, 5.2, kz + 3.4, 1.9, 0.4, 0.4, 0x3f8f4e); // Kaktus auf dem Dach
    P(1968, 0.05, front + 0.5, 0.9, 1.5, 0.6, 0xd8e4ea); C(1968, front + 0.5, 0.5, 1.5); // Eistruhe
    P(1965.4, 0.05, 283, 0.6, 1, 0.6, 0x2f6f4a); C(1965.4, 283, 0.4, 1);
  });
  for (const x of [1980, 1984.5]) { M('Picknicktisch', x, 0.05, 293, 0, () => { P(x, 0.05, 293, 1.8, 0.75, 0.9, 0x8a6a3c); for (const s of [-1, 1]) P(x, 0.4, 293 + s * 0.95, 1.8, 0.1, 0.4, 0x7a5b3a); }); C(x, 293, 1.1, 0.8); } // Picknicktische

  // Motel mit Laubengang, Türen nach Norden
  const qz = 324, qn = qz - 3.5;
  data.buildings.push({ x: 1974, z: qz, w: 46, d: 7, h: 3.4, color: 0xd9b48a, y: Y });
  M('Motelbau', 1974, 0, qz, 0, () => {
    P(1974, 0, qz, 46.16, 3.4, 7.16, 0xe0bd94);
    P(1974, 3.4, qz - 0.9, 47, 0.28, 9.6, 0x8a4a32); P(1974, 0.05, qn - 1, 46, 0.1, 2, 0xbdb8ac);
    for (let k = 0; k < 7; k++) {
      const x = 1954 + k * 6.6;
      P(x, 0.1, qn - 0.1, 1.05, 2.1, 0.08, [0x2f7f8a, 0xc2482c, 0xd9a52a][k % 3]);
      P(x + 2, 1, qn - 0.1, 1.7, 1.15, 0.08, 0x2a3640); G(x + 0.9, 2.1, qn - 0.16, 0.18, 0.22, 0.14, 0xffd9a0);
      P(x - 2, 0, qn - 1.9, 0.14, 3.4, 0.14, 0xe9e4d6); C(x - 2, qn - 1.9, 0.15, 3.4);
    }
  });
  L(1974, 3.0, qn - 1.96, Math.PI, 7, 0.7, 'MOTEL');
  data.shops.push({ x: 1954, z: qn - 1.2, nx: 0, nz: -1, kind: 'hotel' });

  // Stellplätze vor dem Motel
  for (let k = 0; k <= 8; k++) P(1961 + k * 3.4, 0.05, 313.5, 0.12, 0.02, 5, 0xe6e6e0);
  for (const k of [0, 2, 3, 6]) data.parking.push({ x: 1962.7 + k * 3.4, z: 313.5, heading: 0, id: `rast-${k}`, seed: 9400 + k, y: Y });

  // Leuchtmast, Laternen, Kleinkram
  const s = REST_PYLON;
  M('Rasthofmast', s.x, 0, s.z, 0, () => {
    for (const dx of [-1.1, 1.1]) { P(s.x + dx, 0, s.z, 0.4, 17, 0.4, 0x6a7077); C(s.x + dx, s.z, 0.35, 17); }
    P(s.x, 13, s.z, 6.2, 3.6, 0.6, 0x8a2f20); P(s.x, 10.6, s.z, 4.6, 1.8, 0.5, 0x1f3a44); P(s.x, 8.5, s.z, 3.4, 1.9, 0.4, 0x1a1c1e); P(s.x, 17, s.z, 1, 2.2, 0.3, 0xffc85a);
  });
  for (const z of [-1, 1]) {
    const ry = z > 0 ? 0 : Math.PI;
    L(s.x, 14.8, s.z + z * 0.33, ry, 5.8, 1.7, 'RASTHOF'); L(s.x, 11.5, s.z + z * 0.28, ry, 4.2, 0.9, 'TANKEN · ESSEN');
    for (const y of [13.1, 16.4]) G(s.x, y, s.z + z * 0.34, 6, 0.12, 0.08, 0xffb43a);
  }
  for (const [x, z] of [[1936, 318], [1966, 303], [1999, 306]]) { M('Hofleuchte', x, 0, z, 0, () => { P(x, 0, z, 0.16, 6.4, 0.16, 0x3a3f46); P(x, 6.3, z, 1.5, 0.12, 0.4, 0x3a3f46); }); G(x, 6.22, z, 1.2, 0.08, 0.3, 0xffe2ae); C(x, z, 0.2, 6.4); }
}

/** Lichtkegel der Raststätte bei Nacht: [x, z, Radius, Stärke] am Boden (gezeichnet in `umland.ts`). */
export const REST_LIGHTS: readonly [number, number, number, number][] = [[1949, 297, 13, 0.5], [1974, 288.5, 8, 0.38], [1990, 288.5, 9, 0.42], [1982, 288.5, 8, 0.3], [1936, 318, 9, 0.32], [1966, 303, 9, 0.32], [1999, 306, 9, 0.32], [1957, 318, 5, 0.22], [1970, 318, 5, 0.22], [1983, 318, 5, 0.22], [1995, 318, 5, 0.22]];
/** Angestrahlte Wände und Schilder: [x, y, z, Breite, Höhe, Blickrichtung ±z, Stärke]. */
export const REST_WALLS: readonly [number, number, number, number, number, 1 | -1, number][] = [
  [1982, 0.1, 284.72, 30, 2.8, 1, 0.3], [1982, 3.1, 284.74, 30, 1.1, 1, 0.5], [1974, 0.1, 320.34, 46, 3.2, -1, 0.26], [1949, 4.7, 302.2, 17, 0.6, 1, 0.5], [1949, 4.7, 291.8, 17, 0.6, -1, 0.5],
  [REST_PYLON.x, 13, REST_PYLON.z + 0.4, 6.2, 3.6, 1, 0.2], [REST_PYLON.x, 13, REST_PYLON.z - 0.4, 6.2, 3.6, -1, 0.2], [REST_PYLON.x, 10.6, REST_PYLON.z + 0.36, 4.6, 1.8, 1, 0.16], [REST_PYLON.x, 10.6, REST_PYLON.z - 0.36, 4.6, 1.8, -1, 0.16],
];
