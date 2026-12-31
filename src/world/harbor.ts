import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { FREIGHT, FREIGHT_ROADS, freightDist } from './freight';
import { BOLLARDS, BOX_H, BOX_L, BOX_W, CRANES, CRANE_HALF, CRANE_RAIL, CUTTERS, FISH_HALL, GANTRY, HALLS, KEEPER, LIGHTHOUSE, MASTER, MASTS, MOBILE, STACKS, TAVERN } from './harborLayout';
import { BRIDGE, HARBOR, ISLAND, NORTH_QUAY, QUAY_Y, harborDist } from './harborSpot';
import { HARBOR_BOARD } from './sites';
import { DARKWOOD, STONE, WARM, WHITE, WOOD, kit } from './siteKit';
import { SEA_LEVEL } from './terrain';
import { clearWhere } from './umlandSpots';

/**
 * Hafen im Umland-Chunk (rein): Türen, Schilder, Stellplätze, Hindernisse und Kleinteile. Kaimauern, Straße, Container und Kräne
 * zeichnet `harborScene.ts`. Der Hafen liegt in vier Chunks: einmal gebaut (`whole`), jeder Chunk nimmt sich seinen Teil.
 */
type Lists = Pick<ChunkData, 'props' | 'glows' | 'colliders' | 'buildings' | 'gables' | 'labels' | 'shops' | 'parking' | 'trees'> & { lit: NonNullable<ChunkData['lit']> };
let whole: Lists | null = null;

