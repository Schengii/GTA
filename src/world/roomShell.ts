/**
 * Raumhülle der Innenräume (nachgeladen mit `interior.ts`): Wände mit Sockelzone, Boden, Decke, Leisten, Fenster mit Ausblick, Tür,
 * Leuchten und Ladenschild je Art (`STYLE`). Bauteile aus `scripts/blender/raumhuelle.py`, Oberflächen aus `roomTextures.ts`.
 * Alles liegt höchstens 0,3 m vor der Wand und braucht keine Kollision.
 */
import * as THREE from 'three';
import type { ShopKind } from '../gameplay/shops';
import { nightUniform } from '../render/daynight';
import { merge, type Geo } from '../render/vcGeo';
import { furnish, glowLevel, type ShellFitting } from './furnishing';
import { ROOM, type RoomView } from './interiorLayout';
import { modelKit } from './modelKit';
import { type CeilingStyle, type FloorStyle, SIZE, type Surface, surface, type WallStyle } from './roomTextures';

type Spot = readonly [number, number];
interface RoomStyle {
  wall: readonly [WallStyle, number];
  /** Rückwand in anderer Art (Schauwand). */
  back?: readonly [WallStyle, number];
  /** Sockelzone: Täfelung aus Blender oder gestrichen/gekachelt mit Höhe (Standard 1,1 m) und Farbe der Abschlussleiste. */
  dado?: readonly ['kassette' | 'bretter' | 'lack' | 'kacheln', number, number?, number?];
  floor: readonly [FloorStyle, number, number?];
  /** Glanz des Bodens, 0 bis 1. */
  gloss?: number;
  ceiling: readonly [CeilingStyle | 'kassetten', number];
  beams?: readonly ['Holzbalken' | 'Stahltraeger', number, number];
  crown?: readonly ['Stuck' | 'Zahnstuck', number];
  skirt?: readonly ['Fussleiste' | 'Fussleiste-hoch', number];
  /** Wandpfeiler: Plätze an der Rückwand (x) und an den Seitenwänden (z). */
  pillars?: readonly ['Wandpfeiler' | 'Steinvorlage', number, readonly number[], readonly number[]];
  door?: readonly ['Ladentuer' | 'Holztuer' | 'Stahltuer', number];
  lamps?: readonly [ShellFitting, number, readonly Spot[]];
  /** Farbe des Raumlichts (Standard warm). */
  light?: number;
  /** Lüftungsrohr von der Rückwand zur Tür (Lage x), seitlich, damit es der Kamera nicht im Weg hängt. */
  duct?: number;
  /** Ladenschild an der Rückwand: Farbe des Kastens und der Schrift. */
  sign?: readonly [number, string];
  /** Höhe der Schildmitte, wenn darunter etwas hängt. */
  signY?: number;
  windows?: { left: readonly number[]; right: readonly number[]; frame: number; dress?: readonly ['Gardinen' | 'Jalousie', number]; heat?: boolean; church?: boolean };
}

const { hx, hz, h } = ROOM, R = Math.PI / 2;
/** Halbe Breite der Türöffnung in der Vorderwand. */
const DOOR_W = 1.17;
const grid = (xs: readonly number[], zs: readonly number[]): Spot[] => xs.flatMap((x) => zs.map((z) => [x, z] as Spot));
const OFFICE_LAMPS = grid([-4.8, 0, 4.8], [-2.4, 0.6, 3.6]), SHOP_LAMPS = grid([-4.8, 4.8], [-1.8, 1.8]), THREE_ROWS = grid([-4.6, 0, 4.6], [-2.2, 2.2]);
const WHITE = 0xf4f1ea, WALNUT = 0x5e3d26;

const DUTY = { ceiling: ['raster', 0xe9eaea], lamps: ['Rasterleuchte', 0, OFFICE_LAMPS], skirt: ['Fussleiste', 0x5a6068], light: 0xf3f4f2 } as const satisfies Partial<RoomStyle>;
const SHOP = { ceiling: ['raster', 0xeceae4], lamps: ['Rasterleuchte', 0, SHOP_LAMPS], skirt: ['Fussleiste', 0x4a4d52], light: 0xfaf4ea, door: ['Ladentuer', 0x3a3f45] } as const satisfies Partial<RoomStyle>;
const NOBLE = { ceiling: ['kassetten', 0xf3ecdd], crown: ['Zahnstuck', 0xf3ecdd], skirt: ['Fussleiste-hoch', WALNUT], door: ['Holztuer', WALNUT] } as const satisfies Partial<RoomStyle>;

