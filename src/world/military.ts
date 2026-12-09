import { CHUNK_SIZE } from './dims';
import { BASE, baseY } from './terrain';
import type { ChunkData } from './city';
import { BASE_BARRELS, BASE_SANDBAGS, BASE_TENTS } from './siteLayout';

/** Parkplätze der Fahrzeuge in der Basis (Heading nach Osten, Nase zur Halle): Panzer vorn, gepanzerte SUVs dahinter. */
export const BASE_SPOTS: { x: number; z: number; heading: number; kind: 'tank' | 'armored' }[] = [
  { x: BASE.x0 + 22, z: 99, heading: Math.PI / 2, kind: 'tank' },
  { x: BASE.x0 + 40, z: 99, heading: Math.PI / 2, kind: 'tank' },
  { x: BASE.x0 + 22, z: 107, heading: Math.PI / 2, kind: 'armored' },
  { x: BASE.x0 + 40, z: 107, heading: Math.PI / 2, kind: 'armored' },
];
/** Stellplatz für den gekauften Kampfpanzer (vor dem Kommando, Nase nach Westen zum Tor). */
export const BASE_TANK_SPOT = { x: BASE.x0 + 78, z: 104, heading: -Math.PI / 2 };
/** Alle Käuferstellplätze (Panzer, Jeep, Radpanzer): der erste freie wird genommen. */
export const BASE_BUY_SPOTS = [BASE_TANK_SPOT, { ...BASE_TANK_SPOT, z: 94.5 }, { ...BASE_TANK_SPOT, z: 113.5 }] as const;
/** Ausfahrtspunkte vor den beiden Toren (Westtor zur Landstraße, Südtor Richtung Autobahn). */
export const BASE_GATES = [{ x: BASE.x0 - 14, z: 115 }, { x: BASE.x0 + 33, z: BASE.z1 + 14 }];
/** Streifenwege der Wachsoldaten (offene Flächen zwischen den Gebäuden). */
export const BASE_PATROL = [{ x: BASE.x0 + 12, z: 118 }, { x: BASE.x0 + 48, z: 118 }, { x: BASE.x0 + 73, z: 126 }, { x: BASE.x0 + 66, z: 100 }, { x: BASE.x0 + 33, z: 128 }, { x: BASE.x0 + 12, z: 90 }, { x: BASE.x0 + 83, z: 136 }, { x: BASE.x0 + 53, z: 92 }];
/** Landeplatz (Mitte). */
export const BASE_PAD = { x: BASE.x1 - 22, z: BASE.z0 + 24 };
export const BASE_CENTER = { x: (BASE.x0 + BASE.x1) / 2, z: (BASE.z0 + BASE.z1) / 2 };

/**
 * Militärbasis in der Wüste östlich der Stadt, nördlich der Autobahn: Mauer mit zwei Toren, zwei Hallen, Kaserne, Stab mit Flagge,
 * Landeplatz, Tanklager, Radar und Wachtürme. Die Fläche ist im Gelände eingeebnet (terrain.ts, BASE).
 */