function build(): Lists {
  const data = { props: [], glows: [], colliders: [], buildings: [], gables: [], labels: [], shops: [], parking: [], trees: [], lit: [] } as Lists;
  const k = kit(data as unknown as ChunkData, QUAY_Y, HARBOR_BOARD), { P, C, S, G, L, door, house, bench, lamp, board } = k;
  // Wirtshaus und Hafenmeisterei an der Hafenstraße
  const t = house(TAVERN.x, TAVERN.z, TAVERN.w, TAVERN.d, TAVERN.h, { wall: 0x8a4a38, roof: 0x3a4148, ridge: 'x', front: 's', shutter: 0x2f5f7a, doorColor: 0x2f5f7a });
  k.W(t, 's', 0, 2.7, 9.4, 0.75, 0.09, 0x22303c); L(TAVERN.x, 3.08, TAVERN.z + TAVERN.d / 2 + 0.09, 0, 8.8, 0.62, 'ZUR ANKERKLAUSE'); door(TAVERN.x, TAVERN.z + TAVERN.d / 2 + 1.3, 's', 'food');
  for (const x of [TAVERN.x - 4, TAVERN.x + 4]) { k.table(x, 831.4); P(x, 0.8, 831.4, 0.08, 1.7, 0.08, 0xdddddd); P(x, 2.45, 831.4, 2.6, 0.14, 2.6, 0x2f5f7a); }
  P(TAVERN.x + 7.6, 0, 829.6, 0.3, 1.9, 0.3, 0x3a3f46); P(TAVERN.x + 7.6, 0.25, 829.6, 1.5, 0.3, 0.3, 0x3a3f46, 'round'); P(TAVERN.x + 7.6, 1.45, 829.6, 0.9, 0.16, 0.16, 0x3a3f46); C(TAVERN.x + 7.6, 829.6, 0.6, 1.9); // alter Anker
  const m = { x: MASTER.x, z: MASTER.z, w: MASTER.w, d: MASTER.d };
  S(m.x, m.z, m.w, m.d, MASTER.h); P(m.x, 0, m.z, m.w, MASTER.h, m.d, 0xe9e4d8); P(m.x, 0, m.z, m.w + 0.16, 0.6, m.d + 0.16, STONE); P(m.x, MASTER.h, m.z, m.w + 0.5, 0.35, m.d + 0.5, 0x2f4a5c); P(m.x, 3.1, m.z, m.w + 0.12, 0.3, m.d + 0.12, 0x2f4a5c);
  for (const s of ['s', 'n', 'e', 'w'] as const) for (const y of [1, 4.1]) for (const a of s === 's' || s === 'n' ? [-5, -2.6, 2.6, 5] : [-3.2, 3.2]) k.windowAt(m, s, a, y, 1.5, 1.4);
  k.W(m, 'e', 0, 0.1, 1.7, 2.3, 0.1, 0x2f4a5c); P(m.x + m.w / 2 + 0.9, 2.55, m.z, 1.9, 0.14, 3, 0x2f4a5c); L(m.x + m.w / 2 + 0.1, 3.62, m.z, Math.PI / 2, 7.4, 0.7, 'HAFENMEISTEREI'); door(m.x + m.w / 2 + 1.3, m.z, 'e', 'office');
  P(m.x - 3.4, MASTER.h + 0.35, m.z, 4.6, 0.9, 4.6, 0xe9e4d8); P(m.x - 3.4, MASTER.h + 1.25, m.z, 5, 1.5, 5, 0x9fc0d0, 'glass'); P(m.x - 3.4, MASTER.h + 2.75, m.z, 5.6, 0.3, 5.6, 0x2f4a5c); P(m.x - 3.4, MASTER.h + 3, m.z, 0.12, 5, 0.12, WHITE); G(m.x - 3.4, MASTER.h + 8, m.z, 0.3, 0.3, 0.3, 0xff3020);
  // Lagerhallen: Trapezblech, Rolltore zum Kai, Oberlichter
  for (const h of HALLS) {
    const b = { x: h.x, z: h.z, w: h.w, d: h.d };
    S(h.x, h.z, h.w, h.d, h.h); P(h.x, 0, h.z, h.w, h.h, h.d, h.color); P(h.x, 0, h.z, h.w + 0.16, 1, h.d + 0.16, STONE); P(h.x, h.h, h.z, h.w + 0.5, 0.45, h.d + 0.5, 0x3a4148);
    for (let a = -h.w / 2 + 1; a < h.w / 2; a += 2) for (const s of ['s', 'n'] as const) k.W(b, s, a, 1, 0.12, h.h - 1, 0.1, 0x2e3338);
    for (let a = -h.d / 2 + 1; a < h.d / 2; a += 2) for (const s of ['e', 'w'] as const) k.W(b, s, a, 1, 0.12, h.h - 1, 0.1, 0x2e3338);
    for (const a of [-13, 0, 13]) { k.W(b, 's', a, 0.05, 6.4, 5.6, 0.12, 0xb9bec2); for (let y = 0.5; y < 5.4; y += 0.55) k.W(b, 's', a, y, 6.2, 0.06, 0.16, 0x7d858b); k.W(b, 's', a, 5.6, 6.8, 0.3, 0.6, 0x3a4148); for (const s of [-3.6, 3.6]) { const x = h.x + a + s; P(x, 0, h.z + h.d / 2 + 0.5, 0.2, 1.1, 0.2, 0xd9a52a, 'cyl'); C(x, h.z + h.d / 2 + 0.5, 0.15, 1.1); } }
    L(h.x, 7.5, h.z + h.d / 2 + 0.12, 0, 9, 1.5, h.name); L(h.x, 7.5, h.z - h.d / 2 - 0.12, Math.PI, 9, 1.5, h.name);
    for (const a of [-12, -4, 4, 12]) P(h.x + a, h.h + 0.45, h.z, 3, 0.5, h.d * 0.6, 0x9fb4bf);
  }
  // Fischhalle mit Kisten und Netzen
  const f = { x: FISH_HALL.x, z: FISH_HALL.z, w: FISH_HALL.w, d: FISH_HALL.d };
  S(f.x, f.z, f.w, f.d, FISH_HALL.h); P(f.x, 0, f.z, f.w, FISH_HALL.h, f.d, 0xe4ebee); P(f.x, 0, f.z, f.w + 0.14, 1.1, f.d + 0.14, 0x2f6f8a); P(f.x, FISH_HALL.h, f.z, f.w + 0.8, 0.4, f.d + 0.8, 0x2f6f8a);
  for (const a of [-13, 13]) { k.W(f, 's', a, 0.05, 4.4, 3.8, 0.1, 0x9fb4bf); for (let y = 0.4; y < 3.6; y += 0.5) k.W(f, 's', a, y, 4.2, 0.05, 0.14, 0x6f8794); } for (const a of [-6, 6]) k.windowAt(f, 's', a, 1.4, 2.6, 1.5);
  k.W(f, 's', 0, 0.1, 1.9, 2.4, 0.12, 0x2f6f8a); L(f.x, 4.7, f.z + f.d / 2 + 0.1, 0, 9, 1.1, 'FISCHHALLE'); L(f.x, 4.4, f.z - f.d / 2 - 0.1, Math.PI, 9, 1.1, 'FISCHHALLE');
  for (const a of [-14, -8, 8, 14]) k.windowAt(f, 'n', a, 2.2, 3, 1.2); k.W(f, 'n', 0, 0.05, 4.4, 3.4, 0.1, 0x9fb4bf); for (let y = 0.4; y < 3.3; y += 0.5) k.W(f, 'n', 0, y, 4.2, 0.05, 0.14, 0x6f8794); // Ladetor zur Straße
  door(f.x, f.z + f.d / 2 + 1.3, 's', 'food');
  for (const [x, z, n] of [[264, 904, 3], [265.4, 904, 2], [298, 904.2, 4], [299.4, 904.2, 2], [271, 911, 2]] as const) { for (let y = 0; y < n; y++) { P(x, y * 0.42, z, 1.15, 0.38, 0.8, y % 2 ? 0x3f8ab5 : 0xd8dde0); P(x, y * 0.42 + 0.3, z, 1, 0.1, 0.66, 0xc8d8e0); } C(x, z, 0.6, n * 0.42); }
  for (const [x, z, c] of [[306, 906, 0x3f7a5a], [309, 908, 0xc2703a], [319, 907, 0x3f7a5a]] as const) { P(x, 0, z, 2.4, 0.7, 1.7, c, 'bush'); C(x, z, 0.8, 0.6); }
  // Container (Ansicht: harborScene), je Reihe gleich hoher Nachbarn ein Hindernis
  for (const s of STACKS) S(s.x, s.z, BOX_L, BOX_W, s.n * BOX_H);
  // Kranfüße, Poller, Masten, Leuchtfeuer, Kutter
  for (const c of CRANES) for (const z of CRANE_RAIL) for (const s of [-1, 1]) C(c.x + s * CRANE_HALF, z, 0.9, 20);
  for (const z of [GANTRY.z0, GANTRY.z1]) for (const s of [-1, 1]) C(GANTRY.x + s * 4.5, z, 0.6, GANTRY.h);
  C(MOBILE.x, MOBILE.z, 2.6, 4); for (const s of [-1, 1]) C(MOBILE.x + s * 3, MOBILE.z, 1.6, 2.5);
  for (const [x, z] of BOLLARDS) { P(x, 0, z, 0.5, 0.42, 0.5, 0x24282c, 'cyl'); P(x, 0.4, z, 0.72, 0.2, 0.72, 0x24282c, 'cyl'); C(x, z, 0.32, 0.6); }
  for (const [x, z, h] of MASTS) { P(x, 0, z, 0.24, h, 0.24, 0x6a7077, 'cyl'); P(x, h - 0.1, z, 2.2, 0.22, 0.5, 0x3a3f46); G(x, h - 0.2, z, 2, 0.1, 0.42, 0xfff0cc); C(x, z, 0.22, h); data.lit.push({ x, y: QUAY_Y + 0.1, z, w: h * 2.4, d: h * 2.4 }); }
  P(LIGHTHOUSE.x, 0, LIGHTHOUSE.z, 3.4, 1.2, 3.4, STONE, 'cyl'); for (let n = 0; n < 5; n++) P(LIGHTHOUSE.x, 1.2 + n * 1.5, LIGHTHOUSE.z, 2.5 - n * 0.14, 1.5, 2.5 - n * 0.14, n % 2 ? WHITE : 0xc2352a, 'cyl'); P(LIGHTHOUSE.x, 8.7, LIGHTHOUSE.z, 2.9, 0.18, 2.9, 0x2e3338, 'cyl'); P(LIGHTHOUSE.x, 8.9, LIGHTHOUSE.z, 1.5, 1.3, 1.5, 0x9fc0d0, 'glass'); P(LIGHTHOUSE.x, 10.2, LIGHTHOUSE.z, 1.9, 0.6, 1.9, 0xc2352a, 'cyl'); C(LIGHTHOUSE.x, LIGHTHOUSE.z, 1.7, 9);
  for (const [x, z] of CUTTERS) for (const d of [-5, 0, 5]) data.colliders.push({ x: x + d, z, r: 2.3, h: 4, y: SEA_LEVEL - 1 });
  // Klappbrücke: Geländer der festen Teile und Wärterhaus
  for (const [a, b] of [[BRIDGE.r0 + 4, BRIDGE.h0], [BRIDGE.h1, BRIDGE.r1 - 4]]) for (const s of [-1, 1]) S(BRIDGE.x + s * (BRIDGE.half + 0.1), (a + b) / 2, 0.24, b - a, 2.5);
  S(KEEPER.x, KEEPER.z, KEEPER.w, KEEPER.d, KEEPER.top + 8, -8); L(KEEPER.x, 5.1, KEEPER.z - KEEPER.d / 2 - 0.1, Math.PI, 4.4, 0.6, 'BRÜCKENWART');
  // Kleinkram auf den Kais: Paletten, Fässer, Taurollen, Bänke mit Blick aufs Becken
  for (const [x, z, n] of [[104, 900, 5], [201, 880, 7], [203, 880, 4], [201, 884, 6], [220, 860, 5], [340, 862, 6], [383, 866, 4], [243, 990, 3], [132.6, 984, 5]] as const) { for (let y = 0; y < n; y++) P(x, y * 0.17, z, 1.2, 0.14, 1.2, y % 2 ? WOOD : 0x8f6b45); C(x, z, 0.75, n * 0.17); }
  for (const [x, z, c] of [[205, 890, 0x2f5f9a], [205.8, 890.3, 0x2f5f9a], [205.3, 891, 0xb5432f], [328, 864, 0xb5432f], [394, 858, 0x2f5f9a]] as const) { P(x, 0, z, 0.62, 0.92, 0.62, c, 'cyl'); C(x, z, 0.33, 0.92); }
  for (const [x, z] of [[118, 912.6], [196, 912.4], [303, 912.6], [366, 912]]) { P(x, 0, z, 1.1, 0.3, 1.1, 0xb59a62, 'cyl'); P(x, 0.28, z, 0.7, 0.2, 0.7, 0xa58a54, 'cyl'); }
  for (const x of [250, 256, 350, 358]) bench(x, 911.5, 'x', -1);
  for (const [x, z] of [[205, 834], [172, 834.6]] as const) lamp(x, z);
  // Parkplatz, Zaun zur Landstraße mit offener Einfahrt, Schilder
  for (let n = 0; n <= 7; n++) P(150 + n * 3.4, 0.01, 823, 0.12, 0.03, 5.2, 0xe6e6e0);
  for (const [n, j] of [[0, 0], [1, 2], [2, 3], [3, 6]] as const) data.parking.push({ x: 151.7 + j * 3.4, z: 823, heading: 0, id: `hafen-${n}`, seed: 9561 + n * 9, y: QUAY_Y });
  for (const [x0, x1] of [[97, 227], [242, 403]] as const) { S((x0 + x1) / 2, 812.6, x1 - x0, 0.2, 2.2); for (let x = x0; x <= x1; x += 4) P(x, 0, 812.6, 0.1, 2.3, 0.1, 0x6a7077); }
  P(242, 0, 811.6, 0.35, 4.6, 0.35, 0x6a7077); P(250, 0, 811.6, 0.35, 4.6, 0.35, 0x6a7077); C(242, 811.6, 0.3, 4.6); C(250, 811.6, 0.3, 4.6); P(246, 2.6, 811.6, 9, 2, 0.2, 0x22405a); L(246, 3.6, 811.48, Math.PI, 8.4, 1.5, 'HAFEN SÜD'); L(246, 3.6, 811.72, 0, 8.4, 1.5, 'AUF WIEDERSEHEN');
  P(BRIDGE.x - 7.4, 0, 890, 0.12, 2.6, 0.12, 0x6a7077); P(BRIDGE.x - 7.4, 1.6, 890, 2.6, 0.9, 0.08, 0xf2c200); L(BRIDGE.x - 7.4, 2.05, 889.94, Math.PI, 2.4, 0.6, 'KLAPPBRÜCKE'); C(BRIDGE.x - 7.4, 890, 0.15, 2.6);
  P(BRIDGE.x + 7.4, 0, 1002, 0.12, 2.6, 0.12, 0x6a7077); P(BRIDGE.x + 7.4, 1.6, 1002, 2.6, 0.9, 0.08, 0xf2c200); L(BRIDGE.x + 7.4, 2.05, 1002.06, 0, 2.4, 0.6, 'KLAPPBRÜCKE'); C(BRIDGE.x + 7.4, 1002, 0.15, 2.6);
  P(NORTH_QUAY.x0 + 9, 0, 824, 9, 0.5, 3, DARKWOOD); // Bootslager: Böcke mit aufgelegten Booten
  for (const [x, c] of [[104, 0x2f5f8a], [116, 0xe8e2d0], [128, 0x3f7a5a]] as const) { for (const d of [-2.4, 2.4]) P(x + d, 0, 823, 0.3, 0.7, 2.2, WOOD); P(x, 0.6, 823, 7.6, 1.3, 2.5, c, 'round'); P(x, 1.55, 823, 6.8, 0.4, 2, 0xb98a55, 'round'); P(x - 1, 1.85, 823, 2, 0.8, 1.6, WHITE, 'round'); for (const d of [-2.4, 0, 2.4]) C(x + d, 823, 1.35, 2.4); }
  G(TAVERN.x, 2.6, TAVERN.z + TAVERN.d / 2 + 0.3, 9, 0.05, 0.05, WARM); board();
  return data;
}

