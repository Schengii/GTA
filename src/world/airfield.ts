import type { PlaneVariant } from '../vehicles/aircraft';
import { CHUNK_SIZE } from './dims';
import { FIELD, fieldY, terrainHeight } from './terrain';
import type { ChunkData, PropShape } from './city';
import { FIELD_CARS, FIELD_FLOODS, FIELD_GATE, FIELD_HELIPADS, FIELD_PARKED, FIELD_RADAR, FIELD_TANKS, FIELD_VEHICLES } from './siteLayout';

/**
 * Stadtflughafen im Westen (Wunsch 2026-12-09, ausgebaut 2026-12-10): ummauertes Gelände mit zwei Startbahnen, Rollwegen,
 * zwei Vorfeldern, Terminal, Tower, Hallen, Feuerwache, Tanklager und Parkplatz. Beide Bahnen laufen in Ost-West-Richtung.
 * Detailmodelle (Masten, Fahrzeuge, abgestellte Maschinen) baut siteDecor.ts aus den Listen in siteLayout.ts.
 */
export const FIELD_RUNWAY = { z: -130, x0: -1400, x1: -1100, w: 18 };
export const FIELD_RUNWAY2 = { z: -228, x0: -1405, x1: -1090, w: 22 };
export const FIELD_HELIPAD = FIELD_HELIPADS[0];
export const FIELD_CENTER = { x: (FIELD.x0 + FIELD.x1) / 2, z: (FIELD.z0 + FIELD.z1) / 2 };
/** Anlaufpunkt für Navi und Taxi: vor dem Terminal. */
export const FIELD_DOOR = { x: -1215, z: 11 };
/** Rollwege und Vorfelder als Rechtecke (Mitte, Breite in x, Tiefe in z), auch für die Karte. */
export const FIELD_PAVED = [
  { x: -1247.5, z: -180, w: 294, d: 9 }, // Rollweg zwischen den Bahnen
  ...[-1390, -1250, -1105].map((x) => ({ x, z: -178, w: 9, d: 78 })), // Querverbindungen
  { x: -1170, z: -116, w: 9, d: 10 }, { x: -1300, z: -116, w: 9, d: 10 }, // Zufahrten zum Südvorfeld
  { x: -1219, z: -70, w: 182, d: 84 }, // Südvorfeld
  { x: -1310, z: -256, w: 160, d: 28 }, // Nordvorfeld
];
/** Flugfähige Maschinen des Stadtflughafens (Höhe `fieldY()`). */
export const FIELD_FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; jet?: boolean; variant?: PlaneVariant; scale?: number }[] = [
  { kind: 'plane', name: 'Sportflugzeug', variant: 'low', x: -1385, z: -127, heading: Math.PI / 2, color: 0x2f8fd0, scale: 0.75 },
  { kind: 'plane', name: 'Ultraleichtflugzeug', variant: 'ultra', x: -1215, z: -85, heading: Math.PI / 2, color: 0xe8b100, scale: 0.6 },
  { kind: 'heli', name: 'Stadt-Hubschrauber', x: FIELD_HELIPAD.x, z: FIELD_HELIPAD.z, heading: 0, color: 0xd04a2f },
  { kind: 'plane', name: 'Stadt-Jet', x: -1385, z: -228, heading: Math.PI / 2, color: 0x1f5fbf, jet: true, scale: 1 },
  { kind: 'plane', name: 'Pendlerflugzeug', x: -1282, z: -85, heading: Math.PI / 2, color: 0xf2f2f2, scale: 0.9 },
  { kind: 'plane', name: 'Kunstflieger', variant: 'biplane', x: -1248, z: -85, heading: Math.PI / 2, color: 0xd9261c, scale: 0.65 },
  { kind: 'plane', name: 'Schulflugzeug', variant: 'low', x: -1268, z: -256, heading: Math.PI / 2, color: 0x2f9e5a, scale: 0.65 },
  { kind: 'heli', name: 'Presse-Hubschrauber', x: FIELD_HELIPADS[1].x, z: FIELD_HELIPADS[1].z, heading: 0, color: 0x3a4a9a },
];

