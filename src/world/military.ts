import { BASE } from './terrain';
import { BASE_CORE } from './siteLayout';

/** Parkplätze der Fahrzeuge in der Basis: Panzer und gepanzerte SUVs im Westteil (Nase nach Osten), Fuhrpark am Vorfeld (Nase nach Norden). */
export const BASE_SPOTS: { x: number; z: number; heading: number; kind: 'tank' | 'armored' | 'jeep' | 'apc' | 'truck' }[] = [
  { x: BASE.x0 + 22, z: 99, heading: Math.PI / 2, kind: 'tank' },
  { x: BASE.x0 + 40, z: 99, heading: Math.PI / 2, kind: 'tank' },
  { x: BASE.x0 + 22, z: 107, heading: Math.PI / 2, kind: 'armored' },
  { x: BASE.x0 + 40, z: 107, heading: Math.PI / 2, kind: 'armored' },
  ...(['jeep', 'jeep', 'jeep', 'apc', 'apc', 'truck', 'truck', 'truck', 'tank', 'tank'] as const).map((kind, k) => ({ x: 3197 + k * 7, z: 161, heading: Math.PI, kind })),
];
/** Startbahn am Südrand (Ost-West) und Hubschrauberplätze am Vorfeld. */
export const BASE_RUNWAY = { z: 181, x0: 3062, x1: 3282, w: 14 };
export const BASE_PADS = [{ x: 3196, z: 108 }, { x: 3196, z: 134 }];
/** Gepanzerte Militärmaschinen zum Selbstfliegen (Höhe `baseY()`, drei Treffer Panzerung). */
export const BASE_FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; jet?: boolean; scale?: number; speed?: number; attack?: boolean }[] = [
  { kind: 'plane', name: 'Kampfjet', x: 3072, z: BASE_RUNWAY.z, heading: Math.PI / 2, color: 0x6a737c, jet: true, scale: 0.75, speed: 1.35 },
  { kind: 'plane', name: 'Abfangjäger', x: 3234, z: 108, heading: -Math.PI / 2, color: 0x4d5a66, jet: true, scale: 0.7, speed: 1.4 },
  { kind: 'plane', name: 'Erdkampfflugzeug', x: 3268, z: 108, heading: -Math.PI / 2, color: 0x56653d, scale: 0.7, speed: 1.1 },
  { kind: 'plane', name: 'Militärtransporter', x: 3252, z: 136, heading: -Math.PI / 2, color: 0x6b7561, scale: 0.9 },
  { kind: 'heli', name: 'Kampfhubschrauber', x: BASE_PADS[0].x, z: BASE_PADS[0].z, heading: 0, color: 0x3f4a32, speed: 1.3, attack: true },
  { kind: 'heli', name: 'Transporthubschrauber', x: BASE_PADS[1].x, z: BASE_PADS[1].z, heading: 0, color: 0x56653d },
];
/** Stellplatz für den gekauften Kampfpanzer (vor dem Kommando, Nase nach Westen zum Tor). */
export const BASE_TANK_SPOT = { x: BASE.x0 + 78, z: 104, heading: -Math.PI / 2 };
/** Alle Käuferstellplätze (Panzer, Jeep, Radpanzer): der erste freie wird genommen. */
export const BASE_BUY_SPOTS = [BASE_TANK_SPOT, { ...BASE_TANK_SPOT, z: 94.5 }, { ...BASE_TANK_SPOT, z: 113.5 }] as const;
/** Ausfahrtspunkte vor den beiden Toren (Westtor zur Landstraße, Südtor Richtung Autobahn). */
export const BASE_GATES = [{ x: BASE.x0 - 14, z: 115 }, { x: BASE.x0 + 33, z: BASE.z1 + 14 }];
/** Streifenwege der Wachsoldaten (offene Flächen zwischen den Gebäuden). */
export const BASE_PATROL = [{ x: BASE.x0 + 12, z: 118 }, { x: BASE.x0 + 48, z: 118 }, { x: BASE.x0 + 73, z: 126 }, { x: BASE.x0 + 66, z: 100 }, { x: BASE.x0 + 33, z: 128 }, { x: BASE.x0 + 12, z: 90 }, { x: BASE.x0 + 83, z: 136 }, { x: BASE.x0 + 53, z: 92 }, { x: 3184, z: 98 }, { x: 3262, z: 122 }, { x: 3226, z: 150 }];
/** Landeplatz (Mitte). */
export const BASE_PAD = { x: BASE_CORE.x1 - 22, z: BASE.z0 + 24 };
export const BASE_CENTER = { x: (BASE.x0 + BASE.x1) / 2, z: (BASE.z0 + BASE.z1) / 2 };
