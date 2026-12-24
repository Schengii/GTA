import { playTower, sandbox, swingSet, withModel } from './playground';
import { DOOR_GLASS, PANE_COLOR } from './dims';
import type { ChunkData } from './city';
import { OP, OP_REACH, profileAt } from './overpass';
import { nextSign } from './roadSigns';
import { facing, sharedSpecial, special } from './specials';
import { hashCoords } from './rng';
import { houseSeed } from './houseLook';

/** Gehwegniveau (gleicher Wert wie SIDEWALK_H in city.ts, hier dupliziert wegen Importzyklus). */
const H = 0.25;

type Ctx = { data: ChunkData; rnd: () => number };
const P = (c: Ctx, x: number, y: number, z: number, w: number, h: number, d: number, color: number) => c.data.props.push({ x, y, z, w, h, d, color });
const T = (c: Ctx, x: number, y: number, z: number, w: number, h: number, d: number, color: number) => c.data.trims.push({ x, z, w, d, y, h, color });
const label = (c: Ctx, x: number, y: number, z: number, ry: number, w: number, text: string) => c.data.labels.push({ x, y, z, ry, w, h: w / Math.max(5, text.length * 0.62), text, style: 'poster' });
export type StationKind = 'police' | 'hospital' | 'prison' | 'school' | 'military' | 'airport' | 'fire' | 'ems' | 'fbi';
const mark = (c: Ctx, x: number, z: number, big: boolean, kind: StationKind) => {
  c.data.stations = c.data.stations ?? [];
  c.data.stations.push({ x, z, big, kind });
};

/** Niedriger Zaun (Pfosten + zwei Latten) um ein Rechteck, an einer Seite offen (Tor). gate: 0 = +x, 1 = -x, 2 = +z, 3 = -z. */
function fenceRect(c: Ctx, cx: number, cz: number, w: number, d: number, gate: number, color = 0xd8d2c4, hgt = 1.1) {
  const gap = 3.2;
  const run = (x0: number, z0: number, len: number, alongX: boolean, side: number) => {
    const seg = (s: number, l: number) => { // Latten für das Teilstück [s, s+l]
      if (l <= 0.1) return;
      const n0 = c.data.props.length, posts: { x: number; z: number }[] = [];
      const mx = alongX ? x0 + s + l / 2 : x0, mz = alongX ? z0 : z0 + s + l / 2;
      P(c, mx, H + hgt * 0.35, mz, alongX ? l : 0.06, 0.07, alongX ? 0.06 : l, color);
      P(c, mx, H + hgt * 0.8, mz, alongX ? l : 0.06, 0.07, alongX ? 0.06 : l, color);
      const n = Math.max(1, Math.round(l / 2.2));
      for (let k = 0; k <= n; k++) {
        const t = s + (l * k) / n;
        P(c, alongX ? x0 + t : x0, H, alongX ? z0 : z0 + t, 0.1, hgt, 0.1, color);
        posts.push({ x: alongX ? x0 + t : x0, z: alongX ? z0 : z0 + t });
      }
      for (const p of posts) c.data.colliders.push({ x: p.x, z: p.z, r: 0.3, h: hgt, br: [n0, c.data.props.length] }); // Zaunfeld: zerbricht als Ganzes
    };
    if (side === gate) { const a = (len - gap) / 2; seg(0, a); seg(len - a, a); } else seg(0, len);
  };
  run(cx - w / 2, cz - d / 2, w, true, 3);
  run(cx - w / 2, cz + d / 2, w, true, 2);
  run(cx - w / 2, cz - d / 2, d, false, 1);
  run(cx + w / 2, cz - d / 2, d, false, 0);
}

const tree = (c: Ctx, x: number, z: number, s = 0.9) => c.data.trees.push({ x, z, s, kind: c.rnd() < 0.5 ? 1 : 0 });

/** Schrottplatz: hoher Zaun mit Tor zur Straße (lz = 1: Tor nach +z, sonst -z), Autopressen-Stapel, Kran, Bürocontainer und Schild. */
export function addScrapyard(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, lz: number) {
  const c: Ctx = { data, rnd };
  const out = lz === 1 ? 1 : -1; // Richtung zur Straße
  fenceRect(c, cx, cz, size - 1, size - 1, lz === 1 ? 2 : 3, 0x6a6e74, 2.2);
  P(c, cx, H, cz, size - 2, 0.04, size - 2, 0x4a4743); // Schotterboden
  // Stapel ausgeschlachteter Autos, Kran, Schrotthaufen und Reifen zeichnet world/lotScene.ts; hier stehen die Hindernisse
  const stacks: [number, number, number][] = [[-6, -out * 3], [-1, -out * 6], [5, -out * 3]].map(([dx, dz]) => [dx, dz, 2 + Math.floor(rnd() * 3)]);
  for (const [dx, dz, n] of stacks) data.colliders.push({ x: cx + dx, z: cz + dz, r: 2.0, h: 0.8 * n });
  data.colliders.push({ x: cx + 8, z: cz - out * 8, r: 0.9, h: 9 }, { x: cx + 1, z: cz - out * 8.2, r: 1.0, h: 1.2 });
  data.sites.push({ kind: 'scrap', x: cx, z: cz, w: size - 2, d: size - 2, seed: 1 + Math.floor(rnd() * 1e6), out, stacks });
  // Bürocontainer am Tor
  data.buildings.push({ x: cx - 7, z: cz + out * (size / 2 - 3), w: 5.6, d: 5.2, h: 2.6, color: 0x3a6a9a });
  data.labels.push({ x: cx, y: H + 3.1, z: cz + out * (size / 2 + 0.1), ry: out > 0 ? 0 : Math.PI, w: 7, h: 1.1, text: 'SCHROTTPLATZ', style: 'poster' });
  data.glows.push({ x: cx + 4, y: H + 9.4, z: cz - out * 8, w: 0.4, h: 0.4, d: 0.4, color: 0xff6a1a });
}

/** Wohnhaus mit Garten und Zaun auf einem Grundstück. */
export function addGardenHouse(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const wall = [0xe6d9c0, 0xd9b99a, 0xc9d4c0, 0xe9e2d6][Math.floor(rnd() * 4)];
  rnd(); // früher die Dachfarbe: der Zufallsstrom bleibt gleich
  const hw = 9 + rnd() * 2, hd = 7 + rnd() * 2, back = cz - size / 2 + hd / 2 + 2.5;
  const look = Math.floor(houseSeed(cx, cz, 5) * 2.999); // Landhaus, Fachwerk oder Bungalow
  const own = special(data, { model: `Gartenhaus-${'ABC'[look]}`, x: cx, y: H, z: back, ry: 0, sx: hw / 10, sz: hd / 8, color: wall }, () => {
    data.buildings.push({ x: cx, z: back, w: hw, d: hd, h: 4.2, color: wall });
    if (look < 2) data.gables.push({ x: cx, z: back, w: hw + 0.6, d: hd + 0.6, y: H + 4.2, h: 2.6 + look, rot: 0, color: [0x9a4a38, 0x7c4030][look] });
    else T(c, cx, H + 3.4, back, hw + 1.2, 0.22, hd + 1.2, 0x3a3f45);
  { const fz = back + hd / 2; T(c, cx, H, fz + 0.06, 1.3, 2.4, 0.16, 0x5a3a22); data.shops.push({ x: cx, z: fz + 0.9, nx: 0, nz: 1, kind: 'house' }); } // Haustür
  });
  fenceRect(c, cx, cz, size - 1, size - 1, 2);
  P(c, cx, H, cz + 1.5, size - 3, 0.04, size - hd - 6, 0x3e5f33); // Rasen
  P(c, cx, H, cz + size / 2 - 3.5, 1.6, 0.03, 7, 0xb9ad98); // Gartenweg zum Tor
  for (let k = 0; k < 6; k++) P(c, cx - size / 2 + 3 + k * 2.2, H, back + hd / 2 + 1.4, 0.9, 0.35, 0.9, [0xe0507a, 0xf2c200, 0xffffff, 0xb455e0][k % 4]), c.data.props.at(-1)!.sp = own; // Blumenbeet
  tree(c, cx - size / 2 + 3.2, cz + 2 + rnd() * 3);
  if (rnd() < 0.6) tree(c, cx + size / 2 - 3.2, cz + rnd() * 5);
  if (rnd() < 0.5) special(data, { model: 'Schuppen', x: cx + size / 2 - 3, y: H, z: back + 1, ry: 0, color: 0x8a6a48 }, () => { P(c, cx + size / 2 - 3, H, back + 1, 2.2, 2, 2, 0x8a6a48); P(c, cx + size / 2 - 3, H + 2, back + 1, 2.6, 0.2, 2.6, 0x4a4f55); }); // Geräteschuppen
}

/** Schule: Backsteinbau mit Schulhof, Zaun, Fahnenmast. */
export function addSchool(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const bz = cz - size / 2 + 5.5;
  const own = special(data, { model: 'Schule', x: cx, y: H, z: bz, ry: 0, color: 0xb5523a }, () => {
  data.buildings.push({ x: cx, z: bz, w: size - 5, d: 9, h: 9, color: 0xb5523a });
  T(c, cx, H + 4.2, bz, size - 4.6, 0.5, 9.4, 0xe8dcc8); T(c, cx, H + 9 - 0.4, bz, size - 4.4, 0.4, 9.4, 0xe8dcc8);
  T(c, cx, H, bz, size - 4.6, 0.8, 9.4, 0x6a3a2a);
  data.roofs.push({ x: cx, z: bz, w: 3, d: 3, h: 3.5, y: H + 9 }); // Uhrenturm
  });
  label(c, cx, H + 6.2, bz + 4.56, 0, 7, 'SCHULE'); label(c, cx + (size - 5) / 2 + 0.06, H + 6.2, bz, Math.PI / 2, 5, 'SCHULE');
  fenceRect(c, cx, cz, size - 1, size - 1, 2, 0x4a5a6a, 1.6);
  P(c, cx, H, cz + 5, size - 4, 0.04, size - 15, 0xb8b2a6); // Hof
  P(c, cx, H + 0.04, cz + 5, 0.08, 0.01, size - 15, 0xffffff); P(c, cx, H + 0.04, cz + 5, size - 4, 0.01, 0.08, 0xffffff);
  P(c, cx - size / 2 + 3, H, cz + size / 2 - 3, 0.15, 7, 0.15, 0xcfd2d6); P(c, cx - size / 2 + 3.5, H + 6.2, cz + size / 2 - 3, 1, 0.7, 0.04, 0xc9302c); // Fahne
  withModel(data, 'Basketballkorb', cx + size / 2 - 4, H + 0.04, cz + 3, 0, (b) => { b(0, 0, -0.55, 0.14, 3.2, 0.14, 0x3a3f45); b(0, 2.88, 0, 1.5, 0.95, 0.05, 0xb4b4b2); b(0, 3.02, 0.3, 0.45, 0.04, 0.45, 0xc0541c, 'cyl'); });
  data.colliders.push({ x: cx + size / 2 - 4, z: cz + 2.45, r: 0.2, h: 3 });
  tree(c, cx - size / 2 + 3, cz + 2); tree(c, cx + size / 2 - 3, cz - 1);
  T(c, cx + 3, H, bz + 4.56, 2.2, 3.0, 0.16, 0x3a4a56); data.trims.at(-1)!.sp = own; data.shops.push({ x: cx + 3, z: bz + 5.4, nx: 0, nz: 1, kind: 'school', sp: own }); // Haupteingang
  mark(c, cx, cz, false, 'school');
}

/** Kindergarten: kleiner bunter Bau mit Spielplatz. */
export function addKindergarten(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const bz = cz - size / 2 + 4.5, col = [0xf2c14e, 0x7fc8a9, 0xf08a9c, 0x8ab6f0][Math.floor(rnd() * 4)];
  special(data, { model: 'Kindergarten', x: cx, y: H, z: bz, ry: 0, color: col }, () => {
  data.buildings.push({ x: cx, z: bz, w: 13, d: 7, h: 4, color: col });
  data.gables.push({ x: cx, z: bz, w: 13.6, d: 7.6, y: H + 4, h: 1.8, rot: 0, color: 0xc9473a });
  T(c, cx, H, bz, 13.3, 0.6, 7.3, 0x6a6f76);
  label(c, cx, H + 3, bz + 3.56, 0, 6, 'KINDERGARTEN');
  T(c, cx + 4, H, bz + 3.56, 1.6, 2.4, 0.16, 0x7a4a2a); data.shops.push({ x: cx + 4, z: bz + 4.4, nx: 0, nz: 1, kind: 'kinder' }); // Eingang
  });
  fenceRect(c, cx, cz, size - 1, size - 1, 2, 0xf2c200, 1.0);
  P(c, cx, H, cz + 4, size - 4, 0.04, size - 11, 0xd9c28c); // Sandboden
  sandbox(data, cx - 4, H + 0.04, cz + 3.4); playTower(data, cx + 1.2, H + 0.04, cz + 2.6); swingSet(data, cx + 4.6, H + 0.04, cz + 6.2);
  tree(c, cx - size / 2 + 2.6, cz + 5); tree(c, cx + size / 2 - 2.6, cz - 2);
}

