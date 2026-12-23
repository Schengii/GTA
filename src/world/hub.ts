import { withModel } from './playground';
import { BLOCK, CELL, CHUNK_CELLS, ROAD } from './dims';
import { clearInside } from './rail';
import { special } from './specials';
import type { ChunkData, Prop, PropShape } from './city';

/**
 * Bahnhofsplatz am Hauptbahnhof (rein, deterministisch, kein Zufallsstrom): Der Block (HUB_I, HUB_J) liegt zwischen der
 * Straßenbahnlinie (Straße im Süden) und dem Hauptbahnhof dahinter. Hier halten Straßenbahn, Linienbusse und Taxis,
 * dazu liegt der Fernbahnhof direkt südlich. `carveHub` läuft nach der normalen Erzeugung und räumt den Block ab.
 */
export const HUB_I = -1, HUB_J = 3;
const H = 0.25; // Gehwegniveau (SIDEWALK_H)
/** Eckpunkt links oben des Platzes. */
export const HUB_X0 = HUB_I * CELL, HUB_Z0 = HUB_J * CELL;
export const HUB_CENTER = { x: HUB_X0 + BLOCK / 2, z: HUB_Z0 + BLOCK / 2 };
const RC = BLOCK + ROAD / 2;
/** Spurabstand (wie LANE in traffic/trafficAI.ts). */
const LANE = 3.5;

/**
 * Bushaltestellen rund um den Platz (Haltepunkt der Busmitte auf der rechten Spur, Fahrtrichtung), eine je Seite:
 * Norden Richtung Osten, Osten Richtung Süden, Süden Richtung Westen, Westen Richtung Norden (Uhrzeigersinn).
 */
export const HUB_BUS_STOPS: { x: number; z: number; dx: number; dz: number }[] = [
  { x: HUB_X0 + BLOCK / 2 - 3, z: HUB_Z0 - LANE, dx: 1, dz: 0 },
  { x: HUB_X0 + BLOCK + LANE, z: HUB_Z0 + BLOCK / 2 - 3, dx: 0, dz: 1 },
  { x: HUB_X0 + BLOCK / 2 + 3, z: HUB_Z0 + BLOCK + LANE, dx: -1, dz: 0 },
  { x: HUB_X0 - LANE, z: HUB_Z0 + BLOCK / 2 + 3, dx: 0, dz: -1 },
];

/**
 * Buslinien am Hauptbahnhof (Kreuzungsindex der Ecke links oben, Kantenlänge, Uhrzeigersinn, Busart):
 * Linie 1 umrundet den Platz, Linie 2 fährt eine größere Runde, Linie 3 (Shuttle) umrundet den Busbahnhof,
 * Linie 4 (Reisebus) verbindet Platz und Busbahnhof über die Bahnübergänge.
 */
export const HUB_LOOPS = [
  { i0: HUB_I - 1, j0: HUB_J - 1, n: 1, bus: 'bus', color: 0xc8312b },
  { i0: HUB_I - 1, j0: HUB_J - 1, n: 2, bus: 'bus', color: 0x2f8a4a },
  { i0: HUB_I - 1, j0: HUB_J + 1, n: 1, bus: 'shuttle', color: 0xe8e8e4 },
  { i0: HUB_I - 1, j0: HUB_J - 1, n: 3, bus: 'coach', color: 0x1f4e8c },
] as const;
/** Mitte einer Kreuzung (Weltkoordinaten) – der Kreuzungsindex der Linien wie im Verkehr. */
export const crossingXZ = (i: number, j: number) => ({ x: RC + i * CELL, z: RC + j * CELL });

/** Taxistand im Südwesten des Platzes: drei Reihen mit acht Wagen (Mitte, Ausrichtung nach Westen), vorn am Südrand. */
export const HUB_TAXIS: { x: number; z: number; heading: number }[] = ([[BLOCK - 3.4, [5, 10.8, 16.6]], [BLOCK - 8.4, [5, 10.8, 16.6]], [BLOCK - 13.2, [8, 14]]] as const)
  .flatMap(([z, xs]) => xs.map((t) => ({ x: HUB_X0 + t, z: HUB_Z0 + z, heading: -Math.PI / 2 })));

/** Bänke in der Ausfahrt der Taxis bleiben als Kulisse stehen, sperren aber nicht (die Taxis fahren geradeaus nach Westen). */
export function clearHubBenches(data: ChunkData) {
  data.colliders = data.colliders.filter((o) => !o.bench || !HUB_TAXIS.some((t) => o.x < t.x && o.x > HUB_CENTER.x - 24 && Math.abs(o.z - t.z) < 1.1 + o.r));
}

