import { CHUNK_SIZE } from './dims';
import { AIRPORT, airportY } from './terrain';
import type { ChunkData } from './city';

/** Landebahn (Ost-West): Mittellinie z, Anfang (Schwelle West) und Ende (Ost), Breite. */
export const RUNWAY = { z: -400, x0: 1935, x1: 2600, w: 26 };
export const TAXI_Z = -440;
export const AIRPORT_CENTER = { x: (AIRPORT.x0 + AIRPORT.x1) / 2, z: (AIRPORT.z0 + AIRPORT.z1) / 2 };
/** Hubschrauberlandeplätze. */
export const HELIPADS = [{ x: 2252, z: -495 }, { x: 2252, z: -525 }];
const HELIPADS_Z2 = HELIPADS[1];

/** Flugfähige Maschinen (Abstellplätze, Heading nach Osten = π/2): Propellermaschine am Bahnanfang, Kleinjet am Rollweg, Hubschrauber am zweiten Landeplatz. */
export const FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; jet?: boolean; scale?: number }[] = [
  { kind: 'plane', name: 'Propellermaschine', x: 1975, z: -402, heading: Math.PI / 2, color: 0xe0a21f, scale: 0.75 },
  { kind: 'plane', name: 'Kleinjet', x: 2030, z: -470, heading: Math.PI / 2, color: 0x7a2fbf, jet: true, scale: 1.0 },
  { kind: 'heli', name: 'Hubschrauber', x: HELIPADS_Z2.x, z: HELIPADS_Z2.z, heading: 0, color: 0xe8e8f0 },
];

type P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void;

/** Flugzeug aus Kästen, Rumpf entlang x (Nase nach -x), parkend. s = Maßstab. */
function parkedPlane(P: P, x: number, y: number, z: number, s: number, color: number, jet: boolean) {
  P(x, y + 0.7 * s, z, 14 * s, 1.7 * s, 1.7 * s, 0xf2f3f5); // Rumpf
  P(x - 7.5 * s, y + 0.8 * s, z, 1.8 * s, 1.3 * s, 1.3 * s, 0xf2f3f5); // Nase
  P(x - 4.5 * s, y + 1.35 * s, z, 3 * s, 0.55 * s, 1.75 * s, 0x22303c); // Cockpitfenster
  P(x, y + 1.15 * s, z, 8 * s, 0.22 * s, 1.75 * s, color); // Zierstreifen
  P(x + 0.6 * s, y + 0.6 * s, z, 3.2 * s, 0.25 * s, 17 * s, 0xdadde2); // Tragflächen
  P(x + 6.6 * s, y + 2.0 * s, z, 2.2 * s, 2.6 * s, 0.25 * s, color); // Seitenleitwerk
  P(x + 6.8 * s, y + 1.4 * s, z, 1.8 * s, 0.2 * s, 5.5 * s, 0xdadde2); // Höhenleitwerk
  if (jet) for (const sd of [-1, 1]) P(x - 0.2 * s, y + 0.1 * s, z + sd * 4.2 * s, 3.4 * s, 1.0 * s, 1.0 * s, 0x8b9096); // Triebwerke
  else P(x - 8.4 * s, y + 0.8 * s, z, 0.25 * s, 0.25 * s, 3.2 * s, 0x2a2c30); // Propeller (stehend)
  for (const [wx, wz] of [[-4, 0], [1.5, -1.2], [1.5, 1.2]]) P(x + wx * s, y, z + wz * s, 0.6 * s, 0.7 * s, 0.35 * s, 0x1a1b1d); // Fahrwerk
}

/** Hubschrauber am Boden (Rumpf entlang x). */
function parkedHeli(P: P, x: number, y: number, z: number, color: number) {
  P(x, y + 0.9, z, 4.4, 1.7, 1.9, color);
  P(x - 1.7, y + 1.3, z, 1.4, 0.9, 1.7, 0x5f90ad); // Kanzel
  P(x + 4.2, y + 1.3, z, 4.2, 0.35, 0.35, color); // Heckausleger
  P(x + 6.2, y + 1.9, z, 0.2, 1.4, 0.6, color);
  P(x, y + 2.0, z, 0.35, 0.5, 0.35, 0x222222);
  P(x, y + 2.3, z, 9.5, 0.05, 0.35, 0x222222); P(x, y + 2.3, z, 0.35, 0.05, 9.5, 0x222222); // Rotor (stehend)
  for (const sd of [-1, 1]) P(x, y + 0.05, z + sd * 0.9, 3.4, 0.12, 0.12, 0x222222); // Kufen
}