/** Kirche: Kirchenschiff mit Satteldach, Glockenturm mit Spitze und Kreuz, Vorplatz mit Bäumen; Eingang im Turm (+z). */
export function addChurch(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const bz = cz - 3, nd = 17, front = bz + nd / 2, tz = front - 1.0, stone = [0xe6dfd0, 0xd8d0be, 0xcfc8b8][Math.floor(rnd() * 3)];
  special(data, { model: 'Kirche', x: cx, y: H, z: bz, ry: 0, color: stone }, () => {
  data.buildings.push({ x: cx, z: bz, w: 10, d: nd, h: 8, color: stone });
  data.gables.push({ x: cx, z: bz, w: 10.6, d: nd + 0.6, y: H + 8, h: 3.2, rot: 0, color: 0x7a4a3a });
  data.buildings.push({ x: cx, z: tz, w: 5.4, d: 5.4, h: 15, color: stone });
  data.gables.push({ x: cx, z: tz, w: 5.8, d: 5.8, y: H + 15, h: 5.5, rot: 0, color: 0x4a4e58 });
  P(c, cx, H + 20.5, tz, 0.18, 1.6, 0.18, 0xd8b23a); P(c, cx, H + 21.1, tz, 0.9, 0.18, 0.18, 0xd8b23a); // Kreuz
  T(c, cx, H, bz, 10.3, 0.5, nd + 0.3, 0x8a8478);
  label(c, cx, H + 5.2, tz + 2.76, 0, 5, 'KIRCHE');
  T(c, cx, H, tz + 2.76, 1.9, 2.8, 0.16, 0x5a3a22); data.shops.push({ x: cx, z: tz + 3.6, nx: 0, nz: 1, kind: 'church' }); // Eingang im Turm
  });
  P(c, cx, H, tz + 4.9, 5, 0.04, 3.4, 0xb8b2a4); // Vorplatz
  tree(c, cx - size / 2 + 2.6, cz + 7); tree(c, cx + size / 2 - 2.6, cz + 7); tree(c, cx - size / 2 + 2.6, cz - 9); tree(c, cx + size / 2 - 2.6, cz - 9);
}

/** Bibliothek: flacher Backsteinbau mit Säulenvorbau und Treppe, Eingang vorn (+z). */
export function addLibrary(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const bz = cz - 2, d = 12, front = bz + d / 2, brick = [0xa8604a, 0x9a5a48, 0xb06a52][Math.floor(rnd() * 3)];
  special(data, { model: 'Bibliothek', x: cx, y: H, z: bz, ry: 0, color: brick }, () => {
  data.buildings.push({ x: cx, z: bz, w: 15, d, h: 7, color: brick });
  T(c, cx, H + 7, bz, 15.6, 0.5, d + 0.6, 0x6a6a70);
  T(c, cx, H, bz, 15.3, 0.5, d + 0.3, 0x8a8478);
  for (const dx of [-3, -1, 1, 3]) T(c, cx + dx, H, front + 1.2, 0.5, 6, 0.5, 0xe6dfd0); // Säulen
  T(c, cx, H + 6, front + 1.2, 8, 0.7, 2.2, 0xe6dfd0); // Gebälk über dem Eingang
  label(c, cx, H + 6.4, front + 2.35, 0, 7, 'BIBLIOTHEK');
  T(c, cx, H, front + 0.1, 1.9, 2.8, 0.16, 0x5a3a22); data.shops.push({ x: cx, z: front + 1.9, nx: 0, nz: 1, kind: 'library' }); // Eingang
  P(c, cx, H, front + 2.6, 8, 0.12, 1.4, 0xb8b2a4); // Stufen
  });
  P(c, cx, H, front + 6, size - 6, 0.04, 4, 0xb8b2a4); // Vorplatz
  tree(c, cx - size / 2 + 2.6, cz + 8); tree(c, cx + size / 2 - 2.6, cz + 8);
}

/** Café: kleines Eckhaus mit Markise, Terrasse mit Tischen und Sonnenschirmen, Eingang vorn (+z). */
export function addCafe(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const bz = cz - 5, d = 8, front = bz + d / 2, wall = [0xe8d2a8, 0xd9b48a, 0xc9d4b0][Math.floor(rnd() * 3)], awn = 0x2f7a4a; rnd(); // früher Farbe der Markise: der Zufallsstrom bleibt gleich
  const own = special(data, { model: 'Cafe', x: cx, y: H, z: bz, ry: 0, color: wall }, () => {
  data.buildings.push({ x: cx, z: bz, w: 11, d, h: 4.2, color: wall });
  T(c, cx, H + 4.2, bz, 11.6, 0.4, d + 0.6, 0x5a4a3a);
  T(c, cx - 1.8, H + 3.0, front + 0.6, 5.6, 0.12, 1.2, awn); // Markise
  });
  label(c, cx, H + 3.7, front + 0.06, 0, 4.5, 'CAFÉ');
  T(c, cx + 2.5, H, front + 0.1, 1.5, 2.5, 0.16, 0x5a3a22); data.trims.at(-1)!.sp = own; data.shops.push({ x: cx + 2.5, z: front + 1.9, nx: 0, nz: 1, kind: 'cafe', sp: own }); // Eingang
  for (const dx of [-3.5, -1, 5]) { // Terrasse: Tisch, zwei Stühle, Schirm
    P(c, cx + dx, H + 0.7, front + 3.2, 0.9, 0.06, 0.9, 0xe6dfd0); P(c, cx + dx, H, front + 3.2, 0.1, 0.7, 0.1, 0x555555);
    P(c, cx + dx - 0.8, H, front + 3.2, 0.4, 0.45, 0.4, 0x6a4a2a); P(c, cx + dx + 0.8, H, front + 3.2, 0.4, 0.45, 0.4, 0x6a4a2a);
    P(c, cx + dx, H + 2.2, front + 3.2, 0.06, 1.5, 0.06, 0x555555); P(c, cx + dx, H + 2.95, front + 3.2, 2.0, 0.08, 2.0, awn);
    for (const p of data.props.slice(-6)) p.sp = own;
  }
  tree(c, cx - size / 2 + 2.6, cz + 8); tree(c, cx + size / 2 - 2.6, cz + 8);
}

/** Fitnessstudio: flacher Bau mit großer Glasfront und Schild, Eingang vorn (+z). */
export function addGym(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const bz = cz - 3, d = 11, front = bz + d / 2, wall = [0x6a7480, 0x5a6a78, 0x7a6a6a][Math.floor(rnd() * 3)];
  special(data, { model: 'Fitness', x: cx, y: H, z: bz, ry: 0, color: wall }, () => {
  data.buildings.push({ x: cx, z: bz, w: 15, d, h: 5.5, color: wall });
  T(c, cx, H + 5.5, bz, 15.6, 0.4, d + 0.6, 0x2a3038);
  T(c, cx - 3, H + 0.3, front + 0.06, 8, 3.2, 0.1, PANE_COLOR); // Glasfront
  T(c, cx + 4.5, H, front + 0.1, 1.9, 2.6, 0.16, 0x2a3038); data.shops.push({ x: cx + 4.5, z: front + 1.9, nx: 0, nz: 1, kind: 'gym' }); // Eingang
  });
  label(c, cx, H + 4.7, front + 0.06, 0, 6, 'FITNESS');
  P(c, cx, H, front + 4.5, size - 6, 0.04, 5, 0x6a6e74); // Parkfläche
  tree(c, cx - size / 2 + 2.6, cz + 8); tree(c, cx + size / 2 - 2.6, cz + 8);
}

/** Büropark: zwei verbundene Glastürme. */
export function addOfficePark(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const h1 = 30 + rnd() * 18, h2 = 18 + rnd() * 8;
  special(data, { model: 'Bueroturm-A', x: cx - 4, y: H, z: cz, ry: Math.PI / 2, sy: h1 / 38, color: 0x6f8fb0 }, () => {
    data.buildings.push({ x: cx - 4, z: cz, w: 11, d: size - 8, h: h1, color: 0x6f8fb0 });
    T(c, cx - 4, H, cz, 11.4, 1.2, size - 7.6, 0x2a3440); T(c, cx - 4, H + h1 - 0.5, cz, 11.4, 0.6, size - 7.6, 0x2a3440);
  });
  const own = special(data, { model: 'Bueroturm-B', x: cx + 5, y: H, z: cz, ry: Math.PI / 2, sy: h2 / 22, color: 0x89a4bf }, () => {
    data.buildings.push({ x: cx + 5, z: cz, w: 9, d: size - 8, h: h2, color: 0x89a4bf });
    T(c, cx + 5, H, cz, 9.4, 1.2, size - 7.6, 0x2a3440);
  });
  data.antennas.push({ x: cx - 4, z: cz, y: H + h1, h: 8 });
  label(c, cx + 9.56, H + 5.5, cz, Math.PI / 2, 7, 'BÜROPARK');
  T(c, cx + 9.56, H, cz + 4, 0.16, 3.0, 2.6, 0x2a3440); data.trims.at(-1)!.sp = own; data.shops.push({ x: cx + 10.4, z: cz + 4, nx: 1, nz: 0, kind: 'office', sp: own }); // Haupteingang
  P(c, cx, H, cz + size / 2 - 1.8, size - 2, 0.05, 2.4, 0x6a6e74); // Zufahrt
  tree(c, cx - size / 2 + 2, cz - size / 2 + 2); tree(c, cx + size / 2 - 2, cz - size / 2 + 2);
}

/** Immobilienmakler: kleines Büro mit gelbem Schild und Schaufenster; side = Seite (-1/+1 in x), an der die Straße liegt. */
export function addRealtor(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, side: number) {
  const c: Ctx = { data, rnd };
  const bw = 9, bd = 13, h = 7;
  const bx = cx + side * (size / 2 - 6.5 - 0.5);
  const fx = bx + side * (bw / 2); // Fassade zur Straße
  special(data, { model: 'Makler', x: bx, y: H, z: cz, ...facing(side), color: 0xe9e2d0 }, () => {
  data.buildings.push({ x: bx, z: cz, w: bw, d: bd, h, color: 0xe9e2d0 });
  T(c, bx, H, cz, bw + 0.3, 1.1, bd + 0.3, 0x8a7a4a); T(c, bx, H + h - 0.5, cz, bw + 0.4, 0.6, bd + 0.4, 0xc9a227);
  T(c, fx + side * 0.1, H + 1.1, cz + 3.4, 0.2, 2.4, 4.2, PANE_COLOR); // Schaufenster
  T(c, fx + side * 0.1, H, cz - 2.6, 0.3, 3.2, 3.0, 0x3a4a56); // Tür
  T(c, fx + side * 0.2, H + 3.3, cz - 2.6, 0.6, 0.35, 4.4, 0xe8c64a);
  data.shops.push({ x: fx + side * 1.2, z: cz - 2.6, nx: side, nz: 0, kind: 'realtor' });
  data.glows.push({ x: fx + side * 0.4, y: H + h + 2.2, z: cz, w: 0.5, h: 0.5, d: 0.5, color: 0xffd23a });
  T(c, bx, H + h, cz, 0.3, 2.2, 0.3, 0xe8c64a); // Mast mit Leuchte
  });
  data.labels.push({ x: fx + side * 0.07, y: H + 5.2, z: cz, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, w: 8, h: 1.2, text: 'IMMOBILIEN', style: 'poster' });
  P(c, cx - side * (size / 2 - 3), H, cz, 2.4, 0.05, size - 4, 0x6a6e74); // Hof
  tree(c, cx - side * 3, cz - size / 2 + 2);
}

/** Bank: Steinbau mit Säulen und Schild, zwei Geldautomaten an der Fassade. */
export function addBank(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, side: number) {
  const c: Ctx = { data, rnd };
  const bw = 10, bd = 15, h = 9;
  const bx = cx + side * (size / 2 - 7 - 0.5);
  const fx = bx + side * (bw / 2); // Fassade zur Straße
  special(data, { model: 'Bankhaus', x: bx, y: H, z: cz, ...facing(side), color: 0xd6dbd4 }, () => {
  data.buildings.push({ x: bx, z: cz, w: bw, d: bd, h, color: 0xd6dbd4 });
  T(c, bx, H, cz, bw + 0.3, 1.1, bd + 0.3, 0x5d6a60); T(c, bx, H + h - 0.6, cz, bw + 0.5, 0.7, bd + 0.5, 0x2e9e5b);
  for (const dz of [-5.4, -2.6, 2.6, 5.4]) T(c, fx + side * 0.3, H, cz + dz, 0.6, h - 0.8, 0.6, 0xe9ece6); // Säulen
  T(c, fx + side * 0.1, H, cz, 0.3, 3.2, 3.0, 0x3a4a56); // Tür
  T(c, fx + side * 0.25, H + 3.3, cz, 0.7, 0.4, 5.2, 0x2e9e5b);
  data.shops.push({ x: fx + side * 1.4, z: cz, nx: side, nz: 0, kind: 'bank' });
  data.glows.push({ x: fx + side * 0.5, y: H + h + 1.6, z: cz, w: 0.5, h: 0.5, d: 0.5, color: 0x58f08a });
  });
  data.labels.push({ x: fx + side * 0.07, y: H + 6.0, z: cz, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, w: 6, h: 1.2, text: 'BANK', style: 'poster' });
  P(c, cx - side * (size / 2 - 3), H, cz, 2.4, 0.05, size - 4, 0x6a6e74);
  // Geldautomaten links und rechts der Tür
  data.atms = data.atms ?? [];
  for (const dz of [-8.2, 8.2]) {
    const ax = fx + side * 0.5;
    P(c, ax, H, cz + dz, 0.5, 1.9, 1.0, 0x2a2f36);
    data.glows.push({ x: ax + side * 0.28, y: H + 1.3, z: cz + dz, w: 0.05, h: 0.45, d: 0.7, color: 0x40d070 });
    data.colliders.push({ x: ax, z: cz + dz, r: 0.6, h: 1.9 });
    data.atms.push({ x: ax + side * 1.1, z: cz + dz, nx: side, nz: 0 });
  }
}