export function carveHub(data: ChunkData, cx: number, cz: number) {
  const a = HUB_I - cx * CHUNK_CELLS, b = HUB_J - cz * CHUNK_CELLS;
  if (a < 0 || a >= CHUNK_CELLS || b < 0 || b >= CHUNK_CELLS) return;
  const bx = HUB_X0, bz = HUB_Z0, m = 1.2;
  const inside = (x: number, z: number) => x > bx + m && x < bx + BLOCK - m && z > bz + m && z < bz + BLOCK - m;
  clearInside(data, inside, bx, bz);
  data.lamps = data.lamps.filter((l) => !inside(l.x, l.z));
  for (const bl of data.blocks) if (Math.abs(bl.x - HUB_CENTER.x) < 1 && Math.abs(bl.z - HUB_CENTER.z) < 1) bl.park = false;

  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) =>
    data.props.push(shape ? { x, y, z, w, h, d, color, shape } : { x, y, z, w, h, d, color } as Prop);
  const col = (x: number, z: number, r: number, h: number) => data.colliders.push({ x, z, r, h });
  const cx0 = HUB_CENTER.x, cz0 = HUB_CENTER.z;

  for (const s of HUB_BUS_STOPS) data.busStops.push({ ...s });

  // Pflaster: helle Fläche mit dunklem Wegekreuz und Rand
  P(cx0, H, cz0, BLOCK - 3, 0.04, BLOCK - 3, 0xd3ccbc);
  P(cx0, H + 0.04, cz0, BLOCK - 3, 0.012, 3.4, 0xa9a291);
  P(cx0, H + 0.04, cz0, 3.4, 0.012, BLOCK - 3, 0xa9a291);
  for (const s of [-1, 1]) {
    P(cx0, H + 0.04, cz0 + s * 20.5, BLOCK - 3, 0.012, 0.5, 0x8c8676);
    P(cx0 + s * 20.5, H + 0.04, cz0, 0.5, 0.012, BLOCK - 3, 0x8c8676);
  }
  // Brunnen in der Mitte
  withModel(data, 'Brunnen-gross', cx0, H, cz0, 0, (b) => {
    b(0, 0, 0, 9.5, 0.72, 9.5, 0x7a776f, 'cyl'); b(0, 0.02, 0, 8.6, 0.72, 8.6, 0x2f6a8c, 'cyl');
    b(0, 0, 0, 0.8, 3.2, 0.8, 0x7a776f, 'cyl'); b(0, 1.6, 0, 3.8, 0.2, 3.8, 0x7a776f, 'cyl'); b(0, 2.88, 0, 2.1, 0.18, 2.1, 0x7a776f, 'cyl');
  });
  for (let k = 0; k < 12; k++) col(cx0 + Math.cos((k * Math.PI) / 6) * 4.1, cz0 + Math.sin((k * Math.PI) / 6) * 4.1, 0.95, 0.8); // Beckenrand als Ring kleiner Hindernisse
  data.labels.push({ x: cx0, y: H + 4.4, z: cz0 + 1.1, ry: 0, w: 5.4, h: 0.9, text: 'BAHNHOFSPLATZ', style: 'poster' });

  // Wartehallen an den vier Seiten: Dach auf Stahlpfosten, Glasrückwand, Bänke, Haltestellenschild
  const shelter = (x: number, z: number, alongX: boolean, inward: number, len: number) => {
    const w = alongX ? len : 3.2, d = alongX ? 3.2 : len;
    P(x, H + 3.3, z, w, 0.16, d, 0x2f4a6b);
    P(x, H + 3.2, z, w + 0.1, 0.1, d + 0.1, 0x1f5fbf);
    for (const t of [-len / 2 + 0.3, 0, len / 2 - 0.3]) for (const s of [-1, 1]) {
      const px = alongX ? x + t : x + s * 1.5, pz = alongX ? z + s * 1.5 : z + t;
      P(px, H, pz, 0.14, 3.3, 0.14, 0x3a4048, 'cyl'); col(px, pz, 0.14, 3.3);
    }
    // Glasrückwand zur Platzseite, Bank davor
    const gx = alongX ? x : x - inward * 1.5, gz = alongX ? z - inward * 1.5 : z;
    P(gx, H + 0.2, gz, alongX ? len - 0.6 : 0.05, 2.6, alongX ? 0.05 : len - 0.6, 0xbfd6e4, 'glass');
    for (const t of [-len / 4, len / 4]) {
      const bx2 = alongX ? x + t : x - inward * 0.5, bz2 = alongX ? z - inward * 0.5 : z + t;
      P(bx2, H + 0.45, bz2, alongX ? 2.2 : 0.5, 0.08, alongX ? 0.5 : 2.2, 0x7a5a3a);
      P(bx2, H, bz2, alongX ? 2.0 : 0.4, 0.45, alongX ? 0.4 : 2.0, 0x3a4048);
    }
    data.glows.push({ x, y: H + 3.12, z, w: alongX ? len - 1 : 0.3, h: 0.05, d: alongX ? 0.3 : len - 1, color: 0xdfe6ee });
  };
  shelter(HUB_X0 + BLOCK / 2, HUB_Z0 + 2.2, true, -1, 22);   // Nord (`inward` zeigt zur Straße; die Glasrückwand steht auf der Platzseite)
  shelter(HUB_X0 + BLOCK - 2.2, HUB_Z0 + BLOCK / 2, false, 1, 22); // Ost
  shelter(HUB_X0 + BLOCK / 2 + 8, HUB_Z0 + BLOCK - 2.2, true, 1, 20); // Süd (neben der Straßenbahnhaltestelle)
  shelter(HUB_X0 + 2.2, HUB_Z0 + BLOCK / 2, false, -1, 18);  // West (kürzer, damit die hintere Taxireihe ausfahren kann)
  // Schilder: Bus an jeder Seite, Taxi am Standplatz
  for (const s of HUB_BUS_STOPS) {
    const sx = s.dz !== 0 ? (s.x > cx0 ? HUB_X0 + BLOCK - 0.6 : HUB_X0 + 0.6) : s.x + 2.2;
    const sz = s.dz !== 0 ? s.z + 2.2 : (s.z > cz0 ? HUB_Z0 + BLOCK - 0.6 : HUB_Z0 + 0.6);
    P(sx, H, sz, 0.08, 2.7, 0.08, 0x8c9299, 'cyl'); col(sx, sz, 0.08, 2.7);
    P(sx, H + 2.15, sz, 0.5, 0.5, 0.05, 0xf2c200); P(sx, H + 2.2, sz, 0.3, 0.32, 0.07, 0x1f7a3a);
  }
  P(HUB_X0 + 20.5, H, HUB_Z0 + BLOCK - 3.4, 0.08, 2.9, 0.08, 0x8c9299, 'cyl'); col(HUB_X0 + 20.5, HUB_Z0 + BLOCK - 3.4, 0.08, 2.9);
  data.labels.push({ x: HUB_X0 + 20.5, y: H + 2.6, z: HUB_Z0 + BLOCK - 3.4 - 0.1, ry: Math.PI, w: 1.6, h: 0.5, text: 'TAXI', style: 'poster' });
  data.labels.push({ x: HUB_X0 + 20.5, y: H + 2.6, z: HUB_Z0 + BLOCK - 3.4 + 0.1, ry: 0, w: 1.6, h: 0.5, text: 'TAXI', style: 'poster' });
  for (const dz of [1.6, 5.9, 10.9]) P(HUB_X0 + 11, H + 0.04, HUB_Z0 + BLOCK - dz, 17, 0.012, 0.18, 0xf2c200); // Standplatzlinien
  HUB_TAXIS.forEach((t, k) => data.parking.push({ x: t.x, z: t.z, heading: t.heading, id: `hub-taxi-${k}`, seed: 9100 + k, model: 'taxi' }));

  // Reisezentrum (kleines Gebäude) und Laternen, Bäume, Bänke am Rand der Wege
  special(data, { model: 'Fahrkartenhaus', x: HUB_X0 + 36, y: H, z: HUB_Z0 + 13, ry: 0, color: 0xd9d2c3 }, () => {
    data.buildings.push({ x: HUB_X0 + 36, z: HUB_Z0 + 13, w: 11, d: 7, h: 4.4, color: 0xd9d2c3 });
    data.trims.push({ x: HUB_X0 + 36, z: HUB_Z0 + 13, w: 11.6, d: 7.6, y: H + 4.4, h: 0.4, color: 0x4a5058 });
  });
  data.labels.push({ x: HUB_X0 + 36, y: H + 3.1, z: HUB_Z0 + 13 + 3.55, ry: 0, w: 5.2, h: 0.8, text: 'FAHRKARTEN', style: 'poster' });
  for (const [lx, lz] of [[8, 8], [40, 8], [4, 29], [40, 40]] as const) data.lamps.push({ x: HUB_X0 + lx, z: HUB_Z0 + lz });
  for (const [tx, tz, k] of [[9, 24, 0], [39, 24, 1], [24, 9, 0], [25, 39, 1]] as const) data.trees.push({ x: HUB_X0 + tx, z: HUB_Z0 + tz, s: 0.7, kind: k });
  for (const [tx, tz] of [[13.5, 21.5], [34.5, 26.5]] as const) {
    P(HUB_X0 + tx, H + 0.45, HUB_Z0 + tz, 2.2, 0.08, 0.5, 0x7a5a3a);
    P(HUB_X0 + tx, H, HUB_Z0 + tz, 2.0, 0.45, 0.4, 0x3a4048);
  }
}
