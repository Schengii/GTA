import type { PlaneVariant } from '../vehicles/aircraft';
import { CHUNK_SIZE } from './dims';
import { AIRPORT, airportY } from './terrain';
import type { ChunkData } from './city';
import { AIRPORT_FIRE, AIRPORT_RADAR, AIRPORT_TANKS, APRON_VEHICLES, CAR_PARK, FLOODLIGHTS, PARKED_PLANES } from './siteLayout';

/** Landebahn (Ost-West): Mittellinie z, Anfang (Schwelle West) und Ende (Ost), Breite. */
export const RUNWAY = { z: -400, x0: 1935, x1: 2600, w: 26 };
export const TAXI_Z = -440;
/** Vor dem Terminal-Eingang (Ziel für Navi und Taxi). */
export const AIRPORT_DOOR = { x: 2155, z: -566 };
export const AIRPORT_CENTER = { x: (AIRPORT.x0 + AIRPORT.x1) / 2, z: (AIRPORT.z0 + AIRPORT.z1) / 2 };
/** Hubschrauberlandeplätze. */
export const HELIPADS = [{ x: 2252, z: -495 }, { x: 2252, z: -525 }, { x: 2262, z: -548 }];

/** Flugfähige Maschinen (Abstellplätze, Heading nach Osten = π/2): Propellermaschine am Bahnanfang, Kleinjet am Rollweg, Hubschrauber am zweiten Landeplatz. */
export const FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; jet?: boolean; variant?: PlaneVariant; scale?: number; speed?: number }[] = [
  { kind: 'plane', name: 'Propellermaschine', x: 1975, z: -402, heading: Math.PI / 2, color: 0xe0a21f, scale: 0.75 },
  { kind: 'plane', name: 'Kleinjet', x: 2030, z: -470, heading: Math.PI / 2, color: 0x7a2fbf, jet: true, scale: 1.0 },
  { kind: 'heli', name: 'Hubschrauber', x: HELIPADS[1].x, z: HELIPADS[1].z, heading: 0, color: 0xe8e8f0 },
  { kind: 'plane', name: 'Reiseflugzeug', x: 2010, z: -505, heading: Math.PI / 2, color: 0xf2f2f2, scale: 1.0 },
  { kind: 'plane', name: 'Business-Jet', x: 2025, z: -535, heading: Math.PI / 2, color: 0xdfe3e8, jet: true, scale: 1.2, speed: 1.15 },
  { kind: 'plane', name: 'Kunstflugmaschine', variant: 'biplane', x: 1975, z: -427, heading: Math.PI / 2, color: 0xd9261c, scale: 0.7, speed: 1.2 },
  { kind: 'heli', name: 'Rettungshubschrauber', x: HELIPADS[0].x, z: HELIPADS[0].z, heading: 0, color: 0xe0401c },
  { kind: 'heli', name: 'Polizeihubschrauber', x: HELIPADS[2].x, z: HELIPADS[2].z, heading: 0, color: 0x1b2a4a },
];

