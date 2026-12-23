import { special } from './specials';
import { BLOCK, CELL, CHUNK_CELLS } from './dims';
import { clearInside } from './rail';
import { filterProps } from './propFilter';
import type { ChunkData, Prop, PropShape } from './city';

/**
 * Busbahnhof (ZOB) direkt südlich des Hauptbahnhofs (rein, deterministisch, kein Zufallsstrom): vier Bussteige mit
 * abgestellten Bussen verschiedener Art, Haltestellen an drei Straßenseiten für die Linienbusse, dazu Hotel und Post.
 * `carveBusStation` läuft nach der normalen Erzeugung und räumt den Block ab.
 */
export const ZOB_I = -1, ZOB_J = 5;
const H = 0.25;
export const ZOB_X0 = ZOB_I * CELL, ZOB_Z0 = ZOB_J * CELL;
export const ZOB_CENTER = { x: ZOB_X0 + BLOCK / 2, z: ZOB_Z0 + BLOCK / 2 };
const LANE = 3.5;

/** Bussteige (Mitte des Busses, Nase nach Norden zur Ausfahrt); die Busse kommen von den Linien (`traffic/zobTerminal.ts`). */
export const ZOB_BAYS = ([['coach', 6.5], ['bus', 17], ['shuttle', 27.5], ['bus', 38]] as const)
  .map(([model, t]) => ({ x: ZOB_X0 + t, z: ZOB_Z0 + 19, heading: Math.PI, model }));

/** Haltepunkte der Bussteige für die Fahrgäste (Wartende auf der Insel östlich der Bucht; `y` = Höhe der Insel). */
export const ZOB_BAY_STOPS = ZOB_BAYS.map((b) => ({ x: b.x - 1.3, z: b.z, dx: 0, dz: -1, n: 2, y: H + 0.2 }));

/** Haltestellen der Linienbusse (Uhrzeigersinn): Nordseite Richtung Osten, Süden Richtung Westen, Westen Richtung Norden. */
export const ZOB_BUS_STOPS: { x: number; z: number; dx: number; dz: number }[] = [
  { x: ZOB_X0 + BLOCK / 2 - 3, z: ZOB_Z0 - LANE, dx: 1, dz: 0 },
  { x: ZOB_X0 + BLOCK / 2 + 3, z: ZOB_Z0 + BLOCK + LANE, dx: -1, dz: 0 },
  { x: ZOB_X0 - LANE, z: ZOB_Z0 + BLOCK / 2 + 3, dx: 0, dz: -1 },
];