/** Hotel: hohes Haus mit Säulen, Schild und Rezeption (Tür an der Straßenseite). */
export function addHotel(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, side: number) {
  const c: Ctx = { data, rnd };
  const bw = 12, bd = 18, h = 24;
  const bx = cx + side * (size / 2 - 8 - 0.5);
  const fx = bx + side * (bw / 2); // Fassade zur Straße
  special(data, { model: 'Hotel', x: bx, y: H, z: cz, ...facing(side), color: 0xe6d8bf }, () => {
  data.buildings.push({ x: bx, z: cz, w: bw, d: bd, h, color: 0xe6d8bf });
  T(c, bx, H, cz, bw + 0.3, 1.4, bd + 0.3, 0x6a4a8a); T(c, bx, H + h - 0.8, cz, bw + 0.6, 0.9, bd + 0.6, 0xb57edc);
  T(c, bx, H + 8, cz, bw + 0.3, 0.5, bd + 0.3, 0x6a4a8a);
  T(c, fx + side * 0.1, H, cz, 0.3, 3.4, 3.2, 0x3a4a56); // Tür
  T(c, fx + side * 1.2, H + 3.5, cz, 2.4, 0.3, 6.0, 0xb57edc); // Vordach
  for (const dz of [-3, 3]) T(c, fx + side * 2.2, H, cz + dz, 0.4, 3.5, 0.4, 0xe9e2f0); // Pfosten
  data.shops.push({ x: fx + side * 1.4, z: cz, nx: side, nz: 0, kind: 'hotel' });
  data.glows.push({ x: fx + side * 0.5, y: H + h + 1.6, z: cz, w: 0.6, h: 0.6, d: 0.6, color: 0xd9a8ff });
  });
  data.labels.push({ x: fx + side * 0.07, y: H + h - 4, z: cz, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, w: 8, h: 1.6, text: 'HOTEL', style: 'poster' });
  P(c, cx - side * (size / 2 - 3), H, cz, 2.4, 0.05, size - 4, 0x6a6e74);
}

/** Juwelier: schmaler Laden mit Goldschild, Schaufenster und Sicherheitsgitter. */
export function addJewelry(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, side: number) {
  const c: Ctx = { data, rnd };
  const bw = 8, bd = 12, h = 6;
  const bx = cx + side * (size / 2 - 5.5 - 0.5);
  const fx = bx + side * (bw / 2); // Fassade zur Straße
  special(data, { model: 'Juwelier', x: bx, y: H, z: cz, ...facing(side), color: 0xe8e4dc }, () => {
  data.buildings.push({ x: bx, z: cz, w: bw, d: bd, h, color: 0xe8e4dc });
  T(c, bx, H, cz, bw + 0.3, 1.0, bd + 0.3, 0x3a3a42); T(c, bx, H + h - 0.5, cz, bw + 0.4, 0.6, bd + 0.4, 0xc9a227);
  T(c, fx + side * 0.1, H + 1.0, cz + 3.0, 0.2, 2.2, 4.4, PANE_COLOR); // Schaufenster
  T(c, fx + side * 0.25, H + 1.0, cz + 3.0, 0.1, 2.2, 0.15, 0xc9a227); T(c, fx + side * 0.25, H + 2.1, cz + 3.0, 0.1, 0.12, 4.4, 0xc9a227); // Gitter
  T(c, fx + side * 0.1, H, cz - 3.0, 0.3, 3.0, 2.6, 0x2a2a32); // Tür
  T(c, fx + side * 0.2, H + 3.1, cz, 0.6, 0.4, 7.0, 0xc9a227);
  data.shops.push({ x: fx + side * 1.3, z: cz - 3.0, nx: side, nz: 0, kind: 'jewelry' });
  data.glows.push({ x: fx + side * 0.4, y: H + h + 1.2, z: cz, w: 0.5, h: 0.5, d: 0.5, color: 0xffe27a });
  });
  data.labels.push({ x: fx + side * 0.07, y: H + 4.6, z: cz, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, w: 7, h: 1.2, text: 'JUWELIER', style: 'poster' });
  P(c, cx - side * (size / 2 - 3), H, cz, 2.4, 0.05, size - 4, 0x6a6e74);
}

/**
 * Feuerwache oder Rettungswache: Hallenhaus mit drei Rolltoren (Lamellen, Fensterband, Torlampen), Pilastern, Schild und Vorplatz.
 * Die Feuerwache hat zusätzlich Schlauchturm, Mannschaftstür mit Innenraum (`kind: 'fire'`), Fahnenmast, Hydrant und Dachaufbauten.
 * Ohne Aufrufe von `rnd`: die Details dürfen die übrige Stadt nicht verschieben.
 */
export function addEmergencyStation(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, side: number, kind: 'fire' | 'ems') {
  const c: Ctx = { data, rnd };
  const bw = 12, bd = 22, h = 7;
  const fire = kind === 'fire';
  const main = fire ? 0x7a1a16 : 0xdfe4e8, accent = fire ? 0xf2f2f2 : 0xe8453c;
  const bx = cx + side * (size / 2 - 7 - 0.5);
  const fx = bx + side * (bw / 2); // Fassade zur Straße
  const ry = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  const own = special(data, { model: fire ? 'Feuerwache' : 'Rettungswache', x: bx, y: H, z: cz, ...facing(side), color: fire ? 0xe2594a : 0xe9edf0 }, () => {
  data.buildings.push({ x: bx, z: cz, w: bw, d: bd, h, color: fire ? 0xe2594a : 0xfafcfd });
  T(c, bx, H, cz, bw + 0.3, 1.0, bd + 0.3, main); T(c, bx, H + h - 0.7, cz, bw + 0.5, 0.8, bd + 0.5, main);
  T(c, bx, H + h * 0.55, cz, bw + 0.4, 0.8, bd + 0.4, accent); // Farbband rund um das Haus (Rettung rot, Feuerwehr weiß)
  for (const dz of [-6.5, 0, 6.5]) { // Rolltore: Rahmen, Torblatt mit Lamellenfugen und Fensterband, Blende, Warnlampe
    T(c, fx + side * 0.08, H, cz + dz, 0.3, 3.95, 5.5, 0xe9ecef); // Torrahmen
    T(c, fx + side * 0.2, H, cz + dz, 0.3, 3.6, 5.0, fire ? 0x8d9298 : 0x9aa0a6);
    for (let k = 1; k < 6; k++) T(c, fx + side * 0.37, H + k * 0.52 + 0.1, cz + dz, 0.04, 0.05, 4.9, 0x4a4f55); // Lamellenfugen
    for (let k = 0; k < 4; k++) T(c, fx + side * 0.37, H + 2.75, cz + dz - 1.7 + k * 1.13, 0.05, 0.5, 0.95, 0x1c2c3c); // Fensterband im Tor
    T(c, fx + side * 0.2, H + 3.6, cz + dz, 0.2, 0.3, 5.3, accent);
    data.glows.push({ x: fx + side * 0.4, y: H + 3.95, z: cz + dz, w: 0.18, h: 0.18, d: 0.5, color: fire ? 0xff3a2a : 0x5aa8ff });
  }
  for (const dz of [-3.25, 3.25]) T(c, fx + side * 0.16, H, cz + dz, 0.42, h, 0.7, 0xe9ecef); // Pilaster zwischen den Toren
  });
  if (fire) { // Hinweis über den Toren
    data.labels.push({ x: fx + side * 0.07, y: H + 4.5, z: cz, ry, w: 5.6, h: 0.5, text: 'AUSFAHRT FREIHALTEN', style: 'poster' });
  }
  data.labels.push({ x: fx + side * 0.07, y: H + h - 1.7, z: cz, ry, w: fire ? 8.5 : 5.6, h: fire ? 1.2 : 0.9, text: fire ? 'FEUERWEHR' : 'RETTUNGSWACHE', style: 'poster' });
  data.glows.push({ x: bx, y: H + h + 0.4, z: cz, w: 0.6, h: 0.6, d: 0.6, color: fire ? 0xff3a2a : 0x5aa8ff });
  const apronX = cx - side * (size / 2 - 3.5);
  P(c, apronX, H, cz, 9, 0.05, size - 4, 0x55585d); // Vorplatz
  P(c, apronX - side * 4.6, H + 0.04, cz, 0.12, 0.01, size - 5, 0xf2f2f2); // Randlinie
  for (const dz of [-7, 7]) data.parking.push({ x: apronX, z: cz + dz, heading: 0, id: `emg${Math.round(cx)},${Math.round(cz)},${dz}`, seed: 0, model: fire ? 'firetruck' : 'ambulance' }); // Bereitschaftswagen
  // Dach: Klimageräte, Lüfter, Antenne
  const roofY = H + h;
  for (const dz of [-6, 5]) { P(c, bx - side * 2, roofY, cz + dz, 2.4, 0.9, 1.7, 0xb8bcc0); P(c, bx - side * 2, roofY + 0.9, cz + dz, 1.5, 0.06, 1.0, 0x3a3d42); }
  data.props.push({ x: bx + side * 2.5, y: roofY, z: cz - 3, w: 0.07, h: 3.4, d: 0.07, color: 0x8a9096, shape: 'cyl' }, { x: bx + side * 2.5, y: roofY + 3.4, z: cz - 3, w: 0.6, h: 0.05, d: 0.05, color: 0x8a9096, shape: 'cyl' });
  // Mannschaftstür mit Vordach und Leuchte (Eingang in die Wache)
  const dz = 10, dx = fx + side * 0.1;
  T(c, dx, H, cz + dz, 0.22, 2.6, 1.7, 0xe9ecef);
  T(c, dx + side * 0.05, H, cz + dz, 0.3, 2.35, 1.3, fire ? 0x4a1612 : 0xb8322a);
  P(c, fx + side * 0.27, H + 0.1, cz + dz - 0.32, 0.04, 1.6, 0.5, DOOR_GLASS); P(c, fx + side * 0.27, H + 0.1, cz + dz + 0.32, 0.04, 1.6, 0.5, DOOR_GLASS); // Glasfelder
  P(c, fx + side * 0.6, H + 2.65, cz + dz, 1.2, 0.14, 1.9, fire ? 0xc8281c : accent); // Vordach
  data.glows.push({ x: fx + side * 0.5, y: H + 2.45, z: cz + dz, w: 0.2, h: 0.14, d: 1.2, color: 0xfff1d6 });
  data.glows.push({ x: fx + side * 0.3, y: H + 2.95, z: cz + dz + 1.1, w: 0.16, h: 0.3, d: 0.16, color: 0x5aa8ff });
  data.shops.push({ x: fx + side * 1.1, z: cz + dz, nx: side, nz: 0, kind: fire ? 'fire' : 'rescue' });
  if (!fire) { // Rettungswache: Eingang, Leitstellen-Schild, Aussenausstattung
    const dz = 10;
    data.labels.push({ x: fx + side * 0.07, y: H + 3.35, z: cz + dz, ry, w: 1.8, h: 0.4, text: 'EINGANG', style: 'poster' });
    for (const k of [-1, 1]) { data.props.push({ x: fx + side * 1.2, y: H, z: cz + dz + k * 1.5, w: 0.2, h: 0.85, d: 0.2, color: 0xe8453c, shape: 'cyl' }); data.colliders.push({ x: fx + side * 1.2, z: cz + dz + k * 1.5, r: 0.18, h: 0.85 }); } // Poller am Eingang
    // Warnstreifen rot-weiss an der Dachkante und Blaulichtleiste über dem mittleren Tor
    for (let k = 0; k < 14; k++) T(c, bx + side * (bw / 2 + 0.28), H + h - 0.7, cz - 10.4 + k * 1.6, 0.06, 0.82, 0.8, k % 2 ? 0xf2f2f2 : accent);
    T(c, fx + side * 0.45, H + 4.2, cz, 0.3, 0.2, 2.4, 0x2a2e34);
    for (const k of [-0.9, 0.9]) data.glows.push({ x: fx + side * 0.62, y: H + 4.2, z: cz + k, w: 0.12, h: 0.14, d: 0.5, color: 0x5aa8ff });
    // Fahrzeugwaschplatz und Sauerstoff-/Materialcontainer an der Hallenseite
    const sx = bx - side * (bw / 2 + 1.4);
    P(c, sx, H, cz + 4, 2.6, 2.4, 6.0, 0xdfe3e6); P(c, sx, H + 2.4, cz + 4, 2.8, 0.14, 6.2, 0xe8453c); for (const k of [-2, 0, 2]) data.colliders.push({ x: sx, z: cz + 4 + k, r: 0.95, h: 2.5 });
    P(c, sx, H, cz - 5, 1.2, 0.9, 1.2, 0x6a7a6a); P(c, sx, H + 0.9, cz - 5, 1.3, 0.06, 1.3, 0x4a554a); data.colliders.push({ x: sx, z: cz - 5, r: 0.8, h: 1.0 }); // Müllcontainer
    const apronX2 = cx - side * (size / 2 - 3.5);
    for (const dz2 of [-3.5, 0, 3.5]) P(c, apronX2, H + 0.04, cz + dz2, 7.5, 0.01, 0.12, 0xf2f2f2); // Haltelinien der Rettungswagen
    data.labels.push({ x: apronX2, y: H + 0.06, z: cz + 11.5, ry: 0, w: 5.4, h: 1.1, text: 'FREIHALTEN', style: 'ground' });
    // Aussen: Fahrradständer, Bank mit Aschenbecher, Fahne mit Rettungsdienst-Wappen
    for (let k = 0; k < 4; k++) P(c, fx + side * 1.6, H, cz + 12.6 - k * 0.5, 0.6, 0.6, 0.06, 0x9aa0a6);
    P(c, fx + side * 3.0, H, cz - 7.5, 0.5, 0.5, 1.6, 0x8a6a48); P(c, fx + side * 3.25, H + 0.5, cz - 7.5, 0.1, 0.6, 1.6, 0x8a6a48); data.colliders.push({ x: fx + side * 3.0, z: cz - 7.5, r: 0.8, h: 0.6 });
    data.props.push({ x: fx + side * 1.0, y: H, z: cz - 11.4, w: 0.1, h: 7, d: 0.1, color: 0xc8ccd0, shape: 'cyl' }); data.colliders.push({ x: fx + side * 1.0, z: cz - 11.4, r: 0.16, h: 7 });
    P(c, fx + side * 1.0, H + 6.1, cz - 11.9, 0.03, 0.4, 0.9, 0xe8453c); P(c, fx + side * 1.0, H + 5.7, cz - 11.9, 0.03, 0.4, 0.9, 0xf2f2f2);
    data.props.push({ x: fx + side * 1.2, y: H, z: cz + 8.6, w: 0.3, h: 0.7, d: 0.3, color: 0xe8453c, shape: 'hydrant' }); (data.furniture ??= []).push({ model: 'Hydrant', x: fx + side * 1.2, y: H, z: cz + 8.6, ry: side * Math.PI / 2, s: 0.93, br: [data.props.length - 1, data.props.length] }); data.colliders.push({ x: fx + side * 1.2, z: cz + 8.6, r: 0.25, h: 0.7 });
    data.glows.push({ x: fx + side * 0.3, y: H + 3.35, z: cz + dz - 1.1, w: 0.16, h: 0.16, d: 0.16, color: 0xfff1d6 });
  }
  if (fire) {
    // Schlauchturm hinten: Ziegelschaft mit Lichtschlitzen, Kranz und Haube
    const tx = bx - side * (bw / 2 - 1.8), tz = cz - 9.3;
    T(c, tx, roofY - 0.4, tz, 3.2, 9.9, 3.2, 0x8a2c22);
    T(c, tx, roofY + 9.4, tz, 3.7, 0.5, 3.7, 0xe9ecef);
    T(c, tx, roofY + 9.9, tz, 2.4, 0.5, 2.4, 0x5a1612);
    for (const k of [0, 1, 2]) for (const s of [-1, 1]) T(c, tx + side * 1.62, roofY + 1.2 + k * 2.8, tz + s * 0.7, 0.08, 1.3, 0.28, 0x1c2c3c);
    data.glows.push({ x: tx, y: roofY + 10.5, z: tz, w: 0.4, h: 0.4, d: 0.4, color: 0xff3a2a });
    data.labels.push({ x: tx + side * 1.63, y: roofY + 7.8, z: tz, ry, w: 1.9, h: 0.65, text: '112', style: 'poster' });
    // Fahnenmast, Wandhydrant mit Schlauchkasten, Poller
    data.props.push({ x: fx + side * 1.0, y: H, z: cz - 11.4, w: 0.1, h: 7, d: 0.1, color: 0xc8ccd0, shape: 'cyl' }); data.colliders.push({ x: fx + side * 1.0, z: cz - 11.4, r: 0.16, h: 7 });
    P(c, fx + side * 1.0, H + 6.1, cz - 11.9, 0.03, 0.4, 0.9, 0xc8281c); P(c, fx + side * 1.0, H + 5.7, cz - 11.9, 0.03, 0.4, 0.9, 0xf2f2f2);
    P(c, fx + side * 0.25, H + 0.9, cz + 8.1, 0.3, 0.8, 0.5, 0xc8281c); T(c, fx + side * 0.2, H + 1.7, cz + 8.1, 0.12, 0.08, 0.52, 0xf2f2f2); // Schlauchkasten
    data.props.push({ x: fx + side * 1.2, y: H, z: cz + 8.6, w: 0.3, h: 0.7, d: 0.3, color: 0xc8281c, shape: 'hydrant' }); (data.furniture ??= []).push({ model: 'Hydrant', x: fx + side * 1.2, y: H, z: cz + 8.6, ry: side * Math.PI / 2, s: 0.93, br: [data.props.length - 1, data.props.length] }); data.colliders.push({ x: fx + side * 1.2, z: cz + 8.6, r: 0.25, h: 0.7 });
  } else { // Rettungswache: rotes Kreuz an der Fassade über dem Tor
    T(c, fx + side * 0.14, H + 4.6, cz - 9.4, 0.1, 1.2, 0.34, 0xe8453c); T(c, fx + side * 0.14, H + 4.6 + 0.43, cz - 9.4 - 0.43, 0.1, 0.34, 1.2, 0xe8453c);
  }
  const fz = (o: { x: number; z: number }) => Math.abs(o.x - bx) < bw / 2 + 0.5 && Math.abs(o.z - cz) < bd / 2;
  for (const t of data.trims) if (fz(t)) t.sp ??= own;
  for (const p of data.props) if (fz(p) && (p.y >= roofY - 0.5 || p.x === fx + side * 0.27)) p.sp ??= own; // Dachgeräte und Türglas
  data.shops.at(-1)!.sp = own;
  mark(c, bx, cz, false, kind);
}