/** Raumlicht der Art, siehe `buildInterior`. */
export const lightOf = (kind: ShopKind) => STYLE[kind].light ?? 0xffeed4;
export const STYLE: Record<ShopKind, RoomStyle> = {
  // Bonner Läden
  bakery: { wall: ['putz', 0xf3e6cc], back: ['kacheln', 0xefe6d2], dado: ['bretter', 0xb98d58], floor: ['fliesen', 0xa88a68], gloss: 0.6, ceiling: ['glatt', 0xf6f0e2], crown: ['Stuck', WHITE], skirt: ['Fussleiste', 0x7a5636], door: ['Ladentuer', 0x6a4426], lamps: ['Schirmleuchte', 0xb9702c, grid([-5.4, 0, 5.4], [0.4, 3.0])], sign: [0x7a4320, '#ffe9bf'], light: 0xffeccb },
  clothes: { wall: ['putz', 0xeee8de], floor: ['dielen', 0xb8936a], gloss: 0.45, ceiling: ['glatt', 0xf5f2ec], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', WHITE], door: ['Ladentuer', 0x26282b], lamps: ['Strahlerschiene', 0x26282b, [[-5.4, -3.4], [5.4, -3.4], [-4.6, 1.2], [4.6, 1.2]]], sign: [0x2a2a2e, '#f3ece0'], light: 0xfff3e2 },
  shoes: { ...SHOP, wall: ['putz', 0xefe6d6], floor: ['fischgraet', 0xa2784c], gloss: 0.5, ceiling: ['glatt', 0xf4f0e6], skirt: ['Fussleiste-hoch', 0x6a4830], lamps: ['Strahlerschiene', 0x26282b, [[-4.6, -3.6], [4.6, -3.6], [-4.8, 1.0], [4.8, 1.0]]], sign: [0x7a2f22, '#ffe7cf'] },
  optician: { ...SHOP, wall: ['putz', 0xe6ecec], floor: ['teppich', 0x6f8088], ceiling: ['glatt', 0xf4f5f3], lamps: ['Strahlerschiene', 0xc8ced0, [[-4.4, -3.6], [4.4, -3.6], [-4.8, 1.0], [4.8, 1.0]]], sign: [0x1f4654, '#e6f2f4'], light: 0xf6f6f0 },
  pharmacy: { ...SHOP, wall: ['putz', 0xf0f1ea], floor: ['fliesen', 0xc4c8c4], gloss: 0.9, skirt: ['Fussleiste', 0xa0241e], door: ['Ladentuer', 0xb8bcbc], sign: [0xb0161c, '#ffffff'], light: 0xf8f8f2 },
  newsstand: { ...SHOP, wall: ['putz', 0xf2e4be], dado: ['kacheln', 0xe9e4d4, 1.2, 0xb8861c], floor: ['karo', 0xd8d2c2, 0x5a5a56], gloss: 0.5, sign: [0xb07a10, '#fff6d8'] },
  grocery: { ...SHOP, wall: ['putz', 0xeef0e6], floor: ['fliesen', 0xc2c0b6], gloss: 0.8, lamps: ['Lichtband', 0xe4e6e4, grid([-4.6, 0, 4.6], [-1.8, 1.8])], sign: [0x23663a, '#ffffff'], light: 0xf8f8f0 },
  books: { wall: ['putz', 0xe9dcc2], floor: ['dielen', 0x8a6038], gloss: 0.4, ceiling: ['glatt', 0xf3ecdc], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', WALNUT], door: ['Ladentuer', WALNUT], lamps: ['Kugelleuchte', 0, THREE_ROWS], sign: [0x2f3f30, '#ecd9a8'] },
  flowers: { wall: ['ziegel', 0xd8d2c4], floor: ['stein', 0x9a968a], gloss: 0.2, ceiling: ['bohlen', 0xd4cab4], beams: ['Holzbalken', 0x7a5a3c, 2.8], skirt: ['Fussleiste', 0x5a4632], door: ['Ladentuer', 0x4f6f52], lamps: ['Schirmleuchte', 0x4f6f52, grid([-4.4, 4.4], [-1.6, 2.4])], sign: [0x355a3a, '#f2ead0'] },
  bikes: { wall: ['putz', 0xdfe2e2], back: ['ziegel', 0xa8583c], floor: ['beton', 0x8d8f8e], gloss: 0.35, ceiling: ['trapez', 0xb4b8ba], beams: ['Stahltraeger', 0x4c545c, 2.8], light: 0xf6f4ec, door: ['Ladentuer', 0x2a2f36], lamps: ['Hallenstrahler', 0x2a5f8a, SHOP_LAMPS], sign: [0x1f4f78, '#ffffff'] },
  tech: { ...SHOP, wall: ['putz', 0xe2e6ea], back: ['putz', 0x46505c], floor: ['fliesen', 0x8d949a], gloss: 1, ceiling: ['glatt', 0xeef0f0], lamps: ['Lichtband', 0xd8dcde, grid([-3.9, 3.9], [-1.4, 2.0])], sign: [0x20303f, '#8fd0ff'], light: 0xf2f5f8 },
  doctor: { ...DUTY, wall: ['putz', 0xecf1ee], dado: ['lack', 0xa9cccb, 1.1, WHITE], floor: ['linoleum', 0xb4c2bd], gloss: 0.7, door: ['Holztuer', 0xd6dcd8], sign: [0x2f6a74, '#ffffff'], windows: { left: [-1.6], right: [], frame: WHITE, dress: ['Jalousie', 0xdfe3e6], heat: true } },
  gifts: { ...SHOP, wall: ['tapete', 0xe9e2d0], floor: ['dielen', 0xb89468], gloss: 0.4, ceiling: ['glatt', 0xf6f2e8], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', WHITE], lamps: ['Schirmleuchte', 0x8a4a5a, grid([-4.1, 4.1], [0.2, 3.0])], sign: [0x6a3444, '#f6e4d2'] },
  tavern: { wall: ['putz', 0xe6d3a8], dado: ['kassette', 0x5a3822], floor: ['dielen', 0x6f4a2c], gloss: 0.35, ceiling: ['bohlen', 0xb89a6c], beams: ['Holzbalken', 0x4a2e1c, 2.24], skirt: ['Fussleiste-hoch', 0x4a2e1c], door: ['Holztuer', 0x4a2e1c], lamps: ['Radleuchter', 0, [[-5.3, 1.8], [5.3, 1.8]]], sign: [0x3a1f14, '#f0cf8a'], light: 0xffe2b4, windows: { left: [-1.7, 1.8], right: [-1.7, 1.8], frame: 0x4a2e1c, dress: ['Gardinen', 0xe9e0c8] } },
  hotel: { ...NOBLE, wall: ['ornament', 0xe4d3b4], dado: ['kassette', WALNUT], floor: ['marmor', 0xd8cbb6], gloss: 0.9, pillars: ['Wandpfeiler', 0xe9dcc4, [-7.3, 7.3], []], lamps: ['Kugelleuchte', 0, [[-5.6, -2.8], [5.6, -2.8], [-5.6, 2.8], [5.6, 2.8]]], sign: [0x4a1f3d, '#f0d9a0'] },
  house: { wall: ['tapete', 0xe6dcc6], floor: ['dielen', 0xb0844f], gloss: 0.35, ceiling: ['glatt', 0xf4f1ea], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', WHITE], door: ['Holztuer', 0xeae4d6], lamps: ['Schirmleuchte', 0xe8dcc0, [[-4.5, -1.6], [5.0, -1.8], [4.6, 2.8], [-4.4, 3.0]]], windows: { left: [-1.2], right: [-1.0, 2.2], frame: WHITE, dress: ['Gardinen', 0x7f9a8c], heat: true } },
  home: { wall: ['putz', 0xdcd3c2], floor: ['dielen', 0x8d6440], gloss: 0.35, ceiling: ['glatt', 0xf2eee6], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', WHITE], door: ['Holztuer', WALNUT], lamps: ['Schirmleuchte', 0xd8c8a4, [[-4.4, -1.4], [4.4, -1.4], [-3.4, 3.2]]], windows: { left: [-1.2], right: [-0.6], frame: WHITE, dress: ['Gardinen', 0x8a5a4a], heat: true } },
  office: { ...DUTY, wall: ['putz', 0xe6e9ec], floor: ['teppich', 0x5d6873], door: ['Ladentuer', 0x3a4048], windows: { left: [-2.8, -0.1, 2.6], right: [-2.8, -0.1, 2.6], frame: 0x4a5058, dress: ['Jalousie', 0xdfe3e6], heat: true } },
  school: { ...DUTY, wall: ['putz', 0xefe6d2], dado: ['lack', 0x7fa08e], floor: ['linoleum', 0xb7a184], gloss: 0.55, skirt: ['Fussleiste', 0x5a4632], door: ['Holztuer', 0x7a9a88], lamps: ['Lichtband', 0xf0f0ec, grid([-4.6, 0, 4.6], [-1.6, 1.6])], windows: { left: [-3.4, -0.9], right: [-2.8, -0.2], frame: WHITE, heat: true } },
  kinder: { wall: ['putz', 0xfdf0cc], dado: ['bretter', 0x8fc3dc], floor: ['linoleum', 0xa5cdb6], gloss: 0.4, ceiling: ['glatt', 0xfbf8ee], crown: ['Stuck', WHITE], skirt: ['Fussleiste', WHITE], door: ['Holztuer', 0xf0b04a], lamps: ['Schirmleuchte', 0xf2a03c, grid([-4.4, 0, 4.4], [-2.4, 2.8])], windows: { left: [-2.4, 1.6], right: [-3.4], frame: WHITE, dress: ['Gardinen', 0xf2c14e], heat: true } },
  church: { wall: ['quader', 0xd6ccb8], floor: ['stein', 0x97907f], gloss: 0.25, ceiling: ['bohlen', 0x6a4a2e], beams: ['Holzbalken', 0x553820, 2.8], skirt: ['Fussleiste-hoch', 0xb9ae98], pillars: ['Steinvorlage', 0xcfc5b0, [-7.7, -4.2, 4.2, 7.7], [-2.8, 0, 2.8]], door: ['Holztuer', 0x4e3220], lamps: ['Radleuchter', 0, [[-4.0, 0.4], [4.0, 0.4]]], windows: { left: [-4.2, -1.4, 1.4, 4.2], right: [-4.2, -1.4, 1.4, 4.2], frame: 0xc6bca6, church: true } },
  library: { ...NOBLE, wall: ['putz', 0xe2d6bc], dado: ['kassette', WALNUT], floor: ['fischgraet', 0x8a5e38], gloss: 0.45, lamps: ['Kugelleuchte', 0, THREE_ROWS], windows: { left: [-2.8, 0, 2.8], right: [-2.8, 0, 2.8], frame: 0x6a4830 } },
  cafe: { wall: ['putz', 0xf0e2c6], back: ['ziegel', 0xa8583c], dado: ['bretter', 0x4f6f62], floor: ['dielen', 0x8f6a46], gloss: 0.3, ceiling: ['bohlen', 0xd9c7a6], beams: ['Holzbalken', 0x6a4a30, 2.24], door: ['Ladentuer', 0x4f6f62], lamps: ['Schirmleuchte', 0xc4281c, grid([-4.5, -1.5, 1.5, 4.5], [0.2, 3.2])], sign: [0x8e2018, '#ffeccb'], windows: { left: [-2.8, 0, 2.8], right: [-2.8, 0, 2.8], frame: 0x4f6f62 } },
  gym: { wall: ['putz', 0xdde2e7], back: ['beton', 0x9aa2aa], dado: ['lack', 0x2a7f9f], floor: ['gummi', 0x3a4046], gloss: 0.15, ceiling: ['trapez', 0xb4bac0], beams: ['Stahltraeger', 0x6a727a, 2.8], duct: 6.4, light: 0xf0f4f6, door: ['Ladentuer', 0x2a2f36], lamps: ['Lichtband', 0x2a2f36, grid([-4.6, 0, 4.6], [-1.6, 1.6])], sign: [0x1c6f8e, '#ffffff'], windows: { left: [-3.7, 1.2, 3.8], right: [-2.9, 3.4], frame: 0x3a4048, heat: true } },
  jewelry: { ...NOBLE, wall: ['ornament', 0xdcd2c0], dado: ['kassette', 0x2c2a30], floor: ['marmor', 0x3b3a42], gloss: 1, skirt: ['Fussleiste-hoch', 0x2c2a30], door: ['Holztuer', 0x2c2a30], lamps: ['Strahlerschiene', 0x2a2a2e, [[0, -3.6], [-5.2, -1.4], [5.2, -1.4]]], sign: [0x1f1c24, '#e8c977'] },
  barber: { ...SHOP, wall: ['putz', 0xe9e0cc], back: ['ziegel', 0x9c4f3c], dado: ['kacheln', 0xeef0ec, 1.2, 0x1b2a44], floor: ['karo', 0xe9e6dc, 0x2a2c31], gloss: 0.8, ceiling: ['glatt', 0xf2eee4], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', 0x1b2a44], lamps: ['Kugelleuchte', 0, [[-5.0, -1.6], [5.0, -1.6], [-5.0, 2.8], [5.0, 2.8]]], door: ['Ladentuer', 0x1b2a44], sign: [0x1b2a44, '#e8cf8c'], light: 0xfff1dc },
  food: { ...SHOP, wall: ['putz', 0xf3dfb4], back: ['kacheln', 0xf6f2e8], dado: ['kacheln', 0xf6f2e8, 1.2], floor: ['karo', 0xf2eee2, 0xb93324], gloss: 0.7, door: ['Ladentuer', 0xb32a1c], sign: [0xb32a1c, '#ffe08a'] },
  gun: { wall: ['beton', 0x9a9a96], back: ['bretter', 0x6a4a32], dado: ['bretter', 0x4a3524], floor: ['dielen', 0x6b4c34], gloss: 0.3, ceiling: ['trapez', 0x7d8288], beams: ['Stahltraeger', 0x3a3f45, 2.8], duct: -6.6, light: 0xfff2de, door: ['Stahltuer', 0x3f4a44], lamps: ['Strahlerschiene', 0x1f2226, [[-5.4, -3.9], [0, -3.9], [5.4, -3.9], [-3.6, 2.4], [3.8, 2.2]]], sign: [0x7a1f16, '#f4ead2'] },
  garage: { wall: ['ziegel', 0xb9b6ae], dado: ['lack', 0x2b5f9e, 1.3], floor: ['beton', 0x7d8186], gloss: 0.3, ceiling: ['trapez', 0xa8aeb4], beams: ['Stahltraeger', 0x4c545c, 2.8], duct: -6.4, light: 0xf2f4f4, door: ['Stahltuer', 0x2b5f9e], lamps: ['Hallenstrahler', 0x2b5f9e, SHOP_LAMPS], sign: [0x1f4f8c, '#ffd23a'] },
  dealer: { ...SHOP, wall: ['putz', 0xe9edf0], back: ['kacheln', 0xc6ced4], floor: ['fliesen', 0x7e868e], gloss: 1, lamps: ['Strahlerschiene', 0x23272c, [...grid([-4.8, 4.8], [-3.2, -0.6, 2.0, 4.6]), [0, -3.6]]], sign: [0x128078, '#ffffff'] },
  hospital: { ...DUTY, wall: ['putz', 0xe6eef0], dado: ['lack', 0x86b8b4, 1.1, WHITE], floor: ['linoleum', 0x9db4ba], gloss: 0.75, door: ['Ladentuer', 0xc9d2d6], sign: [0xb01c24, '#ffffff'] },
  prison: { wall: ['beton', 0x9ba0a4], floor: ['beton', 0x74787c], gloss: 0.3, ceiling: ['glatt', 0x9ba0a4], door: ['Stahltuer', 0x4a5a56], sign: [0x4a3a14, '#ffd98a'] },
  market: { ...SHOP, wall: ['putz', 0xe8dcc0], floor: ['fliesen', 0xa89a7c], sign: [0x2c7a3a, '#ffffff'] },
  police: { ...DUTY, wall: ['putz', 0xd3dbe3], dado: ['lack', 0x24477f, 1.1, WHITE], floor: ['fliesen', 0x8f979f], gloss: 0.6, door: ['Stahltuer', 0x1b3d7a], sign: [0x14305f, '#ffffff'] },
  fire: { wall: ['ziegel', 0xe0dad0], dado: ['kacheln', 0xa82a20, 1.2, WHITE], floor: ['fliesen', 0x7c7f83], gloss: 0.5, ceiling: ['trapez', 0xb9bdc1], beams: ['Stahltraeger', 0x5a5e66, 2.8], duct: -6.4, light: 0xf6f3ec, door: ['Stahltuer', 0xa8231a], lamps: ['Lichtband', 0x3a3f45, grid([-4.6, 0, 4.6], [-1.6, 1.6])], sign: [0xa8231a, '#ffffff'] },
  station: { wall: ['quader', 0xe0d6c2], dado: ['kacheln', 0x5f7a72, 1.2, 0x3a4a44], floor: ['terrazzo', 0xb0aca2], gloss: 0.7, ceiling: ['kassetten', 0xece4d2], crown: ['Zahnstuck', 0xece4d2], pillars: ['Wandpfeiler', 0xd9cdb6, [-7.7, 7.7], []], door: ['Holztuer', 0x4a3a2a], lamps: ['Kugelleuchte', 0, THREE_ROWS], sign: [0x1a3f73, '#ffffff'] },
  fbi: { ...DUTY, wall: ['putz', 0xc9ced3], back: ['bretter', 0x5a4632], dado: ['kassette', 0x4a3828], floor: ['teppich', 0x3a424e], ceiling: ['raster', 0xd9dcde], skirt: ['Fussleiste', 0x3a2c20], door: ['Stahltuer', 0x2a303a], sign: [0x1a2230, '#e6c25a'], signY: 3.2 },
  fbi2: { ...DUTY, wall: ['putz', 0xd3d8de], floor: ['teppich', 0x3d4a5c], ceiling: ['raster', 0xd9dcde], door: ['Stahltuer', 0x2a303a], sign: [0x24527a, '#ffffff'], signY: 3.2 },
  fbi3: { ...DUTY, wall: ['putz', 0x8f959b], floor: ['linoleum', 0x5a5e63], ceiling: ['raster', 0xc4c8cc], door: ['Stahltuer', 0x2a303a], sign: [0x3a342a, '#e6d8a0'], signY: 3.2 },
  rescue: { ...DUTY, wall: ['putz', 0xeef1f3], dado: ['kacheln', 0xf2f4f4, 1.2, 0xd23c32], floor: ['linoleum', 0x93a3ac], gloss: 0.7, door: ['Stahltuer', 0xc23a30], sign: [0xb52c24, '#ffffff'] },
  bounty: { wall: ['bretter', 0x9a7450], dado: ['bretter', 0x5a3d26], floor: ['dielen', 0x5e432c], gloss: 0.2, ceiling: ['bohlen', 0x7a5a3a], beams: ['Holzbalken', 0x4a3220, 2.24], door: ['Holztuer', 0x4a3220], lamps: ['Radleuchter', 0, [[-3.8, 0.8], [3.8, 0.8]]], sign: [0x4c140f, '#ecd8a4'] },
  military: { ...DUTY, wall: ['putz', 0xb9bca4], dado: ['lack', 0x5c6646], floor: ['linoleum', 0x6e7260], gloss: 0.5, skirt: ['Fussleiste', 0x3c4230], door: ['Stahltuer', 0x4c5638], sign: [0x3c4a24, '#f0e6b8'] },
  airport: { wall: ['putz', 0xe4eaef], dado: ['lack', 0x8b949c, 0.9, 0x1f5fbf], floor: ['terrazzo', 0xb9bec2], gloss: 1, ceiling: ['raster', 0xeef0f0], lamps: ['Lichtband', 0xd8dcde, OFFICE_LAMPS], skirt: ['Fussleiste', 0x8a9298], door: ['Ladentuer', 0x9aa2a8], sign: [0x1a4f8e, '#ffffff'] },
  tower: { ...DUTY, wall: ['putz', 0xd3d9df], floor: ['teppich', 0x4c5662], door: ['Stahltuer', 0x5a6874] },
  armory: { ...DUTY, wall: ['beton', 0xb4b29c], dado: ['lack', 0x5c6646], floor: ['beton', 0x6c6e62], ceiling: ['trapez', 0x9a9e90], beams: ['Stahltraeger', 0x4a503e, 2.8], lamps: ['Hallenstrahler', 0x4a5238, SHOP_LAMPS], door: ['Stahltuer', 0x4a5238], sign: [0x3c4a24, '#f0e6b8'] },
  infirmary: { ...DUTY, wall: ['putz', 0xecf0ea], dado: ['kacheln', 0xe4ece6, 1.3], floor: ['linoleum', 0x8ba08e], gloss: 0.7, door: ['Stahltuer', 0x7a8c7c], sign: [0xa81c24, '#ffffff'] },
  barracks: { wall: ['putz', 0xcfc8ac], dado: ['lack', 0x6b7352], floor: ['dielen', 0x7c6446], ceiling: ['bohlen', 0xb7ac8c], beams: ['Holzbalken', 0x6c5c40, 2.8], lamps: ['Hallenstrahler', 0x4a5238, SHOP_LAMPS], door: ['Stahltuer', 0x4a5238], sign: [0x3c4a24, '#f0e6b8'] },
  hangar: { wall: ['blech', 0xb9bfc4], floor: ['beton', 0x83878b], gloss: 0.35, ceiling: ['trapez', 0xaab0b5], beams: ['Stahltraeger', 0xb88a1c, 2.8], duct: -6.6, light: 0xf0f3f5, door: ['Stahltuer', 0x3f5f7a], lamps: ['Hallenstrahler', 0x3a3f45, SHOP_LAMPS], sign: [0x9a6c10, '#ffffff'] },
  realtor: { wall: ['putz', 0xefe9da], dado: ['kassette', 0xf0ebdf], floor: ['fischgraet', 0xa67c4c], gloss: 0.5, ceiling: ['glatt', 0xf6f3ec], crown: ['Stuck', WHITE], skirt: ['Fussleiste-hoch', WHITE], door: ['Ladentuer', 0x6a5426], lamps: ['Strahlerschiene', 0xd8d4c8, [[-4.8, -3.6], [4.8, -3.6], [-4.8, 1.2], [4.8, 1.2]]], sign: [0x8a6a14, '#ffffff'] },
  bank: { ...NOBLE, wall: ['quader', 0xe2ddcd], floor: ['marmor', 0xa9b6a8], gloss: 1, skirt: ['Fussleiste-hoch', 0x3c4a40], pillars: ['Wandpfeiler', 0xe6e0d0, [-7.7, 7.7], [-4.6, 5.2]], lamps: ['Kugelleuchte', 0, [[-5.2, -1.6], [5.2, -1.6], [-5.2, 2.6], [5.2, 2.6]]], sign: [0x1c5236, '#f0dca0'] },
  kiosk: { ...SHOP, wall: ['putz', 0xf1e8d4], floor: ['fliesen', 0xb4b8ba], gloss: 0.8, lamps: ['Rasterleuchte', 0, grid([-4.8, 0, 4.8], [-1.8, 1.8])], sign: [0xc7620f, '#ffffff'] },
};

// ---- Flächen ----------------------------------------------------------------------------------------------------------------

const ease = (d: number, r: number) => { const k = Math.min(1, Math.max(0, d / r)); return k * (2 - k); };
/** Rechteck aus `nu` × `nv` Feldern: `at(u, v)` liefert Ort, `uv` Meter entlang der Fläche, `shade` die gebackene Helligkeit. */
function sheet(u0: number, u1: number, v0: number, v1: number, step: number, n: readonly [number, number, number], at: (u: number, v: number) => [number, number, number], size: number, shade: (u: number, v: number) => number) {
  const nu = Math.max(1, Math.round((u1 - u0) / step)), nv = Math.max(1, Math.round((v1 - v0) / step)), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv, k = shade(u, v);
    pos.push(...at(u, v)); nor.push(...n); uv.push(u / size, v / size); col.push(k, k, k);
  }
  const [ax, ay, az] = at(u0, v0), [bx, by, bz] = at(u1, v0), [cx, cy, cz] = at(u0, v1);
  const e = [bx - ax, by - ay, bz - az], f = [cx - ax, cy - ay, cz - az];
  const flip = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) idx.push(a, d, b, a, c, d); else idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

/** Die vier Wände von `y0` bis `y1`; Schatten in den Ecken, unter der Decke und am Boden sind in die Farben gebacken. */
function wallSheets(y0: number, y1: number, size: number, walls: readonly ('N' | 'S' | 'W' | 'E')[]): Geo[] {
  const shade = (len: number) => (u: number, y: number) => (0.76 + 0.24 * ease(len - Math.abs(u), 0.9)) * (0.8 + 0.2 * ease(h - y, 0.7)) * (0.78 + 0.22 * ease(y - 0.1, 0.5));
  return walls.map((w) => (w === 'N' ? sheet(-hx, hx, y0, y1, 0.4, [0, 0, 1], (u, y) => [u, y, -hz], size, shade(hx)) : w === 'S' ? sheet(-hx, hx, y0, y1, 0.4, [0, 0, -1], (u, y) => [u, y, hz], size, shade(hx))
    : w === 'W' ? sheet(-hz, hz, y0, y1, 0.4, [1, 0, 0], (u, y) => [-hx, y, u], size, shade(hz)) : sheet(-hz, hz, y0, y1, 0.4, [-1, 0, 0], (u, y) => [hx, y, u], size, shade(hz))));
}
const lambert = (kind: Surface, c: number, c2?: number) => new THREE.MeshLambertMaterial({ map: surface(kind, c, c2), vertexColors: true });

// ---- Ausblick, Lichtflecken ----------------------------------------------------------------------------------------------------

/** Tageslicht hinter allen Scheiben: hell am Tag, nachts dunkelblau (`dayGlass`). */
const viewMat = new THREE.MeshBasicMaterial(), stainMat = new THREE.MeshBasicMaterial(), beamMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const DAY = new THREE.Color(1, 1, 1), NIGHT = new THREE.Color(0.1, 0.13, 0.2);
const dayGlass = () => { const k = nightUniform.value; for (const m of [viewMat, stainMat]) m.color.copy(DAY).lerp(NIGHT, k); beamMat.color.setScalar(0.5 * (1 - k)); };

const painted = (w: number, hh: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d', { willReadFrequently: true })!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
/** Blick auf die Straße: Himmel, unscharfe Häuserzeile, Bäume. */
function viewTexture() {
  return painted(512, 256, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 200); sky.addColorStop(0, '#8fbfe6'); sky.addColorStop(0.7, '#dcecf5'); sky.addColorStop(1, '#f3f1e6'); g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 9; k++) { const w = 44 + (k * 37) % 34, x = k * 58 - 6, t = 60 + (k * 53) % 78; g.fillStyle = ['#b9a48e', '#a3adb8', '#c2b7a2', '#94a0ac', '#b48f7c'][k % 5]; g.fillRect(x, t, w, 200 - t); g.fillStyle = 'rgba(60,76,92,0.55)'; for (let y = t + 9; y < 188; y += 15) for (let i = 7; i < w - 7; i += 13) g.fillRect(x + i, y, 6, 8); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, t, 5, 200 - t); }
    for (let k = 0; k < 12; k++) { const x = k * 46 + (k * 29) % 20, y = 176 + (k * 17) % 14; g.fillStyle = k % 2 ? '#6f9a5c' : '#5f8a52'; g.beginPath(); g.arc(x, y, 19 + (k * 7) % 9, 0, 7); g.arc(x + 14, y + 6, 14, 0, 7); g.fill(); }
    g.fillStyle = '#9aa09c'; g.fillRect(0, 200, 512, 56); g.fillStyle = '#c4c4bc'; g.fillRect(0, 200, 512, 8);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(0, 0, 512, 256);
  });
}
/** Bleiverglasung: farbige Rauten mit Figur in der Mitte. */
function stainTexture() {
  return painted(256, 512, (g) => {
    g.fillStyle = '#20242c'; g.fillRect(0, 0, 256, 512);
    const cols = ['#2f5fc4', '#c23a34', '#e6b53a', '#3f9a5c', '#7a4ab8', '#4aa8d8', '#e07a34'];
    for (let j = 0; j < 17; j++) for (let i = 0; i < 9; i++) { const x = i * 32 + (j % 2 ? 0 : 16) - 16, y = j * 32, c = cols[(i * 3 + j * 5 + ((i * j) % 4)) % 7]; g.fillStyle = c; g.beginPath(); g.moveTo(x + 16, y - 14); g.lineTo(x + 30, y + 16); g.lineTo(x + 16, y + 46); g.lineTo(x + 2, y + 16); g.fill(); g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(x + 16, y - 10); g.lineTo(x + 26, y + 14); g.lineTo(x + 14, y + 20); g.fill(); }
    for (const cx of [64, 192]) { g.fillStyle = '#20242c'; g.beginPath(); g.ellipse(cx, 330, 42, 112, 0, 0, 7); g.fill(); g.fillStyle = cx < 100 ? '#2f5fc4' : '#b23434'; g.beginPath(); g.moveTo(cx, 250); g.lineTo(cx + 32, 430); g.lineTo(cx - 32, 430); g.fill(); g.fillStyle = '#f2d9b0'; g.beginPath(); g.arc(cx, 262, 15, 0, 7); g.fill(); g.strokeStyle = '#f2cc4a'; g.lineWidth = 5; g.beginPath(); g.arc(cx, 260, 24, 0, 7); g.stroke(); }
    g.fillStyle = '#f2cc4a'; g.beginPath(); g.arc(128, 112, 26, 0, 7); g.fill(); g.fillStyle = '#c23a34'; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(128 + Math.cos(k * 1.05) * 26, 112 + Math.sin(k * 1.05) * 26, 11, 0, 7); g.fill(); }
  });
}
/** Lichtfleck der Fenster auf dem Boden, zum Raum hin auslaufend. */
const beamTexture = (tint: string) => painted(128, 128, (g) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.shadowBlur = 9; g.shadowColor = tint; g.fillStyle = tint;
  for (const x of [16, 68]) for (const [y, q] of [[14, 30], [52, 54]]) g.fillRect(x, y, 44, q);
  const f = g.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, 'rgba(0,0,0,0.05)'); f.addColorStop(1, 'rgba(0,0,0,0.75)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
});

