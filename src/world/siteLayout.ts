import { AIRPORT, BASE } from './terrain';

/**
 * Lage der Ausstattung von Flughafen und Militärbasis (rein, klein): Modelle baut siteDecor.ts (nachgeladen),
 * die Kollision airport.ts und military.ts aus denselben Listen.
 */
export const SITE_REACH = 750;

/** Geparkte Flugzeuge (Nase nach -x wie früher die Kasten-Modelle). */
export const PARKED_PLANES = [
  { x: 2070, z: -515, s: 1.5, color: 0x1f5fbf, jet: true },
  { x: 2130, z: -500, s: 1.5, color: 0xc9302c, jet: true },
  { x: 2195, z: -520, s: 1.3, color: 0x2f9e5a, jet: true },
  { x: 1992, z: -565, s: 0.75, color: 0xe0a21f, jet: false },
  { x: 2040, z: -560, s: 0.75, color: 0x1f5fbf, jet: false },
  { x: 2218, z: -556, s: 0.75, color: 0xc9302c, jet: false },
] as const;
export const PARKED_HEADING = -Math.PI / 2;
/** Vorfeldfahrzeuge (Mittelpunkt, Ausrichtung entlang x) für Kollision und Modell. */
export const APRON_VEHICLES = [{ x: 2100, z: -545, r: 3.2 }, { x: 2163, z: -540, r: 5.5 }];
/** Feldzelte und Sandsackstellungen in der Basis (Kollision). */
export const BASE_TENTS = [{ x: BASE.x0 + 46, z: 134 }, { x: BASE.x0 + 60, z: 134 }];
export const BASE_SANDBAGS = [{ x: BASE.x0 + 6, z: 101, open: 1 }, { x: BASE.x0 + 6, z: 129, open: 1 }, { x: BASE.x0 + 20, z: BASE.z1 - 6, open: -1 }, { x: BASE.x0 + 46, z: BASE.z1 - 6, open: -1 }] as const;
export const BASE_BARRELS = { x: BASE.x1 - 22, z: BASE.z1 - 8 };
/** Kerosintanks am Nordwestrand (Kollision; Modell siteDecor.ts). */
export const AIRPORT_TANKS = [{ x: 1960, z: -655, r: 3.3 }, { x: 1969, z: -655, r: 3.3 }, { x: 1978, z: -655, r: 3.3 }];
/** Parkplatz nördlich des Terminals (Zufahrt vom Nordtor x = 2130) und Feuerwache des Flughafens (Mitte, Maße). */
export const CAR_PARK = { x0: 2070, x1: 2190, z0: -660, z1: -626 };
export const AIRPORT_FIRE = { x: 2210, z: -613, w: 26, d: 14, h: 7 };
/** Flutlichtmasten am Vorfeld (Kollision und Modell). */
export const FLOODLIGHTS = [{ x: 2035, z: -478 }, { x: 2100, z: -478 }, { x: 2162, z: -478 }, { x: 2232, z: -478 }, { x: 2230, z: -552 }];
/** Radar am Flughafen. */
export const AIRPORT_RADAR = { x: 2250, z: -640 };

/** Mittelpunkte der beiden Anlagen (zum Nachladen). */
export const SITE_CENTERS = [{ x: (AIRPORT.x0 + AIRPORT.x1) / 2, z: (AIRPORT.z0 + AIRPORT.z1) / 2 }, { x: (BASE.x0 + BASE.x1) / 2, z: (BASE.z0 + BASE.z1) / 2 }];