/**
 * Tankstelle: Kiosk mit Schaufenster und Tür, Dach mit Leuchtfeldern über zwei Zapfinseln (je zwei Säulen mit Display,
 * Zapfpistolen und Schlauch, Anfahrschutz), Preismast, Luftsäule, Kühltruhe, Gasflaschen-Käfig, Mülleimer.
 * Ohne Aufrufe von `rnd`: die Details dürfen die übrige Stadt nicht verschieben.
 */
export function addFuelStation(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, side: number) {
  const c: Ctx = { data, rnd };
  P(c, cx, H, cz, size - 1, 0.04, size - 1, 0x4a4c50); // Asphalt
  const kw = 8, kd = 6, kx = cx - side * (size / 2 - 5), kzz = cz - size / 2 + 5;
  special(data, { model: 'Tankkiosk', x: kx, y: H, z: kzz, ry: 0, mirror: side < 0, color: 0xf0e6d0 }, () => {
  data.buildings.push({ x: kx, z: kzz, w: kw, d: kd, h: 4, color: 0xf0e6d0 });
  T(c, kx, H + 3.4, kzz, kw + 0.6, 0.6, kd + 0.6, 0xe07b1a);
  T(c, kx, H, kzz, kw + 0.3, 0.9, kd + 0.3, 0x8a5a2a);
  data.labels.push({ x: kx, y: H + 3.7, z: kzz + kd / 2 + 0.34, ry: 0, w: 6.5, h: 0.9, text: 'TANKSTELLE', style: 'poster' });
  data.shops.push({ x: kx, z: kzz + kd / 2 + 1.2, nx: 0, nz: 1, kind: 'kiosk' });
  kioskFront(c, kx, kzz + kd / 2, kw, side);
  });
  // Dach über den Zapfsäulen
  const roofY = H + 4.6, pz = cz + 3.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // Dachstützen; keine steht vor der Kiosktür (sonst versperrt sie den Zugang)
    const px = cx + sx * 6, x = Math.abs(px - kx) < 2.4 && sz < 0 ? kx + (sx > 0 ? 1 : -1) * 2.6 : px;
    P(c, x, H, pz + sz * 3.4, 0.5, 4.6, 0.5, 0xd8d8d8); data.colliders.push({ x, z: pz + sz * 3.4, r: 0.4, h: 4.6 });
  }
  special(data, { model: 'Zapfdach', x: cx, y: H, z: pz, ry: 0, color: 0xffffff }, () => {
  P(c, cx, roofY, pz, 14, 0.5, 9.5, 0xe07b1a);
  T(c, cx, roofY - 0.2, pz, 14.2, 0.3, 9.7, 0xf2f2f2);
  T(c, cx, roofY + 0.18, pz, 14.25, 0.12, 9.75, 0xc8161d); // roter Zierstreifen an der Dachblende
  for (const lx of [-4.5, 0, 4.5]) for (const lz of [-2.6, 2.6]) data.glows.push({ x: cx + lx, y: roofY - 0.08, z: pz + lz, w: 2.2, h: 0.06, d: 0.9, color: 0xfff1d6 }); // Leuchtfelder unter dem Dach
  data.pumps = data.pumps ?? [];
  for (const px of [-3, 3]) {
    pumpIsland(c, cx + px, pz);
    for (const sz of [-1, 1]) {
      const zz = pz + sz * 1.7;
      pumpColumn(c, cx + px, zz);
      data.colliders.push({ x: cx + px, z: zz, r: 0.6, h: 1.5 });
      data.pumps.push({ x: cx + px, z: zz + sz * 2.4, col: { x: cx + px, z: zz } });
    }
  }
  });
  data.glows.push({ x: cx, y: roofY + 0.9, z: pz + 4.8, w: 6, h: 0.5, d: 0.1, color: 0xffd23a });
  // Standplätze am Zapfhahn: weiße Markierung auf dem Asphalt
  for (const p of data.pumps ?? []) {
    if (Math.abs(p.x - cx) > 3.5 || Math.abs(p.z - pz) > 5) continue; // nur die dieser Tankstelle
    for (const dz of [-1.1, 1.1]) P(c, p.x, H + 0.04, p.z + dz, 4.4, 0.01, 0.1, 0xe8e8e0);
    for (const dx of [-2.2, 2.2]) P(c, p.x + dx, H + 0.04, p.z, 0.1, 0.01, 2.3, 0xe8e8e0);
  }
  // Preismast an der Einfahrt: Schild mit Preis, Leuchte
  // Preismast an der Einfahrt: Tafel zur Straße hin, zwei Preiszeilen, Leuchtkopf
  const mx = cx + side * (size / 2 - 1.6), mz = cz + size / 2 - 1.2;
  P(c, mx, H, mz, 0.3, 5.2, 0.3, 0x6a7077);
  P(c, mx, H + 4.6, mz, 2.6, 2.4, 0.3, 0x2a2f36);
  T(c, mx, H + 6.95, mz, 2.7, 0.35, 0.36, 0xe07b1a);
  data.labels.push({ x: mx, y: H + 6.2, z: mz + 0.17, ry: 0, w: 2.3, h: 0.8, text: 'SUPER 1,79', style: 'poster' });
  data.labels.push({ x: mx, y: H + 5.25, z: mz + 0.17, ry: 0, w: 2.3, h: 0.8, text: 'DIESEL 1,69', style: 'poster' });
  data.glows.push({ x: mx, y: H + 7.12, z: mz, w: 2.4, h: 0.12, d: 0.3, color: 0xffd23a });
  // Luftsäule und Wasser am Rand, Mülleimer an den Inseln
  const ax = cx + side * (size / 2 - 2.2), az = cz - 1;
  P(c, ax, H, az, 0.5, 1.3, 0.4, 0x2f6fd0);
  P(c, ax, H + 1.3, az, 0.6, 0.35, 0.5, 0xf2f2f2);
  P(c, ax + side * 0.32, H + 0.7, az, 0.08, 0.5, 0.08, 0x1a1a1a); // Schlauch
  data.colliders.push({ x: ax, z: az, r: 0.4, h: 1.6 });
  for (const px of [-3, 3]) {
    data.props.push({ x: cx + px + 0.95, y: H + 0.15, z: pz, w: 0.45, h: 0.8, d: 0.45, color: 0x2e5a3a, shape: 'cyl' });
    data.props.push({ x: cx + px + 0.95, y: H + 0.95, z: pz, w: 0.5, h: 0.06, d: 0.5, color: 0x1e2226, shape: 'cyl' });
  }
  tree(c, cx - side * (size / 2 - 2), cz + size / 2 - 3);
}

/** Zapfinsel: Betonsockel mit gelben Rammschutz-Pollern an beiden Enden. */
function pumpIsland(c: Ctx, x: number, z: number) {
  P(c, x, H, z, 1.5, 0.15, 6.4, 0xbdb8ae);
  T(c, x, H, z, 1.62, 0.16, 6.52, 0x8c8a84); // Bordkante
  for (const sz of [-1, 1]) {
    c.data.props.push({ x, y: H + 0.15, z: z + sz * 3.0, w: 0.22, h: 0.95, d: 0.22, color: 0xf2c200, shape: 'cyl' });
    c.data.props.push({ x, y: H + 0.85, z: z + sz * 3.0, w: 0.24, h: 0.12, d: 0.24, color: 0x1e2226, shape: 'cyl' });
    c.data.colliders.push({ x, z: z + sz * 3.0, r: 0.2, h: 1.1 });
  }
}

/** Zapfsäule auf der Insel: Sockel, roter Korpus, Displays nach beiden Seiten, Zapfpistolen in Halterungen, Schlauch, Leuchtkopf. */
function pumpColumn(c: Ctx, x: number, z: number) {
  const y = H + 0.15;
  P(c, x, y, z, 0.8, 0.2, 1.4, 0x2a2f36); // Sockel
  P(c, x, y + 0.2, z, 0.7, 1.25, 1.3, 0xc8161d); // Korpus
  for (const sx of [-1, 1]) {
    P(c, x + sx * 0.36, y + 0.95, z, 0.03, 0.32, 0.8, 0x13202c); // Display
    P(c, x + sx * 0.365, y + 1.05, z - 0.18, 0.02, 0.1, 0.34, 0x5fe08a); // Ziffern
    P(c, x + sx * 0.37, y + 0.62, z + 0.38, 0.06, 0.16, 0.2, 0x1a1a1a); // Halterung
    P(c, x + sx * 0.41, y + 0.48, z + 0.38, 0.06, 0.24, 0.07, 0x2a2a2a); // Zapfpistole
    P(c, x + sx * 0.39, y + 0.1, z + 0.48, 0.05, 0.55, 0.05, 0x111111); // Schlauch
  }
  P(c, x, y + 1.45, z, 0.72, 0.32, 1.32, 0x2a2f36); // Kopf
  c.data.glows.push({ x, y: y + 1.55, z, w: 0.74, h: 0.14, d: 1.0, color: 0xffd23a });
}