const outside = (x0: number, z0: number) => x0 + CHUNK_SIZE < HARBOR.x0 - 20 || x0 > HARBOR.x1 + 20 || z0 + CHUNK_SIZE < HARBOR.z0 - 20 || z0 > HARBOR.z1 + 20;
/** Räumt Gleiskorridor und Hafen von allem, was das Umland dort verteilt hat. */
export function clearHarbor(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  if (z1 > FREIGHT.z - 14 && z0 < FREIGHT.z + 14 && x1 > FREIGHT.x0 && x0 < FREIGHT.x1 + 10) clearWhere(data, (x, z) => freightDist(x, z) > 7.5 || FREIGHT_ROADS.some((r) => Math.abs(x - r) < 5 && Math.abs(z - FREIGHT.z) > 6)); // Gleis
  if (!outside(x0, z0)) clearWhere(data, (x, z) => harborDist(x, z) > 8 && !(Math.abs(x - BRIDGE.x) < 8 && z > 803 && z < ISLAND.z0));
}
/** Nach dem Räumen der Ringbahn-Trasse: deren Stützen stehen mitten im Hafen. */
export function addHarbor(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  if (outside(x0, z0)) return;
  const w = (whole ??= build()), here = <T extends { x: number; z: number }>(l: readonly T[]) => l.filter((o) => o.x >= x0 && o.x < x1 && o.z >= z0 && o.z < z1);
  for (const key of ['props', 'glows', 'colliders', 'buildings', 'gables', 'labels', 'shops', 'parking', 'trees'] as const) (data[key] as { x: number; z: number }[]).push(...here(w[key] as { x: number; z: number }[]));
  (data.lit ??= []).push(...here(w.lit));
}