/**
 * Landebahn (665 m, reicht östlich über die Landstraße x = 2287 hinaus, die dort unterbrochen ist). Jedes Teilstück gehört dem Chunk,
 * in dem seine Mitte liegt, damit nichts doppelt gezeichnet wird.
 */
function addRunway(data: ChunkData, cx: number, cz: number) {
  const y = airportY(), zc = RUNWAY.z;
  if (Math.floor(zc / CHUNK_SIZE) !== cz) return;
  const mine = (x: number) => Math.floor(x / CHUNK_SIZE) === cx;
  const P: P = (x, yy, z, w, h, d, color) => { if (mine(x)) data.props.push({ x, y: yy, z, w, h, d, color }); };
  const SEG = 40, xa = RUNWAY.x0 - 10, xb = RUNWAY.x1 + 10;
  for (let x = xa; x < xb; x += SEG) {
    const w = Math.min(SEG, xb - x), c = x + w / 2;
    P(c, y + 0.04, zc, w + 0.2, 0.08, RUNWAY.w, 0x2b2d31);
    for (const sd of [-1, 1]) P(c, y + 0.12, zc + sd * (RUNWAY.w / 2 - 0.7), w, 0.02, 0.4, 0xf0f0f0); // Randlinien
  }
  for (let x = RUNWAY.x0 + 20; x < RUNWAY.x1 - 20; x += 18) P(x, y + 0.12, zc, 9, 0.02, 0.55, 0xf0f0f0); // Mittellinie
  for (const [ex, dir] of [[RUNWAY.x0 + 2, 1], [RUNWAY.x1 - 2, -1]] as const) { // Schwellenbalken
    for (let k = -4; k <= 4; k++) if (k !== 0) P(ex + dir * 5, y + 0.12, zc + k * 2.5, 10, 0.02, 1.2, 0xf0f0f0);
    P(ex + dir * 20, y + 0.12, zc, 3, 0.02, 6, 0xf0f0f0); // Zielmarke
  }
  for (let x = RUNWAY.x0 - 5; x <= RUNWAY.x1 + 5; x += 24) if (mine(x)) for (const sd of [-1, 1]) // Randfeuer
    data.glows.push({ x, y: y + 0.15, z: zc + sd * (RUNWAY.w / 2 + 0.8), w: 0.35, h: 0.2, d: 0.35, color: 0xfff2c0 });
}

/**
 * Regionalflughafen zwischen vier Landstraßen: Landebahn mit Markierungen und Befeuerung, Rollweg, Vorfeld, Terminal, Tower,
 * zwei Hallen, geparkte Flugzeuge und Hubschrauber. Bewegte Flugzeuge kommen aus traffic/airTraffic.ts.
 */