/** Kiosk-Front: Schaufenster links und rechts der Tür, Türrahmen, Öffnungszeiten, Kühltruhe und Gasflaschen-Käfig davor. */
function kioskFront(c: Ctx, x: number, fz: number, w: number, side: number) {
  const z = fz + 0.2; // vor dem Sockel (ragt 0,15 m vor die Fassade)
  for (const sx of [-1, 1]) {
    P(c, x + sx * (w / 4 + 0.35), H + 0.75, z, w / 2 - 1.6, 1.7, 0.08, 0x30485c); // Scheibe
    T(c, x + sx * (w / 4 + 0.35), H + 0.7, z, w / 2 - 1.45, 0.1, 0.12, 0xd8d8d8); // Fensterbank
    T(c, x + sx * (w / 4 + 0.35), H + 2.45, z, w / 2 - 1.45, 0.1, 0.12, 0xd8d8d8); // Sturz
  }
  P(c, x, H, z + 0.05, 1.3, 2.3, 0.06, 0x40566a); // Glastür (vor dem Rahmen)
  T(c, x, H, z - 0.02, 1.5, 2.45, 0.1, 0x9aa0a6); // Türrahmen
  c.data.labels.push({ x: x + w / 4 + 0.35, y: H + 2.2, z: z + 0.07, ry: 0, w: 1.4, h: 0.35, text: '24 H', style: 'poster' });
  const ex = x - side * (w / 2 - 1.0), ez = fz + 0.7;
  P(c, ex, H, ez, 1.4, 0.85, 0.7, 0xf2f2f2); // Kühltruhe
  P(c, ex, H + 0.4, ez + 0.36, 1.2, 0.3, 0.02, 0x2f80e0); // Aufschrift „EIS“
  c.data.colliders.push({ x: ex, z: ez, r: 0.7, h: 0.9 });
  const gx = x + side * (w / 2 - 0.9);
  for (const [dx, dz] of [[-0.48, -0.33], [0.48, -0.33], [-0.48, 0.33], [0.48, 0.33]]) P(c, gx + dx, H, ez + dz, 0.05, 1.4, 0.05, 0x8a9096); // Gasflaschen-Käfig: Pfosten
  P(c, gx, H + 1.4, ez, 1.02, 0.05, 0.72, 0x8a9096); // Deckel
  P(c, gx, H, ez, 1.0, 0.05, 0.7, 0x8a9096); // Boden
  for (const dx of [-0.25, 0.25]) c.data.props.push({ x: gx + dx, y: H + 0.05, z: ez, w: 0.32, h: 1.05, d: 0.32, color: 0x2f80e0, shape: 'cyl' });
  c.data.colliders.push({ x: gx, z: ez, r: 0.6, h: 1.4 });
}

/** Markt: Stände mit Markisen und Kisten, Schild an der Straßenseite (`out` = +1: nach +z). */
export function addMarket(data: ChunkData, cx: number, cz: number, size: number, rnd: () => number, out: number) {
  const c: Ctx = { data, rnd };
  // Pflaster in zwei Tönen mit dunklem Rand, Gasse mittig
  P(c, cx, H, cz, size - 1, 0.04, size - 1, 0xb3aa98);
  for (const [dx, dz, w, d] of [[0, -(size - 1) / 2, size - 1, 0.5], [0, (size - 1) / 2, size - 1, 0.5], [-(size - 1) / 2, 0, 0.5, size - 1], [(size - 1) / 2, 0, 0.5, size - 1]]) P(c, cx + dx, H + 0.04, cz + dz, w, 0.02, d, 0x8a8272);
  for (let k = -3; k <= 3; k++) P(c, cx + k * 4.5, H + 0.04, cz, 0.12, 0.005, size - 2, 0xa49b88);
  P(c, cx, H + 0.04, cz, size - 2, 0.012, 3.2, 0xc4baa6); // Gasse zwischen den Reihen
  const cols = [0x91231f, 0x225c90, 0xae8c00, 0x2d7537, 0xa15816]; // dunkel, weil Props aufgehellt werden
  const NAMES = ['OBST', 'BLUMEN', 'GEMÜSE', 'BROT'], STALLS = ['Stand-Obst', 'Stand-Blumen', 'Stand-Gemuese', 'Stand-Brot'] as const;
  const WARES = [[0x9c2a20, 0xa8701a, 0x4c7f36, 0xa8921a], [0x9c3856, 0xa88600, 0xa8a4a0, 0x7e3c9c], [0x8c221e, 0x4c7f36, 0xa05818, 0x603468], [0x8c6a3e, 0x9c8054, 0xa89254, 0x806034]]; // Ware in der Ferne
  const C = (x: number, z: number, r: number, h: number) => data.colliders.push({ x, z, r, h });
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
    const x = cx - 6.5 + k * 6.5, z = cz - 4.5 + r * 8, idx = k + r * 3, kind = idx % 4, back = r === 0 ? -1 : 1, ry = back < 0 ? 0 : Math.PI; // back: Seite des Händlers, die Kundschaft steht in der Gasse
    withModel(data, STALLS[kind], x, H, z, ry, (box) => {
      box(0, 0, 0, 3.6, 0.92, 1.6, 0x6e543a); // Tisch
      for (const dx of [-1.7, 1.7]) for (const dz of [-0.7, 0.7]) box(dx, 0, dz, 0.1, 2.55, 0.1, 0x5c4028);
      WARES[kind].forEach((c, q) => box(-1.3 + q * 0.87, 0.92, back * -0.15, 0.8, 0.3, 1.1, c));
    });
    const tint = cols[(idx + Math.floor(rnd() * 5)) % cols.length];
    withModel(data, kind % 3 ? 'Stand-Dach-Pult' : 'Stand-Dach', x, H, z, ry, (box) => box(0, 2.42, 0, 3.9, 0.2, 2.2, tint), undefined, tint);
    for (const dx of [-1.2, 0, 1.2]) C(x + dx, z, 0.9, 2.4);
    (data.stalls ??= []).push({ x, z, back });
    for (const s of [-1, 1]) data.labels.push({ x, y: H + 2.15, z: z + s * 1.15, ry: s > 0 ? 0 : Math.PI, w: 1.6, h: 0.3, text: NAMES[kind], style: 'poster' });
    for (let q = -1; q <= 1; q++) data.glows.push({ x: x + q * 1.4, y: H + 2.28, z: z + back * -1.05, w: 0.1, h: 0.12, d: 0.1, color: 0xffe2a0 }); // Lichterkette an der Kundenseite
    (data.lit ??= []).push({ x, y: H + 0.06, z: z + back * -1.5, w: 6.5, d: 4.4 }); // warmer Schein der Lichterkette vor dem Stand
    if (k !== 1) { // Steigen hinter den äußeren Ständen
      const sx = x + (k - 1) * 1.5, sz = z + back * 2.4;
      withModel(data, (k + r) % 2 ? 'Steigen-2' : 'Steigen-1', sx, H, sz, r * 1.4 + k * 0.4, (box) => box(0, 0, 0, 0.76, 0.8, 0.52, 0x6e543a)); C(sx, sz, 0.45, 0.9);
    }
  }
  // Eingang an der Straße: Portal mit Schild, Standuhr, Handkarre, Abfallbehälter
  const face = out > 0 ? 0 : Math.PI, pz = cz + out * (size / 2 - 1.6);
  withModel(data, 'Marktportal', cx, H, pz, face, (box) => {
    for (const s of [-1, 1]) { box(s * 3.85, 0, 0, 0.62, 0.55, 0.62, 0x6f6b62); box(s * 3.85, 0.5, 0, 0.3, 4.5, 0.3, 0x583c24); }
    box(0, 3.1, out * -0.06, 7.4, 1.5, 0.08, 0x203f2c); box(0, 4.6, 0, 4, 0.6, 0.05, 0x191b1d);
  });
  for (const s of [-1, 1]) { C(cx + s * 3.85, pz, 0.4, 5); C(cx + s * 3.23, pz, 0.3, 0.9); }
  label(c, cx, H + 3.83, pz + out * 0.06, face, 7, 'MARKT');
  for (const s of [-1, 1]) data.glows.push({ x: cx + s * 3.85, y: H + 2.52, z: pz + out * 0.5, w: 0.1, h: 0.18, d: 0.1, color: 0xffdc90 }); // Laternen am Portal
  withModel(data, 'Standuhr', cx - 5.8, H, pz - out * 0.5, 0, (box) => { box(0, 0, 0, 0.45, 0.6, 0.45, 0x1e352b); box(0, 0.6, 0, 0.16, 2.4, 0.16, 0x1e352b); box(0, 2.98, 0, 0.62, 0.8, 0.62, 0x8a8678); });
  C(cx - 5.8, pz - out * 0.5, 0.3, 4);
  withModel(data, 'Marktkarre', cx + 8.2, H, cz + out * 8, 0.5, (box) => { box(0, 0.5, 0.08, 0.9, 0.4, 1.4, 0x6e543a); box(0, 0.8, 0.2, 0.8, 0.12, 0.9, 0x5a7a44); });
  C(cx + 8.2, cz + out * 8, 0.75, 1);
  const bx = cx - size / 2 + 2, bz = cz + size / 2 - 2;
  withModel(data, 'Muelleimer', bx, H, bz, face, (box) => box(0, 0, 0, 0.5, 0.95, 0.5, 0x8a4014, 'cyl'));
  C(bx, bz, 0.28, 0.9);
  // Rückseite: Imbisswagen mit zwei Fasstischen, Verkaufsklappe zum Markt
  const wz = cz - out * 9.6;
  withModel(data, 'Imbisswagen', cx - 4, H, wz, face, (box) => {
    box(0, 0.45, 0, 4.2, 0.75, 2, 0x842320); box(0, 1.2, 0, 4.2, 1.35, 2, 0xaca797); box(0, 2.58, 0, 1.7, 0.4, 0.5, 0x9c6e36); box(out * -0.2, 2.2, out * 1.4, 2.8, 0.1, 0.9, 0x842320);
  });
  for (const dx of [-1.5, -0.5, 0.5, 1.5]) C(cx - 4 + dx, wz, 0.95, 2.6);
  C(cx - 4 + out * 2.7, wz, 0.35, 0.8); // Deichsel
  for (const [dx, q] of [[2.6, 8.4], [5.8, 9.2]]) {
    withModel(data, 'Fasstisch', cx + dx, H, cz - out * q, dx, (box) => { box(0, 0, 0, 0.6, 1.05, 0.6, 0x6e543a, 'cyl'); box(0, 2.1, 0, 2.1, 0.3, 2.1, 0x203f2c); });
    C(cx + dx, cz - out * q, 0.35, 1.1);
  }
  data.lit!.push({ x: cx - 4, y: H + 0.06, z: wz + out * 2, w: 6, d: 4.5 });
  data.glows.push({ x: cx - 4 + out * -0.2, y: H + 2.26, z: wz + out * 0.5, w: 2.4, h: 0.03, d: 0.2, color: 0xfff0d0 }); // Licht im Wagen
}