/** Viereck mit Textur in Weltlage; Ecken gegen den Uhrzeigersinn ab links unten. */
function quad(p: readonly (readonly [number, number, number])[], uv: readonly [number, number, number, number]) {
  const g = new THREE.BufferGeometry(), [u0, v0, u1, v1] = uv;
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ---- Zusammenbau ---------------------------------------------------------------------------------------------------------------

export interface RoomShell { /** Ladenschild neu beschriften. */ rename(name: string): void; /** Tageslicht und Deckenlicht nachführen; `lit` = Helligkeit der Raumlichter gegenüber normal. */ update(lit: number): void }

/** Baut die Hülle in `group`; das erste Kind ist immer die Wand (Test). `name` steht auf dem Ladenschild. */
export function buildShell(group: THREE.Group, kind: ShopKind, name: string): RoomShell {
  const s = STYLE[kind], f = furnish(), prison = kind === 'prison';
  // Wände, Sockelzone, Boden
  const dadoH = s.dado?.[2] ?? 1.1, flatDado = s.dado && (s.dado[0] === 'lack' || s.dado[0] === 'kacheln') ? s.dado : null, low = flatDado ? 0.1 + dadoH : 0;
  const rest = (['N', 'S', 'E', 'W'] as const).filter((w) => !(w === 'W' && prison) && !(w === 'N' && s.back)); // Gefängnis: im Westen liegt die Schleuse
  group.add(new THREE.Mesh(merge(wallSheets(low, h, SIZE[s.wall[0]], rest)), lambert(s.wall[0], s.wall[1])));
  if (s.back) group.add(new THREE.Mesh(merge(wallSheets(low, h, SIZE[s.back[0]], ['N'])), lambert(s.back[0], s.back[1])));
  if (flatDado) { const kindOf: Surface = flatDado[0] === 'lack' ? 'putz' : 'kacheln'; group.add(new THREE.Mesh(merge(wallSheets(0, low, SIZE[kindOf], ['N', 'S', 'E', 'W'])), lambert(kindOf, flatDado[1]))); }
  const [fs, fc, fc2] = s.floor, gloss = s.gloss ?? 0;
  const floorGeo = sheet(-hx, hx, -hz, hz, 0.8, [0, 1, 0], (u, v) => [u, 0.1, v], SIZE[fs], (u, v) => 0.74 + 0.26 * ease(Math.min(hx - Math.abs(u), hz - Math.abs(v)), 1.1));
  group.add(new THREE.Mesh(floorGeo, gloss > 0 ? new THREE.MeshPhongMaterial({ map: surface(fs, fc, fc2), vertexColors: true, specular: new THREE.Color(0xfff2dc).multiplyScalar(0.05 * gloss), shininess: 14 + 26 * gloss }) : lambert(fs, fc, fc2)));

  // Decke: eigenes Restlicht, weil die Raumlichter über ihr sitzen und nur nach unten wirken
  const coffered = s.ceiling[0] === 'kassetten', cs: CeilingStyle = s.ceiling[0] === 'kassetten' ? 'glatt' : s.ceiling[0], map = surface(cs, s.ceiling[1]);
  const ceil = new THREE.MeshLambertMaterial({ map, vertexColors: true, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.42 });
  const ceilGeo = sheet(-hx, hx, -hz, hz, 0.8, [0, -1, 0], (u, v) => [u, h, v], SIZE[cs], (u, v) => 0.7 + 0.3 * ease(Math.min(hx - Math.abs(u), hz - Math.abs(v)), 1.4));
  const top = h - 0.1, under = coffered ? top - 0.14 : top; // `furnish` misst ab dem Boden
  if (coffered) {
    const kit = modelKit();
    for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) kit.put('Deckenkassette', -hx + 0.8 + i * 1.6, h, -hz + 0.7 + j * 1.4, 0, s.ceiling[1]);
    ceil.map = ceil.emissiveMap = null; ceil.emissive.setHex(s.ceiling[1]);
    group.add(new THREE.Mesh(kit.solid()!, ceil));
  } else group.add(new THREE.Mesh(ceilGeo, ceil));
  if (s.beams) for (let x = -hx + (2 * hx - Math.floor(2 * hx / s.beams[2]) * s.beams[2]) / 2; x <= hx; x += s.beams[2]) f.put(s.beams[0], x, 0, R, s.beams[1], [hz * 2, 1, 1], top); // quer zur Blickrichtung wirkt der Raum gedrungen, längs tiefer
  if (s.duct !== undefined) {
    for (let k = 0; k < 11; k++) f.put('Luftrohr', s.duct, -hz + (k + 0.5) * hz * 2 / 11, R, 0, [hz * 2 / 11, 1, 1], top);
    for (const z of [-3.2, 0.4, 3.8]) f.put('Luftauslass', s.duct, z, R, 0, 1, top);
  }
  if (cs === 'raster') for (const [x, z] of [[-2.7, -0.9], [2.7, -0.9], [-2.7, 2.7], [2.7, 2.7]]) f.put('Luftgitter', x, z, 0, 0, 1, top);
  for (const [x, z] of [[-1.8, 0.3], [1.8, 0.3]]) f.put('Rauchmelder', x, z, 0, 0, 1, s.beams ? top : under);
  if (s.lamps) for (const [x, z] of s.lamps[2]) f.put(s.lamps[0], x, z, 0, s.lamps[1], 1, s.lamps[0] === 'Hallenstrahler' || s.lamps[0] === 'Lichtband' ? top - (s.beams ? 0.14 : 0) : under);

  // Leisten und Täfelung: Strecken entlang der Wände, vorn mit Lücke für die Tür
  const side = hx - DOOR_W, runs: [number, number, number, number][] = [[0, -hz, 0, hx * 2], [hx, 0, -R, hz * 2], [-(DOOR_W + side / 2), hz, Math.PI, side], [DOOR_W + side / 2, hz, Math.PI, side]];
  if (!prison) runs.push([-hx, 0, R, hz * 2]);
  const along = (m: ShellFitting, tint: number, y: number, whole = false, skipFront = false) => {
    for (const [x, z, ry, len] of whole ? ([[0, -hz, 0, hx * 2], [hx, 0, -R, hz * 2], [-hx, 0, R, hz * 2], [0, hz, Math.PI, hx * 2]] as const) : runs) {
      if (skipFront && ry === Math.PI) continue;
      const n = m === 'Stuck' || m.startsWith('Fussleiste') ? 1 : Math.round(len), w = len / n;
      for (let k = 0; k < n; k++) { const d = -len / 2 + (k + 0.5) * w; f.put(m, x + Math.cos(ry) * d, z - Math.sin(ry) * d, ry, tint, [w, 1, 1], y); }
    }
  };
  if (s.crown) along(s.crown[0], s.crown[1], under, true);
  if (s.dado?.[0] === 'kassette') along('Kassettenwand', s.dado[1], 0);
  else if (s.dado?.[0] === 'bretter') along('Bretterwand', s.dado[1], 0);
  else if (s.skirt) along(s.skirt[0], s.skirt[1], 0);
  if (flatDado) along('Fussleiste', flatDado[3] ?? new THREE.Color(flatDado[1]).multiplyScalar(0.7).getHex(), dadoH - 0.05);
  if (s.pillars) {
    for (const x of s.pillars[2]) f.put(s.pillars[0], x, -hz, 0, s.pillars[1]);
    for (const z of s.pillars[3]) for (const sx of [-1, 1]) f.put(s.pillars[0], sx * hx, z, -sx * R, s.pillars[1]);
  }

  // Fenster mit Ausblick, Behang, Heizkörper und Lichtfleck am Boden
  const views: Geo[] = [], beams: Geo[] = [];
  if (s.windows) {
    const { frame, dress, heat, church } = s.windows;
    for (const [sx, zs] of [[-1, s.windows.left], [1, s.windows.right]] as const) zs.forEach((z, k) => {
      const x = sx * hx, gx = sx * (hx - 0.012), w = church ? 0.5 : 0.72, y0 = church ? 1.12 : 1.27, y1 = church ? 3.45 : 2.77, u = church ? 0 : ((k * 0.31 + (sx > 0 ? 0.1 : 0.55)) % 0.7);
      f.put(church ? 'Kirchenfenster' : 'Innenfenster', x, z, -sx * R, frame, 1, church ? 0.98 : 1.17);
      if (dress) f.put(dress[0], x, z, -sx * R, dress[1], 1, 1.17);
      if (heat) f.put('Heizkoerper', sx * (hx - (s.dado ? 0.03 : 0)), z, -sx * R);
      views.push(quad([[gx, y0, z - sx * w], [gx, y0, z + sx * w], [gx, y1, z + sx * w], [gx, y1, z - sx * w]].map((p) => p as [number, number, number]), church ? [0, 0, 1, 1] : [u, 0.12, u + 0.3, 0.95]));
      if (sx > 0) { const a = hx - 0.9, b = hx - 3.3, d = 0.55; beams.push(quad([[a, 0.146, z + w], [a, 0.146, z - w], [b, 0.146, z - w + d], [b, 0.146, z + w + d]], [0, 1, 1, 0])); } // die Sonne steht auf der rechten Seite
    });
  }
  if (s.door) {
    f.put(s.door[0], 0, hz, Math.PI, s.door[1]);
    if (s.door[0] === 'Ladentuer') { const g = quad([[1.03, 0.12, hz - 0.035], [-1.03, 0.12, hz - 0.035], [-1.03, 2.62, hz - 0.035], [1.03, 2.62, hz - 0.035]], [0.2, 0, 0.62, 1]); if (s.windows?.church) g.dispose(); else views.push(g); }
    f.put('Lichtschalter', DOOR_W + 0.16, hz, Math.PI, 0, 1, 1.2).put('Steckdose', -DOOR_W - 0.35, hz, Math.PI, 0, 1, s.dado ? 1.25 : 0.32);
    if (kind !== 'house' && kind !== 'home') { // Fluchtweg über der Tür
      f.put('Fluchtweg', 0, hz, Math.PI, 0, 1, 2.62);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: painted(256, 96, (g) => {
        g.fillStyle = '#0f9a4a'; g.fillRect(0, 0, 256, 96); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round';
        g.beginPath(); g.arc(74, 20, 9, 0, 7); g.fill(); g.beginPath(); g.moveTo(70, 34); g.lineTo(60, 56); g.lineTo(76, 66); g.lineTo(70, 84); g.moveTo(60, 56); g.lineTo(44, 76); g.moveTo(68, 38); g.lineTo(88, 48); g.moveTo(68, 38); g.lineTo(50, 44); g.stroke(); // laufende Figur
        g.fillRect(112, 14, 34, 68); g.fillRect(166, 42, 46, 12); g.beginPath(); g.moveTo(206, 28); g.lineTo(236, 48); g.lineTo(206, 68); g.fill();
      }) }));
      sign.position.set(0, 2.85, hz - 0.068); sign.rotation.y = Math.PI; group.add(sign);
    }
  }
  if (views.length) { const m = s.windows?.church ? stainMat : viewMat; m.map ??= s.windows?.church ? stainTexture() : viewTexture(); group.add(new THREE.Mesh(merge(views), m)); }
  if (beams.length) { beamMat.map ??= beamTexture('#ffe2b4'); group.add(new THREE.Mesh(merge(beams), beamMat)); }

  // Ladenschild
  let rename = (_name: string) => {};
  if (s.sign) {
    const y = s.signY ?? (coffered ? 2.82 : 2.95), noble = coffered;
    f.put('Wandschild', 0, -hz, 0, s.sign[0], 1, y - 0.1);
    let shown = name; const draw = (name: string) => painted(1024, 194, (g) => {
      const c = new THREE.Color(s.sign![0]), css = (k: number) => `#${c.clone().multiplyScalar(k).getHexString()}`, bg = g.createLinearGradient(0, 0, 0, 194);
      bg.addColorStop(0, css(1.25)); bg.addColorStop(1, css(0.8)); g.fillStyle = bg; g.fillRect(0, 0, 1024, 194);
      g.strokeStyle = s.sign![1]; g.globalAlpha = 0.55; g.lineWidth = 3; g.strokeRect(14, 14, 996, 166); g.globalAlpha = 1;
      g.font = noble ? '600 104px Georgia, "Times New Roman", serif' : '800 100px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(name, 516, 104, 940); g.fillStyle = s.sign![1]; g.fillText(name, 512, 99, 940);
    });
    const mat = new THREE.MeshBasicMaterial({ map: draw(name) }), text = new THREE.Mesh(new THREE.PlaneGeometry(4.42, 0.84), mat);
    rename = (n) => { if (n === shown) return; shown = n; mat.map!.dispose(); mat.map = draw(n); };
    text.position.set(0, y, -hz + 0.092); group.add(text);
  }
  f.into(group);
  return {
    rename,
    update(lit) { dayGlass(); glowLevel(0.16 + 0.84 * lit); ceil.emissiveIntensity = 0.42 * lit; },
  };
}