export function addAirport(data: ChunkData, cx: number, cz: number) {
  addRunway(data, cx, cz);
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  if (AIRPORT_CENTER.x < x0 || AIRPORT_CENTER.x >= x0 + CHUNK_SIZE || AIRPORT_CENTER.z < z0 || AIRPORT_CENTER.z >= z0 + CHUNK_SIZE) return;
  const y = airportY();
  const P: P = (x, yy, z, w, h, d, color) => data.props.push({ x, y: yy, z, w, h, d, color });
  const B = (x: number, z: number, w: number, d: number, h: number, color: number) => data.buildings.push({ x, z, w, d, h, color, y });
  const T = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number) => data.trims.push({ x, z, w, d, y: yy, h, color });
  data.stations = data.stations ?? [];
  data.stations.push({ x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z, big: true, kind: 'airport' });

  const rcx = 2101; // Mitte der ursprünglichen Bahn (Rollweg)
  // Rollweg parallel mit Verbindungen, Vorfeld
  P(rcx - 5, y + 0.04, TAXI_Z, 310, 0.07, 10, 0x34363b);
  P(rcx - 5, y + 0.11, TAXI_Z, 310, 0.02, 0.25, 0xe0b400);
  for (const tx of [1950, 2238]) { P(tx, y + 0.045, (RUNWAY.z + TAXI_Z) / 2, 10, 0.07, TAXI_Z - RUNWAY.z - 8, 0x34363b); P(tx, y + 0.11, (RUNWAY.z + TAXI_Z) / 2, 0.25, 0.02, TAXI_Z - RUNWAY.z - 8, 0xe0b400); }
  P(2130, y + 0.05, -515, 260, 0.07, 90, 0x3a3c41);
  for (let x = 2030; x <= 2230; x += 50) P(x, y + 0.12, -515, 0.2, 0.02, 20, 0xe0b400); // Standplatzlinien
  // Vorfeld-Markierungen: Zufahrtslinien vom Rollweg zu den Standplätzen, Standplatznummern, weiße Randlinien, Haltebalken vor der Bahn
  for (const [k, sx] of [2070, 2130, 2195].entries()) {
    P(sx, y + 0.045, -457.5, 12, 0.07, 28, 0x34363b); // Verbindung vom Rollweg zum Vorfeld
    P(sx, y + 0.12, -465, 0.28, 0.02, 50, 0xe0b400); // Leitlinie zum Standplatz
    P(sx, y, -472, 0.2, 3.0, 0.2, 0x5c6066); // Pfosten mit großer Standplatznummer
    data.labels.push({ x: sx, y: y + 3.1, z: -471.8, ry: 0, w: 2.6, h: 1.9, text: String(k + 1), style: 'poster' });
    data.labels.push({ x: sx, y: y + 3.1, z: -472.2, ry: Math.PI, w: 2.6, h: 1.9, text: String(k + 1), style: 'poster' });
  }
  for (const ez of [-470.3, -559.7]) P(2130, y + 0.11, ez, 258, 0.02, 0.3, 0xf2f2ee); // Randlinien des Vorfelds
  for (const tx of [1950, 2238]) for (const dz of [0, 0.7]) P(tx, y + 0.12, RUNWAY.z - 12 - dz, 10, 0.02, 0.22, 0xe0b400); // Haltebalken vor der Piste

  // Terminal mit Schild, Tower, Hallen
  B(2130, -585, 74, 20, 10, 0x9fb3c4);
  T(2130, y, -585, 74.4, 1.2, 20.4, 0x4a5560); T(2130, y + 9.4, -585, 74.4, 0.8, 20.4, 0x4a5560);
  P(2130, y, -573.5, 70, 0.15, 3.4, 0xd7d9dc); P(2130, y + 3.1, -573.2, 70, 0.2, 3.6, 0x4a5560); // Vordach
  data.labels.push({ x: 2130, y: y + 7.4, z: -595.1, ry: Math.PI, w: 14, h: 1.4, text: 'FLUGHAFEN', style: 'poster' });
  data.labels.push({ x: 2130, y: y + 6.6, z: -574.9, ry: 0, w: 14, h: 1.4, text: 'FLUGHAFEN', style: 'poster' });
  T(2155, y, -574.7, 3.4, 3.4, 0.3, 0x2a3a5a); T(2155, y + 3.4, -574.7, 4.6, 0.35, 0.5, 0xf2c200); // Eingang
  data.shops.push({ x: 2155, z: -573.2, nx: 0, nz: 1, kind: 'airport' });
  T(2238, y, -561.8, 2.4, 3.0, 0.3, 0x2a3a5a); T(2238, y + 3.0, -561.7, 3.4, 0.35, 0.5, 0x2f80e0); // Tower-Eingang
  data.shops.push({ x: 2238, z: -560.6, nx: 0, nz: 1, kind: 'tower' });
  data.labels.push({ x: 2238, y: y + 4.6, z: -561.8, ry: 0, w: 4.4, h: 0.8, text: 'TOWER', style: 'poster' });
  B(2238, -565, 6, 6, 26, 0xc9ccd0);
  T(2238, y + 26, -565, 9.5, 3, 9.5, 0x3d6a8a); T(2238, y + 29, -565, 10.5, 0.5, 10.5, 0x4a5560); T(2238, y + 29.5, -565, 0.4, 5, 0.4, 0x7a7e84);
  data.glows.push({ x: 2238, y: y + 34.6, z: -565, w: 0.8, h: 0.5, d: 0.8, color: 0xff3b2a });
  for (const hx of [1992, 2040]) { // Hallen
    B(hx, -600, 36, 26, 12, 0xb8bcc0);
    data.gables.push({ x: hx, z: -600, w: 37, d: 27, y: y + 12, h: 3.4, rot: 1, color: 0x6a7077 });
    T(hx, y, -600, 36.4, 1, 26.4, 0x6a7077);
    P(hx, y, -586.6, 22, 9, 0.2, 0x4a5058); // Hallentor
    if (hx === 1992) { // Seiteneingang der ersten Halle
      T(hx + 14, y, -586.5, 2.4, 3.0, 0.3, 0x2a3a5a); T(hx + 14, y + 3.0, -586.4, 3.4, 0.35, 0.5, 0xe0a21f);
      data.shops.push({ x: hx + 14, z: -585.3, nx: 0, nz: 1, kind: 'hangar' });
      data.labels.push({ x: hx, y: y + 10, z: -586.9, ry: 0, w: 7, h: 1.1, text: 'HANGAR', style: 'poster' });
    }
  }

  // Flugzeuge am Vorfeld und vor den Hallen
  parkedPlane(P, 2070, y, -515, 1.5, 0x1f5fbf, true);
  parkedPlane(P, 2130, y, -500, 1.5, 0xc9302c, true);
  parkedPlane(P, 2195, y, -520, 1.3, 0x2f9e5a, true);
  parkedPlane(P, 1992, y, -565, 0.75, 0xe0a21f, false);
  parkedPlane(P, 2040, y, -560, 0.75, 0x1f5fbf, false);
  for (const sp of [{ x: 2070, z: -515 }, { x: 2130, z: -500 }, { x: 2195, z: -520 }, { x: 1992, z: -565 }, { x: 2040, z: -560 }]) data.colliders.push({ x: sp.x, z: sp.z, r: 2.2, h: 2.5, y });
  // Hubschrauberplätze
  for (const [i, hp] of HELIPADS.entries()) {
    P(hp.x, y + 0.05, hp.z, 16, 0.07, 16, 0x5c5f64); P(hp.x, y + 0.12, hp.z, 11, 0.02, 11, 0xe6e0c8);
    data.labels.push({ x: hp.x, y: y + 0.2, z: hp.z, ry: 0, w: 4.5, h: 4.5, text: 'H', style: 'parking' });
    if (i === 0) { parkedHeli(P, hp.x, y + 0.1, hp.z, 0xc9302c); data.colliders.push({ x: hp.x, z: hp.z, r: 2.4, h: 2.4, y }); }
  }
  // Tankwagen und Gepäckwagen auf dem Vorfeld
  P(2100, y, -545, 6, 2.2, 2.4, 0xd9d9d4); P(2100, y + 2.2, -545, 6, 0.2, 2.6, 0xc9302c);
  for (let k = 0; k < 3; k++) P(2160 + k * 3.5, y, -540, 3, 1.1, 1.6, 0x3a6a9a);
  // Zaun um das ganze Gelände (mit Kollision), Tore zu den Landstraßen: Westen z = -480, Osten z = -560, Norden x = 2130
  const gates = (side: 'w' | 'e' | 'n' | 's', t: number) => (side === 'w' && Math.abs(t + 480) < 9) || (side === 'e' && (Math.abs(t + 560) < 9 || Math.abs(t - RUNWAY.z) < 20)) || (side === 'n' && Math.abs(t - 2130) < 9) || (side === 's' && Math.abs(t - 2130) < 9);
  const post = (px: number, pz: number, along: 'x' | 'z') => {
    P(px, y, pz, along === 'x' ? 4.05 : 0.12, 2.2, along === 'z' ? 4.05 : 0.12, 0x8a9096);
    P(px, y + 2.2, pz, along === 'x' ? 4.05 : 0.2, 0.3, along === 'z' ? 4.05 : 0.2, 0x5c6066); // Überstand mit Stacheldraht
    data.colliders.push({ x: px, z: pz, r: 1.1, h: 2.4, y });
  };
  for (let x = AIRPORT.x0 + 2; x < AIRPORT.x1; x += 4) {
    if (!gates('n', x)) post(x, AIRPORT.z0, 'x');
    if (!gates('s', x)) post(x, AIRPORT.z1, 'x');
  }
  for (let z = AIRPORT.z0 + 2; z < AIRPORT.z1; z += 4) {
    if (!gates('w', z)) post(AIRPORT.x0, z, 'z');
    if (!gates('e', z)) post(AIRPORT.x1, z, 'z');
  }
  data.labels.push({ x: AIRPORT.x0 - 0.2, y: y + 3.6, z: -480, ry: -Math.PI / 2, w: 7, h: 1, text: 'FLUGHAFEN · EINFAHRT', style: 'poster' });
  // Windsack
  P(2270, y, -430, 0.15, 6, 0.15, 0xcfd2d6); P(2271.4, y + 5.6, -430, 2.8, 0.7, 0.7, 0xe07a1f);
}