/** Krankenhaus: weißer Block mit rotem Kreuz, Landeplatz. Belegt einen ganzen Block. */
export function addHospital(data: ChunkData, cx: number, cz: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  special(data, { model: 'Krankenhaus', x: cx, y: H, z: cz + 3, ry: 0, color: 0xeaeff2 }, () => {
  data.buildings.push({ x: cx, z: cz + 3, w: 38, d: 22, h: 22, color: 0xeaeff2 });
  data.buildings.push({ x: cx - 12, z: cz - 12, w: 14, d: 8, h: 10, color: 0xdde4e8 });
  T(c, cx, H, cz + 3, 38.4, 1.2, 22.4, 0x7a8a96); T(c, cx, H + 22 - 0.5, cz + 3, 38.4, 0.6, 22.4, 0xc0262c);
  T(c, cx, H + 11, cz + 3, 38.4, 0.7, 22.4, 0xc0262c);
  });
  T(c, cx + 10, H + 22, cz + 3, 12, 0.25, 12, 0x555a60); // Landeplatz
  // Markierung auf der Landefläche: weißes Kreuz mit rotem H (von Osten lesbar, dorthin zeigt die Nase)
  for (const [w, d] of [[7.2, 2.6], [2.6, 7.2]]) P(c, cx + 10, H + 22.25, cz + 3, w, 0.012, d, 0xe8ebed);
  for (const k of [-1, 1]) P(c, cx + 10, H + 22.25, cz + 3 + k * 0.72, 2.2, 0.024, 0.4, 0xc0262c);
  P(c, cx + 10, H + 22.25, cz + 3, 0.4, 0.024, 1.1, 0xc0262c);
  // Aufzughaus für die Trage aus dem Rettungshubschrauber, offen zur Landefläche (`LIFT` in `traffic/rescueHeli.ts`)
  const lx = cx - 4.2, lz = cz + 8.5, ly = H + 22.14;
  P(c, cx, H + 22.1, cz + 3, 37.4, 0.04, 21.4, 0x7f868b); // Kiesdach in der roten Dachkante
  for (const k of [-1, 1]) T(c, lx - 1.75, ly, lz + k * 1.45, 3.5, 2.9, 0.5, 0xeaeff2);
  T(c, lx - 3.6, ly, lz, 0.3, 2.9, 3.4, 0xc4ccd2); T(c, lx - 1.8, ly + 2.9, lz, 4.1, 0.3, 3.7, 0x7a8a96);
  T(c, lx + 0.02, ly + 2.45, lz, 0.12, 0.45, 2.5, 0xc0262c); P(c, lx - 1.75, ly, lz, 3.4, 0.03, 2.4, 0x59626a);
  P(c, lx - 3.42, ly + 0.05, lz, 0.05, 2.3, 1.9, 0x9aa4ac); P(c, lx - 3.38, ly + 0.05, lz, 0.03, 2.3, 0.05, 0x3a4248); // Aufzugtür
  P(c, lx + 1.7, ly, lz, 3.2, 0.015, 2.4, 0xd8b400); P(c, lx + 1.7, ly + 0.004, lz, 3.2, 0.015, 2.1, 0x6a747c); // Fahrweg
  T(c, cx, H + 13.5, cz + 14.2, 1.6, 6, 0.35, 0xd0202a); T(c, cx, H + 15.7, cz + 14.2, 6, 1.6, 0.35, 0xd0202a); // rotes Kreuz an der Südfront
  label(c, cx, H + 8, cz + 14.18, 0, 12, 'KRANKENHAUS');
  label(c, cx + 19.06, H + 8, cz + 3, Math.PI / 2, 10, 'KRANKENHAUS');
  T(c, cx, H + 22.25, cz - 8, 0.7, 10, 0.7, 0xd0202a);
  data.glows.push({ x: cx, y: H + 33, z: cz - 8, w: 1.6, h: 0.6, d: 1.6, color: 0xff3b3b });
  P(c, cx, H, cz + 18, 20, 0.04, 6, 0xc9ccd0); // Zufahrt
  T(c, cx + 8, H, cz + 14.25, 3.2, 3.4, 0.3, 0x3a4a56); T(c, cx + 8, H + 3.4, cz + 14.25, 4.4, 0.35, 0.5, 0xd0202a); // Eingang
  data.shops.push({ x: cx + 8, z: cz + 15.2, nx: 0, nz: 1, kind: 'hospital' });
  // Haupteingang: Rahmen, Schiebetür aus Glas, Vordach auf Pfeilern, Stufen und Rampe, Leuchten, Wegweiser
  const fz = cz + 14.2, C = (x: number, z: number, r: number, hh: number) => data.colliders.push({ x, z, r, h: hh });
  T(c, cx + 8, H, fz + 0.04, 4.0, 3.7, 0.12, 0xe9eef1);
  for (const k of [-1, 1]) P(c, cx + 8 + k * 0.7, H + 0.1, fz + 0.2, 1.3, 3.0, 0.05, DOOR_GLASS);
  P(c, cx + 8, H + 0.1, fz + 0.24, 0.08, 3.0, 0.06, 0xc8ccd0);
  P(c, cx + 8, H, fz + 1.5, 5.4, 0.12, 2.0, 0xb7bbc0); P(c, cx + 8, H, fz + 2.6, 5.4, 0.06, 0.6, 0xb7bbc0); // Stufen
  P(c, cx + 11.8, H, fz + 2.0, 1.4, 0.1, 3.6, 0x9aa0a6); P(c, cx + 12.45, H + 0.9, fz + 2.0, 0.05, 0.05, 3.6, 0xc8ccd0); // Rampe mit Handlauf
  T(c, cx + 8, H + 4.7, fz + 2.2, 9.0, 0.22, 4.4, 0xd0202a); T(c, cx + 8, H + 4.92, fz + 2.2, 9.1, 0.08, 4.5, 0xf2f2f2);
  for (const px of [4.0, 12.0]) { P(c, cx + px, H, fz + 4.1, 0.34, 4.7, 0.34, 0xe9eef1); C(cx + px, fz + 4.1, 0.3, 4.7); }
  for (const lx of [-2.5, 0, 2.5]) data.glows.push({ x: cx + 8 + lx, y: H + 4.62, z: fz + 2.2, w: 1.2, h: 0.06, d: 0.5, color: 0xfff1d6 });
  label(c, cx + 8, H + 5.3, fz + 4.4, 0, 6.5, 'HAUPTEINGANG');
  label(c, cx + 8, H + 5.4, fz + 0.1, 0, 5, 'EMPFANG · BESUCHER');
  // Notaufnahme: roter Rahmen, Doppeltür, Überdachung für Rettungswagen mit Haltestreifen, Blaulicht, Notrufsäule
  T(c, cx - 8, H, fz + 0.04, 4.4, 3.9, 0.12, 0xd0202a);
  for (const k of [-1, 1]) P(c, cx - 8 + k * 0.8, H + 0.1, fz + 0.2, 1.5, 3.2, 0.05, DOOR_GLASS);
  P(c, cx - 8, H + 0.1, fz + 0.24, 0.1, 3.2, 0.06, 0xf2f2f2);
  data.shops.push({ x: cx - 8, z: cz + 15.2, nx: 0, nz: 1, kind: 'hospital' });
  T(c, cx - 8, H + 4.8, fz + 3.2, 8.4, 0.25, 6.4, 0xf2f2f2); T(c, cx - 8, H + 4.8, fz + 6.4, 8.4, 0.3, 0.2, 0xd0202a);
  for (const px of [-4, 4]) { P(c, cx - 8 + px, H, fz + 6.2, 0.4, 4.8, 0.4, 0xd0202a); C(cx - 8 + px, fz + 6.2, 0.35, 4.8); }
  for (let k = 0; k < 8; k++) P(c, cx - 11.6 + k * 1.0, H + 0.05, fz + 3.6, 0.5, 0.02, 5.4, k % 2 ? 0xf2f2f2 : 0xd0202a); // rot-weiße Haltefläche
  P(c, cx - 8, H + 0.07, fz + 3.6, 7.6, 0.02, 0.15, 0xf2c200);
  data.labels.push({ x: cx - 8, y: H + 0.08, z: fz + 3.6, ry: 0, w: 3.4, h: 1.6, text: 'RTW', style: 'ground' });
  label(c, cx - 8, H + 5.5, fz + 6.5, 0, 6.5, 'NOTAUFNAHME 24 h');
  data.glows.push({ x: cx - 8, y: H + 4.65, z: fz + 3.2, w: 6.0, h: 0.06, d: 0.5, color: 0xfff1d6 });
  for (const k of [-1, 1]) data.glows.push({ x: cx - 8 + k * 3.6, y: H + 5.1, z: fz + 6.3, w: 0.35, h: 0.2, d: 0.2, color: 0x5aa8ff });
  P(c, cx - 14.2, H, fz + 1.2, 0.34, 1.35, 0.3, 0xd0202a); P(c, cx - 14.2, H + 1.35, fz + 1.2, 0.4, 0.12, 0.34, 0xf2f2f2); data.glows.push({ x: cx - 14.2, y: H + 1.0, z: fz + 1.36, w: 0.2, h: 0.2, d: 0.03, color: 0xff4a3a }); C(cx - 14.2, fz + 1.2, 0.3, 1.45);
  // Sockel mit Streifen, Wegweiserschilder, Fahnen, Poller
  for (let k = 0; k < 8; k++) { const px = cx - 16.5 + k * 2.4; if (Math.abs(px - (cx + 8)) < 3.3 || Math.abs(px - (cx - 8)) < 3.6) continue; T(c, px, H + 1.2, fz + 0.03, 2.4, 0.3, 0.1, k % 2 ? 0xf2f2f2 : 0xd0202a); }
  label(c, cx + 16.2, H + 2.4, fz + 0.1, 0, 3.0, 'APOTHEKE'); T(c, cx + 16.2, H + 3.3, fz + 0.1, 0.9, 0.3, 0.1, 0x2e9e5b); T(c, cx + 16.2, H + 3.3, fz + 0.1, 0.3, 0.9, 0.1, 0x2e9e5b);
  label(c, cx - 16.2, H + 2.4, fz + 0.1, 0, 3.4, 'CAFETERIA');
  for (const [k, col] of [[0, 0xd0202a], [1, 0xf2f2f2], [2, 0x2a6bff]] as const) { const fx = cx + 14.5 + k * 0.9; data.props.push({ x: fx, y: H, z: fz + 5.4, w: 0.09, h: 6.4, d: 0.09, color: 0xc8ccd0, shape: 'cyl' }); C(fx, fz + 5.4, 0.15, 6.4); P(c, fx + 0.46, H + 5.95, fz + 5.4, 0.86, 0.5, 0.025, col); }
  for (const px of [cx + 4.6, cx + 11.4]) { data.props.push({ x: px, y: H, z: fz + 6.8, w: 0.22, h: 0.9, d: 0.22, color: 0xe9eef1, shape: 'cyl' }); C(px, fz + 6.8, 0.2, 0.9); }
  // Parkplatz für Behinderte und Besucher, Wegweiser
  for (let k = 0; k < 4; k++) { P(c, cx - 20.6 + k * 0.0, H + 0.04, fz + 2.2 + k * 3.0, 3.6, 0.01, 0.1, 0xf2f2f2); }
  P(c, cx - 20.6, H + 0.05, fz + 3.5, 2.4, 0.01, 2.4, 0x2a6bff); data.labels.push({ x: cx - 20.6, y: H + 0.07, z: fz + 3.5, ry: 0, w: 1.6, h: 1.6, text: 'P', style: 'ground' });
  // Dach: Treppenhaus mit Fahrstuhlaufbau, Klimageräte, Lüfter, Schornstein, Landeplatz mit Randfeuern, Windsack
  const ry = H + 22;
  T(c, cx - 12, ry, cz + 9, 4.4, 3.2, 4.4, 0xb8c0c8); T(c, cx - 12, ry + 3.2, cz + 9, 4.8, 0.2, 4.8, 0x555a60);
  for (const dx of [-6, 0, 6]) { P(c, cx + dx - 4, ry, cz - 3, 2.6, 1.1, 1.8, 0xb8bcc0); P(c, cx + dx - 4, ry + 1.1, cz - 3, 1.6, 0.06, 1.0, 0x3a3d42); }
  P(c, cx - 14.5, ry, cz - 3.5, 1.4, 6.0, 1.4, 0x8a8f94); P(c, cx - 14.5, ry + 6.0, cz - 3.5, 1.7, 0.2, 1.7, 0x4a4f55);
  for (const [lx, lz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]] as const) data.glows.push({ x: cx + 10 + lx, y: ry + 0.35, z: cz + 3 + lz, w: 0.25, h: 0.12, d: 0.25, color: 0xffe27a });
  for (const [ax, az, lw, ld] of [[0, -5.6, 11.2, 0.3], [0, 5.6, 11.2, 0.3], [-5.6, 0, 0.3, 11.2], [5.6, 0, 0.3, 11.2]] as const) P(c, cx + 10 + ax, ry + 0.26, cz + 3 + az, lw, 0.03, ld, 0xf2c200);
  P(c, cx + 16.2, ry, cz + 9.6, 0.1, 4.2, 0.1, 0xc8ccd0); P(c, cx + 16.5, ry + 3.9, cz + 9.6, 0.9, 0.3, 0.3, 0xf08a1c);
  // Hinterhof: Sauerstofftank, Notstromgenerator, Müllcontainer, Wäschecontainer
  data.props.push({ x: cx + 10, y: H, z: cz - 15, w: 1.9, h: 6, d: 1.9, color: 0xeef2f4, shape: 'cyl' }, { x: cx + 10, y: H + 3.0, z: cz - 15, w: 1.95, h: 0.5, d: 1.95, color: 0x2f80e0, shape: 'cyl' }); C(cx + 10, cz - 15, 0.95, 6);
  P(c, cx + 3, H, cz - 15, 3.0, 1.8, 1.4, 0x6a7a6a); P(c, cx + 3, H + 1.8, cz - 15, 3.1, 0.08, 1.5, 0x4a554a); for (const k of [-1, 1]) C(cx + 3 + k * 0.9, cz - 15, 0.8, 1.9);
  for (const k of [0, 1]) { P(c, cx + 16 + k * 2.0, H, cz - 15, 1.8, 1.1, 1.2, k ? 0x3a7a4a : 0x6a6e74); P(c, cx + 16 + k * 2.0, H + 1.1, cz - 15, 1.9, 0.08, 1.3, 0x2a2c30); C(cx + 16 + k * 2.0, cz - 15, 0.85, 1.2); }
  mark(c, cx, cz, true, 'hospital');
}

