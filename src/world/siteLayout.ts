import { AIRPORT, BASE, FIELD } from './terrain';

/** Stadtflughafen: Tor an der Ostseite, Landeplätze, abgestellte Maschinen, Fahrzeuge, Tanks, Flutlicht, Radar, Autos. */
export const FIELD_GATE = { z: 20, half: 8 };
export const FIELD_HELIPADS = [{ x: -1335, z: -60 }, { x: -1335, z: -32 }];
export const FIELD_PARKED = [
  { x: -1240, z: -43, s: 1.05, color: 0xc9302c, jet: true },
  { x: -1196, z: -43, s: 1.05, color: 0x2f9e5a, jet: true },
  { x: -1283, z: -47, s: 0.7, color: 0xe0a21f, jet: false },
  { x: -1362, z: -256, s: 0.7, color: 0x1f5fbf, jet: false },
  { x: -1325, z: -256, s: 0.7, color: 0xc9302c, jet: false },
] as const;
/** Tankwagen und Gepäckzug (Mitte, halbe Länge). */
export const FIELD_VEHICLES = [{ x: -1167, z: -45, r: 3.5 }, { x: -1222, z: -25, r: 6 }];
export const FIELD_TANKS = [{ x: -1128, z: -278, r: 3.3 }, { x: -1118, z: -278, r: 3.3 }, { x: -1108, z: -278, r: 3.3 }];
export const FIELD_FLOODS = [{ x: -1308, z: -108 }, { x: -1128, z: -108 }, { x: -1306, z: -24 }, { x: -1172, z: -24 }, { x: -1250, z: -272 }];
export const FIELD_RADAR = { x: -1190, z: -276 };
/** Autos auf dem Parkplatz (zwei Reihen, einzelne Lücken). */
export const FIELD_CARS = [4, 30].flatMap((z, row) => [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((k) => (k + row * 2) % 4 !== 3).map((k) => ({ x: -1340.5 + k * 5, z })));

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
/** Ost- und Südkante des alten Kasernenteils der Basis; östlich und südlich davon liegt der Flugplatz (military.ts). */
export const BASE_CORE = { x1: 3172, z1: 170 };
/** Flutlichtmasten am Militärvorfeld. */
export const BASE_FLOODS = [{ x: 3180, z: 94 }, { x: 3286, z: 94 }, { x: 3286, z: 150 }, { x: 3180, z: 150 }];
/** Feldzelte und Sandsackstellungen in der Basis (Kollision). */
export const BASE_TENTS = [{ x: BASE.x0 + 46, z: 134 }, { x: BASE.x0 + 60, z: 134 }];
export const BASE_SANDBAGS = [{ x: BASE.x0 + 6, z: 101, open: 1 }, { x: BASE.x0 + 6, z: 129, open: 1 }, { x: BASE.x0 + 20, z: BASE_CORE.z1 - 6, open: -1 }, { x: BASE.x0 + 46, z: BASE_CORE.z1 - 6, open: -1 }] as const;
export const BASE_BARRELS = { x: BASE_CORE.x1 - 22, z: BASE_CORE.z1 - 8 };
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
export const SITE_CENTERS = [AIRPORT, BASE, FIELD].map((a) => ({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 }));

/** Tanklager der Basis (Kollision in military.ts, Zylinder samt Auffangwanne in siteDecor.ts). */
export const BASE_TANKS = [0, 1, 2].map((k) => ({ x: BASE_CORE.x1 - 12, z: BASE_CORE.z1 - 14 - k * 4.4, r: 1.9 }));
/** Kontrollturm am Vorfeld (westlich der Hubschrauberplätze). */
export const BASE_TOWER = { x: 3177, z: 122, w: 6, h: 12 };
/** Fahnenmasten auf dem Appellplatz (Südkante). */
export const BASE_FLAGPOLES = [3066, 3073, 3080].map((x) => ({ x, z: 129.4 }));
/** Appellplatz zwischen Kaserne und Wohnhof (Mitte und Maße). */
export const BASE_PARADE = { x: 3073, z: 124.5, w: 26, d: 9 };
/** Frachtcontainer an der Westmauer: zwei Reihen, in z gelegt (Mitte, Länge 6,1 entlang z); oben aufgesetzte tragen `up`. */
export const BASE_CONTAINERS: { x: number; z: number; up: boolean; color: number }[] = [0, 1, 2, 3, 4].flatMap((k) => [
  { x: BASE.x0 + 5.6, z: BASE.z0 + 6.4 + k * 6.3, up: false, color: [0x4a5a32, 0x6a4a2e, 0x2f4f7a, 0x5a6444, 0x8a7a50][k] },
  { x: BASE.x0 + 8.4, z: BASE.z0 + 6.4 + k * 6.3, up: false, color: [0x2f4f7a, 0x4a5a32, 0x7a3a2a, 0x6a4a2e, 0x4a5a32][k] },
]).concat([{ x: BASE.x0 + 5.6, z: BASE.z0 + 12.7, up: true, color: 0x7a3a2a }, { x: BASE.x0 + 8.4, z: BASE.z0 + 25.3, up: true, color: 0x8a7a50 }, { x: BASE.x0 + 5.6, z: BASE.z0 + 25.3, up: true, color: 0x2f4f7a }]);
/** Mastleuchten an der Innenseite der Mauer (Fuß, Ausleger nach innen). */
export const BASE_LAMPS: { x: number; z: number; dx: number; dz: number }[] = (() => {
  const out: { x: number; z: number; dx: number; dz: number }[] = [];
  for (let z = BASE.z0 + 14; z < BASE.z1 - 8; z += 28) if (Math.abs(z - 115) > 12) out.push({ x: BASE.x0 + 2.2, z, dx: 1, dz: 0 }, { x: BASE.x1 - 2.2, z, dx: -1, dz: 0 });
  for (let x = BASE.x0 + 16; x < BASE.x1 - 8; x += 30) {
    out.push({ x, z: BASE.z0 + 2.2, dx: 0, dz: 1 });
    if (Math.abs(x - (BASE.x0 + 33)) > 12) out.push({ x, z: BASE.z1 - 2.2, dx: 0, dz: -1 });
  }
  return out;
})();
/** Hubschrauberplätze mit Randbefeuerung (Mitte, Radius der Lichter). */
export const BASE_PADS_LIGHTS = [{ x: BASE_CORE.x1 - 22, z: BASE.z0 + 24, r: 9.4 }, { x: 3196, z: 108, r: 8 }, { x: 3196, z: 134, r: 8 }];