export function addMilitaryBase(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const bx = BASE_CENTER.x, bz = BASE_CENTER.z;
  if (bx < x0 || bx >= x0 + CHUNK_SIZE || bz < z0 || bz >= z0 + CHUNK_SIZE) return;
  const y = baseY();
  const P = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y: yy, z, w, h, d, color });
  const T = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number) => data.trims.push({ x, z, w, d, y: yy, h, color });
  const B = (x: number, z: number, w: number, d: number, h: number, color: number) => data.buildings.push({ x, z, w, d, h, color, y });
  const olive = 0x6b7561, sand = 0x9a9272, grey = 0x7d7f78;

  data.stations = data.stations ?? [];
  data.stations.push({ x: bx, z: bz, big: true, kind: 'military' });
  P(bx, y, bz, BASE.x1 - BASE.x0, 0.06, BASE.z1 - BASE.z0, 0x8d8a78); // Betonfläche

  // Mauer (mit Kollision), Tore im Westen (Landstraße) und Süden (Richtung Autobahn)
  const gateW = { z: 115, half: 8 }, gateS = { x: BASE.x0 + 33, half: 8 };
  const wall = (ax: number, az: number, along: 'x' | 'z', len: number) => {
    for (let t = 0; t < len; t += 4) {
      const x = along === 'x' ? ax + t + 2 : ax, z = along === 'z' ? az + t + 2 : az;
      if (along === 'z' && ax === BASE.x0 && Math.abs(z - gateW.z) < gateW.half) continue;
      if (along === 'x' && az === BASE.z1 && Math.abs(x - gateS.x) < gateS.half) continue;
      P(x, y, z, along === 'x' ? 4.05 : 0.5, 3.2, along === 'z' ? 4.05 : 0.5, grey);
      P(x, y + 3.2, z, along === 'x' ? 4.05 : 0.7, 0.35, along === 'z' ? 4.05 : 0.7, 0x55584f); // Stacheldrahtkrone
      data.colliders.push({ x, z, r: 1.4, h: 3.5, y });
    }
  };
  wall(BASE.x0, BASE.z0, 'x', BASE.x1 - BASE.x0);
  wall(BASE.x0, BASE.z1, 'x', BASE.x1 - BASE.x0);
  wall(BASE.x0, BASE.z0, 'z', BASE.z1 - BASE.z0);
  wall(BASE.x1, BASE.z0, 'z', BASE.z1 - BASE.z0);

  // Torhäuschen, Schranken, Schild
  for (const sd of [-1, 1]) {
    B(BASE.x0 - 1, gateW.z + sd * (gateW.half + 2), 3.5, 3.5, 3.2, sand);
    B(gateS.x + sd * (gateS.half + 2), BASE.z1 + 1, 3.5, 3.5, 3.2, sand);
  }
  P(BASE.x0, y + 1.0, gateW.z, 0.15, 0.15, gateW.half * 2 - 1, 0xc9302c);
  P(gateS.x, y + 1.0, BASE.z1, gateS.half * 2 - 1, 0.15, 0.15, 0xc9302c);
  data.labels.push({ x: BASE.x0 - 2.7, y: y + 4.6, z: gateW.z, ry: -Math.PI / 2, w: 11, h: 1.3, text: 'MILITÄRBASIS · ZUTRITT VERBOTEN', style: 'poster' });
  data.labels.push({ x: gateS.x, y: y + 4.6, z: BASE.z1 + 0.4, ry: 0, w: 11, h: 1.3, text: 'MILITÄRBASIS · ZUTRITT VERBOTEN', style: 'poster' });

  // Hallen (Hangars) im Norden
  for (const hx of [BASE.x0 + 28, BASE.x0 + 74]) {
    B(hx, BASE.z0 + 16, 34, 20, 9, olive);
    data.gables.push({ x: hx, z: BASE.z0 + 16, w: 35, d: 21, y: y + 9, h: 3.6, rot: 1, color: 0x4a5238 });
    T(hx, y, BASE.z0 + 16, 34.4, 1.0, 20.4, 0x4a5238);
    P(hx, y, BASE.z0 + 26.1, 18, 7, 0.2, 0x3a3f33); // Hallentor
  }
  // Kaserne im Süden
  for (const kx of [BASE.x0 + 22, BASE.x0 + 56, BASE.x0 + 90]) {
    B(kx, BASE.z1 - 22, 28, 9, 4.6, sand);
    data.gables.push({ x: kx, z: BASE.z1 - 22, w: 29, d: 10, y: y + 4.6, h: 2, rot: 1, color: 0x5a5f48 });
    T(kx, y, BASE.z1 - 22, 28.3, 0.7, 9.3, 0x6e6a52);
    // Eingang, Nummer und Sandsäcke an der Nordseite (zum Hof); nur die mittlere Kaserne ist betretbar
    const dz = BASE.z1 - 22 - 4.65;
    T(kx, y, dz - 0.1, 2.6, 3.0, 0.3, 0x3a3d36); T(kx, y + 3.0, dz - 0.2, 3.6, 0.35, 0.5, 0x6b8e3a);
    data.labels.push({ x: kx, y: y + 3.9, z: dz - 0.12, ry: Math.PI, w: 4.8, h: 0.8, text: ['WAFFENKAMMER', 'KASERNE', 'LAZARETT'][[22, 56, 90].indexOf(kx - BASE.x0)], style: 'poster' });
    for (let k = 0; k < 4; k++) P(kx + (k < 2 ? -6.5 + k * 1.5 : 5 + (k - 2) * 1.5), y, dz - 1.6, 1.3, 0.6 + (k % 2) * 0.25, 0.7, 0x8a8467); // Sandsäcke
    const kindOf = { 22: 'armory', 56: 'barracks', 90: 'infirmary' } as const;
    data.shops.push({ x: kx, z: dz - 1.1, nx: 0, nz: -1, kind: kindOf[(kx - BASE.x0) as 22 | 56 | 90] });
  }
  // Stab mit Flaggenmast
  const hqx = BASE.x1 - 18, hqz = 112;
  B(hqx, hqz, 15, 12, 6.5, sand);
  T(hqx, y + 6.5 - 0.4, hqz, 15.4, 0.5, 12.4, 0x55584f);
  P(hqx + 11, y, hqz + 8, 0.2, 11, 0.2, 0xcfd2d6); P(hqx + 11.9, y + 9.6, hqz + 8, 1.6, 1.0, 0.05, 0x3a5a2a); // Mast, Flagge
  data.labels.push({ x: hqx - 7.56, y: y + 4.6, z: hqz, ry: -Math.PI / 2, w: 5.5, h: 0.9, text: 'KOMMANDO', style: 'poster' });
  T(hqx - 7.6, y, hqz, 0.3, 3.2, 3, 0x3a3d36); T(hqx - 7.7, y + 3.2, hqz, 0.5, 0.35, 4.2, 0x6b8e3a); // Eingang
  data.shops.push({ x: hqx - 8.8, z: hqz, nx: -1, nz: 0, kind: 'military' });
  // Landeplatz
  P(BASE.x1 - 22, y + 0.06, BASE.z0 + 24, 20, 0.08, 20, 0x5c5f58); P(BASE.x1 - 22, y + 0.14, BASE.z0 + 24, 12, 0.02, 12, 0xe6e0c8);
  data.labels.push({ x: BASE.x1 - 22, y: y + 0.2, z: BASE.z0 + 24, ry: 0, w: 5, h: 5, text: 'H', style: 'parking' });
  // Tanklager und Radar
  for (let k = 0; k < 3; k++) { P(BASE.x1 - 12 + (k % 2) * 0, y, BASE.z1 - 14 - k * 4.4, 4, 3, 4, 0xb9b6a2); data.colliders.push({ x: BASE.x1 - 12, z: BASE.z1 - 14 - k * 4.4, r: 2.2, h: 3, y }); }
  data.colliders.push({ x: BASE.x1 - 40, z: BASE.z1 - 48, r: 0.6, h: 12, y }); // Radarmast (Modell mit drehender Antenne in siteDecor.ts)
  data.glows.push({ x: BASE.x1 - 40, y: y + 14.4, z: BASE.z1 - 48, w: 0.4, h: 0.3, d: 0.4, color: 0xff3b2a });
  for (const t of BASE_TENTS) data.colliders.push({ x: t.x, z: t.z - 1.8, r: 2.4, h: 3, y }, { x: t.x, z: t.z + 1.8, r: 2.4, h: 3, y });
  for (const s of BASE_SANDBAGS) data.colliders.push({ x: s.x, z: s.z, r: 2.6, h: 1, y });
  data.colliders.push({ x: BASE_BARRELS.x + 0.7, z: BASE_BARRELS.z + 0.7, r: 1.4, h: 1, y });
  // Wachtürme an den Ecken
  for (const [tx, tz] of [[BASE.x0, BASE.z0], [BASE.x1, BASE.z0], [BASE.x0, BASE.z1], [BASE.x1, BASE.z1]]) {
    B(tx, tz, 3.2, 3.2, 9, grey);
    T(tx, y + 9, tz, 5, 1.6, 5, 0x55584f); T(tx, y + 10.6, tz, 5.4, 0.4, 5.4, 0x3a3d36);
    data.glows.push({ x: tx, y: y + 9.6, z: tz, w: 1.4, h: 0.5, d: 1.4, color: 0xfff2a0 });
  }
  // Fahrzeug-Stellflächen markieren und Nachschub-Kisten
  for (const s of BASE_SPOTS) P(s.x, y + 0.08, s.z, 7.5, 0.02, 4.2, 0x6a6d63);
  for (const s of BASE_BUY_SPOTS) { P(s.x, y + 0.08, s.z, 9, 0.02, 5, 0xc9a227); P(s.x, y + 0.09, s.z, 8.4, 0.02, 4.4, 0x6a6d63); } // gelb umrandete Stellplätze
  data.labels.push({ x: BASE_TANK_SPOT.x, y: y + 0.15, z: BASE_TANK_SPOT.z, ry: Math.PI / 2, w: 3.2, h: 1.6, text: 'PRIVAT', style: 'parking' });
  for (let k = 0; k < 8; k++) P(BASE.x0 + 14 + k * 2.2, y, BASE.z0 + 40, 1.8, 1.2, 1.2, k % 2 ? 0x4a5238 : 0x5a6444);
}
