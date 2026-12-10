import { CHUNK_SIZE } from './dims';
import { FIELD, fieldY } from './terrain';
import type { ChunkData, PropShape } from './city';

/** Stadtflugplatz im Westen: kurze Graspiste mit Hangar, Mini-Tower und Hubschrauberplatz (Wunsch 2026-12-09). Piste in Ost-West-Richtung. */
export const FIELD_RUNWAY = { z: -130, x0: -1400, x1: -1100, w: 18 };
export const FIELD_HELIPAD = { x: -1335, z: -60 };
export const FIELD_CENTER = { x: (FIELD.x0 + FIELD.x1) / 2, z: (FIELD.z0 + FIELD.z1) / 2 };
/** Anlaufpunkt für Navi und Taxi: vor dem Hangar. */
export const FIELD_DOOR = { x: -1150, z: -88 };
/** Flugfähige Maschinen des Stadtflugplatzes (Höhe `fieldY()`). */
export const FIELD_FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; scale?: number }[] = [
  { kind: 'plane', name: 'Sportflugzeug', x: -1385, z: -127, heading: Math.PI / 2, color: 0x2f8fd0, scale: 0.75 },
  { kind: 'plane', name: 'Ultraleichtflugzeug', x: -1215, z: -85, heading: Math.PI / 2, color: 0xe8b100, scale: 0.6 },
  { kind: 'heli', name: 'Stadt-Hubschrauber', x: FIELD_HELIPAD.x, z: FIELD_HELIPAD.z, heading: 0, color: 0xd04a2f },
];

/** Baut den Flugplatz in den Chunk, in dem das jeweilige Teil liegt (nichts doppelt). */
export function addAirfield(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  if (x0 > FIELD.x1 || x0 + CHUNK_SIZE < FIELD.x0 || z0 > FIELD.z1 || z0 + CHUNK_SIZE < FIELD.z0) return;
  const y = fieldY();
  const mine = (x: number, z: number) => x >= x0 && x < x0 + CHUNK_SIZE && z >= z0 && z < z0 + CHUNK_SIZE;
  const P = (x: number, yy: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => { if (mine(x, z)) data.props.push(shape ? { x, y: yy, z, w, h, d, color, shape } : { x, y: yy, z, w, h, d, color }); };
  const R = FIELD_RUNWAY;
  for (let x = R.x0; x < R.x1; x += 40) { // Pistenbelag in 40-m-Stücken
    const w = Math.min(40, R.x1 - x);
    P(x + w / 2, y + 0.04, R.z, w + 0.2, 0.08, R.w, 0x3a3c40);
  }
  for (let x = R.x0 + 15; x < R.x1 - 15; x += 16) P(x, y + 0.1, R.z, 7, 0.02, 0.45, 0xf0f0f0); // Mittellinie
  for (const [ex, dir] of [[R.x0 + 2, 1], [R.x1 - 2, -1]] as const) for (let k = -3; k <= 3; k++) if (k) P(ex + dir * 4, y + 0.1, R.z + k * 2.2, 8, 0.02, 0.9, 0xf0f0f0);
  for (let x = R.x0; x <= R.x1; x += 25) for (const sd of [-1, 1]) if (mine(x, R.z)) // Randfeuer
    data.glows.push({ x, y: y + 0.15, z: R.z + sd * (R.w / 2 + 0.8), w: 0.35, h: 0.2, d: 0.35, color: 0xfff2c0 });
  // Rollweg und Vorfeld vor dem Hangar
  P(-1170, y + 0.05, -100, 8, 0.07, 28, 0x34363b);
  P(-1170, y + 0.05, -76, 90, 0.07, 26, 0x3a3c41);
  // Hangar mit Tor, Mini-Tower mit Beleuchtung
  const hx = -1135, hz = -50;
  if (mine(hx, hz)) {
    data.buildings.push({ x: hx, z: hz, w: 34, d: 22, h: 9, color: 0xb8bcc0, y });
    data.gables.push({ x: hx, z: hz, w: 35, d: 23, y: y + 9, h: 3.2, rot: 1, color: 0x6a7077 });
    data.trims.push({ x: hx, z: hz, w: 34.4, d: 22.4, y, h: 1, color: 0x6a7077 });
    data.labels.push({ x: hx, y: y + 8, z: hz + 11.2, ry: 0, w: 8, h: 1.1, text: 'STADTFLUGPLATZ', style: 'poster' });
  }
  P(-1135, y, -38.8, 20, 7.5, 0.2, 0x4a5058); // Hallentor
  const tx = -1205, tz = -60;
  if (mine(tx, tz)) {
    data.buildings.push({ x: tx, z: tz, w: 5, d: 5, h: 12, color: 0xc9ccd0, y });
    data.trims.push({ x: tx, z: tz, w: 7.5, d: 7.5, y: y + 12, h: 2.4, color: 0x3d6a8a });
    data.glows.push({ x: tx, y: y + 15.2, z: tz, w: 0.7, h: 0.5, d: 0.7, color: 0xff3b2a });
  }
  // Hubschrauberplatz
  const hp = FIELD_HELIPAD;
  P(hp.x, y + 0.05, hp.z, 16, 0.07, 16, 0x5c5f64); P(hp.x, y + 0.12, hp.z, 11, 0.02, 11, 0xe6e0c8);
  if (mine(hp.x, hp.z)) data.labels.push({ x: hp.x, y: y + 0.2, z: hp.z, ry: 0, w: 4.5, h: 4.5, text: 'H', style: 'parking' });
  // Leben auf dem Platz: Windsack, Tankstelle für Flugbenzin, Leitkegel am Rollweg, Reifenstapel und Werkbank am Hangar
  const wx = -1260, wz = -150; // Windsack am Pistenrand, Mast und gestreifter Kegel (Fahne nach Westen)
  P(wx, y, wz, 0.18, 7, 0.18, 0xd8d8d8, 'cyl');
  for (let k = 0; k < 4; k++) P(wx - 0.35 - k * 0.6, y + 6.6 - k * 0.07, wz, 0.6, 0.62 - k * 0.1, 0.62 - k * 0.1, k % 2 ? 0xf2f2f2 : 0xe8601c);
  const fx = -1190, fz = -62; // Flugbenzin-Zapfsäule mit Tank
  P(fx, y, fz, 1.1, 1.8, 0.7, 0xc0392b); P(fx, y + 1.8, fz, 1.2, 0.12, 0.8, 0x8e2b20); P(fx + 2.4, y, fz, 2.4, 1.5, 1.5, 0xd6d6d6, 'cyl');
  for (const cz of [-91, -97, -103, -109]) P(-1166.5, y, cz, 0.45, 0.7, 0.45, 0xff6a1a, 'cone'); // Leitkegel am Rollweg
  for (let k = 0; k < 3; k++) P(-1112, y + k * 0.42, -72, 1.1, 0.4, 1.1, 0x222426, 'cyl'); // Reifenstapel
  P(-1120, y, -70.5, 2.4, 0.9, 0.8, 0x6a7077); P(-1120, y + 0.9, -70.5, 2.5, 0.06, 0.9, 0x8a6a42); // Werkbank
  for (const c of [{ x: wx, z: wz, r: 0.3, h: 7 }, { x: fx, z: fz, r: 0.7, h: 1.8 }, { x: fx + 2.4, z: fz, r: 1.1, h: 1.5 }, { x: -1120, z: -70.5, r: 1, h: 0.9 }]) if (mine(c.x, c.z)) data.colliders.push({ ...c, y });
}