/** Baut den Flughafen in den Chunk, in dem das jeweilige Teil liegt (nichts doppelt). */
export function addAirfield(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  if (x0 > FIELD.x1 + 20 || x0 + CHUNK_SIZE < FIELD.x0 || z0 > FIELD.z1 || z0 + CHUNK_SIZE < FIELD.z0) return;
  const y = fieldY();
  const mine = (x: number, z: number) => x >= x0 && x < x0 + CHUNK_SIZE && z >= z0 && z < z0 + CHUNK_SIZE;
  const P = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => { if (mine(x, z)) data.props.push(shape ? { x, y: yy, z, w, h, d, color, shape } : { x, y: yy, z, w, h, d, color }); };
  const G = (x: number, yy: number, z: number, color: number, s = 0.6) => { if (mine(x, z)) data.glows.push({ x, y: yy, z, w: s, h: s * 0.6, d: s, color }); };
  const C = (x: number, z: number, r: number, h: number) => { if (mine(x, z)) data.colliders.push({ x, z, r, h, y }); };
  const B = (x: number, z: number, w: number, d: number, h: number, color: number) => { if (mine(x, z)) data.buildings.push({ x, z, w, d, h, color, y }); };
  const T = (x: number, z: number, yy: number, w: number, h: number, d: number, color: number) => { if (mine(x, z)) data.trims.push({ x, z, w, d, y: yy, h, color }); };
  const L = (x: number, yy: number, z: number, ry: number, w: number, h: number, text: string, style: 'poster' | 'parking' | 'ground' = 'poster') => { if (mine(x, z)) data.labels.push({ x, y: yy, z, ry, w, h, text, style }); };
  /** Belag in Kacheln bis 40 m, damit jedes Stück zu seinem Chunk gehört. */
  const slab = (x: number, z: number, w: number, d: number, top: number, color: number) => {
    const nx = Math.ceil(w / 40), nz = Math.ceil(d / 40);
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) P(x - w / 2 + (i + 0.5) * w / nx, y, z - d / 2 + (k + 0.5) * d / nz, w / nx + 0.1, top, d / nz + 0.1, color);
  };

  // Startbahnen mit Markierungen, Randfeuern und Schwellenfeuern (West grün, Ost rot)
  for (const R of [FIELD_RUNWAY, FIELD_RUNWAY2]) {
    slab((R.x0 + R.x1) / 2, R.z, R.x1 - R.x0, R.w, 0.08, 0x2f3135);
    for (let x = R.x0 + 48; x < R.x1 - 48; x += 16) P(x, y + 0.1, R.z, 7, 0.02, 0.45, 0xf0f0f0);
    for (const [ex, dir] of [[R.x0 + 2, 1], [R.x1 - 2, -1]] as const) for (let k = -3; k <= 3; k++) if (k) P(ex + dir * 8, y + 0.1, R.z + k * (R.w / 8.2), 10, 0.02, 0.9, 0xf0f0f0);
    for (let x = R.x0 + 10; x < R.x1; x += 20) for (const sd of [-1, 1]) { P(x, y + 0.1, R.z + sd * (R.w / 2 - 0.6), 12, 0.02, 0.25, 0xf0f0f0); G(x, y + 0.12, R.z + sd * (R.w / 2 + 0.8), 0xfff2c0); }
    for (let k = -R.w / 2; k <= R.w / 2; k += 3) { G(R.x0 - 0.8, y + 0.12, R.z + k, 0x39e06a); G(R.x1 + 0.8, y + 0.12, R.z + k, 0xff3b2a); }
  }
  // Rollwege und Vorfelder, gelbe Leitlinien, blaue Rollwegbefeuerung
  for (const a of FIELD_PAVED) slab(a.x, a.z, a.w, a.d, a.d > 20 && a.w > 20 ? 0.06 : 0.07, a.w > 20 && a.d > 20 ? 0x44474d : 0x37393e);
  for (let x = -1385; x < -1105; x += 20) { P(x + 5, y + 0.1, -180, 20, 0.02, 0.25, 0xe0b400); for (const sd of [-1, 1]) G(x, y + 0.1, -180 + sd * 5.4, 0x4a8fff, 0.45); }
  for (const x of [-1390, -1250, -1105]) { P(x, y + 0.11, -178, 0.25, 0.02, 74, 0xe0b400); for (const z of [-143, -213]) for (const dz of [0, 0.7]) P(x, y + 0.11, z + dz, 9, 0.02, 0.22, 0xe0b400); }
  for (let x = -1300; x <= -1140; x += 32) P(x, y + 0.1, -66, 0.25, 0.02, 30, 0xe0b400); // Standplatzlinien
  for (let x = -1305; x <= -1130; x += 25) { G(x, y + 0.1, -111, 0x4a8fff, 0.45); G(x, y + 0.1, -29, 0x4a8fff, 0.45); }

  // Terminal mit Glasfront, Vordach und Eingang (Rundflüge)
  B(-1215, -6, 60, 18, 9, 0x9fb3c4);
  T(-1215, -6, y, 60.4, 1.1, 18.4, 0x4a5560); T(-1215, -6, y + 8.4, 60.4, 0.8, 18.4, 0x4a5560); T(-1215, -6, y + 9.2, 61, 0.3, 19, 0x8a929a);
  for (const sd of [-1, 1]) P(-1215, y + 1.3, -6 + sd * 9.25, 52, 5, 0.1, 0x7ab8d6, 'glass');
  P(-1215, y + 3.1, 4.4, 56, 0.2, 3.2, 0x4a5560);
  for (let x = -1239; x <= -1191; x += 12) { P(x, y, 5.6, 0.2, 3.1, 0.2, 0x5c6066, 'cyl'); C(x, 5.6, 0.2, 3); }
  T(-1215, 3.2, y, 3.4, 3, 0.3, 0x2a3a5a);
  if (mine(-1215, 4.2)) data.shops.push({ x: -1215, z: 4.2, nx: 0, nz: 1, kind: 'airport' });
  L(-1215, y + 6.8, 3.4, 0, 18, 1.5, 'STADTFLUGHAFEN'); L(-1215, y + 6.8, -15.4, Math.PI, 18, 1.5, 'STADTFLUGHAFEN');
  L(-1199, y + 4.4, 3.4, 0, 5, 0.9, 'ABFLUG'); L(-1231, y + 4.4, 3.4, 0, 5, 0.9, 'ANKUNFT');
  // Tower mit Kanzel (Wetter und Uhrzeit)
  B(-1268, -14, 7, 7, 22, 0xc9ccd0);
  T(-1268, -14, y + 22, 10.5, 3.2, 10.5, 0x3d6a8a); T(-1268, -14, y + 25.2, 11.5, 0.5, 11.5, 0x4a5560); T(-1268, -14, y + 25.7, 0.4, 4.5, 0.4, 0x7a7e84);
  G(-1268, y + 30.2, -14, 0xff3b2a, 0.8);
  T(-1268, -10.3, y, 2.4, 3, 0.3, 0x2a3a5a);
  if (mine(-1268, -9.3)) data.shops.push({ x: -1268, z: -9.3, nx: 0, nz: 1, kind: 'tower' });
  L(-1268, y + 4.4, -10.2, 0, 4.4, 0.8, 'TOWER');

  // Hallen: zwei am Südvorfeld, drei am Nordvorfeld (Tore zum Vorfeld)
  for (const [hx, hz, w, d, h, face, name] of [[-1135, -50, 34, 22, 9, 1, 'HANGAR 1'], [-1100, -82, 24, 20, 8, 1, 'HANGAR 2'], [-1370, -283, 30, 20, 8, 1, 'HANGAR 3'], [-1330, -283, 30, 20, 8, 1, 'HANGAR 4'], [-1290, -283, 30, 20, 8, 1, 'HANGAR 5']] as const) {
    B(hx, hz, w, d, h, 0xb8bcc0);
    if (mine(hx, hz)) data.gables.push({ x: hx, z: hz, w: w + 1, d: d + 1, y: y + h, h: 3, rot: 1, color: 0x6a7077 });
    T(hx, hz, y, w + 0.4, 1, d + 0.4, 0x6a7077);
    P(hx, y, hz + face * (d / 2 + 0.1), w * 0.65, h - 1.6, 0.2, 0x4a5058);
    L(hx, y + h - 0.8, hz + face * (d / 2 + 0.25), 0, 7, 1, name);
  }
  // Feuerwache mit Rolltoren (Fahrzeuge davor: siteDecor)
  B(-1108, -10, 22, 12, 6, 0xc9302c); T(-1108, -10, y + 6, 22.8, 0.5, 12.8, 0xe8e8e8);
  for (const dx of [-6, 0, 6]) P(-1108 + dx, y, -16.1, 4.4, 4, 0.12, 0xf2f2ee);
  L(-1108, y + 5, -16.3, Math.PI, 11, 1, 'FLUGHAFEN-FEUERWEHR');

  // Hubschrauberplätze
  for (const hp of FIELD_HELIPADS) {
    P(hp.x, y, hp.z, 16, 0.07, 16, 0x5c5f64); P(hp.x, y + 0.1, hp.z, 11, 0.02, 11, 0xe6e0c8);
    L(hp.x, y + 0.2, hp.z, 0, 4.5, 4.5, 'H', 'ground');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) G(hp.x + sx * 7.6, y + 0.12, hp.z + sz * 7.6, 0x39e06a);
  }
  // Zufahrt vom Tor zum Terminal, Gehweg, Parkplatz mit Stellflächen
  slab(-1191, FIELD_GATE.z, 222, 8, 0.07, 0x34363b);
  slab(-1215, 11, 62, 8, 0.1, 0xb4b1a8);
  slab(-1320, 17, 52, 40, 0.05, 0x34363b);
  for (let x = -1343; x <= -1298; x += 5) for (const z of [4, 30]) P(x, y + 0.07, z, 0.14, 0.02, 8, 0xf2f2ee);
  L(-1296, y + 3.4, -1, 0, 3, 1.6, 'P', 'parking');
  for (const c of FIELD_CARS) { C(c.x, c.z - 1.1, 1.1, 1.5); C(c.x, c.z + 1.1, 1.1, 1.5); }

  // Mauer um das ganze Gelände, Tor an der Ostseite zur Stadt
  const wall = (x: number, z: number, len: number, along: 'x' | 'z') => {
    P(x, y, z, along === 'x' ? len + 0.05 : 0.4, 2.6, along === 'z' ? len + 0.05 : 0.4, 0xb9b6ae);
    P(x, y + 2.6, z, along === 'x' ? len + 0.05 : 0.55, 0.2, along === 'z' ? len + 0.05 : 0.55, 0x6a6d70);
    for (const k of [-1, 0, 1]) C(x + (along === 'x' ? k * len / 3 : 0), z + (along === 'z' ? k * len / 3 : 0), 0.8, 2.8);
  };
  for (let x = FIELD.x0; x < FIELD.x1; x += 4) { const len = Math.min(4, FIELD.x1 - x); wall(x + len / 2, FIELD.z0, len, 'x'); wall(x + len / 2, FIELD.z1, len, 'x'); }
  for (let z = FIELD.z0; z < FIELD.z1; z += 4) {
    wall(FIELD.x0, z + 2, 4, 'z');
    if (Math.abs(z + 2 - FIELD_GATE.z) >= FIELD_GATE.half) wall(FIELD.x1, z + 2, 4, 'z');
  }
  for (const sd of [-1, 1]) { const z = FIELD_GATE.z + sd * (FIELD_GATE.half + 0.4); P(FIELD.x1, y, z, 1.2, 4.2, 1.2, 0x4a5560); C(FIELD.x1, z, 0.8, 4); G(FIELD.x1, y + 4.25, z, 0xffd27a, 0.7); }
  P(FIELD.x1, y + 4.2, FIELD_GATE.z, 0.5, 1.3, FIELD_GATE.half * 2 + 1.6, 0x2a3a5a);
  for (const [dx, ry] of [[0.35, Math.PI / 2], [-0.35, -Math.PI / 2]] as const) L(FIELD.x1 + dx, y + 4.85, FIELD_GATE.z, ry, 12, 1.1, 'STADTFLUGHAFEN');
  B(-1087, FIELD_GATE.z + 13, 5, 5, 3.2, 0xd8d4c8); T(-1087, FIELD_GATE.z + 13, y + 3.2, 6.4, 0.3, 6.4, 0x4a5560);
  for (let x = FIELD.x1 + 1; x < FIELD.x1 + 13; x += 2) if (mine(x, FIELD_GATE.z)) data.props.push({ x, y: terrainHeight(x, FIELD_GATE.z) - 0.02, z: FIELD_GATE.z, w: 2.1, h: 0.09, d: 10, color: 0x34363b });

  // Kollision der Detailmodelle
  for (const pl of FIELD_PARKED) {
    for (const k of [-5, -2.5, 0, 2.5, 5]) C(pl.x + k * pl.s, pl.z, pl.s + 0.4, 2.5 * pl.s);
    if (pl.jet) for (const sd of [-1, 1]) C(pl.x - 0.5 * pl.s, pl.z + sd * 3.3 * pl.s, 0.7 * pl.s, 1.2 * pl.s);
  }
  for (const v of FIELD_VEHICLES) for (const k of [-0.6, 0, 0.6]) C(v.x + k * v.r, v.z, 1.4, 2.4);
  for (const t of FIELD_TANKS) C(t.x, t.z, t.r, 5);
  for (const f of FIELD_FLOODS) { C(f.x, f.z, 0.5, 14); for (const dx of [-1.2, 0, 1.2]) G(f.x + dx, y + 14.1, f.z + 0.25, 0xfff2c0, 0.8); }
  C(FIELD_RADAR.x, FIELD_RADAR.z, 2.6, 8); G(FIELD_RADAR.x, y + 11, FIELD_RADAR.z, 0xff3b2a, 0.5);

  // Windsack, Flugbenzin, Leitkegel, Reifenstapel und Werkbank
  const wx = -1262, wz = -155;
  P(wx, y, wz, 0.18, 7, 0.18, 0xd8d8d8, 'cyl');
  for (let k = 0; k < 4; k++) P(wx - 0.35 - k * 0.6, y + 6.6 - k * 0.07, wz, 0.6, 0.62 - k * 0.1, 0.62 - k * 0.1, k % 2 ? 0xf2f2f2 : 0xe8601c);
  const fx = -1190, fz = -62;
  P(fx, y, fz, 1.1, 1.8, 0.7, 0xc0392b); P(fx, y + 1.8, fz, 1.2, 0.12, 0.8, 0x8e2b20); P(fx + 2.4, y, fz, 2.4, 1.5, 1.5, 0xd6d6d6, 'cyl');
  for (const z of [-91, -97, -103, -109]) P(-1164, y, z, 0.45, 0.7, 0.45, 0xff6a1a, 'cone');
  for (let k = 0; k < 3; k++) P(-1156, y + k * 0.42, -44, 1.1, 0.4, 1.1, 0x222426, 'cyl');
  P(-1121, y, -66, 2.4, 0.9, 0.8, 0x6a7077); P(-1121, y + 0.9, -66, 2.5, 0.06, 0.9, 0x8a6a42);
  C(wx, wz, 0.3, 7); C(fx, fz, 0.7, 1.8); C(fx + 2.4, fz, 1.1, 1.5); C(-1121, -66, 1, 0.9);
}
