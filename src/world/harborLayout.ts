import { BRIDGE, ISLAND, NORTH_QUAY } from './harborSpot';

/**
 * Ausstattung des Hafens als Lagelisten (rein): gemeinsame Quelle für Hindernisse und Türen (`harbor.ts`), das Bauwerk
 * (`harborScene.ts`) und den Betrieb (`harborLife.ts`). Höhen über der Kaikante `QUAY_Y`.
 */
/** Containermaß (Länge entlang x, Breite, Höhe). */
export const BOX_L = 12.2, BOX_W = 2.5, BOX_H = 2.6;
export interface Stack { x: number; z: number; n: number; seed: number }
const hash = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
/** Stapelfelder: linke obere Ecke, Buchten (x) und Reihen (z), größte Höhe. */
const YARDS = [
  { x: 142, z: 981, bays: 3, rows: 8, max: 4 }, { x: 186, z: 981, bays: 2, rows: 8, max: 3 }, { x: 247, z: 981, bays: 3, rows: 8, max: 4 }, { x: 291, z: 981, bays: 3, rows: 8, max: 3 }, { x: 335, z: 981, bays: 3, rows: 8, max: 4 },
  { x: 286, z: 831, bays: 3, rows: 4, max: 2 }, { x: 352, z: 831, bays: 3, rows: 4, max: 3 },
] as const;
export const STACKS: readonly Stack[] = YARDS.flatMap((y, k) => Array.from({ length: y.bays * y.rows }, (_, i): Stack => {
  const b = i % y.bays, r = Math.floor(i / y.bays), h = hash(b + k * 7, r + k * 3);
  return { x: y.x + BOX_L / 2 + b * (BOX_L + 0.6), z: y.z + BOX_W / 2 + r * (BOX_W + 0.12), n: h < 0.12 ? 0 : 1 + Math.floor(h * y.max * 0.999), seed: k * 100 + i };
})).filter((s) => s.n > 0);

/** Containerbrücken am Südkai: Mitte in x (die westliche ruht mit hochgeklapptem Ausleger); Schienen in z; Ausleger über dem Schiff. */
export const CRANES = [{ x: 168, up: true }, { x: 250, up: false }, { x: 296, up: false }] as const;
export const CRANE_RAIL = [1012.5, 1027.5] as const, CRANE_H = 27, CRANE_REACH = 1060, CRANE_BACK = 1003, CRANE_HALF = 7;
/** Portalkran über dem Ladegleis. */
export const GANTRY = { x: 334, z0: 816.4, z1: 844, h: 13 } as const;
/** Mobiler Hafenkran am Nordkai. */
export const MOBILE = { x: 152, z: 906 } as const;
export interface Hall { x: number; z: number; w: number; d: number; h: number; color: number; name: string }
export const HALLS: readonly Hall[] = [
  { x: 126, z: 882, w: 40, d: 24, h: 9, color: 0x6f8794, name: 'HALLE 1' }, { x: 178, z: 884, w: 40, d: 22, h: 9, color: 0x8a5a48, name: 'HALLE 2' },
];
export const FISH_HALL = { x: 281, z: 895, w: 38, d: 12, h: 5.6 } as const;
export const MASTER = { x: 213, z: 824, w: 14, d: 10, h: 6.6 } as const;
export const TAVERN = { x: 188, z: 823, w: 13, d: 10, h: 3.8 } as const;
export const LIGHTHOUSE = { x: 399, z: 910.5, h: 10 } as const;
/** Poller an den Kaikanten: [x, z]. */
export const BOLLARDS: readonly [number, number][] = [
  ...Array.from({ length: 25 }, (_, i): [number, number] => [102 + i * 12.2, NORTH_QUAY.z1 - 0.9]), ...Array.from({ length: 22 }, (_, i): [number, number] => [136 + i * 12.2, ISLAND.z1 - 0.9]), ...Array.from({ length: 22 }, (_, i): [number, number] => [136 + i * 12.2, ISLAND.z0 + 0.9]),
].filter(([x, z]) => (Math.abs(x - BRIDGE.x) > 9 || z > 1000) && ![[330, 916], [150, 976], [372, 976], [386, 1032]].some(([a, b]) => Math.abs(x - a) < 3 && Math.abs(z - b) < 3)) as [number, number][];
/** Lichtmasten: [x, z, Höhe]. */
export const MASTS: readonly [number, number, number][] = [[146, 858, 11], [208, 868, 11], [246, 850, 11], [306, 866, 11], [396, 850, 11], [104, 902, 11], [224, 904, 9], [246, 906, 9], [340, 908, 11], [226, 981, 9], [140, 1030.4, 14], [218, 1030.4, 14], [320, 1030.4, 14], [380, 1030.4, 14]];
/** Brückenwärterhaus auf eigenem Pfeiler neben der Klappbrücke. */
export const KEEPER = { x: 243.6, z: 926, w: 5.4, d: 6, top: 9.4 } as const;
/** Festgemachte Kutter am Nordkai: [x, z, Kurs]. */
export const CUTTERS: readonly [number, number, number][] = [[268, 919.4, Math.PI / 2], [290, 919.6, Math.PI / 2], [312, 919.4, -Math.PI / 2]];
/** Pflasterspiegel der Hafenstraße: halbe Breite, Beginn an der Landstraße. */
export const PORT_ROAD = { half: 4.5, z0: 803.4 } as const;
