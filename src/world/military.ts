import { CHUNK_SIZE } from './dims';
import { BASE, baseY } from './terrain';
import type { ChunkData } from './city';
import { BASE_BARRELS, BASE_CONTAINERS, BASE_CORE, BASE_FLOODS, BASE_LAMPS, BASE_PADS_LIGHTS, BASE_PARADE, BASE_SANDBAGS, BASE_TANKS, BASE_TENTS, BASE_TOWER } from './siteLayout';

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

/**
 * Militärbasis in der Wüste östlich der Stadt, nördlich der Autobahn: Mauer mit zwei Toren, zwei Hallen, Kaserne, Stab mit Flagge,
 * Landeplatz, Tanklager, Radar und Wachtürme. Die Fläche ist im Gelände eingeebnet (terrain.ts, BASE).
 */
export function addMilitaryBase(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  if (x0 > BASE.x1 + 8 || x0 + CHUNK_SIZE < BASE.x0 - 8 || z0 > BASE.z1 + 8 || z0 + CHUNK_SIZE < BASE.z0 - 8) return;
  const all = { props: [], trims: [], buildings: [], gables: [], labels: [], shops: [], colliders: [], glows: [], stations: [] } as unknown as ChunkData;
  buildBase(all);
  // jedes Teil gehört dem Chunk, in dem es liegt (Kollision und Sichtbarkeit gelten je Chunk)
  const mine = (o: { x: number; z: number }) => Math.floor(o.x / CHUNK_SIZE) === cx && Math.floor(o.z / CHUNK_SIZE) === cz;
  for (const key of ['props', 'trims', 'buildings', 'gables', 'labels', 'shops', 'colliders', 'glows', 'stations'] as const) {
    const items = (all[key] as { x: number; z: number }[]).filter(mine);
    if (items.length) ((data[key] ??= [] as never) as { x: number; z: number }[]).push(...items);
  }
}