/** Gefängnis: Mauerring mit Wachtürmen und Zellenblock. Belegt einen ganzen Block (Tor im Süden). */
export function addPrison(data: ChunkData, cx: number, cz: number, block: number, rnd: () => number) {
  const c: Ctx = { data, rnd };
  const half = block / 2 - 3, wall = 0x8b8f94, conc = 0x9a9da2, dark = 0x6d7177, t = 1, gap = 5, WH = 5.2;
  const cyl = (x: number, y: number, z: number, d: number, h: number, color: number) => data.props.push({ x, y, z, w: d, h, d, color, shape: 'cyl' });
  const lamp = (x: number, y: number, z: number, w = 0.7, color = 0xfff2c0) => data.glows.push({ x, y, z, w, h: 0.22, d: 0.5, color });
  const C = (x: number, z: number, r: number, h: number) => data.colliders.push({ x, z, r, h });
  // Mauerring (Kollision); sichtbar wird eine glatte, minimal größere Hülle (der Fassadenshader würde sonst Schaufenster aufmalen)
  special(data, { model: 'Gefaengnismauer', x: cx, y: H, z: cz, ry: 0, color: wall }, () => {
  const n0 = data.buildings.length;
  data.buildings.push({ x: cx, z: cz - half, w: half * 2, d: t, h: WH, color: wall }); // Nord
  data.buildings.push({ x: cx - half, z: cz, w: t, d: half * 2, h: WH, color: wall }); // West
  data.buildings.push({ x: cx + half, z: cz, w: t, d: half * 2, h: WH, color: wall }); // Ost
  const sw = (half * 2 - gap) / 2;
  data.buildings.push({ x: cx - gap / 2 - sw / 2, z: cz + half, w: sw, d: t, h: WH, color: wall }); // Süd mit Tor
  data.buildings.push({ x: cx + gap / 2 + sw / 2, z: cz + half, w: sw, d: t, h: WH, color: wall });
  for (const w of data.buildings.slice(n0)) {
    P(c, w.x, H, w.z, w.w + 0.12, w.h + 0.05, w.d + 0.12, wall);
    T(c, w.x, H + WH, w.z, w.w + 0.7, 0.35, w.d + 0.7, dark); // Mauerkrone
    P(c, w.x, H, w.z, w.w + 0.4, 0.5, w.d + 0.4, dark); // Sockel
    // Stacheldraht: dunkle Rolle mit hellem Draht, Ausleger alle 3 m
    const alongX = w.w > w.d;
    P(c, w.x, H + WH + 0.35, w.z, alongX ? w.w : 0.35, 0.45, alongX ? 0.35 : w.d, 0x25272b);
    P(c, w.x, H + WH + 0.62, w.z, alongX ? w.w : 0.06, 0.05, alongX ? 0.06 : w.d, 0xb8bcc2);
    const len = alongX ? w.w : w.d, nPost = Math.max(2, Math.round(len / 3));
    for (let k = 0; k <= nPost; k++) {
      const s = -len / 2 + (len * k) / nPost;
      P(c, alongX ? w.x + s : w.x, H + WH + 0.35, alongX ? w.z : w.z + s, 0.08, 1.0, 0.08, 0x2d3035);
    }
  }
  // Strebepfeiler an der Außenseite, Flutlichter an der Innenseite, Warnlinie am Boden
  const outer = half + 0.75, inner = half - 0.75;
  for (let k = -2; k <= 2; k++) {
    const s = k * 8;
    P(c, cx + s, H, cz - outer, 0.9, WH + 0.2, 0.5, 0x7e8288); // Nord
    if (Math.abs(s) > 3.6) P(c, cx + s, H, cz + outer, 0.9, WH + 0.2, 0.5, 0x7e8288); // Süd (Tor frei)
    P(c, cx - outer, H, cz + s, 0.5, WH + 0.2, 0.9, 0x7e8288);
    P(c, cx + outer, H, cz + s, 0.5, WH + 0.2, 0.9, 0x7e8288);
  }
  for (let k = -1; k <= 1; k++) {
    const s = k * 11;
    for (const [px, pz] of [[cx + s, cz - inner], [cx - inner, cz + s], [cx + inner, cz + s]] as const) {
      P(c, px, H, pz, 0.14, WH + 1.9, 0.14, 0x2d3035);
      lamp(px, H + WH + 1.7, pz);
    }
    if (k !== 0) { P(c, cx + s, H, cz + inner, 0.14, WH + 1.9, 0.14, 0x2d3035); lamp(cx + s, H + WH + 1.7, cz + inner); }
  }
  // Tor: Torbogen, Pfeiler mit Leuchten, Schiebetor (offen) hinter der Mauer; in der Nähe steht dort das bewegliche Tor (prisonYard.ts)
  P(c, cx, H + 4.2, cz + half, 9, 1.7, 1.5, dark);
  for (const s of [-1, 1]) {
    P(c, cx + s * 3.0, H, cz + half, 1.0, 5.6, 1.6, 0x7e8288);
    lamp(cx + s * 3.0, H + 3.6, cz + half + 0.82, 0.4); lamp(cx + s * 3.0, H + 3.6, cz + half - 0.82, 0.4);
  }
  const leafZ = cz + half - 1.2;
  P(c, cx + 5.1, H + 0.25, leafZ, 5.2, 0.14, 0.12, 0x2d3035); P(c, cx + 5.1, H + 2.3, leafZ, 5.2, 0.14, 0.12, 0x2d3035); // Schiebetor-Flügel, aufgefahren
  for (let k = 0; k < 20; k++) P(c, cx + 2.7 + k * 0.26, H + 0.3, leafZ, 0.05, 2.1, 0.05, 0x40454b);
  P(c, cx + 5.1, H, leafZ - 0.15, 5.4, 0.2, 0.15, 0x555a60); // Laufschiene
  });
  const warnLines = () => {
  P(c, cx, H, cz + half - 2.2, half * 2 - 2, 0.02, 0.22, 0xe0a21f); P(c, cx, H, cz - half + 2.2, half * 2 - 2, 0.02, 0.22, 0xe0a21f);
  P(c, cx - half + 2.2, H, cz, 0.22, 0.02, half * 2 - 2, 0xe0a21f); P(c, cx + half - 2.2, H, cz, 0.22, 0.02, half * 2 - 2, 0xe0a21f);
  };

  // Wachtürme: glatter Betonschaft, Wachstube mit Rundumverglasung, Dach, Suchscheinwerfer, Antenne
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = cx + sx * half, z = cz + sz * half;
    special(data, { model: 'Wachturm', x, y: H, z, ry: 0, mirror: sx > 0, color: 0x7c8086 }, () => {
    data.buildings.push({ x, z, w: 3.4, d: 3.4, h: 11, color: 0x6e7378 });
    P(c, x, H, z, 3.56, 11, 3.56, 0x7c8086);
    for (const lv of [3.5, 7.5]) P(c, x, H + lv, z, 3.62, 0.18, 3.62, 0x666a70); // Betonbänder
    T(c, x, H + 11, z, 4.6, 0.7, 4.6, 0x3a3e44);
    P(c, x, H + 11.7, z, 3.8, 1.6, 3.8, 0x1d2a33); // Verglasung
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P(c, x + dx * 1.9, H + 11.7, z + dz * 1.9, 0.22, 1.6, 0.22, 0x30353b);
    P(c, x, H + 12.5, z, 3.84, 0.12, 3.84, 0x30353b); // Fensterband
    data.glows.push({ x, y: H + 12.2, z, w: 3.3, h: 0.5, d: 3.3, color: 0x8a8660 });
    T(c, x, H + 13.3, z, 5.0, 0.35, 5.0, 0x3a3e44); // Dach mit Überstand
    P(c, x, H + 13.65, z, 0.08, 1.8, 0.08, 0x2d3035); // Antenne
    data.glows.push({ x, y: H + 15.4, z, w: 0.25, h: 0.25, d: 0.25, color: 0xff3b3b });
    cyl(x - sx * 1.3, H + 13.65, z - sz * 1.3, 0.5, 0.5, 0x2d3035); // Suchscheinwerfer
    data.glows.push({ x: x - sx * 1.3, y: H + 14.0, z: z - sz * 1.3, w: 0.4, h: 0.2, d: 0.4, color: 0xfff6c8 });
    for (let k = 0; k < 8; k++) P(c, x + sx * -1.78, H + 0.8 + k * 1.2, z, 0.06, 0.06, 0.5, 0x2d3035); // Leitersprossen
    });
  }

  // Vor dem Tor: Poller, Pförtnerhaus
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) { cyl(cx + s * 4.2, H, cz + half + 2.0 + k * 1.5, 0.24, 0.9, k % 2 ? 0xf2f2ee : 0xc8281c); } // Poller vor dem Tor
  }
  special(data, { model: 'Pfoertnerhaus', x: cx - 5.4, y: H, z: cz + half - 3.4, ry: 0, color: 0x8a8e92 }, () => {
  data.buildings.push({ x: cx - 5.4, z: cz + half - 3.4, w: 2.8, d: 2.8, h: 3.1, color: 0x8a8e92 }); // Pförtnerhaus
  P(c, cx - 5.4, H, cz + half - 3.4, 2.92, 3.1, 2.92, 0x8a8e92);
  P(c, cx - 4.0, H + 1.0, cz + half - 3.4, 0.06, 1.4, 2.2, 0x1d2a33); data.glows.push({ x: cx - 3.95, y: H + 1.7, z: cz + half - 3.4, w: 0.04, h: 0.9, d: 1.8, color: 0x8a8660 });
  T(c, cx - 5.4, H + 3.1, cz + half - 3.4, 3.6, 0.3, 3.6, 0x3a3e44);
  });
  label(c, cx, H + 5.05, cz + half + 0.78, 0, 7.4, 'GEFÄNGNIS');
  label(c, cx, H + 5.05, cz + half - 0.78, Math.PI, 7.4, 'GEFÄNGNIS');

  // Zellenblock: glatter Beton, Bänder, vergitterte Fensterreihen, Dachaufbauten
  const bz = cz - 3;
  special(data, { model: 'Zellenblock', x: cx, y: H, z: bz, ry: 0, color: conc }, () => {
  data.buildings.push({ x: cx, z: bz, w: 24, d: 14, h: 12, color: conc });
  P(c, cx, H, bz, 24.16, 12.05, 14.16, conc);
  for (const lv of [4.0, 8.0]) T(c, cx, H + lv, bz, 24.5, 0.3, 14.5, 0x7d8084);
  T(c, cx, H + 12, bz, 24.8, 0.6, 14.8, 0x44484e);
  const slot = (x: number, y: number, z: number, onX: boolean) => { // Fensterschlitz mit Gitterstäben, Blickrichtung ±
    P(c, x, y, z, onX ? 0.12 : 1.0, 1.1, onX ? 1.0 : 0.12, 0x1b2024);
    for (const o of [-0.25, 0.25]) P(c, onX ? x + (x > cx ? 0.06 : -0.06) : x + o, y, onX ? z + o : z + (z > bz ? 0.06 : -0.06), 0.04, 1.1, 0.04, 0x80848a);
  };
  for (const row of [2.3, 5.7, 9.2]) {
    for (let k = 0; k < 9; k++) {
      const x = cx - 10 + k * 2.5;
      if (!(row < 3 && Math.abs(x - cx) < 2.6)) slot(x, H + row, bz + 7.09, false); // Süd (am Eingang ausgespart)
      slot(x, H + row, bz - 7.09, false); // Nord
    }
    for (let k = 0; k < 5; k++) { const z = bz - 5 + k * 2.5; slot(cx - 12.09, H + row, z, true); slot(cx + 12.09, H + row, z, true); }
  }
  });
  // Eingang: Portal mit Pfeilern und Sturz, Stahltür, Stufen, Lampen
  special(data, { model: 'Gefaengnisportal', x: cx, y: H, z: bz + 7, ry: 0, color: dark }, () => {
  for (const s of [-1, 1]) P(c, cx + s * 2.0, H, cz + 4.2, 0.8, 3.8, 0.7, dark);
  P(c, cx, H + 3.5, cz + 4.2, 4.8, 0.6, 0.8, dark);
  T(c, cx, H, cz + 4.15, 3, 3.2, 0.3, 0x2a2c30); T(c, cx, H + 3.2, cz + 4.15, 4.2, 0.35, 0.5, 0xe0a21f);
  P(c, cx, H + 0.1, cz + 4.34, 2.6, 3.0, 0.06, 0x363a40); P(c, cx, H + 0.2, cz + 4.4, 0.06, 2.8, 0.04, 0x1f2226); // Doppeltür mit Fuge
  for (const s of [-1, 1]) { P(c, cx + s * 0.6, H + 1.9, cz + 4.4, 0.4, 0.7, 0.04, 0x1d2a33); lamp(cx + s * 2.7, H + 3.2, cz + 4.5, 0.3); }
  for (let k = 0; k < 3; k++) P(c, cx, H + k * 0.09, cz + 4.6 + k * 0.4, 3.6 - k * 0.2, 0.09, 0.45, 0x8a8d92); // Stufen
  });
  // Dach: Lüfter, Wassertank, Schornstein, Antennen
  for (const [dx, dz] of [[-7, -3], [-3, 1], [5, -4]] as const) { P(c, cx + dx, H + 12.55, bz + dz, 1.6, 0.9, 1.6, 0x7a7e84); P(c, cx + dx, H + 13.45, bz + dz, 1.8, 0.12, 1.8, 0x44484e); }
  cyl(cx + 8, H + 14.0, bz + 2, 2.2, 2.2, 0x8a6a4a); for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) P(c, cx + 8 + dx, H + 12.55, bz + 2 + dz, 0.12, 1.45, 0.12, 0x2d3035); // Tank auf Gestell
  P(c, cx - 9, H + 12.55, bz + 3, 1.3, 4.0, 1.3, 0x6a5a52); P(c, cx - 9, H + 16.5, bz + 3, 1.6, 0.25, 1.6, 0x44484e); // Schornstein
  P(c, cx + 2, H + 12.55, bz - 4, 0.1, 3.4, 0.1, 0x2d3035); data.glows.push({ x: cx + 2, y: H + 16.0, z: bz - 4, w: 0.25, h: 0.25, d: 0.25, color: 0xff3b3b });

  // Seitenflügel: Küche/Werkstatt, niedriger Betonbau mit Fensterband und Tür zum Hof
  for (const s of [-1, 1]) {
    const x = cx + s * 16.3;
    special(data, { model: 'Gefaengnisfluegel', x, y: H, z: bz, ry: 0, mirror: s > 0, color: conc }, () => {
    data.buildings.push({ x, z: bz, w: 6.4, d: 12, h: 6, color: conc });
    P(c, x, H, bz, 6.56, 6.05, 12.16, 0xa4a7ac);
    T(c, x, H + 6, bz, 7.0, 0.5, 12.6, 0x44484e);
    for (let k = 0; k < 4; k++) { P(c, x - s * 3.2, H + 3.2, bz - 4.2 + k * 2.8, 0.1, 1.0, 1.4, 0x1d2a33); data.glows.push({ x: x - s * 3.25, y: H + 3.7, z: bz - 4.2 + k * 2.8, w: 0.04, h: 0.5, d: 1.1, color: 0x6a6a50 }); }
    P(c, x, H + 6.5, bz, 2.4, 1.0, 2.4, 0x7a7e84); // Dachlüfter
    });
  }

  // Hof: Asphalt, Weg zum Eingang, Basketballfeld mit Körben und hohem Zaun, Sitzbänke, Gewichtebank
  special(data, { model: 'Gefaengnishof', x: cx, y: H, z: cz, ry: 0, color: 0x9a9da2 }, () => {
  warnLines();
  P(c, cx, H, cz + 13, half * 2 - 2.5, 0.03, 15, 0x4a4d52);
  P(c, cx, H + 0.01, cz + 12.7, 5, 0.03, 17.6, 0xb7b4aa);
  for (let k = 0; k < 6; k++) P(c, cx, H + 0.05, cz + 5.5 + k * 3, 0.14, 0.01, 1.4, 0xe0a21f);
  const courtX = cx + 12, courtZ = cz + 13.2, cw = 12, cl = 13;
  P(c, courtX, H + 0.04, courtZ, cw, 0.02, cl, 0x3f6a8a);
  for (const [px, pz, w, d] of [[courtX, courtZ - cl / 2 + 0.1, cw, 0.14], [courtX, courtZ + cl / 2 - 0.1, cw, 0.14], [courtX - cw / 2 + 0.1, courtZ, 0.14, cl], [courtX + cw / 2 - 0.1, courtZ, 0.14, cl], [courtX, courtZ, cw, 0.12]] as const) P(c, px, H + 0.06, pz, w, 0.01, d, 0xf2f2ee);
  P(c, courtX, H + 0.06, courtZ, 3.4, 0.01, 3.4, 0xf2f2ee); P(c, courtX, H + 0.065, courtZ, 3.2, 0.01, 3.2, 0x3f6a8a); // Mittelkreis
  for (const s of [-1, 1]) {
    const hz = courtZ + s * (cl / 2 - 0.9);
    P(c, courtX, H, hz + s * 0.5, 0.14, 3.3, 0.14, 0x2d3035); P(c, courtX, H + 2.5, hz, 1.6, 1.0, 0.06, 0xe8e8e0); P(c, courtX, H + 2.6, hz - s * 0.3, 0.5, 0.05, 0.5, 0xe05a1a);
  }
  { // Hoher Maschendrahtzaun um das Feld, Tor zur Wegseite (Westen)
    const posts: { x: number; z: number }[] = [];
    const run = (x0: number, z0: number, len: number, alongX: boolean, openMid: boolean) => {
      const n = Math.round(len / 1.5);
      for (let k = 0; k <= n; k++) {
        const s = (len * k) / n;
        if (openMid && Math.abs(s - len / 2) < 1.6) continue;
        const x = alongX ? x0 + s : x0, z = alongX ? z0 : z0 + s;
        P(c, x, H, z, 0.1, 3.0, 0.1, 0x3a3e44); posts.push({ x, z });
      }
      for (const y of [0.4, 1.5, 2.6]) P(c, alongX ? x0 + len / 2 : x0, H + y, alongX ? z0 : z0 + len / 2, alongX ? len : 0.04, 0.04, alongX ? 0.04 : len, 0x6a6e74);
      P(c, alongX ? x0 + len / 2 : x0, H + 3.0, alongX ? z0 : z0 + len / 2, alongX ? len : 0.3, 0.3, alongX ? 0.3 : len, 0x25272b); // Rolle oben
    };
    const fx0 = courtX - cw / 2 - 0.6, fz0 = courtZ - cl / 2 - 0.6;
    run(fx0, fz0, cw + 1.2, true, false); run(fx0, fz0 + cl + 1.2, cw + 1.2, true, false);
    run(fx0, fz0, cl + 1.2, false, true); run(fx0 + cw + 1.2, fz0, cl + 1.2, false, false);
    for (const p of posts) data.colliders.push({ x: p.x, z: p.z, r: 0.35, h: 3.0 });
  }
  for (const s of [-1, 1]) { P(c, cx - 11 + s * 0.0, H, cz + 9 + s * 3, 3.0, 0.5, 0.5, 0x7a5a3a); P(c, cx - 11, H + 0.5, cz + 8.8 + s * 3, 3.0, 0.5, 0.1, 0x7a5a3a); } // Bänke
  P(c, cx - 11, H + 0.5, cz + 16, 1.6, 0.12, 0.5, 0x3a3e44); P(c, cx - 11.8, H, cz + 16, 0.12, 0.5, 0.5, 0x3a3e44); P(c, cx - 10.2, H, cz + 16, 0.12, 0.5, 0.5, 0x3a3e44); // Hantelbank
  P(c, cx - 11, H + 1.2, cz + 15.7, 2.2, 0.08, 0.08, 0xb8bcc2); P(c, cx - 12.1, H + 1.1, cz + 15.7, 0.4, 0.5, 0.5, 0x25272b); P(c, cx - 9.9, H + 1.1, cz + 15.7, 0.4, 0.5, 0.5, 0x25272b);

  // Hantelecke, Reck, Sitztische und Hinterhof sind fest
  for (const [x, z] of [[-17.3, 13.3], [-11.5, 13.3], [-17.3, 17.9], [-11.5, 17.9], [-17, 9.4], [-14, 9.4]]) C(cx + x, cz + z, 0.12, 2.7);
  for (const z of [8.8, 13.2, 17.4]) for (const e of [-0.45, 0.45]) C(cx - 7.6 + e, cz + z, 0.6, 0.8);
  // Hinterhof (Norden): Müllcontainer, Lieferrampe, Vorräte
  for (let k = 0; k < 2; k++) P(c, cx - 5 + k * 2.6, H, cz - 17.5, 2.2, 1.3, 1.2, k ? 0x2d5a3a : 0x3a4a6a);
  P(c, cx + 6, H, cz - 17.3, 5, 0.9, 2.2, 0x8a8e92); P(c, cx + 6, H + 0.9, cz - 17.3, 5.2, 0.12, 2.4, 0x6d7177); // Rampe
  });

  data.shops.push({ x: cx, z: cz + 5.2, nx: 0, nz: 1, kind: 'prison' });
  mark(c, cx, cz, true, 'prison');
}