export function carveBusStation(data: ChunkData, cx: number, cz: number) {
  const a = ZOB_I - cx * CHUNK_CELLS, b = ZOB_J - cz * CHUNK_CELLS;
  if (a < 0 || a >= CHUNK_CELLS || b < 0 || b >= CHUNK_CELLS) return;
  const bx = ZOB_X0, bz = ZOB_Z0, m = 1.2;
  const inside = (x: number, z: number) => x > bx + m && x < bx + BLOCK - m && z > bz + m && z < bz + BLOCK - m;
  clearInside(data, inside, bx, bz);
  data.lamps = data.lamps.filter((l) => !inside(l.x, l.z));
  // Nordrand: hier fahren die Busse aus, alte Straßenmöbel (Wartehäuschen, Hydrant) stünden vor den Buchten
  const edge = (o: { x: number; z: number }) => o.x > bx && o.x < bx + BLOCK && o.z > bz - 0.5 && o.z < bz + 1.6;
  filterProps(data, (o) => !edge(o));
  data.colliders = data.colliders.filter((o) => !edge(o));
  data.labels = data.labels.filter((o) => !edge(o));
  data.glows = data.glows.filter((o) => !edge(o));
  if (data.seats) data.seats = data.seats.filter((o) => !edge(o));
  for (const bl of data.blocks) if (Math.abs(bl.x - ZOB_CENTER.x) < 1 && Math.abs(bl.z - ZOB_CENTER.z) < 1) bl.park = false;

  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) =>
    data.props.push(shape ? { x, y, z, w, h, d, color, shape } : { x, y, z, w, h, d, color } as Prop);
  const post = (x: number, z: number, h: number) => { P(x, H, z, 0.14, h, 0.14, 0x3a4048, 'cyl'); data.colliders.push({ x, z, r: 0.14, h }); };

  for (const s of ZOB_BUS_STOPS) if (!data.busStops.some((o) => o.x === s.x && o.z === s.z)) data.busStops.push({ ...s });
  // Haltestellenschild der Nordseite auf der Insel von Steig A
  const sign = ZOB_BAYS[0].x + 3.8;
  post(sign, bz + 0.7, 2.7);
  P(sign, H + 2.15, bz + 0.7, 0.5, 0.5, 0.05, 0xf2c200); P(sign, H + 2.2, bz + 0.7, 0.3, 0.32, 0.07, 0x1f7a3a);
  P(ZOB_CENTER.x, H, ZOB_CENTER.z, BLOCK - 3, 0.04, BLOCK - 3, 0x55585c); // Asphaltfläche

  // Je Bussteig eine Insel östlich der Haltebucht mit Dach, Bank und Schild
  ZOB_BAYS.forEach((bay, k) => {
    const px = bay.x + 3.8, pz = bay.z;
    P(px, H + 0.04, pz, 2.4, 0.16, 18, 0xc9c4b6);
    P(bay.x - 1.9, H + 0.04, pz, 0.16, 0.012, 18, 0xf2c200); // Buchtmarkierung
    P(px, H + 3.2, pz, 2.8, 0.14, 14, 0x2f4a6b);
    for (const t of [-6.5, 0, 6.5]) post(px, pz + t, 3.2);
    for (const t of [-3.2, 3.2]) P(px, H + 0.62, pz + t, 0.45, 0.08, 1.8, 0x7a5a3a);
    data.glows.push({ x: px, y: H + 3.12, z: pz, w: 0.3, h: 0.05, d: 12, color: 0xdfe6ee });
    for (const ry of [0, Math.PI]) data.labels.push({ x: px, y: H + 3.65, z: pz - 7 + (ry ? -0.05 : 0.05), ry, w: 2.4, h: 0.6, text: `STEIG ${'ABCD'[k]}`, style: 'poster' });
  });
  // Einfahrtsschild: die Pfosten stehen auf den Inseln von Steig B und C, nicht vor den Buchten
  const [left, right] = [ZOB_BAYS[1].x + 3.8, ZOB_BAYS[2].x + 3.8];
  for (const ry of [0, Math.PI]) data.labels.push({ x: (left + right) / 2, y: H + 4.6, z: bz + 3 + (ry ? -0.05 : 0.05), ry, w: right - left, h: 1.0, text: 'BUSBAHNHOF', style: 'poster' });
  for (const x of [left, right]) post(x, bz + 3, 9.6); // tragen auch die große Abfahrtstafel (world/stopDecor.ts, ZOB_BOARD)

  // Südseite: Hotel und Postgebäude
  special(data, { model: 'Bahnhofshotel', x: bx + 15, y: H, z: bz + 40, ry: Math.PI, color: 0xc9b98f }, () => {
    data.buildings.push({ x: bx + 15, z: bz + 40, w: 24, d: 10, h: 17, color: 0x9fa7b5 });
    data.trims.push({ x: bx + 15, z: bz + 40, w: 24.6, d: 10.6, y: H, h: 0.7, color: 0x5d6470 });
  });
  special(data, { model: 'Postamt', x: bx + 38, y: H, z: bz + 40, ry: Math.PI, color: 0xb5674a }, () => { data.buildings.push({ x: bx + 38, z: bz + 40, w: 12, d: 9, h: 6.5, color: 0xd8c6a0 }); });
  data.labels.push({ x: bx + 15, y: H + 11, z: bz + 40 - 5.05, ry: Math.PI, w: 5.6, h: 0.9, text: 'HOTEL AM BAHNHOF', style: 'poster' });
  data.labels.push({ x: bx + 38, y: H + 4.6, z: bz + 40 - 4.55, ry: Math.PI, w: 4.4, h: 0.8, text: 'POST', style: 'poster' });
  for (const [lx, lz] of [[3, 3], [45, 3], [3, 31], [45, 31]] as const) data.lamps.push({ x: bx + lx, z: bz + lz });
}