function buildBase(data: ChunkData) {
  const bx = BASE_CENTER.x, bz = BASE_CENTER.z;
  const y = baseY();
  const P = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y: yy, z, w, h, d, color });
  const T = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number) => data.trims.push({ x, z, w, d, y: yy, h, color });
  const B = (x: number, z: number, w: number, d: number, h: number, color: number) => data.buildings.push({ x, z, w, d, h, color, y });
  const olive = 0x6b7561, sand = 0x9a9272, grey = 0x7d7f78;

  data.stations!.push({ x: bx, z: bz, big: true, kind: 'military' });
  for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) { const w = (BASE.x1 - BASE.x0) / 6, d = (BASE.z1 - BASE.z0) / 4; P(BASE.x0 + (i + 0.5) * w, y, BASE.z0 + (k + 0.5) * d, w + 0.1, 0.06, d + 0.1, 0x8d8a78); } // Betonfläche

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
  for (let k = 0; k < 6; k++) { // Schranken rot-weiss gestreift, Drehpunkt mit Gegengewicht, Poller
    const c = k % 2 ? 0xf0f0ec : 0xc9302c, off = -7.5 + (k + 0.5) * 2.5;
    P(BASE.x0, y + 1.0, gateW.z + off, 0.15, 0.15, 2.5, c);
    P(gateS.x + off, y + 1.0, BASE.z1, 2.5, 0.15, 0.15, c);
  }
  P(BASE.x0, y, gateW.z - 8.4, 0.45, 1.3, 0.45, 0x3a3d36); P(gateS.x - 8.4, y, BASE.z1, 0.45, 1.3, 0.45, 0x3a3d36);
  for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
    P(BASE.x0 + 2 + k * 1.2, y, gateW.z + sd * 5.5, 0.3, 0.9, 0.3, k ? 0x222222 : 0xe0b400);
    P(gateS.x + sd * 5.5, y, BASE.z1 - 2 - k * 1.2, 0.3, 0.9, 0.3, k ? 0x222222 : 0xe0b400);
  }
  for (const sd of [-1, 1]) { data.glows.push({ x: BASE.x0 - 1, y: y + 3.4, z: gateW.z + sd * (gateW.half + 2), w: 0.5, h: 0.3, d: 0.5, color: 0xfff2a0 }); data.glows.push({ x: gateS.x + sd * (gateS.half + 2), y: y + 3.4, z: BASE.z1 + 1, w: 0.5, h: 0.3, d: 0.5, color: 0xfff2a0 }); }
  data.labels.push({ x: BASE.x0 - 2.6, y: y + 2.2, z: gateW.z - 11, ry: -Math.PI / 2, w: 2.6, h: 1.2, text: 'HALT', style: 'poster' });
  data.labels.push({ x: gateS.x - 11, y: y + 2.2, z: BASE.z1 + 2.6, ry: 0, w: 2.6, h: 1.2, text: 'HALT', style: 'poster' });
  P(BASE.x0 - 2.6, y, gateW.z - 11, 0.12, 2.2, 0.12, 0x55584f); P(gateS.x - 11, y, BASE.z1 + 2.6, 0.12, 2.2, 0.12, 0x55584f);
  // Fahrwege im Inneren mit Mittellinie: West (A), Süd (C), Querweg südlich der Kasernen (D), Gasse zwischen den Kasernen (E)
  const road = (x: number, z: number, w: number, d: number) => { P(x, y + 0.062, z, w, 0.02, d, 0x3a3c40); const al = w > d; const n = Math.floor((al ? w : d) / 6); for (let k = 0; k < n; k++) P(al ? x - w / 2 + 3 + k * 6 : x, y + 0.083, al ? z : z - d / 2 + 3 + k * 6, al ? 2.6 : 0.2, 0.01, al ? 0.2 : 2.6, 0xe8e4d0); };
  road(BASE.x0 + 36, gateW.z, 72, 5.5); road(gateS.x, 173.5, 5.5, 33); road(BASE.x0 + 38, 157, 66, 5.5); road(BASE.x0 + 39, 138, 5.5, 41);
  // Appellplatz mit weisser Einfassung
  const pr = BASE_PARADE;
  P(pr.x, y + 0.062, pr.z, pr.w, 0.02, pr.d, 0xa4a290);
  for (const sd of [-1, 1]) { P(pr.x, y + 0.083, pr.z + sd * (pr.d / 2 - 0.2), pr.w - 0.4, 0.01, 0.2, 0xf0f0ec); P(pr.x + sd * (pr.w / 2 - 0.2), y + 0.083, pr.z, 0.2, 0.01, pr.d - 0.4, 0xf0f0ec); }
  for (let k = 0; k < 8; k++) P(pr.x - 10.5 + k * 3, y + 0.083, pr.z, 0.2, 0.01, 6, 0xf0f0ec);
  // Mastleuchten an der Mauer
  for (const l of BASE_LAMPS) data.glows.push({ x: l.x + l.dx * 1.5, y: y + 6.3, z: l.z + l.dz * 1.5, w: 0.6, h: 0.2, d: 0.6, color: 0xfff2c0 });
  // Wegweiser an der Kreuzung (lesbar vom Westtor aus)
  P(BASE.x0 + 44, y, 120, 0.12, 3.2, 0.12, 0x55584f);
  ['KOMMANDO', 'HALLEN', 'KASERNE'].forEach((t, k) => data.labels.push({ x: BASE.x0 + 43.9, y: y + 2.8 - k * 0.8, z: 120, ry: -Math.PI / 2, w: 3.4, h: 0.7, text: t, style: 'poster' }));
  data.labels.push({ x: BASE.x0 - 2.7, y: y + 4.6, z: gateW.z, ry: -Math.PI / 2, w: 11, h: 1.3, text: 'MILITÄRBASIS · ZUTRITT VERBOTEN', style: 'poster' });
  data.labels.push({ x: gateS.x, y: y + 4.6, z: BASE.z1 + 0.4, ry: 0, w: 11, h: 1.3, text: 'MILITÄRBASIS · ZUTRITT VERBOTEN', style: 'poster' });

  // Hallen (Hangars) im Norden
  for (const hx of [BASE.x0 + 28, BASE.x0 + 74]) {
    B(hx, BASE.z0 + 16, 34, 20, 9, olive);
    data.gables.push({ x: hx, z: BASE.z0 + 16, w: 35, d: 21, y: y + 9, h: 3.6, rot: 1, color: 0x4a5238 });
    T(hx, y, BASE.z0 + 16, 34.4, 1.0, 20.4, 0x4a5238);
    P(hx, y, BASE.z0 + 26.1, 18, 7, 0.2, 0x3a3f33); // Hallentor
    for (let k = 0; k < 7; k++) P(hx + (k - 3) * 3, y, BASE.z0 + 26.22, 0.18, 7, 0.1, 0x30352b);
    P(hx, y + 7, BASE.z0 + 26.22, 18.6, 0.4, 0.2, 0x55584f);
    for (let k = 0; k < 18; k++) P(hx - 8.5 + k, y, BASE.z0 + 26.26, 1, 0.5, 0.06, k % 2 ? 0xe0b400 : 0x222222);
    P(hx + 13.6, y, BASE.z0 + 26.12, 1.4, 2.3, 0.12, 0x2f342a); data.glows.push({ x: hx + 13.6, y: y + 2.7, z: BASE.z0 + 26.3, w: 0.4, h: 0.2, d: 0.2, color: 0xfff2a0 }, { x: hx - 13.6, y: y + 2.7, z: BASE.z0 + 26.3, w: 0.4, h: 0.2, d: 0.2, color: 0xfff2a0 });
    data.labels.push({ x: hx, y: y + 8.2, z: BASE.z0 + 26.25, ry: 0, w: 5, h: 0.9, text: hx < BASE.x0 + 50 ? 'HALLE 1' : 'HALLE 2', style: 'poster' });
  }
  // Kaserne im Süden
  for (const kx of [BASE.x0 + 22, BASE.x0 + 56, BASE.x0 + 90]) {
    B(kx, BASE_CORE.z1 - 22, 28, 9, 4.6, sand);
    data.gables.push({ x: kx, z: BASE_CORE.z1 - 22, w: 29, d: 10, y: y + 4.6, h: 2, rot: 1, color: 0x5a5f48 });
    T(kx, y, BASE_CORE.z1 - 22, 28.3, 0.7, 9.3, 0x6e6a52);
    // Eingang, Nummer und Sandsäcke an der Nordseite (zum Hof); nur die mittlere Kaserne ist betretbar
    const dz = BASE_CORE.z1 - 22 - 4.65;
    T(kx, y, dz - 0.1, 2.6, 3.0, 0.3, 0x3a3d36); T(kx, y + 3.0, dz - 0.2, 3.6, 0.35, 0.5, 0x6b8e3a);
    data.labels.push({ x: kx, y: y + 3.9, z: dz - 0.12, ry: Math.PI, w: 4.8, h: 0.8, text: ['WAFFENKAMMER', 'KASERNE', 'LAZARETT'][[22, 56, 90].indexOf(kx - BASE.x0)], style: 'poster' });
    P(kx, y, dz - 0.9, 3.4, 0.18, 1.2, 0x8a8a80); // Stufe
    for (const sd of [-1, 1]) { P(kx + sd * 1.7, y, dz - 1.4, 0.14, 3.4, 0.14, 0x55584f); data.glows.push({ x: kx + sd * 1.4, y: y + 2.7, z: dz - 0.35, w: 0.3, h: 0.2, d: 0.2, color: 0xfff2a0 }); }
    T(kx, y + 3.4, dz - 0.85, 3.8, 0.15, 1.6, 0x55584f); // Vordach
    P(kx + 8.5, y, dz - 0.9, 2, 0.45, 0.5, 0x7a5a3a); P(kx - 8.5, y, dz - 0.9, 0.8, 1, 0.8, 0x3a4a3a); P(kx - 9.5, y, dz - 0.9, 0.8, 1, 0.8, 0x3a4a3a); // Bank, Tonnen
    for (let k = 0; k < 4; k++) P(kx + (k < 2 ? -6.5 + k * 1.5 : 5 + (k - 2) * 1.5), y, dz - 1.6, 1.3, 0.6 + (k % 2) * 0.25, 0.7, 0x8a8467); // Sandsäcke
    const kindOf = { 22: 'armory', 56: 'barracks', 90: 'infirmary' } as const;
    data.shops.push({ x: kx, z: dz - 1.1, nx: 0, nz: -1, kind: kindOf[(kx - BASE.x0) as 22 | 56 | 90] });
  }
  // Stab mit Flaggenmast
  const hqx = BASE_CORE.x1 - 18, hqz = 112;
  B(hqx, hqz, 15, 12, 6.5, sand);
  T(hqx, y + 6.5 - 0.4, hqz, 15.4, 0.5, 12.4, 0x55584f);
  P(hqx + 11, y, hqz + 8, 0.2, 11, 0.2, 0xcfd2d6); P(hqx + 11.9, y + 9.6, hqz + 8, 1.6, 1.0, 0.05, 0x3a5a2a); // Mast, Flagge
  data.labels.push({ x: hqx - 7.56, y: y + 4.6, z: hqz, ry: -Math.PI / 2, w: 5.5, h: 0.9, text: 'KOMMANDO', style: 'poster' });
  T(hqx - 7.6, y, hqz, 0.3, 3.2, 3, 0x3a3d36); T(hqx - 7.7, y + 3.2, hqz, 0.5, 0.35, 4.2, 0x6b8e3a); // Eingang
  data.shops.push({ x: hqx - 8.8, z: hqz, nx: -1, nz: 0, kind: 'military' });
  P(hqx - 8.3, y, hqz, 1.8, 0.18, 5, 0x8a8a80); T(hqx - 8.2, y + 3.4, hqz, 1.8, 0.15, 5, 0x55584f);
  data.glows.push({ x: hqx + 3, y: y + 15.3, z: hqz + 3, w: 0.4, h: 0.3, d: 0.4, color: 0xff3b2a }, { x: hqx - 8.6, y: y + 2.8, z: hqz - 2.4, w: 0.2, h: 0.3, d: 0.3, color: 0xfff2a0 }, { x: hqx - 8.6, y: y + 2.8, z: hqz + 2.4, w: 0.2, h: 0.3, d: 0.3, color: 0xfff2a0 });
  // Kontrollturm am Vorfeld
  const tw = BASE_TOWER;
  B(tw.x, tw.z, tw.w, tw.w, tw.h, grey);
  T(tw.x, y + tw.h, tw.z, tw.w + 3, 3, tw.w + 3, 0x5a7080); T(tw.x, y + tw.h + 3, tw.z, tw.w + 4, 0.5, tw.w + 4, 0x3a3d36); T(tw.x, y + tw.h - 0.4, tw.z, tw.w + 4, 0.4, tw.w + 4, 0x55584f);
  data.glows.push({ x: tw.x, y: y + tw.h + 3.9, z: tw.z, w: 0.4, h: 0.3, d: 0.4, color: 0xff3b2a });
  data.labels.push({ x: tw.x, y: y + 8.5, z: tw.z + tw.w / 2 + 0.1, ry: 0, w: 4, h: 0.8, text: 'TOWER', style: 'poster' });
  // Landeplatz
  P(BASE_CORE.x1 - 22, y + 0.06, BASE.z0 + 24, 20, 0.08, 20, 0x5c5f58); P(BASE_CORE.x1 - 22, y + 0.14, BASE.z0 + 24, 12, 0.02, 12, 0xe6e0c8);
  data.labels.push({ x: BASE_CORE.x1 - 22, y: y + 0.2, z: BASE.z0 + 24, ry: 0, w: 5, h: 5, text: 'H', style: 'ground' });
  // Tanklager und Radar
  for (const t of BASE_TANKS) data.colliders.push({ x: t.x, z: t.z, r: 2.2, h: 3, y });
  data.colliders.push({ x: BASE_CORE.x1 - 40, z: BASE_CORE.z1 - 48, r: 0.6, h: 12, y }); // Radarmast (Modell mit drehender Antenne in siteDecor.ts)
  data.glows.push({ x: BASE_CORE.x1 - 40, y: y + 14.4, z: BASE_CORE.z1 - 48, w: 0.4, h: 0.3, d: 0.4, color: 0xff3b2a });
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
  data.labels.push({ x: BASE_TANK_SPOT.x, y: y + 0.15, z: BASE_TANK_SPOT.z, ry: -Math.PI / 2, w: 3.2, h: 1.6, text: 'PRIVAT', style: 'ground' });
  for (let k = 0; k < 8; k++) P(BASE.x0 + 14 + k * 2.2, y, BASE.z0 + 40, 1.8, 1.2, 1.2, k % 2 ? 0x4a5238 : 0x5a6444);
  // Militärflugplatz: Startbahn, Rollwege, Vorfeld, zwei Flugzeughallen, Hubschrauberplätze, Befeuerung
  const R = BASE_RUNWAY;
  for (let x = R.x0; x < R.x1; x += 40) { const w = Math.min(40, R.x1 - x); P(x + w / 2, y + 0.06, R.z, w + 0.1, 0.04, R.w, 0x35373b); }
  for (let x = R.x0 + 14; x < R.x1 - 10; x += 14) P(x, y + 0.11, R.z, 6, 0.02, 0.4, 0xf0f0f0);
  for (let x = R.x0; x <= R.x1; x += 20) for (const sd of [-1, 1]) data.glows.push({ x, y: y + 0.15, z: R.z + sd * (R.w / 2 + 0.7), w: 0.5, h: 0.25, d: 0.5, color: 0xfff2c0 });
  for (const tx of [3182, 3280]) P(tx, y + 0.065, 163, 8, 0.04, 23, 0x44474d); // Rollwege
  for (let x = 3198; x < 3285; x += 29) for (let z = 107; z < 150; z += 29) P(x, y + 0.065, z, 29.1, 0.04, 29.1, 0x55585e); // Vorfeld
  for (const hx of [3207, 3259]) {
    B(hx, 76, 40, 24, 10, olive);
    data.gables.push({ x: hx, z: 76, w: 41, d: 25, y: y + 10, h: 3.8, rot: 1, color: 0x4a5238 });
    T(hx, y, 76, 40.4, 1, 24.4, 0x4a5238);
    P(hx, y, 88.1, 28, 8.4, 0.2, 0x3a3f33);
  }
  data.labels.push({ x: 3233, y: y + 4.6, z: 88.3, ry: 0, w: 7, h: 1, text: 'FLIEGERHORST', style: 'poster' });
  for (const hp of BASE_PADS) {
    P(hp.x, y + 0.08, hp.z, 17, 0.04, 17, 0x5c5f58); P(hp.x, y + 0.12, hp.z, 11, 0.02, 11, 0xe6e0c8);
    data.labels.push({ x: hp.x, y: y + 0.18, z: hp.z, ry: 0, w: 4.5, h: 4.5, text: 'H', style: 'ground' });
  }
  for (const f of BASE_FLOODS) { data.colliders.push({ x: f.x, z: f.z, r: 0.5, h: 14, y }); data.glows.push({ x: f.x, y: y + 14.1, z: f.z + 0.25, w: 2.4, h: 0.5, d: 0.3, color: 0xfff2c0 }); }
  for (const s of BASE_SPOTS.slice(4)) P(s.x, y + 0.08, s.z, 4.6, 0.02, 10, 0x6a6d63);
  for (const c of BASE_CONTAINERS) if (!c.up) data.colliders.push({ x: c.x, z: c.z - 1.5, r: 1.5, h: 2.6, y }, { x: c.x, z: c.z + 1.5, r: 1.5, h: 2.6, y });
  for (const hp of [...BASE_PADS_LIGHTS]) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; data.glows.push({ x: hp.x + Math.cos(a) * hp.r, y: y + 0.2, z: hp.z + Math.sin(a) * hp.r, w: 0.3, h: 0.2, d: 0.3, color: k % 2 ? 0xffd060 : 0x60ff90 }); }
  // Pistenmarken: Schwellenbalken, Aufsetzzonen, Rollweg-Mittellinien
  for (const end of [R.x0 + 3, R.x1 - 3]) for (let k = 0; k < 8; k++) P(end, y + 0.115, R.z - 5.25 + k * 1.5, 4, 0.02, 0.7, 0xf0f0f0);
  for (const bx of [R.x0 + 45, R.x1 - 45]) for (const sd of [-1, 1]) P(bx, y + 0.115, R.z + sd * 3.2, 3, 0.02, 0.6, 0xf0f0f0);
  data.labels.push({ x: R.x0 + 20, y: y + 0.13, z: R.z, ry: Math.PI / 2, w: 5, h: 5, text: '09', style: 'ground' }, { x: R.x1 - 20, y: y + 0.13, z: R.z, ry: -Math.PI / 2, w: 5, h: 5, text: '27', style: 'ground' });
  for (const tx of [3182, 3280]) P(tx, y + 0.12, 163, 0.2, 0.02, 21, 0xe0b400);
  for (const hx of [3207, 3259]) { // Tore der Fliegerhallen: Rippen, Warnstreifen, Nummer
    for (let k = 0; k < 9; k++) P(hx + (k - 4) * 3, y, 88.22, 0.18, 8.4, 0.1, 0x30352b);
    P(hx, y + 8.4, 88.22, 28.6, 0.4, 0.2, 0x55584f);
    for (let k = 0; k < 28; k++) P(hx - 13.5 + k, y, 88.26, 1, 0.5, 0.06, k % 2 ? 0xe0b400 : 0x222222);
    data.labels.push({ x: hx, y: y + 9.4, z: 88.25, ry: 0, w: 6, h: 1, text: hx < 3230 ? 'HANGAR 1' : 'HANGAR 2', style: 'poster' });
  }

}