const SIDEWALK = 0.25; // wie SIDEWALK_H in city.ts
/** Eckmasten einer Kreuzung: je Zufahrt ein Mast rechts der Fahrbahn, Schild zeigt dem Verkehr entgegen (Rechtsverkehr). `dx`/`dz` = Fahrtrichtung der Zufahrt. */
export const CORNER_APPROACH = [
  { sx: 1, sz: -1, ry: Math.PI / 2, dx: -1, dz: 0 }, { sx: -1, sz: 1, ry: -Math.PI / 2, dx: 1, dz: 0 },
  { sx: 1, sz: 1, ry: 0, dx: 0, dz: -1 }, { sx: -1, sz: -1, ry: Math.PI, dx: 0, dz: 1 },
] as const;
type CornerK = typeof CORNER_APPROACH[number];
export function cornerSign(data: ChunkData, x: number, z: number, k: CornerK, plates: readonly (readonly [import('../render/labels').LabelStyle, string, number])[], inside: (x: number, z: number) => boolean) {
  const alongX = k.ry !== 0 && k.ry !== Math.PI;
  const px = x + k.sx * (alongX ? 7.5 : 8.7), pz = z + k.sz * (alongX ? 8.7 : 7.5);
  if (!inside(px, pz)) return;
  const n0 = data.props.length, sign = nextSign(data);
  data.props.push({ x: px, y: SIDEWALK, z: pz, w: 0.08, h: 3.1, d: 0.08, color: 0x8c9299, shape: 'cyl' });
  data.colliders.push({ x: px, z: pz, r: 0.1, h: 3.1, br: [n0, n0 + 1], soft: 'sign', plate: [0xe9ecef, 0.8, 0.8], sign });
  const lx = px + Math.sin(k.ry) * 0.07, lz = pz + Math.cos(k.ry) * 0.07; // Tafeln vor dem Mast
  for (const [style, text, h] of plates) data.labels.push({ x: lx, y: SIDEWALK + h, z: lz, ry: k.ry, w: 0.8, h: 0.8, text, style, sign });
}

/**
 * Mini-Kreisverkehr: überfahrbare Mittelinsel (ohne Kollision, damit der Verkehr nicht hängt) mit weißem Randring, gepflastertem
 * Überfahrstreifen, Bordstein, Rasen, Blumenring und Baum; an vier Eckmasten Kreisverkehrs- und Vorfahrtschild für jede Zufahrt.
 */
export function addRoundabout(data: ChunkData, x: number, z: number, _rnd: () => number) {
  const cyl = (dia: number, h: number, y: number, color: number) => data.props.push({ x, y, z, w: dia, h, d: dia, color, shape: 'cyl' });
  cyl(9.4, 0.02, 0.02, 0xe8e8e0); // weißer Randring
  cyl(8.8, 0.03, 0.02, 0x4a4d52); // Fahrbahn
  cyl(7.0, 0.05, 0.02, 0x8d8a82); // gepflasterter Überfahrstreifen
  cyl(6.2, 0.06, 0.02, 0x5a5e64); // Rinne
  cyl(5.4, 0.13, 0.02, 0xc2beb4); // Bordstein
  cyl(4.9, 0.17, 0.02, 0x5f9a4a); // Rasen
  data.trees.push({ x, z, s: 0.9, kind: 1 });
  const flowers = [0xe0507a, 0xf2c200, 0xffffff, 0xb455e0, 0xff8a2a, 0xe0507a];
  flowers.forEach((col, k) => { const a = k * Math.PI / 3 + 0.3; data.props.push({ x: x + Math.cos(a) * 1.7, y: 0.1, z: z + Math.sin(a) * 1.7, w: 0.75, h: 0.5, d: 0.7, color: col, shape: 'flowers' }); });
}

/** Anstrich der Stahlträger und Geländer. */
const BRIDGE_PAINT = [0x4d6b7e, 0x4c7360, 0x8d4636, 0x6e767c];
/**
 * Überführung: Die Hauptstraße (Achse 'z' = Nord-Süd, 'x' = Ost-West) steigt auf massiven Rampen an und läuft auf einer Brücke
 * über die Querstraße. Hier entstehen nur Pfeiler, Laternen und Hindernisse; Rampen, Fahrbahn und Geländer zeichnet world/overpassScene.ts.
 * Die begehbare Höhe liefert overpassHeight() in groundHeight().
 */
export function addOverpass(data: ChunkData, cx: number, cz: number, axis: 'z' | 'x', bounds: { x0: number; z0: number; size: number }) {
  const inside = (x: number, z: number) => x >= bounds.x0 && x < bounds.x0 + bounds.size && z >= bounds.z0 && z < bounds.z0 + bounds.size;
  const c: Ctx = { data, rnd: () => 0.5 };
  const place = (s: number, lat: number, y: number, along: number, w: number, h: number, color: number) => { // along = Länge längs der Achse, w = Breite quer
    const px = axis === 'z' ? cx + lat : cx + s, pz = axis === 'z' ? cz + s : cz + lat;
    if (!inside(px, pz)) return;
    if (axis === 'z') P(c, px, y, pz, w, h, along, color); else P(c, px, y, pz, along, h, w, color);
  };
  const CORE = 0x8d8c86, EDGE = 0xb3afa6, PLINTH = 0x6f6d68, RAIL_DARK = 0x3a3e44;
  const at = (s: number, lat: number) => (axis === 'z' ? { x: cx + lat, z: cz + s } : { x: cx + s, z: cz + lat });
  for (let s = -OP_REACH + 0.5; s < OP_REACH; s += 1) for (const sd of [-1, 1]) { // Kollision der Brüstung auf Fahrbahnhöhe: schmal, damit der Gehweg (Passanten bei half − 1,65) befahrbar bleibt
    const o = at(s, sd * (OP.half - 0.15));
    if (inside(o.x, o.z)) data.colliders.push({ x: o.x, z: o.z, r: 0.45, h: 1.1, y: profileAt(s) });
  }
  const simple: (() => void)[] = []; // einfache Fassung: nahe steht das Modell `Ueberfuehrung` (scripts/blender/bruecken.py)
  for (let s = -32.5, lampSide = -1; s < 36; s += 13, lampSide = -lampSide) { // Laternen abwechselnd links und rechts, Ausleger über die Fahrbahn
    const h = profileAt(s), o = at(s, lampSide * (OP.half - 0.15)), arm = at(s, lampSide * (OP.half - 1.4));
    if (!inside(o.x, o.z)) continue;
    const side = lampSide;
    simple.push(() => { data.props.push({ x: o.x, y: h + 0.5, z: o.z, w: 0.16, h: 5.6, d: 0.16, color: RAIL_DARK, shape: 'cyl' }); place(s, side * (OP.half - 0.8), h + 6.0, 0.1, 1.3, 0.1, RAIL_DARK); });
    data.glows.push({ x: arm.x, y: h + 5.85, z: arm.z, w: 0.5, h: 0.12, d: 0.5, color: 0xfff0b8 });
  }
  for (const sd of [-1, 1]) { // Durchfahrtshöhe an beiden Stirnseiten, Nachtlicht unter der Platte
    for (const s of [-3.6, 3.6]) { const o = at(s, sd * (OP.half + 0.14)); if (inside(o.x, o.z)) data.labels.push({ x: o.x, y: OP.h - 0.42, z: o.z, ry: axis === 'z' ? (sd * Math.PI) / 2 : sd > 0 ? 0 : Math.PI, w: 0.95, h: 0.95, text: '3,2', style: 'speed' }); }
    for (const lat of [-4.6, 0, 4.6]) { const o = at(sd * (OP.flat - 1.6), lat); if (inside(o.x, o.z)) data.glows.push({ x: o.x, y: OP.h - 0.99, z: o.z, w: 1.1, h: 0.05, d: 0.24, color: 0xfff0d0 }); }
  }
  for (const s of [-8.2, 8.2]) { // Pfeiler: Querträger unter der Platte auf zwei runden Stützen mit Kopf
    simple.push(() => place(s, 0, OP.h - 1.75, 1.4, OP.half * 2 - 0.6, 0.45, EDGE));
    for (const sd of [-1, 1]) {
      const o = at(s, sd * (OP.half - 1.0));
      if (!inside(o.x, o.z)) continue;
      simple.push(() => {
        data.props.push({ x: o.x, y: 0, z: o.z, w: 1.0, h: OP.h - 1.95, d: 1.0, color: CORE, shape: 'cyl' });
        data.props.push({ x: o.x, y: OP.h - 2.05, z: o.z, w: 1.3, h: 0.3, d: 1.3, color: EDGE, shape: 'cyl' });
        data.props.push({ x: o.x, y: 0, z: o.z, w: 1.4, h: 0.3, d: 1.4, color: PLINTH });
      });
      data.colliders.push({ x: o.x, z: o.z, r: 0.6, h: OP.h - 1.3, y: 0 }); // endet unter dem Deck (pushOutCircle lässt 1 m Spiel), sonst stößt man oben an
    }
  }
  sharedSpecial(data, { model: 'Ueberfuehrung', x: cx, y: 0, z: cz, ry: axis === 'z' ? 0 : Math.PI / 2, mirror: axis === 'x', color: BRIDGE_PAINT[(hashCoords(Math.round(cx), Math.round(cz), 1303) >>> 0) % BRIDGE_PAINT.length] }, () => simple.forEach((f) => f()));
}