// ---- Schatten unter den Möbeln ---------------------------------------------------------------------------------------------------

/** Rastermaß der Bodenschatten in Metern. */
const CELL = 0.05;
/**
 * Weiche Schatten am Boden, aus allen feststehenden Teilen in `group` berechnet: je Zelle zählt, wie tief das unterste Teil darüber hängt.
 * Zweimal weichgezeichnet (enger Kontakt, breiter Halbschatten). `skip`: Hülle, Figuren und anderes ohne Schatten.
 */
export function floorShadow(group: THREE.Group, room: RoomView, skip: ReadonlySet<THREE.Object3D>): THREE.Mesh {
  const nx = Math.ceil((room.x1 - room.x0) / CELL), nz = Math.ceil((room.z1 - room.z0) / CELL), low = new Float32Array(nx * nz).fill(9);
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), m = new THREE.Matrix4();
  const visit = (o: THREE.Object3D) => {
    if (skip.has(o) || !o.visible) return;
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !(o.material as THREE.Material).transparent) {
      const g = o.geometry as THREE.BufferGeometry, p = g.attributes.position, ix = g.index, e = m.multiplyMatrices(inv, o.matrixWorld).elements, n = p.count, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); X[i] = (e[0] * x + e[4] * y + e[8] * z + e[12] - room.x0) / CELL; Y[i] = e[1] * x + e[5] * y + e[9] * z + e[13]; Z[i] = (e[2] * x + e[6] * y + e[10] * z + e[14] - room.z0) / CELL; }
      const tris = ix ? ix.count : n;
      for (let t = 0; t < tris; t += 3) {
        const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2, y = Math.min(Y[a], Y[b], Y[c]);
        if (y > 1.4 || Math.max(Y[a], Y[b], Y[c]) < 0.17) continue; // zu hoch, oder liegt flach am Boden (Teppich, Markierung)
        const x0 = Math.max(0, Math.floor(Math.min(X[a], X[b], X[c]))), x1 = Math.min(nx - 1, Math.floor(Math.max(X[a], X[b], X[c]))), z0 = Math.max(0, Math.floor(Math.min(Z[a], Z[b], Z[c]))), z1 = Math.min(nz - 1, Math.floor(Math.max(Z[a], Z[b], Z[c])));
        const area = (X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a]), small = x1 - x0 < 2 && z1 - z0 < 2;
        if (!small && Math.abs(area) < 1e-3) continue;
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          if (!small) { const px = x + 0.5, pz = z + 0.5, u = ((X[b] - px) * (Z[c] - pz) - (X[c] - px) * (Z[b] - pz)) / area, v = ((X[c] - px) * (Z[a] - pz) - (X[a] - px) * (Z[c] - pz)) / area; if (u < -0.02 || v < -0.02 || u + v > 1.02) continue; }
          const i = z * nx + x; if (y < low[i]) low[i] = y;
        }
      }
    }
    for (const c of o.children) visit(c);
  };
  for (const c of group.children) visit(c);
  const blur = (src: Float32Array, r: number) => { // zwei Durchgänge Kastenfilter je Richtung
    let a: Float32Array = src, b: Float32Array = new Float32Array(src.length);
    const pass = (n: number, count: number, stride: number, step: number) => { for (let k = 0; k < count; k++) { let sum = 0; const o = k * step; for (let i = -r; i <= r; i++) sum += a[o + Math.min(n - 1, Math.max(0, i)) * stride]; for (let i = 0; i < n; i++) { b[o + i * stride] = sum / (2 * r + 1); sum += a[o + Math.min(n - 1, i + r + 1) * stride] - a[o + Math.max(0, i - r) * stride]; } } const t = a; a = b; b = t === src ? new Float32Array(src.length) : t; };
    for (let k = 0; k < 2; k++) { pass(nx, nz, 1, nx); pass(nz, nx, nx, 1); }
    return a;
  };
  const near = blur(low.map((y) => Math.min(1, Math.max(0, 1 - (y - 0.1) / 0.18))), 1), wide = blur(low.map((y) => Math.min(1, Math.max(0, 1 - (y - 0.1) / 1.35))), 5);
  const px = new Uint8Array(nx * nz * 4);
  for (let i = 0; i < near.length; i++) { px[i * 4] = 18; px[i * 4 + 1] = 13; px[i * 4 + 2] = 10; px[i * 4 + 3] = Math.round(255 * Math.min(0.82, 0.38 * near[i] + 0.72 * wide[i])); }
  const tex = new THREE.DataTexture(px, nx, nz);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  const { x0, x1, z0, z1 } = room, y = 0.143; // über Teppichen und Bodenmarken
  const mesh = new THREE.Mesh(quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 1, 0]), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  mesh.name = 'bodenschatten';
  mesh.renderOrder = 1;
  return mesh;
}
