import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { siteDist, siteById, sitePadAt, SITE_BOARDS, SITE_PADS, type SiteId } from './sites';
import { DARKWOOD, GLASS, STONE, WARM, WHITE, WOOD, kit, type Kit } from './siteKit';
import { siteY } from './terrain';
import { clearWhere } from './umlandSpots';

/**
 * Orte im Umland (rein, Teil des Umland-Chunks `wild.ts`): Dorf Oberbach mit Kirche und Wirtshaus, Lindenhof mit Scheune, Stall und
 * Weide, Campingplatz am Fluss und Sägewerk. Lage und Höhe der Flächen: `sites.ts`, `siteY` in `terrain.ts`. Ohne Zufallsstrom.
 */
const open = (data: ChunkData, id: SiteId) => kit(data, siteY(id), SITE_BOARDS[id]);

/** Wege und Höfe eines Ortes (Asphalt oder Schotter), auf der Zufahrt dem Gelände folgend. */
function pads(k: Kit, id: SiteId) {
  for (const p of SITE_PADS) if (p.id === id) k.P((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2, p.x1 - p.x0, p.kind === 'asphalt' ? 0.05 : 0.045, p.z1 - p.z0, p.kind === 'asphalt' ? 0x55585c : 0x8b8478);
}

function village(data: ChunkData) {
  const k = open(data, 'dorf'), { P, C, G, L, tree, door, house, lamp, bench, fence, board, windowAt } = k;
  pads(k, 'dorf');
  P(129, 0, -1387, 22, 0.1, 22, 0x5f7f3c); P(129, 0.02, -1387, 7, 0.1, 7, 0xa59d8c); // Anger mit Brunnenplatz
  P(129, 0.1, -1387, 2.6, 0.75, 2.6, STONE, 'cyl'); P(129, 0.8, -1387, 2.1, 0.08, 2.1, 0x2f5f7a, 'cyl'); P(129, 0.1, -1387, 0.4, 2.1, 0.4, 0xa9a498, 'cyl'); P(129, 2.2, -1387, 0.7, 0.4, 0.7, 0xa9a498, 'round'); C(129, -1387, 1.4, 1.5);
  for (const [x, z, ax, b] of [[124, -1387, 'z', -1], [134, -1387, 'z', 1], [129, -1392, 'x', -1]] as const) bench(x, z, ax, b);
  // Maibaum
  P(137, 0, -1381, 0.24, 13, 0.24, WHITE, 'cyl'); for (let y = 1; y < 12; y += 1.6) P(137, y, -1381, 0.27, 0.5, 0.27, 0x2f6fb5, 'cyl');
  P(137, 10.6, -1381, 1.9, 0.18, 1.9, 0x3f7a35, 'cyl'); P(137, 9.1, -1381, 1.3, 0.16, 1.3, 0x3f7a35, 'cyl'); P(137, 13, -1381, 0.7, 0.9, 0.7, 0x3f7a35, 'bush'); C(137, -1381, 0.25, 12);
  tree(121.5, -1381, 2.6, 1); tree(136.5, -1393.5, 1.9, 1);

  // Kirche: Schiff, Turm mit Spitzhelm, Portal nach Norden, Friedhofsmauer
  const nave = { x: 129, z: -1359.5, w: 9, d: 13 };
  k.S(nave.x, nave.z, nave.w, nave.d, 6.2); P(nave.x, 0, nave.z, 9, 6.2, 13, 0xece5d4); P(nave.x, 0, nave.z, 9.4, 0.6, 13.4, STONE);
  data.gables.push({ x: nave.x, z: nave.z, w: 10, d: 13.8, y: k.Y + 6.2, h: 4.6, rot: 0, color: 0x6f3a2c });
  for (const s of ['e', 'w'] as const) for (const a of [-4.2, -1.4, 1.4, 4.2]) { k.W(nave, s, a, 1.9, 1.2, 3.2, 0.1, 0xb9b2a0); k.W(nave, s, a, 2.05, 0.9, 2.9, 0.13, 0x35566a); }
  const tower = { x: 129, z: -1367.6, w: 4.6, d: 4.6 };
  k.S(tower.x, tower.z, tower.w, tower.d, 14); P(tower.x, 0, tower.z, 4.6, 14, 4.6, 0xece5d4); P(tower.x, 0, tower.z, 5, 0.7, 5, STONE);
  P(tower.x, 13.7, tower.z, 5.1, 0.3, 5.1, 0xb9b2a0); for (let n = 0; n < 7; n++) P(tower.x, 14 + n * 1.05, tower.z, 4.5 - n * 0.62, 1.06, 4.5 - n * 0.62, 0x4a5a55);
  P(tower.x, 21.3, tower.z, 0.14, 1.7, 0.14, 0xd9b44a); P(tower.x, 22.3, tower.z, 0.8, 0.14, 0.14, 0xd9b44a);
  for (const s of ['n', 'e', 'w'] as const) { k.W(tower, s, 0, 10.6, 1.4, 2, 0.12, 0x2a2622); k.W(tower, s, 0, 7.3, 1.9, 1.9, 0.12, 0xf4f1e6); k.W(tower, s, 0, 8.2, 0.12, 0.8, 0.15, 0x1c1c1e); k.W(tower, s, 0.3, 8.2, 0.7, 0.12, 0.15, 0x1c1c1e); }
  k.W(tower, 'n', 0, 0.1, 2, 3, 0.12, 0xb9b2a0); k.W(tower, 'n', 0, 0.1, 1.6, 2.7, 0.15, 0x5a3a24); door(129, -1370.9, 'n', 'church');
  P(129, 0.04, -1371.4, 3, 0.05, 2.6, 0xa59d8c);
  for (const [x, z] of [[118, -1356], [120.5, -1353.5], [138, -1356], [140.5, -1359], [117.5, -1360]]) { P(x, 0, z, 0.7, 0.9, 0.18, 0x9a978f, 'round'); P(x, 0, z + 0.8, 0.8, 0.12, 1.5, 0x4f6f34); C(x, z, 0.35, 0.9); }
  tree(114, -1354.5, 1.9, 0); tree(144.5, -1354.5, 2, 0);

  // Wirtshaus „Zum Hirschen“ mit Biergarten
  const inn = house(100, -1388, 11, 16, 6.4, { wall: 0xf0e2bf, roof: 0x7a3a2a, ridge: 'z', front: 'e', shutter: 0x3f6b3a, timber: true, floors: 2, roofH: 4.6 });
  k.W(inn, 'e', 0, 2.75, 7, 0.8, 0.09, 0x4e3a28); L(105.68, 3.15, -1388, Math.PI / 2, 6.4, 0.7, 'ZUM HIRSCHEN'); door(106.7, -1388, 'e', 'food');
  P(107.1, 4.1, -1384.2, 1.7, 0.08, 0.08, 0x2e3338); P(107.6, 3.2, -1384.2, 0.08, 0.85, 0.85, 0xd9b44a, 'round');
  for (const [x, z] of [[108.6, -1394.5], [108.6, -1381.2]]) { k.table(x, z); P(x, 0.8, z, 0.08, 1.7, 0.08, 0xdddddd); P(x, 2.45, z, 2.6, 0.14, 2.6, 0x9c2f28); }
  // Dorfladen
  const shop = house(158, -1390, 10, 12, 3.8, { wall: 0xe4d6b8, roof: 0x5a4a40, ridge: 'z', front: 'w', shutter: 0x2f5f8a });
  k.W(shop, 'w', 0, 2.6, 5.4, 0.7, 0.09, 0x2f5f8a); L(152.84, 2.95, -1390, -Math.PI / 2, 5, 0.6, 'DORFLADEN'); door(151.4, -1390, 'w', 'kiosk');
  for (const z of [-1394.4, -1385.6]) { P(151.7, 0, z, 0.9, 0.55, 1.8, WOOD); for (const [o, c] of [[-0.5, 0xc2482c], [0, 0xd9a52a], [0.5, 0x5f9f3a]] as const) P(151.7, 0.55, z + o, 0.75, 0.22, 0.45, c, 'round'); C(151.7, z, 0.8, 0.8); }

  // Wohnhäuser mit Gärten
  house(92, -1411, 10, 9, 4.4, { wall: 0xe6dcc8, roof: 0x8a3b2b, ridge: 'x', front: 's', shutter: 0x7a3a2a, timber: true });
  house(164, -1411, 11, 9, 4.2, { wall: 0xd9cdb5, roof: 0x7a3a2a, ridge: 'x', front: 's', shutter: 0x3a5a7a });
  house(94, -1363, 9, 10, 4.6, { wall: 0xc9b48f, roof: 0x5a4a40, ridge: 'z', front: 'e', shutter: 0x3f6b3a, timber: true });
  house(164, -1367, 10, 9, 4.4, { wall: 0xefe3c4, roof: 0x8a3b2b, ridge: 'x', front: 'w', shutter: 0x7a3a2a });
  fence(84, -1404.5, 104, -1404.5, WHITE); fence(154, -1404.5, 174, -1404.5, WHITE); fence(84, -1356, 104, -1356, WHITE); fence(156, -1360, 176, -1360, WHITE);
  for (const [x, z, c] of [[86, -1406, 0xc2482c], [98, -1406, 0xd9a52a], [158, -1406, 0xd06a9a], [170, -1406, 0xc2482c], [100, -1357.5, 0xd9a52a]] as const) { P(x, 0, z, 2.2, 0.35, 0.8, 0x4a3524); P(x, 0.25, z, 2, 0.4, 0.7, c, 'bush'); }
  tree(84, -1398, 1.6, 1); tree(174, -1398, 1.7, 1); tree(172, -1378, 1.5, 1); tree(86, -1374, 1.7, 0);

  // Bushäuschen, Telefonzelle, Ortsschild, Laternen, Stellplätze
  P(122, 0, -1425, 3.4, 2.4, 0.15, WOOD); P(122, 2.4, -1424.3, 3.8, 0.14, 2, 0x6a3b2a); for (const s of [-1.6, 1.6]) P(122 + s, 0, -1424.6, 0.12, 2.4, 1, WOOD); bench(122, -1424.6, 'x', -1); C(122, -1425, 1.4, 2.4);
  P(136, 0, -1419, 0.9, 2.2, 0.9, 0xd9a52a); P(136, 0.3, -1418.52, 0.7, 1.7, 0.03, GLASS); C(136, -1419, 0.55, 2.2);
  for (const s of [-1.1, 1.1]) P(134.6 + s, 0, -1428, 0.1, 1.9, 0.1, 0x6a7077); P(134.6, 0.95, -1428, 2.5, 0.95, 0.06, 0xf2c200); L(134.6, 1.45, -1428.05, Math.PI, 2.3, 0.62, 'OBERBACH'); C(134.6, -1428, 0.9, 1.9);
  for (const [x, z] of [[124.6, -1408], [133.6, -1396.7], [110.6, -1400], [147.6, -1373], [110.6, -1373]] as const) lamp(x, z);
  for (const [n, x] of [[0, 149.6], [1, 152.6], [2, 155.6]] as const) data.parking.push({ x, z: -1400.2, heading: 0, id: `dorf-${n}`, seed: 9500 + n * 9, y: k.Y });
  P(152.6, 0, -1400.2, 9.4, 0.055, 5.4, 0x5b5e62); windowAt(shop, 's', 2.6, 1.05, 1.6, 1.3);
  G(129, 3.2, -1370.2, 0.3, 0.4, 0.2, WARM); board();
}

/** Kuh als Kasten-Modell; `ry` in Vierteldrehungen (0 = Blick nach +x). */
function cow(k: Kit, x: number, z: number, flip: 1 | -1, brown: boolean) {
  const { P, C } = k, a = brown ? 0x7a4a2c : 0xf0ece4, b = brown ? 0x6a3f26 : 0x24211f;
  P(x, 0.72, z, 1.75, 0.78, 0.68, a, 'round'); P(x + flip * 0.35, 0.95, z, 0.6, 0.57, 0.72, b, 'round'); P(x - flip * 0.6, 0.85, z, 0.35, 0.5, 0.71, b, 'round');
  P(x + flip * 1.12, 0.98, z, 0.55, 0.42, 0.36, a, 'round'); P(x + flip * 1.38, 0.96, z, 0.16, 0.26, 0.3, 0xd9a59a, 'round'); for (const s of [-1, 1]) P(x + flip * 1.0, 1.36, z + s * 0.24, 0.1, 0.16, 0.08, 0xe0d8c0);
  for (const dx of [-0.62, 0.62]) for (const s of [-0.22, 0.22]) P(x + dx, 0, z + s, 0.16, 0.76, 0.16, a);
  P(x - flip * 0.9, 0.55, z, 0.06, 0.85, 0.06, b); P(x - flip * 0.3, 0.58, z, 0.36, 0.2, 0.34, 0xe6b0a4, 'round'); C(x, z, 0.8, 1.4);
}

function tractor(k: Kit, x: number, z: number) {
  const { P, C } = k, RED = 0xb8322a;
  for (const s of [-1, 1]) { P(x + s * 0.85, 0, z + 0.95, 0.42, 1.5, 1.5, 0x1c1c1e, 'round'); P(x + s * 0.9, 0.38, z + 0.95, 0.42, 0.74, 0.74, 0xd9a52a, 'round'); P(x + s * 0.7, 0, z - 1.35, 0.3, 0.86, 0.86, 0x1c1c1e, 'round'); P(x + s * 0.74, 0.22, z - 1.35, 0.3, 0.42, 0.42, 0xd9a52a, 'round'); }
  P(x, 0.6, z - 0.9, 0.95, 0.85, 1.9, RED, 'round'); P(x, 0.55, z + 0.7, 1.2, 0.5, 1.4, 0x2e3338); P(x, 0.75, z - 1.87, 0.8, 0.6, 0.06, 0x24262a);
  P(x, 1.05, z + 0.75, 1.3, 1.15, 1.2, 0x9fc0d0, 'glass'); P(x, 2.2, z + 0.75, 1.5, 0.12, 1.5, RED); for (const dx of [-0.62, 0.62]) for (const dz of [0.18, 1.3]) P(x + dx, 1.05, z + dz, 0.08, 1.2, 0.08, 0x2e3338);
  P(x + 0.35, 1.4, z - 1.2, 0.1, 0.95, 0.1, 0x55595e, 'cyl'); C(x, z + 0.6, 1.25, 2.2); C(x, z - 1.2, 0.9, 1.5);
}

function farm(data: ChunkData) {
  const k = open(data, 'hof'), { P, C, G, L, tree, door, house, lamp, bench, fence, log, board } = k;
  pads(k, 'hof');
  house(-352, -1388.5, 15, 9.5, 5.6, { wall: 0xe9e0cc, roof: 0x7a3a2a, ridge: 'x', front: 's', shutter: 0x3f6b3a, timber: true, floors: 2, roofH: 4.4 }); door(-352, -1382.6, 's', 'house');
  L(-352, 3.05, -1383.64, 0, 4.4, 0.55, 'LINDENHOF 1784'); bench(-357.2, -1382.8, 'x', -1);
  // Scheune: rote Bretter, weißes Rahmentor, Heuluke
  const barn = { x: -384, z: -1356, w: 15, d: 24 };
  k.S(barn.x, barn.z, barn.w, barn.d, 6.6); P(barn.x, 0, barn.z, 15, 6.6, 24, 0x9a3a2c); P(barn.x, 0, barn.z, 15.3, 0.5, 24.3, STONE);
  data.gables.push({ x: barn.x, z: barn.z, w: 16.2, d: 25.2, y: k.Y + 6.6, h: 5.4, rot: 0, color: 0x4a4f55 });
  for (let a = -11.5; a <= 11.6; a += 1.15) for (const s of ['e', 'w'] as const) k.W(barn, s, a, 0.5, 0.07, 6, 0.09, 0x7a2c22);
  k.W(barn, 'e', 0, 0.05, 5.4, 4.9, 0.1, WHITE); for (const s of [-1, 1]) { k.W(barn, 'e', s * 1.3, 0.1, 2.45, 4.65, 0.14, 0x7a2c22); k.W(barn, 'e', s * 1.3, 2.3, 2.4, 0.22, 0.18, WHITE); k.W(barn, 'e', s * 2.45, 0.1, 0.2, 4.65, 0.18, WHITE); k.W(barn, 'e', s * 0.15, 0.1, 0.2, 4.65, 0.18, WHITE); }
  k.W(barn, 's', 0, 4.2, 2, 1.8, 0.12, WHITE); k.W(barn, 's', 0, 4.35, 1.7, 1.5, 0.15, 0x3a2a1c);
  // Futtersilos, Stall, Misthaufen
  for (const [x, h] of [[-366, 12.5], [-371.5, 10]] as const) { P(x, 0, -1394, 4.6, h, 4.6, 0xb9bec2, 'cyl'); for (let y = 1.5; y < h; y += 1.8) P(x, y, -1394, 4.72, 0.12, 4.72, 0x8d949a, 'cyl'); P(x, h, -1394, 3.6, 0.9, 3.6, 0x8d949a, 'round'); C(x, -1394, 2.4, h); }
  const stall = house(-350, -1327, 24, 8.5, 3.6, { wall: 0xcfc2a4, roof: 0x6a4a3a, ridge: 'x', front: 'n', plain: true, doorColor: 0x5a3a24 });
  for (const a of [-9, -5.5, 5.5, 9]) { k.W(stall, 'n', a, 0.1, 1.7, 2.3, 0.1, WHITE); k.W(stall, 'n', a, 0.1, 1.5, 1.2, 0.14, 0x5a3a24); k.W(stall, 'n', a, 1.35, 1.5, 0.95, 0.13, 0x1f1a16); }
  P(-333.5, 0, -1331, 4.4, 1.3, 4, 0x4a3524, 'dune'); C(-333.5, -1331, 1.8, 1);
  // Weide mit Kühen, Tränke und Zaun
  fence(-399, -1339, -366, -1339); fence(-399, -1311, -366, -1311); fence(-399, -1339, -399, -1311); fence(-366, -1339, -366, -1311);
  cow(k, -389, -1330, 1, false); cow(k, -378, -1321, -1, true); cow(k, -392, -1317, 1, true); cow(k, -374, -1333, -1, false); cow(k, -384, -1314.5, -1, false);
  P(-370, 0, -1316, 2.6, 0.7, 1, 0x7c8288); P(-370, 0.62, -1316, 2.4, 0.04, 0.8, 0x3f7a9a); C(-370, -1316, 1, 0.8);
  // Traktor, Strohballen, Brennholz, Hofbaum mit Bank
  tractor(k, -363, -1348);
  for (const [x, y, z] of [[-372, 0, -1341.6], [-370.3, 0, -1341.6], [-368.6, 0, -1341.6], [-371.1, 1.4, -1341.6], [-369.4, 1.4, -1341.6]]) P(x, y, z, 1.65, 1.42, 1.65, 0xc9ab5a, 'cyl'); C(-370.3, -1341.6, 2.1, 2.8);
  for (let y = 0; y < 4; y++) for (let a = 0; a < 6 - (y % 2); a++) log(-343.2 + a * 0.36 + (y % 2) * 0.18, y * 0.31, -1382.9, 0.9, 0.34, 'z'); C(-342.3, -1382.9, 1.2, 1.2);
  tree(-346, -1360, 3, 1); P(-346, 0, -1360, 3.2, 0.42, 3.2, WOOD, 'cyl'); C(-346, -1360, 1.6, 0.6);
  P(-334, 0, -1372, 2.2, 1.05, 2.2, STONE, 'cyl'); P(-334, 1, -1372, 1.8, 0.06, 1.8, 0x223038, 'cyl'); for (const s of [-1, 1]) P(-334 + s * 0.95, 1, -1372, 0.14, 1.5, 0.14, DARKWOOD); P(-334, 2.45, -1372, 2.6, 0.14, 1.6, 0x6a3b2a); C(-334, -1372, 1.2, 1.6); // Ziehbrunnen
  for (const z of [-1364.2, -1353.8]) { P(-324, 0, z, 0.5, 1.5, 0.5, STONE); P(-324, 1.5, z, 0.65, 0.14, 0.65, 0xb7b3aa); C(-324, z, 0.4, 1.5); }
  L(-323.72, 1.05, -1364.2, Math.PI / 2, 0.46, 0.2, 'HOF'); lamp(-340.5, -1352); lamp(-360, -1377);
  tree(-398, -1402, 1.8, 0); tree(-392, -1406, 1.6, 1); tree(-338, -1403, 2, 1); tree(-331, -1318, 1.7, 1); tree(-358, -1405, 1.5, 1);
  for (const [n, z] of [[0, -1346.5], [1, -1343.2]] as const) data.parking.push({ x: -342, z, heading: Math.PI / 2, id: `hof-${n}`, seed: 9514 + n * 9, y: k.Y });
  G(-376.3, 5.3, -1356, 0.2, 0.3, 0.5, WARM); board();
}

const TENTS: readonly [number, number, 0 | 1, number][] = [[644, -1392, 1, 0xd9763a], [644, -1384, 1, 0x3a8a5a], [644, -1376, 1, 0x3a6fb5], [668, -1355, 0, 0xc23a4a], [676, -1355, 0, 0xd9b43a], [698, -1355, 0, 0x3a8a8a], [706, -1355, 0, 0x7a4a9a]];
const VANS: readonly [number, number, number][] = [[731, -1394, 0xf2f0ea], [731, -1386, 0xe8e2d0], [731, -1378, 0xf2f0ea], [731, -1370, 0xdfe6ea]];

function campsite(data: ChunkData) {
  const k = open(data, 'camp'), { P, C, G, L, tree, door, house, lamp, bench, table, fence, log, board } = k;
  pads(k, 'camp');
  // Empfang mit Kiosk, Schranke und Schild über der Einfahrt
  const desk = house(673, -1412, 9, 7, 3.4, { wall: 0x9a6b42, roof: 0x3f5a3a, ridge: 'x', front: 'e', shutter: 0x3f6b3a, doorColor: 0x3f5a3a }); door(678.9, -1412, 'e', 'kiosk');
  for (let y = 0.35; y < 3.3; y += 0.36) for (const s of ['s', 'n', 'e', 'w'] as const) k.W(desk, s, 0, y, s === 's' || s === 'n' ? 9.1 : 7.1, 0.05, 0.08, 0x6a4628); // Blockhausfugen
  L(677.66, 2.85, -1412, Math.PI / 2, 3.6, 0.45, 'EMPFANG · KIOSK');
  for (const x of [682.6, 691.4]) { P(x, 0, -1421, 0.4, 5, 0.4, DARKWOOD); C(x, -1421, 0.35, 5); } P(687, 4.6, -1421, 10.4, 0.35, 0.35, DARKWOOD); P(687, 5, -1421, 8.4, 1.1, 0.14, 0x3f5a3a); L(687, 5.55, -1421.1, Math.PI, 8, 0.9, 'CAMPING FLUSSBLICK'); L(687, 5.55, -1420.9, 0, 8, 0.9, 'GUTE HEIMREISE');
  P(691.2, 0, -1415, 0.4, 1.1, 0.4, 0xd9a52a); P(692.6, 1.2, -1415, 0.12, 3.6, 0.12, 0xf2f2ee); C(691.2, -1415, 0.3, 1.1); // Schranke steht offen
  // Zelte: Dach bis auf den Boden, dunkler Eingang, Abspannung
  for (const [x, z, rot, c] of TENTS) {
    data.gables.push({ x, z, w: rot ? 4 : 3, d: rot ? 3 : 4, y: k.Y + 0.02, h: 1.75, rot, color: c });
    const e = rot ? [2.02, 0] : [0, -2.02]; P(x + e[0], 0.05, z + e[1], rot ? 0.04 : 0.9, 1.1, rot ? 0.9 : 0.04, 0x24211f);
    for (const s of [-1, 1]) for (const t of [-1, 1]) P(x + s * (rot ? 2.4 : 1.9), 0, z + t * (rot ? 1.9 : 2.4), 0.08, 0.22, 0.08, 0xc8ccd0);
    C(x, z, 1.5, 1.4); P(x + (rot ? 3.4 : 1.6), 0, z + (rot ? 1.2 : -3.4), 0.5, 0.42, 0.5, c); P(x + (rot ? 3.4 : 1.6), 0.42, z + (rot ? 1.55 : -3.05), 0.5, 0.5, 0.07, c);
  }
  // Wohnwagen mit Vorzelt
  VANS.forEach(([x, z, c], n) => {
    P(x, 0.45, z, 6, 2.05, 2.3, c, 'round'); P(x, 1.0, z, 6.04, 0.2, 2.34, [0xc2482c, 0x2f6fb5, 0x3f8a5a, 0xd9a52a][n % 4]); for (const s of [-0.5, 0.5]) for (const t of [-1, 1]) P(x + s, 0, z + t * 0.95, 0.62, 0.62, 0.2, 0x1c1c1e, 'round');
    for (const a of [-1.9, 1.7]) P(x + a, 1.35, z + 1.13, 1.2, 0.7, 0.08, GLASS); P(x, 0.55, z + 1.13, 0.75, 1.75, 0.08, 0xd8d4c8); P(x - 3.4, 0.5, z, 1, 0.12, 0.12, 0x55595e);
    P(x, 2.35, z + 2.6, 5, 0.08, 2.9, [0xe8c9a0, 0xc8d8e0][n % 2]); for (const s of [-2.3, 2.3]) P(x + s, 0, z + 3.9, 0.07, 2.35, 0.07, 0xc8ccd0); P(x, 0, z + 3, 0.8, 0.7, 0.8, WHITE); for (const s of [-1, 1]) P(x + s * 0.95, 0, z + 3, 0.45, 0.45, 0.45, 0x3a6fb5);
    for (const a of [-2, 0, 2]) C(x + a, z, 1.35, 2.5); C(x, z + 3, 0.6, 0.8); G(x + 2.4, 2.2, z + 1.3, 0.24, 0.14, 0.12, WARM);
  });
  // Lagerfeuer mit Sitzstämmen auf der Wiese in der Mitte
  for (let n = 0; n < 9; n++) { const a = (n / 9) * Math.PI * 2; P(687 + Math.cos(a) * 1.05, 0, -1384 + Math.sin(a) * 1.05, 0.42, 0.3, 0.42, 0x77746e, 'round'); }
  log(687, 0.1, -1384, 1.3, 0.22, 'x', 0x2c2420); log(687, 0.22, -1384, 1.3, 0.22, 'z', 0x2c2420); G(687, 0.3, -1384, 0.5, 0.75, 0.5, 0xff8a2a); G(687.15, 0.4, -1383.8, 0.26, 0.95, 0.26, 0xffd24a); C(687, -1384, 0.9, 0.5); (data.lit ??= []).push({ x: 687, y: k.Y + 0.1, z: -1384, w: 15, d: 15 });
  for (const [dx, dz, ax] of [[0, 3.2, 'x'], [0, -3.2, 'x'], [3.2, 0, 'z'], [-3.2, 0, 'z']] as const) { log(687 + dx, 0, -1384 + dz, 2.4, 0.5, ax); C(687 + dx, -1384 + dz, 0.7, 0.5); }
  // Waschhaus, Tische, Spielplatz, Volleyball
  house(710, -1412, 12, 7, 3.2, { wall: 0xd8d2c2, roof: 0x3f5a3a, ridge: 'x', front: 's', shutter: 0x3f6b3a }); L(710, 2.8, -1408.34, 0, 4, 0.42, 'WASCHHAUS');
  for (const [x, z] of [[664, -1392], [664, -1374], [676, -1373], [700, -1373], [711, -1392]]) table(x, z);
  for (const x of [703, 709]) { P(x, 0, -1384, 0.14, 2.6, 0.14, WOOD); C(x, -1384, 0.15, 2.6); } P(706, 2.5, -1384, 6.2, 0.14, 0.14, WOOD); for (const x of [704.6, 707.4]) { for (const s of [-0.24, 0.24]) P(x + s, 0.55, -1384, 0.03, 1.95, 0.03, 0x8d949a); P(x, 0.5, -1384, 0.6, 0.07, 0.3, 0xc2482c); } // Schaukel
  P(712, 0, -1378.6, 3.4, 0.2, 3.4, 0xd9c48a); for (const [x, z] of [[710.3, -1378.6], [713.7, -1378.6], [712, -1380.3], [712, -1376.9]]) P(x, 0, z, x === 712 ? 3.5 : 0.16, 0.3, x === 712 ? 0.16 : 3.5, WOOD);
  for (const z of [-1397.2, -1368.4]) for (const x of [660, 687, 714]) if (!(x === 687 && z < -1390)) lamp(x, z, 3.2);
  for (const [x, z] of [[657.4, -1396.6], [716.8, -1396.6], [657.4, -1368.6]]) { P(x, 0, z, 0.6, 1, 0.6, 0x2f6f4a, 'cyl'); C(x, z, 0.35, 1); }
  for (const [n, x] of [[0, 695.2], [1, 698.6], [2, 702]] as const) data.parking.push({ x, z: -1412.6, heading: 0, id: `camp-${n}`, seed: 9523 + n * 9, y: k.Y });
  P(698.6, 0, -1412.6, 9.4, 0.05, 5.6, 0x8b8478); bench(682, -1394.6, 'x', -1);
  fence(639, -1420.5, 681, -1420.5); fence(693, -1420.5, 735, -1420.5);
  for (const [x, z, s, t] of [[641, -1410, 2, 0], [648, -1414, 1.7, 1], [656, -1408, 1.8, 0], [641, -1367, 2.1, 0], [640, -1356, 1.8, 0], [652, -1353.5, 1.9, 1], [688, -1354, 2, 0], [715, -1353.5, 1.8, 1], [727, -1355, 2.2, 0], [729, -1410, 2, 0], [735, -1403, 1.8, 1], [672, -1384, 1.8, 1], [698, -1392, 1.7, 1], [679, -1391, 1.5, 0]] as const) tree(x, z, s, t);
  board();
}

function sawmill(data: ChunkData) {
  const k = open(data, 'saege'), { P, C, G, L, tree, door, house, lamp, fence, log, board } = k, STEEL = 0x8d949a;
  pads(k, 'saege');
  // Offene Sägehalle: Stützen, Pultdächer, Gatter mit Förderband
  const hx = -1373, hz = 594;
  for (const dx of [-11, 0, 11]) for (let dz = -18; dz <= 18; dz += 9) { if (dx === 0 && Math.abs(dz) < 18) continue; P(hx + dx, 0, hz + dz, 0.45, 6.4, 0.45, DARKWOOD); C(hx + dx, hz + dz, 0.35, 6.4); }
  data.gables.push({ x: hx, z: hz, w: 24.5, d: 39.5, y: k.Y + 6.4, h: 4, rot: 0, color: 0x7a7f84 }); P(hx, 6.25, hz, 23.6, 0.2, 38.6, 0x6a5238);
  for (const s of [-18, 18]) P(hx, 6.4, hz + s, 22, 1.4, 0.2, 0x8f6b45);
  P(hx, 0.05, hz, 23, 0.06, 38, 0x9a958a); P(hx, 0, hz - 8, 1.5, 0.95, 17, 0x3a5a7a); for (let z = hz - 16; z < hz + 1; z += 1.2) P(hx, 0.95, z, 1.3, 0.12, 0.24, STEEL); log(hx, 1.07, hz - 9, 8, 0.75, 'z');
  for (let c = 0; c < 6; c++) C(hx, hz - 15.5 + c * 3, 1, 1.4);
  P(hx, 0, hz + 1.6, 3.2, 3.5, 1.6, 0x3a5a7a); P(hx, 1.05, hz + 1.6, 1.3, 1.1, 1.66, 0x1c1c1e); P(hx, 1.0, hz + 1.6, 0.05, 2, 1.7, 0xd0d4d8, 'round'); C(hx, hz + 1.6, 1.7, 3.5); G(hx + 1.7, 2.6, hz + 1.6, 0.14, 0.24, 0.24, 0x3cff6a);
  P(hx, 0, hz + 8, 1.6, 0.9, 11, STEEL); for (let n = 0; n < 5; n++) P(hx - 0.55 + n * 0.27, 0.9, hz + 8, 0.24, 0.07, 7, 0xd9b483); for (let c = 0; c < 4; c++) C(hx, hz + 4 + c * 2.8, 1, 1.2);
  // Rundholzpolter und Bretterstapel
  for (const [px, pz, n] of [[-1398, 556, 7], [-1398, 568, 6], [-1377, 556, 7], [-1377, 566, 5]] as const) {
    for (let y = 0; y < 4; y++) for (let a = 0; a < n - y; a++) log(px, y * 0.6, pz - ((n - y) * 0.72) / 2 + (a + 0.5) * 0.72, 9, 0.7, 'x', a % 2 ? 0x6a4a30 : 0x5c4029);
    for (const dx of [-3.4, 0, 3.4]) C(px + dx, pz, 2.3, 2.4); for (const s of [-1, 1]) for (const dx of [-3, 3]) P(px + dx, 0, pz + s * (n * 0.36 + 0.25), 0.18, 2, 0.18, STEEL);
  }
  for (const [px, pz, h] of [[-1400, 622, 5], [-1395, 622, 4], [-1390, 622, 5], [-1400, 632, 3], [-1395, 632, 5], [-1384, 632, 4], [-1379, 632, 5]] as const) {
    for (let y = 0; y < h; y++) { P(px, y * 0.52 + 0.1, pz, 3.4, 0.42, 6.4, y % 2 ? 0xd9b483 : 0xcfa671); for (const s of [-2.4, 0, 2.4]) P(px, y * 0.52, pz + s, 3.4, 0.1, 0.12, WOOD); }
    for (const s of [-1.8, 1.8]) C(px, pz + s, 1.7, h * 0.52);
  }
  // Späneturm mit Rohr, Spänehaufen, Hofkran
  P(-1356, 0, 612, 4.2, 9, 4.2, STEEL, 'cyl'); P(-1356, 9, 612, 3, 0.9, 3, 0x6a7077, 'round'); C(-1356, 612, 2.2, 9); P(-1360.5, 7, 612, 7, 0.55, 0.55, STEEL); P(-1364, 5.6, 612, 0.55, 1.7, 0.55, STEEL);
  P(-1357, 0, 623, 9, 2.9, 7.5, 0xd2ae74, 'dune'); C(-1357, 623, 3, 2);
  P(-1388, 0, 561, 0.9, 9, 0.9, 0xd9a52a); P(-1392, 8.6, 561, 11, 0.5, 0.5, 0xd9a52a); P(-1396, 4.6, 561, 0.06, 4, 0.06, 0x2e3338); P(-1396, 3.9, 561, 1.3, 0.8, 0.7, 0x3a3f46); C(-1388, 561, 0.7, 9);
  // Büro und Zufahrt
  house(-1407, 580, 9, 8, 3.6, { wall: 0xb8895a, roof: 0x5a4a40, ridge: 'x', front: 's', shutter: 0x3f5a3a }); door(-1407, 585.2, 's', 'office'); L(-1407, 3, 584.16, 0, 3.8, 0.42, 'BÜRO');
  for (const z of [587.4, 600.6]) { P(-1421, 0, z, 0.7, 6, 0.7, DARKWOOD); C(-1421, z, 0.5, 6); } P(-1421, 5.4, 594, 0.5, 0.6, 14.4, DARKWOOD); P(-1421, 3.9, 594, 0.2, 1.4, 9, 0x8f6b45); L(-1421.13, 4.6, 594, -Math.PI / 2, 8.4, 1, 'SÄGEWERK TANN'); L(-1420.87, 4.6, 594, Math.PI / 2, 8.4, 1, 'SÄGEWERK TANN');
  fence(-1421, 545, -1421, 586); fence(-1421, 602, -1421, 643); fence(-1421, 545, -1351, 545); fence(-1421, 643, -1351, 643); fence(-1351, 545, -1351, 643);
  lamp(-1412, 589, 6); lamp(-1390, 575, 6); lamp(-1390, 612, 6); lamp(-1366, 638, 6);
  for (const [n, z] of [[0, 607], [1, 610.4]] as const) data.parking.push({ x: -1410, z, heading: Math.PI / 2, id: `saege-${n}`, seed: 9535 + n * 9, y: k.Y });
  tree(-1417, 549, 1.9, 0); tree(-1354.5, 549.5, 2, 0); tree(-1355, 639, 1.8, 0); board();
}

const BUILD: Partial<Record<SiteId, (data: ChunkData) => void>> = { dorf: village, hof: farm, camp: campsite, saege: sawmill };

/** Räumt die Flächen aller Orte und baut den Ort, der in diesem Chunk liegt. */
export function addRural(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, near = (id: SiteId, m: number) => { const s = siteById(id); return s.x1 + m > x0 && s.x0 - m < x0 + CHUNK_SIZE && s.z1 + m > z0 && s.z0 - m < z0 + CHUNK_SIZE; };
  const ids = (['dorf', 'hof', 'camp', 'saege', 'kies'] as const).filter((id) => near(id, 14));
  if (!ids.length) return;
  clearWhere(data, (x, z) => siteDist(x, z) > 6 && !sitePadAt(x, z, 2));
  for (const id of ids) { const s = siteById(id); if (s.x0 >= x0 && s.x0 < x0 + CHUNK_SIZE && s.z0 >= z0 && s.z0 < z0 + CHUNK_SIZE) BUILD[id]?.(data); }
}
/** Auftragstafel eines Ortes, der nicht hier gebaut wird (Raststätte, Kieswerk). */
export const siteBoard = (data: ChunkData, id: SiteId) => open(data, id).board();