type P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void;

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
  P(2130, y + 0.05, -515, 260, 0.07, 90, 0x83868a); // Vorfeld aus Beton
  for (let x = 2015; x <= 2245; x += 23) P(x, y + 0.12, -515, 0.15, 0.006, 90, 0x5e6165); // Plattenfugen
  for (const z of [-537.5, -492.5]) P(2130, y + 0.12, z, 260, 0.007, 0.15, 0x5e6165);
  // Standplätze: rote Sicherheitslinie um jeden Jet
  for (const pl of PARKED_PLANES) {
    if (!pl.jet) continue;
    const hx = 9.5 * pl.s, hz = 8 * pl.s;
    for (const sz of [-1, 1]) P(pl.x, y + 0.12, pl.z + sz * hz, hx * 2, 0.012, 0.22, 0xc0392b);
    for (const sx of [-1, 1]) P(pl.x + sx * hx, y + 0.12, pl.z, 0.22, 0.013, hz * 2, 0xc0392b);
  }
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

  // Flugzeuge am Vorfeld und vor den Hallen (Modelle in siteDecor.ts): Rumpf entlang x, Kollision längs des Rumpfs und an den Triebwerken
  for (const pl of PARKED_PLANES) {
    for (const k of [-5, -2.5, 0, 2.5, 5]) data.colliders.push({ x: pl.x + k * pl.s, z: pl.z, r: 1.0 * pl.s + 0.4, h: 2.5 * pl.s, y });
    if (pl.jet) for (const sd of [-1, 1]) data.colliders.push({ x: pl.x - 0.5 * pl.s, z: pl.z + sd * 3.3 * pl.s, r: 0.7 * pl.s, h: 1.2 * pl.s, y });
  }
  for (const av of APRON_VEHICLES) data.colliders.push({ x: av.x, z: av.z, r: 1.4, h: 2.6, y }, { x: av.x + av.r * 0.6, z: av.z, r: 1.3, h: 2.4, y }, { x: av.x - av.r * 0.6, z: av.z, r: 1.3, h: 2.4, y });
  data.colliders.push({ x: AIRPORT_RADAR.x, z: AIRPORT_RADAR.z, r: 2.6, h: 8, y });
  // Terminal-Vorfahrt: Bordstein, Taxi- und Bushalt, Poller, Gepäckwagen, Notrufsäule, Rauchen-Ecke
  P(2130, y + 0.045, -564.2, 76, 0.07, 5.6, 0x3a3c41); P(2130, y + 0.11, -562, 76, 0.02, 0.2, 0xf2f2ee); P(2130, y + 0.11, -566.4, 76, 0.02, 0.2, 0xe0b400);
  P(2130, y + 0.06, -567.6, 76, 0.1, 1.2, 0xb4b6b9);
  for (let x = 2096; x <= 2166; x += 7) P(x, y, -567.1, 0.22, 0.85, 0.22, x % 14 === 0 ? 0xc8281c : 0xf2f2ee);
  for (const [k, tx] of [[0, 2112], [1, 2174]] as const) {
    P(tx, y, -566.9, 0.12, 2.8, 0.12, 0x5c6066);
    data.labels.push({ x: tx, y: y + 2.9, z: -566.7, ry: 0, w: 1.7, h: 0.9, text: k ? 'TAXI' : 'BUS', style: 'poster' });
    data.labels.push({ x: tx, y: y + 2.9, z: -567.1, ry: Math.PI, w: 1.7, h: 0.9, text: k ? 'TAXI' : 'BUS', style: 'poster' });
  }
  P(2104, y, -568.6, 5, 0.12, 1.4, 0xd7d9dc); P(2104, y + 2.3, -568.6, 5.4, 0.12, 1.8, 0x2f6fb5); for (const dx of [-2.3, 2.3]) P(2104 + dx, y, -568.6, 0.1, 2.3, 0.1, 0x5c6066); // Wartehäuschen
  for (let k = 0; k < 4; k++) P(2142 + k * 1.1, y + 0.45, -568.2, 0.9, 0.9, 0.55, 0x8a9096); // Gepäckwagen in Reihe
  P(2182, y, -568, 0.3, 1.6, 0.3, 0xc8281c); P(2182, y + 1.6, -568, 0.36, 0.2, 0.36, 0xffd23a); // Notrufsäule
  data.labels.push({ x: 2130, y: y + 0.2, z: -564.2, ry: 0, w: 5, h: 1.2, text: 'KURZZEIT', style: 'ground' });
  data.labels.push({ x: 2130, y: y + 4.7, z: -574.9, ry: 0, w: 7, h: 0.8, text: 'CHECK-IN · SICHERHEIT · GATES', style: 'poster' });
  // Hubschrauberplätze
  for (const hp of HELIPADS) {
    P(hp.x, y + 0.05, hp.z, 16, 0.07, 16, 0x5c5f64); P(hp.x, y + 0.12, hp.z, 11, 0.02, 11, 0xe6e0c8);
    data.labels.push({ x: hp.x, y: y + 0.2, z: hp.z, ry: 0, w: 4.5, h: 4.5, text: 'H', style: 'ground' });
  }
  // Weitere Ausstattung: Terminalfassade, Feuerwache, Parkplatz, Rollwegbefeuerung, Schilder, Tanks, Flutlichtmasten (Modelle: siteDecor.ts)
  for (const sd of [-1, 1]) data.props.push({ x: 2130, y: y + 1.3, z: -585 + sd * 10.25, w: 66, h: 5.6, d: 0.1, color: 0x7ab8d6, shape: 'glass' }); // Glasfassade
  T(2130, y + 9.9, -585, 74.8, 0.3, 20.8, 0x8a929a);
  data.labels.push({ x: 2155, y: y + 5.4, z: -574.9, ry: 0, w: 5, h: 0.9, text: 'ABFLUG', style: 'poster' });
  data.labels.push({ x: 2105, y: y + 5.4, z: -574.9, ry: 0, w: 5, h: 0.9, text: 'ANKUNFT', style: 'poster' });
  data.labels.push({ x: 2040, y: y + 11.2, z: -586.9, ry: 0, w: 6, h: 1, text: 'HALLE 2', style: 'poster' });
  for (const [k, tx] of [1950, 2238].entries()) data.labels.push({ x: tx + 6.5, y: y + 1.6, z: TAXI_Z + 4.5, ry: 0, w: 2.2, h: 1.0, text: 'A' + (k + 1), style: 'poster' }); // Rollwegschilder
  for (const tx of [2070, 2130, 2195]) data.labels.push({ x: tx + 8, y: y + 1.6, z: -462, ry: 0, w: 2.2, h: 1.0, text: 'GATE', style: 'poster' });
  B(AIRPORT_FIRE.x, AIRPORT_FIRE.z, AIRPORT_FIRE.w, AIRPORT_FIRE.d, AIRPORT_FIRE.h, 0xc9302c);
  T(AIRPORT_FIRE.x, y, AIRPORT_FIRE.z, AIRPORT_FIRE.w + 0.4, 1.2, AIRPORT_FIRE.d + 0.4, 0x8a1f1a); T(AIRPORT_FIRE.x, y + AIRPORT_FIRE.h, AIRPORT_FIRE.z, AIRPORT_FIRE.w + 0.8, 0.5, AIRPORT_FIRE.d + 0.8, 0xe8e8e8);
  for (const dx of [-7, 0, 7]) P(AIRPORT_FIRE.x + dx, y, AIRPORT_FIRE.z + AIRPORT_FIRE.d / 2 + 0.06, 5, 4.4, 0.12, 0xf2f2ee); // Rolltore
  data.labels.push({ x: AIRPORT_FIRE.x, y: y + 5.6, z: AIRPORT_FIRE.z + AIRPORT_FIRE.d / 2 + 0.2, ry: 0, w: 12, h: 1.2, text: 'FLUGHAFEN-FEUERWEHR', style: 'poster' });
  P(AIRPORT_FIRE.x, y + 0.04, AIRPORT_FIRE.z + 15, 28, 0.07, 14, 0x3a3c41); // Vorplatz
  const cp = CAR_PARK; // Parkplatz mit Zufahrt vom Nordtor
  P((cp.x0 + cp.x1) / 2, y + 0.04, (cp.z0 + cp.z1) / 2, cp.x1 - cp.x0, 0.07, cp.z1 - cp.z0, 0x34363b); P(2130, y + 0.045, (AIRPORT.z0 + cp.z0) / 2, 12, 0.07, cp.z0 - AIRPORT.z0 + 1, 0x34363b);
  for (let x = cp.x0 + 6; x <= cp.x1 - 4; x += 6) for (const [z, len] of [[cp.z0 + 6, 9], [cp.z1 - 6, 9]] as const) P(x, y + 0.1, z, 0.14, 0.02, len, 0xf2f2ee);
  data.labels.push({ x: cp.x1 - 2, y: y + 3.4, z: cp.z0 + 1, ry: 0, w: 3, h: 1.6, text: 'P', style: 'parking' });
  for (let x = 1950; x < 2238; x += 24) data.glows.push({ x, y: y + 0.15, z: TAXI_Z + 5.4, w: 0.3, h: 0.2, d: 0.3, color: 0x4a8fff }); // blaue Rollwegbefeuerung
  for (const t of AIRPORT_TANKS) data.colliders.push({ x: t.x, z: t.z, r: t.r, h: 5, y });
  for (const f of FLOODLIGHTS) data.colliders.push({ x: f.x, z: f.z, r: 0.5, h: 14, y });
  // Tankwagen, Gepäckzug, Treppen, PAPI, Radar und Windsack: siteDecor.ts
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
}
